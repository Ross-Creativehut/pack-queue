-- Queue screens: keep the original packing slip PDF, its notes and reference,
-- tighten hold/reopen, and only let people on the staff list create a login.

alter table public.orders
  add column notes text,
  add column customer_ref text,
  add column slip_path text,          -- file in the 'slips' storage bucket
  add column slip_pages int[] not null default '{}';  -- pages of that file that belong to this order

-- release_order gains notes, reference and the stored slip.
drop function public.release_order(text, text, text[], text, text, jsonb, text);
create function public.release_order(
  p_order text, p_customer text, p_address text[], p_eircode text, p_country text, p_lines jsonb,
  p_source text default 'upload', p_notes text default null, p_ref text default null,
  p_slip_path text default null, p_slip_pages int[] default '{}')
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders;
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can release orders'; end if;
  if coalesce(trim(p_order), '') = '' then raise exception 'The order needs an order number'; end if;
  if coalesce(array_length(p_address, 1), 0) = 0 then raise exception 'The order needs a delivery address'; end if;
  insert into public.orders(order_number, customer, address_lines, eircode, country, lines, source, notes, customer_ref,
                            slip_path, slip_pages, released_by, released_at, state)
  values (p_order, p_customer, p_address, p_eircode, coalesce(p_country, 'Ireland'), coalesce(p_lines, '[]'), p_source,
          p_notes, p_ref, p_slip_path, coalesce(p_slip_pages, '{}'), s.email, now(), 'released')
  on conflict (order_number) do update set
    customer = excluded.customer, address_lines = excluded.address_lines, eircode = excluded.eircode,
    country = excluded.country, lines = excluded.lines, notes = excluded.notes, customer_ref = excluded.customer_ref,
    slip_path = coalesce(excluded.slip_path, orders.slip_path),
    slip_pages = case when excluded.slip_path is null then orders.slip_pages else excluded.slip_pages end,
    released_by = s.email, released_at = now(),
    state = case when orders.state = 'held' then 'released' else orders.state end, updated_at = now()
  returning * into r;
  perform public.log_event(p_order, 'released');
  return r;
end $$;

-- Hold works on anything not yet packed; reopen only works on held orders.
create or replace function public.set_hold(p_order text, p_hold boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me();
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can do that'; end if;
  if p_hold then
    update public.orders set state = 'held', claimed_by = null, claimed_at = null, updated_at = now()
     where order_number = p_order and state in ('released', 'claimed');
    if not found then raise exception 'Only orders that aren''t packed yet can be held'; end if;
  else
    update public.orders set state = 'released', updated_at = now()
     where order_number = p_order and state = 'held';
    if not found then raise exception 'That order isn''t on hold'; end if;
  end if;
  perform public.log_event(p_order, case when p_hold then 'held' else 'reopened' end);
end $$;

revoke execute on function public.release_order(text, text, text[], text, text, jsonb, text, text, text, text, int[]) from public, anon;
grant execute on function public.release_order(text, text, text[], text, text, jsonb, text, text, text, text, int[]) to authenticated;

-- Only emails on the staff list can create a login (Google or email link).
create or replace function public.only_staff_sign_up()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.staff where email = lower(new.email) and active) then
    raise exception 'This email is not on the Creative Hut staff list';
  end if;
  return new;
end $$;
revoke all on function public.only_staff_sign_up() from public, anon, authenticated;
create trigger only_staff_sign_up before insert on auth.users
  for each row execute function public.only_staff_sign_up();

-- Packing slip PDFs. Staff can read them; managers can add them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slips', 'slips', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy slips_read on storage.objects for select to authenticated
  using (bucket_id = 'slips' and (public.me()).email is not null);
create policy slips_add on storage.objects for insert to authenticated
  with check (bucket_id = 'slips' and coalesce((public.me()).can_release, false));
