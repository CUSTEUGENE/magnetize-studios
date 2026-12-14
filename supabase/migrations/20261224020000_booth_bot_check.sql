-- Invisible bot check for booth orders (14 Dec 2026). See api/booth-pass.js.
-- 1. booth_passes: one-time passes written only by the server after Cloudflare Turnstile confirms a real person.
-- 2. security_settings: the switch. 'off' = orders are only marked verified/unverified. 'on' = also refuse a burst
--    of unverified orders (more than 20 per event in 10 minutes). Staff and iPad-kiosk orders are never checked.
-- 3. place_order: uses the pass (unchanged otherwise).
-- Safe to run more than once.

create table if not exists public.booth_passes (
  order_id   text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.booth_passes enable row level security;   -- no policies: only the server and place_order use it
revoke all on public.booth_passes from anon, authenticated;
grant all on public.booth_passes to service_role;

create table if not exists public.security_settings (
  id   text primary key,
  data jsonb not null default '{}'::jsonb
);
alter table public.security_settings enable row level security;
revoke all on public.security_settings from anon, authenticated;
grant all on public.security_settings to service_role;
insert into public.security_settings (id, data) values ('main', '{"boothCheck":"off"}') on conflict (id) do nothing;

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
  v_addon  numeric := 0;
  v_sub    numeric;
  v_ship   text := 'standard';
  v_rw     jsonb := '{}'::jsonb;
  v_disc   numeric := 0;
  v_human  boolean;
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
  -- Prepaid claim codes live in the event's own outlet row (outlet_private), never in a store other vendors can read.
  select op.data->'ev'->v_event into v_evp from public.outlet_private op where op.outlet_id = v_ev->>'outlet';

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
      -- Invisible bot check: /api/booth-pass leaves a one-time pass for this order id once Cloudflare Turnstile has
      -- confirmed a real person. With a pass the order is marked verified. Without one (bad Wi-Fi, a rare false alarm)
      -- it is still accepted and marked unverified, so no real guest is turned away; but when the check is switched
      -- on, at most 20 unverified orders per event in any 10 minutes are accepted, which stops a bot flood.
      delete from public.booth_passes where order_id = v_id and expires_at > now() returning true into v_human;
      v_human := coalesce(v_human, false);
      v_extra := v_extra || jsonb_build_object('verified', v_human);
      if not v_human
         and coalesce((select data->>'boothCheck' from public.security_settings where id = 'main'), 'off') = 'on'
         and (select count(*) from public.orders o
              where o.event = v_event and o.created_at > now() - interval '10 minutes'
                and o.data->>'verified' = 'false') >= 20 then
        raise exception 'VERIFY_FAILED';
      end if;
      if random() < 0.02 then delete from public.booth_passes where expires_at < now(); end if;
    end if;
  end if;

  -- (The Free-plan keepsake fee is added by the orders_plan_fee trigger below, for every way an order is created.)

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

    -- Add-ons on top of the bundle price (bundle prices unchanged): keychain or bottle opener
    -- +S$2.50 a piece, NFC chip +S$10 (keychains only). Amounts come from Settings (shopRules).
    select coalesce(sum(greatest(coalesce((it->>'qty')::int, 0), 0) * (
             case when it->>'prod' in ('key', 'bot') then coalesce((v_rules->>'addonPiece')::numeric, 2.5) else 0 end
           + case when it->>'prod' = 'key' and coalesce((it->>'nfc')::boolean, false) then coalesce((v_rules->>'nfcFee')::numeric, 10) else 0 end)), 0)
      into v_addon
    from jsonb_array_elements(coalesce(p_order->'items', '[]'::jsonb)) it;
    v_addon := round(v_addon, 2);
    v_sub := v_total + v_addon;

    -- Delivery: standard (tracked) is a flat fee below the free-delivery threshold. A single-piece
    -- order may instead go by untracked mail for a smaller fee. All amounts are set in Settings.
    v_free := coalesce((v_rules->>'freeOver')::numeric, 40);
    if coalesce(p_order->'fulfil'->>'ship', '') = 'mail' and v_pcs = 1 and coalesce((v_rules->>'mailOn')::boolean, true) then
      v_ship := 'mail';
      v_fee := round(coalesce((v_rules->>'mailFee')::numeric, 3), 2);
    elsif v_sub < v_free then
      v_fee := round(coalesce((v_rules->>'deliveryFee')::numeric, 8), 2);
    end if;

    -- Snavvo Rewards: loyalty ladder, referral credits, a friend's referral code or a coupon.
    -- Worked out here (never in the browser). A code that does not apply stops the order with a clear reason.
    v_rw := public.reward_quote(auth.uid(), public.is_anon_user(), v_sub, p_order->'items', p_order->>'promo',
              jsonb_build_object('email', lower(trim(coalesce(p_order->>'email', ''))),
                                 'phone', right(regexp_replace(coalesce(p_order->'fulfil'->>'phone', p_order->>'phone', ''), '\D', '', 'g'), 8),
                                 'postal', coalesce(p_order->'fulfil'->>'postal', ''),
                                 'unit', lower(regexp_replace(coalesce(p_order->'fulfil'->>'unit', ''), '\s', '', 'g'))), v_id);
    if coalesce(v_rw->>'error', '') <> '' then raise exception '%', v_rw->>'error'; end if;
    v_disc := coalesce((v_rw->>'discount')::numeric, 0);
    if coalesce((v_rw->>'freeShip')::boolean, false) then v_fee := 0; end if;
    if jsonb_array_length(coalesce(v_rw->'credits'->'ids', '[]'::jsonb)) > 0 then
      update public.reward_credits set used_order = v_id, used_at = now()
      where id in (select (x)::bigint from jsonb_array_elements_text(v_rw->'credits'->'ids') x);
    end if;

    v_extra := jsonb_build_object(
      'bundle', jsonb_build_object('id', v_tier->'id', 'name', v_tier->'name', 'size', v_tier->'size', 'price', v_tier->'price',
                                   'chosen', v_bundle->'id', 'extra', greatest(0, v_pcs - (v_tier->>'size')::int)),
      'bundle_total', v_total, 'addons', v_addon,
      'sub', v_sub, 'deal', 0, 'discount', v_disc, 'delivery_fee', v_fee, 'total', v_sub - v_disc + v_fee,
      'rewards', v_rw - 'error' - 'next' - 'position',
      -- Prices include GST: the GST part of the total is total x rate / (100 + rate).
      'gst_rate', coalesce((v_rules->>'gstRate')::numeric, 9),
      'gst', round((v_sub - v_disc + v_fee) * coalesce((v_rules->>'gstRate')::numeric, 9) / (100 + coalesce((v_rules->>'gstRate')::numeric, 9)), 2),
      'fulfil', jsonb_build_object('method', 'delivery', 'ship', v_ship,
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
    (p_order - 'refPrefix' - 'claim' - 'rewards' - 'discount'
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'fulfil' end)
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'delivery_fee' end)) || v_extra || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;

grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;

revoke all on function public.place_order(jsonb, uuid) from public;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;

-- To switch the burst limit on (after checking that booth orders arrive marked verified):
--   update public.security_settings set data = jsonb_set(data, '{boothCheck}', '"on"') where id = 'main';
