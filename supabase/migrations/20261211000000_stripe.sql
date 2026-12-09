-- Stripe checkout for the online Shop, and paid plans for event businesses.
-- * Shop orders are always delivered; a delivery fee applies below the free-delivery threshold.
-- * Prices include GST (9% by default); the GST part is stored on each order for the receipt.
-- * Event businesses buy Pro monthly (Stripe subscription) or as a 24/48-hour pass. When a pass
--   ends, the business is on Free again. Stripe ids are never readable from the browser.

-- 1. Business plans: expiry, source and Stripe ids.
alter table public.business_plans add column if not exists expires_at timestamptz;
alter table public.business_plans add column if not exists source text;          -- 'hq' | 'pass' | 'subscription'
alter table public.business_plans add column if not exists plan_kind text;       -- 'pass24' | 'pass48' | 'monthly'
alter table public.business_plans add column if not exists stripe_customer text;
alter table public.business_plans add column if not exists stripe_subscription text;

revoke select on public.business_plans from anon, authenticated;
grant select (outlet_id, tier, updated_at, expires_at, source, plan_kind) on public.business_plans to anon, authenticated;

create or replace function public.business_tier(p_outlet text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select tier from public.business_plans
                   where outlet_id = p_outlet and (expires_at is null or expires_at > now())), 'free')
$$;

-- Stripe events already handled (Stripe can send the same event more than once).
create table if not exists public.stripe_events (
  id         text primary key,
  type       text,
  created_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;
grant all on public.stripe_events to service_role;

-- 2. Customers can keep a delivery address on their profile.
alter table public.profiles add column if not exists delivery jsonb;

-- 3. Shop defaults: delivery fee, free-delivery threshold, GST, and plan prices (all editable in Settings).
update public.app_config
set data = jsonb_set(data, '{shopRules}', jsonb_build_object(
  'cap', true, 'deliveryFee', 4, 'freeOver', 30, 'gstRate', 9, 'gstNo', '', 'seller', 'Custominations Pte. Ltd.'
) || coalesce(data->'shopRules', '{}'::jsonb))
where id = 'main';
update public.app_config
set data = data || jsonb_build_object('planRules', jsonb_build_object(
  'monthlyOn', true, 'passesOn', true, 'monthly', 99, 'pass24', 29, 'pass48', 49))
where id = 'main' and not (data ? 'planRules');

-- Plan prices, Shop checkout rules and Shop bundles can only be changed by HQ admins
-- (other staff can still edit their events and templates). SQL run without a signed-in user,
-- such as migrations, is not affected.
create or replace function public.guard_machine_templates()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_bad text;
begin
  if auth.uid() is not null and not public.is_hq() and (
       new.data->'planRules' is distinct from old.data->'planRules'
    or new.data->'shopRules' is distinct from old.data->'shopRules'
    or new.data->'bundles'   is distinct from old.data->'bundles') then
    raise exception 'HQ_ONLY';
  end if;
  select m->>'outlet' into v_bad
  from jsonb_array_elements(coalesce(new.data->'machines'->'custom', '[]'::jsonb)) m
  where not exists (
          select 1 from jsonb_array_elements(coalesce(old.data->'machines'->'custom', '[]'::jsonb)) o
          where o = m)
    and public.business_tier(m->>'outlet') <> 'pro'
  limit 1;
  if found then raise exception 'PRO_REQUIRED:%', v_bad; end if;
  if octet_length(coalesce(new.data->'machines', '{}'::jsonb)::text) > 3000000 then
    raise exception 'TEMPLATES_TOO_LARGE';
  end if;
  return new;
end $$;

-- 4. place_order: delivery fee, GST and a required delivery address for Shop orders.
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
    (p_order - 'refPrefix' - 'claim') || v_extra || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;
