-- Pack queue: staff, orders, and an event log.
-- Only staff listed in public.staff can use the app; only can_release staff can release orders.

create table public.staff (
  email text primary key,
  name text not null,
  can_release boolean not null default false,
  active boolean not null default true
);

create type public.order_state as enum ('released', 'claimed', 'packed', 'held');

create table public.orders (
  order_number text primary key,
  state public.order_state not null default 'released',
  customer text,
  address_lines text[] not null default '{}',
  eircode text,
  country text not null default 'Ireland',
  lines jsonb not null default '[]',
  source text not null default 'upload',           -- 'upload' or 'unleashed'
  released_by text references public.staff(email),
  released_at timestamptz,
  claimed_by text references public.staff(email),
  claimed_at timestamptz,
  packed_by text references public.staff(email),
  packed_at timestamptz,
  tracking_number text unique,
  no_tracking boolean not null default false,
  print_count int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_number text not null references public.orders(order_number) on delete cascade,
  action text not null,       -- released, claimed, printed, reprinted, handed_back, packed, held, reopened, stale_returned
  actor text,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on public.order_events (order_number, at desc);

-- Helpers
create or replace function public.me() returns public.staff
language sql stable security definer set search_path = public as $$
  select * from public.staff where email = lower(auth.jwt() ->> 'email') and active
$$;

create or replace function public.log_event(o text, a text, d jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.order_events(order_number, action, actor, detail)
  values (o, a, (public.me()).email, d)
$$;

-- Release (managers only). Upserts the order and puts it in the queue.
create or replace function public.release_order(
  p_order text, p_customer text, p_address text[], p_eircode text, p_country text, p_lines jsonb, p_source text default 'upload')
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders;
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can release orders'; end if;
  insert into public.orders(order_number, customer, address_lines, eircode, country, lines, source, released_by, released_at, state)
  values (p_order, p_customer, p_address, p_eircode, coalesce(p_country,'Ireland'), coalesce(p_lines,'[]'), p_source, s.email, now(), 'released')
  on conflict (order_number) do update set
    customer = excluded.customer, address_lines = excluded.address_lines, eircode = excluded.eircode,
    country = excluded.country, lines = excluded.lines, released_by = s.email, released_at = now(),
    state = case when orders.state = 'held' then 'released' else orders.state end, updated_at = now()
  returning * into r;
  perform public.log_event(p_order, 'released');
  return r;
end $$;

-- Claim: first caller wins. The conditional update is atomic, so two taps can't both succeed.
create or replace function public.claim_order(p_order text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders;
begin
  if s.email is null then raise exception 'Not on the staff list'; end if;
  update public.orders set state = 'claimed', claimed_by = s.email, claimed_at = now(), updated_at = now()
   where order_number = p_order and state = 'released'
  returning * into r;
  if r.order_number is null then
    select * into r from public.orders where order_number = p_order;
    raise exception 'Already %: %', r.state, coalesce((select name from public.staff where email = r.claimed_by), 'someone');
  end if;
  perform public.log_event(p_order, 'claimed');
  return r;
end $$;

-- Record a print (only the claimant). Second and later prints are reprints.
create or replace function public.record_print(p_order text)
returns int language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); n int;
begin
  update public.orders set print_count = print_count + 1, updated_at = now()
   where order_number = p_order and state = 'claimed' and claimed_by = s.email
  returning print_count into n;
  if n is null then raise exception 'Claim the order before printing'; end if;
  perform public.log_event(p_order, case when n = 1 then 'printed' else 'reprinted' end, jsonb_build_object('count', n));
  return n;
end $$;

-- Hand back to the queue (the claimant, or a manager).
create or replace function public.hand_back(p_order text)
returns void language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me();
begin
  update public.orders set state = 'released', claimed_by = null, claimed_at = null, updated_at = now()
   where order_number = p_order and state = 'claimed' and (claimed_by = s.email or s.can_release);
  if not found then raise exception 'Not your claim'; end if;
  perform public.log_event(p_order, 'handed_back');
end $$;

-- Mark packed with the scanned tracking number (or explicitly none).
create or replace function public.mark_packed(p_order text, p_tracking text, p_no_tracking boolean default false)
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders; t text := upper(regexp_replace(coalesce(p_tracking,''), '\s', '', 'g'));
begin
  if not p_no_tracking and t !~ '^[A-Z]{2}[0-9]{9}[A-Z]{2}$' then raise exception 'That doesn''t look like an An Post tracking number'; end if;
  update public.orders set state = 'packed', packed_by = s.email, packed_at = now(),
         tracking_number = case when p_no_tracking then null else t end, no_tracking = p_no_tracking, updated_at = now()
   where order_number = p_order and state = 'claimed' and claimed_by = s.email
  returning * into r;
  if r.order_number is null then raise exception 'Claim the order before marking it packed'; end if;
  perform public.log_event(p_order, 'packed', jsonb_build_object('tracking', r.tracking_number));
  return r;
end $$;

-- Managers: hold or reopen.
create or replace function public.set_hold(p_order text, p_hold boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me();
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can do that'; end if;
  update public.orders set state = case when p_hold then 'held'::order_state else 'released'::order_state end,
         claimed_by = case when p_hold then null else claimed_by end, updated_at = now()
   where order_number = p_order;
  perform public.log_event(p_order, case when p_hold then 'held' else 'reopened' end);
end $$;

-- Claims with no progress for 2 hours go back to the queue. Called by the scheduled function.
create or replace function public.return_stale_claims()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with s as (
    update public.orders set state = 'released', claimed_by = null, claimed_at = null, updated_at = now()
     where state = 'claimed' and claimed_at < now() - interval '2 hours'
    returning order_number)
  insert into public.order_events(order_number, action) select order_number, 'stale_returned' from s;
  get diagnostics n = row_count;
  return n;
end $$;

-- Row level security: staff can read; all writes go through the functions above.
alter table public.staff enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
create policy staff_read on public.staff for select to authenticated using ((public.me()).email is not null);
create policy orders_read on public.orders for select to authenticated using ((public.me()).email is not null);
create policy events_read on public.order_events for select to authenticated using ((public.me()).email is not null);

-- Internal helpers can't be called from the app; signed-out visitors can't call anything.
revoke all on function public.return_stale_claims() from public, anon, authenticated;
revoke all on function public.log_event(text, text, jsonb) from public, anon, authenticated;
revoke execute on all functions in schema public from anon;

-- Live updates for the queue screen
alter publication supabase_realtime add table public.orders;

-- Every 15 minutes, return claims with no progress for 2 hours to the queue.
create extension if not exists pg_cron;
select cron.schedule('return-stale-claims', '*/15 * * * *', $$select public.return_stale_claims()$$);
