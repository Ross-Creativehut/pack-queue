-- Unleashed sync: once an order is packed with a tracking number, /api/unleashed-sync
-- dispatches its shipment in Unleashed with the tracking number, and records the result here.

alter table public.orders
  add column unleashed_state text check (unleashed_state in ('pending', 'synced', 'failed')),
  add column unleashed_detail text,
  add column unleashed_shipment text,
  add column unleashed_at timestamptz;

-- Packed orders with a tracking number wait to be synced.
create or replace function public.mark_packed(p_order text, p_tracking text, p_no_tracking boolean default false)
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders; t text := upper(regexp_replace(coalesce(p_tracking,''), '\s', '', 'g'));
begin
  if not p_no_tracking and t !~ '^[A-Z]{2}[0-9]{9}[A-Z]{2}$' then raise exception 'That doesn''t look like an An Post tracking number'; end if;
  update public.orders set state = 'packed', packed_by = s.email, packed_at = now(),
         tracking_number = case when p_no_tracking then null else t end, no_tracking = p_no_tracking,
         unleashed_state = 'pending', unleashed_detail = null, updated_at = now()
   where order_number = p_order and state = 'claimed' and claimed_by = s.email
  returning * into r;
  if r.order_number is null then raise exception 'Claim the order before marking it packed'; end if;
  perform public.log_event(p_order, 'packed', jsonb_build_object('tracking', r.tracking_number));
  return r;
end $$;

-- Called by the sync function with the signed-in person's token.
create or replace function public.record_unleashed_sync(p_order text, p_ok boolean, p_detail text, p_shipment text default null)
returns void language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me();
begin
  if s.email is null then raise exception 'Not on the staff list'; end if;
  update public.orders set unleashed_state = case when p_ok then 'synced' else 'failed' end,
         unleashed_detail = left(p_detail, 500), unleashed_shipment = coalesce(p_shipment, unleashed_shipment),
         unleashed_at = now(), updated_at = now()
   where order_number = p_order and state = 'packed';
  if not found then raise exception 'Only packed orders can be synced'; end if;
  perform public.log_event(p_order, case when p_ok then 'unleashed_synced' else 'unleashed_failed' end,
                           jsonb_build_object('detail', left(p_detail, 500), 'shipment', p_shipment));
end $$;

revoke execute on function public.record_unleashed_sync(text, boolean, text, text) from public, anon;
grant execute on function public.record_unleashed_sync(text, boolean, text, text) to authenticated;
