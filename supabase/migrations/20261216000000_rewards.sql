-- Snavvo Rewards: loyalty ladder, "Give S$3, Get S$3" referrals and coupon codes.
--
-- Settings live in app_config.shopRules.rewards (public, so the Rewards page can show them):
--   minSpend 24 (every reward needs a subtotal of at least this, before delivery),
--   ladder: 3rd paid order S$5 off · 5th a free add-on (one keychain/bottle-opener upgrade) · 9th S$10 off + free delivery,
--   refGive 3 (friend's first order), refGet 3 (credit to the referrer once that order is paid AND dispatched),
--   refCap 10 referral credits a year, creditMonths 6 (credits expire).
-- Coupons live in app_private.coupons (staff only): code, kind pct|amt, value, minSpend, starts, expires (dates, Singapore time,
-- both inclusive), limit (total uses, 0 = no limit), perCustomer, prods, active.
-- Rules: one code per order (a coupon OR a friend's referral code). A coupon replaces loyalty rewards and credits
-- for that order (no stacking). A ladder reward not used on its order (e.g. under S$24) waits for the next order that qualifies.
-- Rewards need a real account; guest (anonymous) checkouts can use a friend's code or a coupon only.
-- Every discount is worked out in the database at order time; the browser only shows a preview.

alter table public.profiles add column if not exists ref_code text;
create unique index if not exists profiles_ref_code_key on public.profiles (upper(ref_code)) where ref_code is not null;

-- A referral code is permanent: set once by the system (my_rewards), then never changed or cleared by anyone,
-- customers and HQ included. Same guard as before for the other fields.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ref_code is distinct from old.ref_code
     and not (old.ref_code is null and coalesce(current_setting('snavvo.ref_code_set', true), '') = '1') then
    new.ref_code := old.ref_code;
  end if;
  if auth.uid() is not null and not public.is_hq() then
    new.id := old.id; new.email := old.email; new.role := old.role;
    new.tier := old.tier; new.tier_expires_at := old.tier_expires_at; new.created_at := old.created_at;
  end if;
  return new;
end $$;
create or replace function public.profile_no_ref_on_insert() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('snavvo.ref_code_set', true), '') <> '1' then new.ref_code := null; end if;
  return new;
end $$;
drop trigger if exists profiles_ref_insert on public.profiles;
create trigger profiles_ref_insert before insert on public.profiles for each row execute function public.profile_no_ref_on_insert();

create table if not exists public.reward_credits (
  id           bigserial primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  amount       numeric(10,2) not null check (amount > 0),
  kind         text not null default 'referral',
  source_order text unique,                 -- the friend's order that earned it (one credit per order)
  note         text,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_order   text,
  used_at      timestamptz
);
create index if not exists reward_credits_user on public.reward_credits (user_id);
alter table public.reward_credits enable row level security;
drop policy if exists "reward_credits: own" on public.reward_credits;
create policy "reward_credits: own" on public.reward_credits for select to authenticated using (user_id = auth.uid() or public.is_hq());
revoke insert, update, delete on public.reward_credits from anon, authenticated;
grant select on public.reward_credits to authenticated;

-- Supabase marks guest sessions with is_anonymous in the token.
create or replace function public.is_anon_user() returns boolean
language sql stable as $$ select coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'is_anonymous')::boolean, false) $$;

create or replace function public.rw_rules() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', true, 'minSpend', 24,
           'ladder', '[{"n":3,"kind":"off","amount":5},{"n":5,"kind":"addon"},{"n":9,"kind":"off","amount":10,"freeShip":true}]'::jsonb,
           'refGive', 3, 'refGet', 3, 'refCap', 10, 'creditMonths', 6)
         || coalesce((select c.data->'shopRules'->'rewards' from public.app_config c where c.id = 'main'), '{}'::jsonb)
$$;

-- Orders that count: paid Shop orders. An unpaid order "holds" a reward or code for 2 hours (time to pay).
create or replace function public.rw_counts(o public.orders) returns boolean
language sql stable as $$ select coalesce((o.data->>'paid')::boolean, false) or o.created_at > now() - interval '2 hours' $$;

-- The discount calculator, shared by place_order (authoritative) and preview_rewards (what the checkout shows).
create or replace function public.reward_quote(p_uid uuid, p_anon boolean, p_sub numeric, p_items jsonb, p_code text, p_contact jsonb, p_exclude text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  R jsonb := public.rw_rules();
  v_min numeric := coalesce((R->>'minSpend')::numeric, 24);
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_member boolean := p_uid is not null and not coalesce(p_anon, false);
  v_cp jsonb; v_ref uuid; v_rp record; v_used int; v_amt numeric := 0; v_room numeric;
  v_pos int := 0; v_step jsonb; v_reward jsonb; v_next jsonb; v_addon numeric; v_has_addon boolean;
  v_cr numeric := 0; v_ids jsonb := '[]'::jsonb; cr record;
  v_out jsonb := jsonb_build_object('discount', 0, 'freeShip', false, 'minSpend', v_min);
  v_email text := coalesce(p_contact->>'email', ''); v_phone text := coalesce(p_contact->>'phone', '');
  v_postal text := coalesce(p_contact->>'postal', ''); v_unit text := coalesce(p_contact->>'unit', '');
begin
  if not coalesce((R->>'on')::boolean, true) then
    if v_code <> '' then return v_out || jsonb_build_object('error', 'CODE_INVALID'); end if;
    return v_out;
  end if;
  p_sub := coalesce(p_sub, 0);
  v_room := greatest(0, p_sub - 1);   -- a discount always leaves at least S$1 to pay
  if length(v_phone) = 10 and v_phone like '65%' then v_phone := substr(v_phone, 3); end if;

  -- 1. A code: coupon first, then a friend's referral code.
  if v_code <> '' then
    select x into v_cp from public.app_private p, jsonb_array_elements(coalesce(p.data->'coupons', '[]'::jsonb)) x
    where p.id = 'main' and upper(x->>'code') = v_code and coalesce((x->>'active')::boolean, true) limit 1;
    if v_cp is not null then
      if coalesce(v_cp->>'starts', '') <> '' and (v_cp->>'starts')::date > (now() at time zone 'Asia/Singapore')::date then
        return v_out || jsonb_build_object('error', 'COUPON_NOT_YET:' || (v_cp->>'starts')); end if;
      if coalesce(v_cp->>'expires', '') <> '' and (v_cp->>'expires')::date < (now() at time zone 'Asia/Singapore')::date then
        return v_out || jsonb_build_object('error', 'COUPON_EXPIRED'); end if;
      if coalesce((v_cp->>'limit')::int, 0) > 0 then
        select count(*) into v_used from public.orders o
        where o.event = 'online' and upper(o.data->'rewards'->'coupon'->>'code') = v_code and public.rw_counts(o) and o.id <> coalesce(p_exclude, '');
        if v_used >= (v_cp->>'limit')::int then return v_out || jsonb_build_object('error', 'COUPON_USED_UP'); end if;
      end if;
      if coalesce((v_cp->>'perCustomer')::boolean, true) and p_uid is not null and exists (
        select 1 from public.orders o where o.event = 'online' and upper(o.data->'rewards'->'coupon'->>'code') = v_code
          and public.rw_counts(o) and o.id <> coalesce(p_exclude, '')
          and (o.user_id = p_uid or (v_email <> '' and lower(o.data->>'email') = v_email))) then
        return v_out || jsonb_build_object('error', 'COUPON_ONCE'); end if;
      if p_sub < coalesce((v_cp->>'minSpend')::numeric, v_min) then
        return v_out || jsonb_build_object('error', 'COUPON_MIN:' || coalesce((v_cp->>'minSpend')::numeric, v_min)); end if;
      if jsonb_array_length(coalesce(v_cp->'prods', '[]'::jsonb)) > 0 and not exists (
        select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) it where v_cp->'prods' ? (it->>'prod')) then
        return v_out || jsonb_build_object('error', 'COUPON_PRODUCT'); end if;
      v_amt := case when v_cp->>'kind' = 'pct' then round(p_sub * least(greatest(coalesce((v_cp->>'value')::numeric, 0), 0), 90) / 100, 2)
                    else round(greatest(coalesce((v_cp->>'value')::numeric, 0), 0), 2) end;
      v_amt := least(v_amt, v_room);
      -- A coupon does not stack with loyalty rewards or credits.
      return v_out || jsonb_build_object('discount', v_amt, 'coupon', jsonb_build_object('code', v_cp->>'code', 'amount', v_amt,
        'label', case when v_cp->>'kind' = 'pct' then (v_cp->>'value') || '% off' else 'S$' || (v_cp->>'value') || ' off' end));
    end if;

    select id, email, phone into v_rp from public.profiles where upper(ref_code) = v_code limit 1;
    if v_rp.id is null then return v_out || jsonb_build_object('error', 'CODE_INVALID'); end if;
    v_ref := v_rp.id;
    -- Not your own code: same account, or the referrer's email, mobile or address.
    if v_ref = p_uid
       or (v_email <> '' and lower(coalesce(v_rp.email, '')) = v_email)
       or (v_phone <> '' and right(regexp_replace(coalesce(v_rp.phone, ''), '\D', '', 'g'), 8) = v_phone)
       or exists (select 1 from public.orders o where o.user_id = v_ref and o.event = 'online' and (
            (v_email <> '' and lower(o.data->>'email') = v_email)
         or (v_phone <> '' and right(regexp_replace(coalesce(o.data->'fulfil'->>'phone', ''), '\D', '', 'g'), 8) = v_phone)
         or (v_postal <> '' and o.data->'fulfil'->>'postal' = v_postal
             and lower(regexp_replace(coalesce(o.data->'fulfil'->>'unit', ''), '\s', '', 'g')) = v_unit))) then
      return v_out || jsonb_build_object('error', 'REF_SELF'); end if;
    -- First orders only: no earlier paid Shop order from this account, email, mobile or address.
    if exists (select 1 from public.orders o where o.event = 'online' and coalesce((o.data->>'paid')::boolean, false) and o.id <> coalesce(p_exclude, '') and (
            (p_uid is not null and o.user_id = p_uid)
         or (v_email <> '' and lower(o.data->>'email') = v_email)
         or (v_phone <> '' and right(regexp_replace(coalesce(o.data->'fulfil'->>'phone', ''), '\D', '', 'g'), 8) = v_phone)
         or (v_postal <> '' and o.data->'fulfil'->>'postal' = v_postal
             and lower(regexp_replace(coalesce(o.data->'fulfil'->>'unit', ''), '\s', '', 'g')) = v_unit))) then
      return v_out || jsonb_build_object('error', 'REF_NOT_NEW'); end if;
    if p_sub < v_min then return v_out || jsonb_build_object('error', 'REF_MIN:' || v_min); end if;
    v_amt := least(round(coalesce((R->>'refGive')::numeric, 3), 2), v_room);
    v_out := v_out || jsonb_build_object('discount', v_amt, 'referral', jsonb_build_object('code', v_code, 'by', v_ref, 'amount', v_amt));
    v_room := v_room - v_amt;
  end if;

  if not v_member then return v_out; end if;

  -- 2. Loyalty ladder: this order's place among the member's paid Shop orders.
  select count(*) into v_pos from public.orders o
  where o.user_id = p_uid and o.event = 'online' and coalesce((o.data->>'paid')::boolean, false) and o.id <> coalesce(p_exclude, '');
  v_pos := v_pos + 1;
  select exists (select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) it where it->>'prod' in ('key', 'bot')) into v_has_addon;
  v_addon := coalesce((select (cfg.data->'shopRules'->>'addonPiece')::numeric from public.app_config cfg where cfg.id = 'main'), 2.5);
  for v_step in select s from jsonb_array_elements(coalesce(R->'ladder', '[]'::jsonb)) s order by (s->>'n')::int loop
    continue when exists (select 1 from public.orders o where o.user_id = p_uid and o.event = 'online'
                           and o.data->'rewards'->'reward'->>'key' = 'L' || (v_step->>'n') and public.rw_counts(o) and o.id <> coalesce(p_exclude, ''));
    if (v_step->>'n')::int > v_pos then
      if v_next is null then v_next := v_step || jsonb_build_object('ordersToGo', (v_step->>'n')::int - v_pos); end if;
      continue;
    end if;
    -- Reached and unused: use it if this order qualifies, otherwise it waits.
    continue when v_reward is not null or p_sub < v_min or (v_step->>'kind' = 'addon' and not v_has_addon);
    v_amt := case when v_step->>'kind' = 'addon' then v_addon else coalesce((v_step->>'amount')::numeric, 0) end;
    v_amt := least(round(v_amt, 2), v_room);
    v_reward := jsonb_build_object('key', 'L' || (v_step->>'n'), 'n', (v_step->>'n')::int, 'kind', v_step->>'kind', 'amount', v_amt,
                                   'freeShip', coalesce((v_step->>'freeShip')::boolean, false));
    v_room := v_room - v_amt;
  end loop;
  if v_reward is not null then
    v_out := v_out || jsonb_build_object('reward', v_reward, 'discount', (v_out->>'discount')::numeric + (v_reward->>'amount')::numeric,
                                         'freeShip', (v_reward->>'freeShip')::boolean);
  end if;

  -- 3. Referral credits (oldest first, whole credits only, orders from the minimum spend).
  if p_sub >= v_min then
    for cr in select rc.id, rc.amount from public.reward_credits rc
             where rc.user_id = p_uid and rc.expires_at > now()
               and (rc.used_order is null or rc.used_order = coalesce(p_exclude, '')
                    or exists (select 1 from public.orders o where o.id = rc.used_order and not public.rw_counts(o))
                    or not exists (select 1 from public.orders o where o.id = rc.used_order))
             order by rc.expires_at, rc.id loop
      exit when cr.amount > v_room;
      v_cr := v_cr + cr.amount; v_room := v_room - cr.amount; v_ids := v_ids || to_jsonb(cr.id);
    end loop;
    if v_cr > 0 then
      v_out := v_out || jsonb_build_object('credits', jsonb_build_object('amount', v_cr, 'ids', v_ids),
                                           'discount', (v_out->>'discount')::numeric + v_cr);
    end if;
  end if;
  return v_out || jsonb_build_object('position', v_pos, 'next', v_next);
end $$;
revoke all on function public.reward_quote(uuid, boolean, numeric, jsonb, text, jsonb, text) from public, anon, authenticated;

-- What the checkout shows before the order is placed. Same calculator; the order itself is re-checked in place_order.
create or replace function public.preview_rewards(p_sub numeric, p_items jsonb, p_code text, p_contact jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.reward_quote(auth.uid(), public.is_anon_user(), p_sub, p_items, p_code,
    jsonb_build_object('email', lower(trim(coalesce(p_contact->>'email', ''))),
                       'phone', right(regexp_replace(coalesce(p_contact->>'phone', ''), '\D', '', 'g'), 8),
                       'postal', coalesce(p_contact->>'postal', ''),
                       'unit', lower(regexp_replace(coalesce(p_contact->>'unit', ''), '\s', '', 'g'))), null) #- '{credits,ids}' #- '{referral,by}'
$$;
grant execute on function public.preview_rewards(numeric, jsonb, text, jsonb) to anon, authenticated;

-- A member's Rewards card: their referral code (made on first visit), progress, credits and referrals.
create or replace function public.my_rewards() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_code text; R jsonb := public.rw_rules(); v_paid int; v_used jsonb; v_try int := 0;
begin
  if v_uid is null or public.is_anon_user() then return jsonb_build_object('member', false, 'rules', R); end if;
  select ref_code into v_code from public.profiles where id = v_uid;
  if not found then
    insert into public.profiles (id, email) select v_uid, (select email from auth.users where id = v_uid) on conflict (id) do nothing;
  end if;
  while v_code is null and v_try < 8 loop
    v_try := v_try + 1;
    v_code := 'SNV' || (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 5));
    begin
      perform set_config('snavvo.ref_code_set', '1', true);
      update public.profiles set ref_code = v_code where id = v_uid and ref_code is null;
      perform set_config('snavvo.ref_code_set', '', true);
    exception when unique_violation then v_code := null; perform set_config('snavvo.ref_code_set', '', true);
    end;
    select ref_code into v_code from public.profiles where id = v_uid;
  end loop;
  select count(*) into v_paid from public.orders o where o.user_id = v_uid and o.event = 'online' and coalesce((o.data->>'paid')::boolean, false);
  select coalesce(jsonb_agg(distinct o.data->'rewards'->'reward'->>'key') filter (where o.data->'rewards'->'reward' is not null), '[]'::jsonb) into v_used
  from public.orders o where o.user_id = v_uid and o.event = 'online' and public.rw_counts(o);
  return jsonb_build_object('member', true, 'rules', R, 'code', v_code, 'paidOrders', v_paid, 'usedRewards', v_used,
    'credit', (select coalesce(sum(amount), 0) from public.reward_credits rc where rc.user_id = v_uid and rc.expires_at > now()
               and (rc.used_order is null or exists (select 1 from public.orders o where o.id = rc.used_order and not public.rw_counts(o)))),
    'creditExpires', (select min(expires_at) from public.reward_credits rc where rc.user_id = v_uid and rc.expires_at > now() and rc.used_order is null),
    'referralsThisYear', (select count(*) from public.reward_credits rc where rc.user_id = v_uid and rc.kind = 'referral' and rc.created_at > now() - interval '365 days'),
    'referralsPending', (select count(*) from public.orders o where o.event = 'online' and o.data->'rewards'->'referral'->>'by' = v_uid::text
                         and coalesce((o.data->>'paid')::boolean, false) and o.status <> 'collected'));
end $$;
grant execute on function public.my_rewards() to authenticated;

-- The referrer's S$3 credit: once the friend's order is paid AND dispatched, up to refCap credits a year.
create or replace function public.orders_referral_credit() returns trigger
language plpgsql security definer set search_path = public as $$
declare R jsonb; v_by uuid; v_n int;
begin
  if new.data->'rewards'->'referral'->>'by' is null then return new; end if;
  if new.status <> 'collected' or not coalesce((new.data->>'paid')::boolean, false) then return new; end if;
  if exists (select 1 from public.reward_credits where source_order = new.id) then return new; end if;
  R := public.rw_rules();
  begin v_by := (new.data->'rewards'->'referral'->>'by')::uuid; exception when others then return new; end;
  if v_by = new.user_id then return new; end if;
  select count(*) into v_n from public.reward_credits where user_id = v_by and kind = 'referral' and created_at > now() - interval '365 days';
  if v_n >= coalesce((R->>'refCap')::int, 10) then return new; end if;
  insert into public.reward_credits (user_id, amount, kind, source_order, note, expires_at)
  values (v_by, coalesce((R->>'refGet')::numeric, 3), 'referral', new.id, 'Friend''s order ' || coalesce(new.ref, ''),
          now() + make_interval(months => coalesce((R->>'creditMonths')::int, 6)))
  on conflict (source_order) do nothing;
  return new;
end $$;
drop trigger if exists orders_referral_credit on public.orders;
create trigger orders_referral_credit after insert or update on public.orders
  for each row execute function public.orders_referral_credit();

-- Settings: add the Rewards defaults (keeps anything already set).
update public.app_config c set data = jsonb_set(c.data, '{shopRules}', coalesce(c.data->'shopRules', '{}'::jsonb) ||
  jsonb_build_object('rewards', jsonb_build_object('on', true, 'minSpend', 24,
     'ladder', '[{"n":3,"kind":"off","amount":5},{"n":5,"kind":"addon"},{"n":9,"kind":"off","amount":10,"freeShip":true}]'::jsonb,
     'refGive', 3, 'refGet', 3, 'refCap', 10, 'creditMonths', 6) || coalesce(c.data->'shopRules'->'rewards', '{}'::jsonb)))
where c.id = 'main';

-- Orders: place_order now applies rewards (everything else unchanged from 20261214000000).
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
