-- Event Mode: Bazaar Booth and Live Station, kept separate from the online Shop.
-- * event_open(): is an event taking orders now? Each day from date to dateTo runs from start to end
--   (Singapore time; an end before the start runs past midnight), with 15 minutes' grace either side.
--   Walk-in shops and events without a date are always open.
-- * event_board(): numbers and status only, for the TV pickup screen (no names), readable by anyone.
-- * place_order(): event orders are pickup only; guests order for themselves only (one name, a
--   per-guest limit, one order being made per phone at a time) and only during event hours.

create or replace function public.event_open(p_ev jsonb, p_at timestamptz default now())
returns boolean language plpgsql stable set search_path = public as $$
declare d0 date; d1 date; t0 time; t1 time; d date; s timestamptz; e timestamptz; grace interval := interval '15 minutes';
begin
  if p_ev is null or coalesce((p_ev->>'walkin')::boolean, false) or coalesce(p_ev->>'type', '') = 'online'
     or coalesce(p_ev->>'date', '') = '' then return true; end if;
  begin
    d0 := (p_ev->>'date')::date;
    d1 := greatest(d0, coalesce(nullif(p_ev->>'dateTo', '')::date, d0));
    t0 := coalesce(nullif(p_ev->>'start', '')::time, time '00:00');
    t1 := coalesce(nullif(p_ev->>'end', '')::time, time '23:59');
  exception when others then return true;
  end;
  d := d0;
  while d <= d1 and d < d0 + 62 loop
    s := (d + t0) at time zone 'Asia/Singapore';
    e := (d + t1 + case when t1 <= t0 then interval '1 day' else interval '0' end) at time zone 'Asia/Singapore';
    if p_at >= s - grace and p_at <= e + grace then return true; end if;
    d := d + 1;
  end loop;
  return false;
end $$;
grant execute on function public.event_open(jsonb, timestamptz) to anon, authenticated;

create or replace function public.event_board(p_event text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', o.no, 'status', o.status) order by o.no), '[]'::jsonb)
  from public.orders o
  where o.event = p_event and o.event <> 'online'
    and o.status in ('new', 'printing', 'ready')
    and o.created_at > now() - interval '36 hours'
$$;
grant execute on function public.event_board(text) to anon, authenticated;

create or replace function public.place_order(p_order jsonb, p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id     text := p_order->>'id';
  v_outlet text := p_order->>'outlet';
  v_event  text := nullif(p_order->>'event', '');
  v_pay    text := coalesce(p_order->>'pay', 'booth');
  v_staff  boolean := public.is_staff() and coalesce((p_order->>'staff')::boolean, false);
  v_prefix text := coalesce(nullif(p_order->>'refPrefix', ''), 'X');
  v_ev     jsonb;
  v_evp    jsonb;
  v_pcs    integer;
  v_used   integer;
  v_no     integer;
  v_ref    text;
  v_bundle jsonb;
  v_tier   jsonb;
  v_next   jsonb;
  v_total  numeric;
  v_cap    boolean;
  v_fee    numeric := 0;
  v_free   numeric;
  v_rules  jsonb;
  v_extra  jsonb := '{}'::jsonb;
  v_limit  integer;
begin
  if v_id is null or v_id !~ '^[a-z0-9]{4,32}$' then raise exception 'BAD_ID'; end if;
  if octet_length(p_order::text) > 100000 then raise exception 'TOO_LARGE'; end if;
  if v_prefix !~ '^[A-Za-z0-9-]{1,24}$' then raise exception 'BAD_REF'; end if;
  if not exists (
    select 1 from public.app_config c, jsonb_array_elements(c.data->'outlets') o
    where c.id = 'main' and o->>'id' = v_outlet
  ) then raise exception 'BAD_OUTLET'; end if;

  select coalesce(sum(greatest(coalesce((it->>'qty')::int, 0), 0)), 0) into v_pcs
  from jsonb_array_elements(coalesce(p_order->'items', '[]'::jsonb)) it;
  if v_pcs < 1 or v_pcs > 60 then raise exception 'BAD_ITEMS'; end if;

  select e into v_ev from public.app_config c, jsonb_array_elements(c.data->'events') e
  where c.id = 'main' and e->>'id' = v_event;
  if v_event is not null and v_ev is null then raise exception 'BAD_EVENT'; end if;
  select p.data->'evPrivate'->v_event into v_evp from public.app_private p where p.id = 'main';

  perform pg_advisory_xact_lock(hashtext('order:' || v_outlet || ':' || coalesce(v_event, '')));

  -- Event Mode (Bazaar Booth, Live Station, walk-in shop): pickup only, one guest per order.
  -- Guests (not staff) can order only during the event hours, up to the keepsakes-per-guest limit,
  -- and one phone can have only one order being made at a time.
  if coalesce(v_ev->>'type', '') <> 'online' then
    v_extra := jsonb_build_object('pickup', true);
    if not v_staff and not public.is_staff() then
      if length(trim(coalesce(p_order->>'name', ''))) < 1 then raise exception 'NAME_REQUIRED'; end if;
      if not public.event_open(v_ev, now()) then raise exception 'EVENT_CLOSED'; end if;
      v_limit := coalesce(nullif(v_ev->>'perGuest', '')::int, 0);
      if v_limit > 0 and v_pcs > v_limit then raise exception 'GUEST_LIMIT:%', v_limit; end if;
      if p_token is not null and exists (
        select 1 from public.orders o
        where o.event = v_event and o.guest_token = p_token and o.status in ('new', 'printing')
      ) then raise exception 'ONE_ORDER'; end if;
    end if;
  end if;

  if v_ev->>'type' = 'online' then
    if auth.uid() is null then raise exception 'LOGIN_REQUIRED'; end if;
    v_pay := 'paynow';
    -- Online orders are bundles. The chosen bundle must be on sale and filled, and hold only
    -- keepsakes it allows. Extra pieces cost the per-piece price of the biggest bundle reached
    -- (reaching a bigger bundle switches to its price). With the cap on (default), the total never
    -- goes above the next bundle up. The price comes from the config, never from the browser.
    select b into v_bundle
    from public.app_config c, jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) b
    where c.id = 'main' and b->>'id' = (p_order->'bundle'->>'chosen')
      and coalesce((b->>'active')::boolean, false);
    if v_bundle is null then
      select b into v_bundle
      from public.app_config c, jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) b
      where c.id = 'main' and b->>'id' = (p_order->'bundle'->>'id')
        and coalesce((b->>'active')::boolean, false);
    end if;
    if v_bundle is null then raise exception 'BAD_BUNDLE'; end if;
    if v_pcs < coalesce((v_bundle->>'size')::int, 0) then raise exception 'BUNDLE_SIZE:%', v_bundle->>'size'; end if;
    -- Shop orders are always delivered: a Singapore address with a 6-digit postal code is required.
    if coalesce(p_order->'fulfil'->>'method', '') <> 'delivery'
       or coalesce(p_order->'fulfil'->>'postal', '') !~ '^[0-9]{6}$'
       or length(trim(coalesce(p_order->'fulfil'->>'address', ''))) < 5 then
      raise exception 'ADDRESS_REQUIRED';
    end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(p_order->'items', '[]'::jsonb)) it
      where not (coalesce(v_bundle->'prods', '[]'::jsonb) ? (it->>'prod'))
    ) then raise exception 'BUNDLE_ITEM'; end if;

    select b into v_tier
    from public.app_config c, jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) b
    where c.id = 'main' and coalesce((b->>'active')::boolean, false)
      and (b->>'size')::int between (v_bundle->>'size')::int and v_pcs
      and (b->>'id' = v_bundle->>'id' or not exists (
        select 1 from jsonb_array_elements(p_order->'items') it where not (coalesce(b->'prods', '[]'::jsonb) ? (it->>'prod'))))
    order by (b->>'size')::int desc limit 1;
    if v_tier is null then v_tier := v_bundle; end if;
    v_total := (v_tier->>'price')::numeric
             + greatest(0, v_pcs - (v_tier->>'size')::int) * (v_tier->>'price')::numeric / (v_tier->>'size')::numeric;

    select coalesce(c.data->'shopRules', '{}'::jsonb) into v_rules from public.app_config c where c.id = 'main';
    v_cap := coalesce((v_rules->>'cap')::boolean, true);
    select b into v_next
    from public.app_config c, jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) b
    where c.id = 'main' and coalesce((b->>'active')::boolean, false) and (b->>'size')::int > v_pcs
      and not exists (select 1 from jsonb_array_elements(p_order->'items') it where not (coalesce(b->'prods', '[]'::jsonb) ? (it->>'prod')))
    order by (b->>'size')::int asc limit 1;
    if v_cap and v_next is not null and (v_next->>'price')::numeric < v_total then v_total := (v_next->>'price')::numeric; end if;
    v_total := round(v_total, 2);

    -- Delivery: flat fee below the free-delivery threshold (both set in Settings).
    v_free := coalesce((v_rules->>'freeOver')::numeric, 30);
    if v_total < v_free then v_fee := round(coalesce((v_rules->>'deliveryFee')::numeric, 4), 2); end if;

    v_extra := jsonb_build_object(
      'bundle', jsonb_build_object('id', v_tier->'id', 'name', v_tier->'name', 'size', v_tier->'size', 'price', v_tier->'price',
                                   'chosen', v_bundle->'id', 'extra', greatest(0, v_pcs - (v_tier->>'size')::int)),
      'sub', v_total, 'deal', 0, 'delivery_fee', v_fee, 'total', v_total + v_fee,
      -- Prices include GST: the GST part of the total is total x rate / (100 + rate).
      'gst_rate', coalesce((v_rules->>'gstRate')::numeric, 9),
      'gst', round((v_total + v_fee) * coalesce((v_rules->>'gstRate')::numeric, 9) / (100 + coalesce((v_rules->>'gstRate')::numeric, 9)), 2),
      'fulfil', jsonb_build_object('method', 'delivery',
                                   'name', left(trim(coalesce(p_order->'fulfil'->>'name', p_order->>'name', '')), 80),
                                   'phone', left(trim(coalesce(p_order->'fulfil'->>'phone', p_order->>'phone', '')), 20),
                                   'address', left(trim(p_order->'fulfil'->>'address'), 200),
                                   'unit', left(trim(coalesce(p_order->'fulfil'->>'unit', '')), 30),
                                   'postal', p_order->'fulfil'->>'postal',
                                   'notes', left(trim(coalesce(p_order->'fulfil'->>'notes', '')), 200)));
  elsif v_ev->>'type' = 'station' then
    select coalesce(sum(coalesce((it->>'qty')::int, 0)), 0) into v_used
    from public.orders o, jsonb_array_elements(o.data->'items') it where o.event = v_event;
    if v_pcs > coalesce((v_ev->>'comp')::int, 0) - v_used then
      raise exception 'COMP_LIMIT:%', greatest(0, coalesce((v_ev->>'comp')::int, 0) - v_used);
    end if;
    v_pay := 'comp';
  elsif v_pay = 'prepaid' and not v_staff then
    if coalesce(v_evp->>'claim', '') = '' or upper(coalesce(p_order->>'claim', '')) <> upper(v_evp->>'claim') then
      raise exception 'CLAIM_INVALID';
    end if;
    if v_pcs > coalesce((v_ev->>'quota')::int, 0) then raise exception 'QUOTA:%', (v_ev->>'quota'); end if;
  elsif v_pay not in ('booth', 'prepaid') then
    v_pay := 'booth';
  end if;

  select coalesce(max(no), 0) + 1 into v_no from public.orders
  where outlet = v_outlet and coalesce(event, '') = coalesce(v_event, '');
  v_ref := v_prefix || '-' || lpad(v_no::text, 3, '0');

  insert into public.orders (id, outlet, event, no, ref, status, guest_token, user_id, data)
  values (v_id, v_outlet, v_event, v_no, v_ref, 'new', p_token, auth.uid(),
    (p_order - 'refPrefix' - 'claim'
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'fulfil' end)
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'delivery_fee' end)) || v_extra || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;
