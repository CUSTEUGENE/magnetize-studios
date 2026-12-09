-- Shop bundles (bundle-first online ordering).
-- 1. Seed default bundles into the public config if none exist yet.
--    Operators edit them in Settings -> Shop bundles; they are public (prices on the Shop).
-- 2. place_order checks online orders against the bundle in the config and sets the
--    total from it, so a browser cannot change the price.

update public.app_config
set data = data || jsonb_build_object('bundles', '[
  {"id":"b1","name":"Just one","size":1,"price":8,"prods":["key","sqm","rdm"],"active":true,"badge":""},
  {"id":"b4","name":"Fab four","size":4,"price":24,"prods":["key","sqm","rdm"],"active":true,"badge":"Most popular"},
  {"id":"b9","name":"Party of nine","size":9,"price":45,"prods":["key","sqm","rdm"],"active":true,"badge":"Best value"}
]'::jsonb)
where id = 'main' and not (data ? 'bundles');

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
  v_extra  jsonb := '{}'::jsonb;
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

  if v_ev->>'type' = 'online' then
    if auth.uid() is null then raise exception 'LOGIN_REQUIRED'; end if;
    v_pay := 'paynow';
    -- Online orders are bundles: the bundle must be on sale, filled exactly,
    -- and only hold keepsakes it allows. Price comes from the config, not the browser.
    select b into v_bundle
    from public.app_config c, jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) b
    where c.id = 'main' and b->>'id' = (p_order->'bundle'->>'id')
      and coalesce((b->>'active')::boolean, false);
    if v_bundle is null then raise exception 'BAD_BUNDLE'; end if;
    if v_pcs <> coalesce((v_bundle->>'size')::int, 0) then raise exception 'BUNDLE_SIZE:%', v_bundle->>'size'; end if;
    if exists (
      select 1 from jsonb_array_elements(coalesce(p_order->'items', '[]'::jsonb)) it
      where not (coalesce(v_bundle->'prods', '[]'::jsonb) ? (it->>'prod'))
    ) then raise exception 'BUNDLE_ITEM'; end if;
    v_extra := jsonb_build_object(
      'bundle', jsonb_build_object('id', v_bundle->'id', 'name', v_bundle->'name', 'size', v_bundle->'size', 'price', v_bundle->'price'),
      'sub', v_bundle->'price', 'deal', 0, 'total', v_bundle->'price');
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
    (p_order - 'refPrefix' - 'claim') || v_extra || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;
