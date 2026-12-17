-- Orders sent in more than one box get one An Post tracking number per box.
-- tracking_number keeps the first one (as before); tracking_numbers holds them all, in scan order.

alter table public.orders
  add column tracking_numbers text[] not null default '{}',
  add column parcels int not null default 1;

update public.orders set tracking_numbers = array[tracking_number] where tracking_number is not null;

drop function public.mark_packed(text, text, boolean);
create function public.mark_packed(p_order text, p_tracking text, p_no_tracking boolean default false, p_more text[] default '{}')
returns public.orders language plpgsql security definer set search_path = public as $$
declare s public.staff := public.me(); r public.orders; t text; ts text[] := '{}'; dup text;
begin
  if not p_no_tracking then
    foreach t in array array_prepend(p_tracking, coalesce(p_more, '{}')) loop
      t := upper(regexp_replace(coalesce(t, ''), '\s', '', 'g'));
      if t !~ '^[A-Z]{2}[0-9]{9}[A-Z]{2}$' then raise exception 'That doesn''t look like an An Post tracking number'; end if;
      if not t = any(ts) then ts := ts || t; end if;
    end loop;
    select x into dup from public.orders o, unnest(o.tracking_numbers) x
     where o.order_number <> p_order and x = any(ts) limit 1;
    if dup is not null then raise exception 'Tracking number % is already on another order', dup; end if;
  end if;
  update public.orders set state = 'packed', packed_by = s.email, packed_at = now(),
         tracking_number = case when p_no_tracking then null else ts[1] end,
         tracking_numbers = case when p_no_tracking then '{}' else ts end,
         parcels = greatest(1, coalesce(array_length(ts, 1), 1)),
         no_tracking = p_no_tracking,
         unleashed_state = 'pending', unleashed_detail = null, updated_at = now()
   where order_number = p_order and state = 'claimed' and claimed_by = s.email
  returning * into r;
  if r.order_number is null then raise exception 'Claim the order before marking it packed'; end if;
  perform public.log_event(p_order, 'packed', jsonb_build_object('tracking', to_jsonb(r.tracking_numbers)));
  return r;
end $$;

revoke execute on function public.mark_packed(text, text, boolean, text[]) from public, anon;
grant execute on function public.mark_packed(text, text, boolean, text[]) to authenticated;
