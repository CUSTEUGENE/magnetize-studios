-- HQ-only settings: coupon codes, product costs and marketing opt-outs.
--
-- Why: app_private can be read and edited by every staff login, including the owners and staff of other
-- vendor businesses on Snavvo. Coupons (which change what customers pay) and costs must be HQ-only.
-- This adds hq_private (HQ admins only), moves any coupons out of app_private, and makes the
-- discount calculator read coupons from hq_private. Nothing else in app_private changes.

create table if not exists public.hq_private (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.hq_private enable row level security;
drop policy if exists "hq_private: hq reads" on public.hq_private;
create policy "hq_private: hq reads" on public.hq_private for select to authenticated using (public.is_hq());
drop policy if exists "hq_private: hq creates" on public.hq_private;
create policy "hq_private: hq creates" on public.hq_private for insert to authenticated with check (public.is_hq());
drop policy if exists "hq_private: hq edits" on public.hq_private;
create policy "hq_private: hq edits" on public.hq_private for update to authenticated using (public.is_hq()) with check (public.is_hq());
revoke all on public.hq_private from anon;
grant select, insert, update on public.hq_private to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.hq_private; exception when duplicate_object then null; when undefined_object then null; end;
end $$;

-- Move coupons (keep any already in hq_private), then remove them from app_private.
insert into public.hq_private (id, data) values ('main', '{}'::jsonb) on conflict (id) do nothing;
update public.hq_private h set data = h.data || jsonb_build_object('coupons',
    coalesce(h.data->'coupons', '[]'::jsonb) || coalesce((select p.data->'coupons' from public.app_private p where p.id = 'main'), '[]'::jsonb)),
  updated_at = now()
where h.id = 'main' and exists (select 1 from public.app_private p where p.id = 'main' and jsonb_array_length(coalesce(p.data->'coupons', '[]'::jsonb)) > 0);
update public.app_private set data = data - 'coupons' where id = 'main' and data ? 'coupons';

-- The calculator now reads coupons from hq_private (otherwise unchanged from 20261216000000).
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
    select x into v_cp from public.hq_private p, jsonb_array_elements(coalesce(p.data->'coupons', '[]'::jsonb)) x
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
