-- Shop add-ons, untracked mail, new delivery and plan settings, and operator billing (Free plan limits and
-- per-keepsake fees, Pro yearly). Written 10 Dec 2026. NOT APPLIED to the live database: apply only with Eugene's OK,
-- together with the matching code deploy.
--
-- 1. place_order: add-ons (keychain / bottle opener +2.50 a piece, NFC +10, keychains only) on top of unchanged bundle
--    prices; single-piece "Mail, untracked" (S$3); standard delivery S$8, free from S$40 (all from Settings);
--    Free-plan businesses get plan_fee (S$0.40 a keepsake) recorded on each event order.
-- 2. Settings data: delivery S$8 / free from S$40 / mail S$3 / add-on amounts, WhatsApp +65 8881 6821, guest checkout on
--    (needs "Allow anonymous sign-ins" on in Supabase Auth; while it is off shoppers are asked to sign in as before),
--    "Most popular" on the 9-keepsake bundle, Pro yearly S$990, Free plan 1 event a month + S$0.40 a keepsake.
-- 3. A guard on app_config: a business on the Free plan can add 1 event a month, and none while keepsake fees
--    from earlier months are unpaid.
-- 4. plan_fees(outlet): what a business owes; mark_fees_paid(): called by the Stripe webhook only.
--
-- Rollback: re-run the place_order definition from 20261211010000_event_mode.sql;
--   drop trigger if exists app_config_free_events on public.app_config; drop function if exists public.guard_free_events();
--   drop function if exists public.plan_fees(text); drop function if exists public.mark_fees_paid(text, timestamptz, text);
--   and restore shopRules / planRules / bundles in Settings.

-- 1. Orders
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

    v_extra := jsonb_build_object(
      'bundle', jsonb_build_object('id', v_tier->'id', 'name', v_tier->'name', 'size', v_tier->'size', 'price', v_tier->'price',
                                   'chosen', v_bundle->'id', 'extra', greatest(0, v_pcs - (v_tier->>'size')::int)),
      'bundle_total', v_total, 'addons', v_addon,
      'sub', v_sub, 'deal', 0, 'delivery_fee', v_fee, 'total', v_sub + v_fee,
      -- Prices include GST: the GST part of the total is total x rate / (100 + rate).
      'gst_rate', coalesce((v_rules->>'gstRate')::numeric, 9),
      'gst', round((v_sub + v_fee) * coalesce((v_rules->>'gstRate')::numeric, 9) / (100 + coalesce((v_rules->>'gstRate')::numeric, 9)), 2),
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
    (p_order - 'refPrefix' - 'claim'
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'fulfil' end)
       - (case when coalesce(v_ev->>'type', '') = 'online' then '' else 'delivery_fee' end)) || v_extra || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;

grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;

-- 2. Settings (merged into what is there; nothing else in app_config changes).
update public.app_config c set data = jsonb_set(jsonb_set(jsonb_set(c.data,
  '{shopRules}', coalesce(c.data->'shopRules', '{}'::jsonb) || jsonb_build_object(
     'deliveryFee', 8, 'freeOver', 40, 'mailOn', true, 'mailFee', 3, 'addonPiece', 2.5, 'nfcFee', 10, 'whatsapp', '+65 8881 6821', 'guests', true)),
  '{planRules}', coalesce(c.data->'planRules', '{}'::jsonb) || jsonb_build_object(
     'yearlyOn', true, 'yearly', 990, 'freeEvents', 1, 'freeFee', 0.40)),
  '{bundles}', coalesce((select jsonb_agg(case when (b->>'size')::int = 9 then b || jsonb_build_object('badge', 'Most popular', 'featured', true)
                                              when b->>'badge' ilike 'most popular' then b - 'featured' - 'badge'
                                              else b - 'featured' end order by ord)
                         from jsonb_array_elements(coalesce(c.data->'bundles', '[]'::jsonb)) with ordinality t(b, ord)), '[]'::jsonb))
where c.id = 'main';

-- 3. Free plan guard. Only events added in this save are checked, so existing events can still be edited or closed.
create or replace function public.guard_free_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e jsonb; v_out text; v_month text; n int; v_lim int; v_due numeric;
begin
  if new.id <> 'main' then return new; end if;
  v_lim := coalesce((new.data->'planRules'->>'freeEvents')::int, 1);
  for e in
    select x from jsonb_array_elements(coalesce(new.data->'events', '[]'::jsonb)) x
    where coalesce(x->>'type', '') <> 'online' and not coalesce((x->>'walkin')::boolean, false)
      and not exists (select 1 from jsonb_array_elements(coalesce(old.data->'events', '[]'::jsonb)) y where y->>'id' = x->>'id')
  loop
    v_out := e->>'outlet';
    continue when v_out is null or v_out = 'hq' or public.business_tier(v_out) <> 'free';
    select coalesce(sum((o.data->>'plan_fee')::numeric), 0) into v_due from public.orders o
    where o.outlet = v_out and o.data ? 'plan_fee' and not coalesce((o.data->>'plan_fee_paid')::boolean, false)
      and o.created_at < (date_trunc('month', now() at time zone 'Asia/Singapore') at time zone 'Asia/Singapore');
    if v_due > 0 then raise exception 'FEES_DUE:%', v_due; end if;
    if v_lim > 0 then
      v_month := left(coalesce(nullif(e->>'date', ''), to_char(now() at time zone 'Asia/Singapore', 'YYYY-MM-DD')), 7);
      select count(*) into n from jsonb_array_elements(new.data->'events') x
      where x->>'outlet' = v_out and coalesce(x->>'type', '') <> 'online' and not coalesce((x->>'walkin')::boolean, false)
        and left(coalesce(nullif(x->>'date', ''), to_char(now() at time zone 'Asia/Singapore', 'YYYY-MM-DD')), 7) = v_month;
      if n > v_lim then raise exception 'FREE_EVENT_LIMIT:%', v_lim; end if;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists app_config_free_events on public.app_config;
create trigger app_config_free_events before update on public.app_config
  for each row execute function public.guard_free_events();

-- 3b. Keepsake fees on orders. Worked out by the database for every new event order of a business on the Free plan,
-- whichever way the order is created, and protected: only the Stripe webhook (service role) can mark them paid,
-- and an order with an unpaid fee can be deleted only by HQ.
create or replace function public.orders_plan_fee() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_rate numeric; v_pcs int; v_online boolean; v_svc boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if tg_op = 'DELETE' then
    if old.data ? 'plan_fee' and not coalesce((old.data->>'plan_fee_paid')::boolean, false) and not v_svc and not public.is_hq() then
      raise exception 'FEE_UNPAID';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if not v_svc then
      new.data := (new.data - 'plan_fee' - 'plan_fee_rate' - 'plan_fee_paid' - 'plan_fee_paid_at' - 'plan_fee_session')
        || jsonb_strip_nulls(jsonb_build_object('plan_fee', old.data->'plan_fee', 'plan_fee_rate', old.data->'plan_fee_rate',
             'plan_fee_paid', old.data->'plan_fee_paid', 'plan_fee_paid_at', old.data->'plan_fee_paid_at', 'plan_fee_session', old.data->'plan_fee_session'));
    end if;
    return new;
  end if;
  -- INSERT
  new.data := new.data - 'plan_fee' - 'plan_fee_rate' - 'plan_fee_paid' - 'plan_fee_paid_at' - 'plan_fee_session';
  v_online := coalesce(new.event, '') = 'online';
  if not v_online and new.outlet <> 'hq' and public.business_tier(new.outlet) = 'free' then
    select coalesce((c.data->'planRules'->>'freeFee')::numeric, 0.40) into v_rate from public.app_config c where c.id = 'main';
    select coalesce(sum(greatest(coalesce((it->>'qty')::int, 0), 0)), 0) into v_pcs from jsonb_array_elements(coalesce(new.data->'items', '[]'::jsonb)) it;
    if coalesce(v_rate, 0) > 0 and v_pcs > 0 then
      new.data := new.data || jsonb_build_object('plan_fee', round(v_pcs * v_rate, 2), 'plan_fee_rate', v_rate, 'plan_fee_paid', false);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_plan_fee on public.orders;
create trigger orders_plan_fee before insert or update or delete on public.orders
  for each row execute function public.orders_plan_fee();

-- 4. What a business owes in keepsake fees (staff of that business or HQ).
create or replace function public.plan_fees(p_outlet text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_month timestamptz := date_trunc('month', now() at time zone 'Asia/Singapore') at time zone 'Asia/Singapore';
begin
  if not exists (select 1 from public.staff s where s.user_id = auth.uid() and (s.role = 'hq' or s.outlet_id = p_outlet)) then return null; end if;
  return (select jsonb_build_object(
      'due', coalesce(sum((o.data->>'plan_fee')::numeric), 0),
      'pieces', coalesce(sum((select coalesce(sum((it->>'qty')::int), 0) from jsonb_array_elements(o.data->'items') it)), 0),
      'overdue', coalesce(sum(case when o.created_at < v_month then (o.data->>'plan_fee')::numeric else 0 end), 0),
      'since', min(o.created_at))
    from public.orders o
    where o.outlet = p_outlet and o.data ? 'plan_fee' and not coalesce((o.data->>'plan_fee_paid')::boolean, false));
end $$;
revoke all on function public.plan_fees(text) from public;
grant execute on function public.plan_fees(text) to authenticated;

-- Marks fees paid up to a time (the Stripe webhook calls this with the service role key; nobody else can).
create or replace function public.mark_fees_paid(p_outlet text, p_upto timestamptz, p_session text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.orders o set data = o.data || jsonb_build_object('plan_fee_paid', true, 'plan_fee_paid_at', extract(epoch from now()) * 1000, 'plan_fee_session', p_session)
  where o.outlet = p_outlet and o.data ? 'plan_fee' and not coalesce((o.data->>'plan_fee_paid')::boolean, false) and o.created_at <= p_upto;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.mark_fees_paid(text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.mark_fees_paid(text, timestamptz, text) to service_role;
