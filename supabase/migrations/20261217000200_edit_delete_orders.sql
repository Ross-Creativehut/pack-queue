-- Managers can correct an order's details (including tracking numbers on packed orders) and delete orders.

create or replace function public.update_order(
  p_order text, p_customer text, p_address text[], p_eircode text, p_country text,
  p_notes text, p_ref text, p_tracking text[] default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders; ts text[] := '{}'; t text; dup text;
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can edit orders'; end if;
  if coalesce(array_length(p_address, 1), 0) = 0 then raise exception 'The order needs a delivery address'; end if;
  if p_tracking is not null then
    foreach t in array p_tracking loop
      t := upper(regexp_replace(coalesce(t, ''), '\s', '', 'g'));
      if t = '' then continue; end if;
      if t !~ '^[A-Z]{2}[0-9]{9}[A-Z]{2}$' then raise exception '% isn''t an An Post tracking number', t; end if;
      if not t = any(ts) then ts := ts || t; end if;
    end loop;
    select x into dup from public.orders o, unnest(o.tracking_numbers) x
     where o.order_number <> p_order and x = any(ts) limit 1;
    if dup is not null then raise exception 'Tracking number % is already on another order', dup; end if;
  end if;
  update public.orders set
    customer = p_customer, address_lines = p_address, eircode = p_eircode, country = coalesce(nullif(p_country, ''), 'Ireland'),
    notes = nullif(p_notes, ''), customer_ref = nullif(p_ref, ''),
    tracking_numbers = case when p_tracking is null or state <> 'packed' then tracking_numbers else ts end,
    tracking_number = case when p_tracking is null or state <> 'packed' then tracking_number else ts[1] end,
    no_tracking = case when p_tracking is null or state <> 'packed' then no_tracking else coalesce(array_length(ts, 1), 0) = 0 end,
    parcels = case when p_tracking is null or state <> 'packed' then parcels else greatest(1, coalesce(array_length(ts, 1), 1)) end,
    updated_at = now()
   where order_number = p_order
  returning * into r;
  if r.order_number is null then raise exception 'No such order'; end if;
  perform public.log_event(p_order, 'edited', jsonb_build_object('tracking', to_jsonb(r.tracking_numbers)));
  return r;
end $$;

-- Deleting removes the order and its history (order_events cascade).
create or replace function public.delete_order(p_order text)
returns void language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me();
begin
  if s.email is null or not s.can_release then raise exception 'Only managers can delete orders'; end if;
  delete from public.orders where order_number = p_order;
  if not found then raise exception 'No such order'; end if;
end $$;

revoke execute on function public.update_order(text, text, text[], text, text, text, text, text[]), public.delete_order(text) from public, anon;
grant execute on function public.update_order(text, text, text[], text, text, text, text, text[]), public.delete_order(text) to authenticated;
