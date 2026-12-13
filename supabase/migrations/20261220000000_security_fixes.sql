-- Security fixes from the 13 Dec 2026 audit. Each part says what it closes.

-- ---------- 1. Templates: a business can't save script in place of artwork (stored XSS into HQ's admin).
create or replace function public.guard_vendor_config() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mine text[];
  v_events jsonb; v_outlets jsonb; v_custom jsonb;
begin
  if new.id <> 'main' then return new; end if;
  -- System updates (no signed-in user, e.g. migrations and server jobs) and HQ admins: unchanged.
  if auth.uid() is null or public.is_hq() then return new; end if;
  select coalesce(array_agg(outlet_id) filter (where outlet_id is not null), '{}') into v_mine from public.staff where user_id = auth.uid();

  -- A business's own custom templates: the id must be a plain id and the artwork an uploaded image (a data: URL of a
  -- PNG, JPEG or WebP), never other text. Anything else could run as script when HQ opens that business's Templates.
  if exists (select 1 from jsonb_array_elements(coalesce(new.data->'machines'->'custom', '[]'::jsonb)) m
             where coalesce(m->>'outlet', '') = any (v_mine)
               and (coalesce(m->>'id', '') !~ '^[A-Za-z0-9_-]{1,40}$'
                    or (coalesce(m->>'art', '') <> '' and m->>'art' !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')))
  then raise exception 'BAD_TEMPLATE'; end if;

  -- Events: other outlets' events stay exactly as they were; this outlet's events come from the update.
  select coalesce(jsonb_agg(e order by ord), '[]'::jsonb) into v_events from (
    select e, ord from jsonb_array_elements(coalesce(old.data->'events', '[]'::jsonb)) with ordinality t(e, ord)
      where not (coalesce(e->>'outlet', '') = any (v_mine))
    union all
    select e, 100000 + ord from jsonb_array_elements(coalesce(new.data->'events', '[]'::jsonb)) with ordinality t(e, ord)
      where coalesce(e->>'outlet', '') = any (v_mine)
        -- an event id that belongs to another outlet can't be taken over
        and not exists (select 1 from jsonb_array_elements(coalesce(old.data->'events', '[]'::jsonb)) o
                        where o->>'id' = e->>'id' and not (coalesce(o->>'outlet', '') = any (v_mine)))
  ) x;

  -- Outlets: same list as before; only this outlet's entry may change (keeping its id).
  select coalesce(jsonb_agg(case when o->>'id' = any (v_mine)
           then coalesce((select n || jsonb_build_object('id', o->>'id') from jsonb_array_elements(coalesce(new.data->'outlets', '[]'::jsonb)) n
                          where n->>'id' = o->>'id' limit 1), o)
           else o end order by ord), '[]'::jsonb) into v_outlets
  from jsonb_array_elements(coalesce(old.data->'outlets', '[]'::jsonb)) with ordinality t(o, ord);

  -- Custom machine templates: other outlets' stay; this outlet's come from the update.
  select coalesce(jsonb_agg(m), '[]'::jsonb) into v_custom from (
    select m from jsonb_array_elements(coalesce(old.data->'machines'->'custom', '[]'::jsonb)) m where not (coalesce(m->>'outlet', '') = any (v_mine))
    union all
    select m from jsonb_array_elements(coalesce(new.data->'machines'->'custom', '[]'::jsonb)) m where coalesce(m->>'outlet', '') = any (v_mine)
  ) y;

  new.data := old.data || jsonb_build_object('events', v_events, 'outlets', v_outlets,
                'machines', coalesce(old.data->'machines', '{}'::jsonb) || jsonb_build_object('custom', v_custom));
  return new;
end $$;

-- ---------- 2. Customer profiles (name, email, phone, delivery address): only the customer and HQ.
-- Before: every staff login, including other businesses on Snavvo, could read every Shop customer.
drop policy if exists "profiles: read own or staff" on public.profiles;
drop policy if exists "profiles: read own or hq" on public.profiles;
create policy "profiles: read own or hq" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_hq());

-- ---------- 3. Shop orders (event 'online') are made only by checkout (place_order) or HQ.
-- Before: a business's staff could add or edit Shop orders in their own outlet and mark them paid, which counted
-- towards Snavvo Rewards (loyalty steps and referral credits paid for by HQ).
drop policy if exists "orders: staff of outlet inserts" on public.orders;
create policy "orders: staff of outlet inserts" on public.orders for insert to authenticated
  with check (public.can_outlet(outlet) and (event is distinct from 'online' or public.is_hq()));
drop policy if exists "orders: staff of outlet updates" on public.orders;
create policy "orders: staff of outlet updates" on public.orders for update to authenticated
  using (public.can_outlet(outlet) and (event is distinct from 'online' or public.is_hq()))
  with check (public.can_outlet(outlet) and (event is distinct from 'online' or public.is_hq()));

-- ---------- 4. Every item needs a whole quantity from 1 to 999, however the order is made.
-- Before: 0 and negative quantities were stored, so +60 and -60 in one order hid 60 complimentary magnets at a
-- Live Station, and lowered the keepsake fees a Free-plan business owes.
create or replace function public.orders_check_items() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then return new; end if;   -- server jobs (e.g. nightly photo clean-up)
  if tg_op = 'UPDATE' and new.data->'items' is not distinct from old.data->'items' then return new; end if;
  if jsonb_typeof(coalesce(new.data->'items', '[]'::jsonb)) <> 'array' or exists (
    select 1 from jsonb_array_elements(coalesce(new.data->'items', '[]'::jsonb)) it
    where jsonb_typeof(it) <> 'object' or coalesce(it->>'qty', '') !~ '^[1-9][0-9]{0,2}$'
  ) then raise exception 'BAD_ITEMS'; end if;
  return new;
end $$;
drop trigger if exists orders_a_check_items on public.orders;
create trigger orders_a_check_items before insert or update on public.orders
  for each row execute function public.orders_check_items();

-- Free-plan keepsake fee: if a business adds pieces to an order after saving it, the fee goes up to match (it never
-- goes down, and a fee already paid is left alone). Before: the fee was fixed at the first save.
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
      if new.data->'items' is distinct from old.data->'items'
         and coalesce(new.event, '') <> 'online' and new.outlet <> 'hq'
         and not coalesce((old.data->>'plan_fee_paid')::boolean, false)
         and (old.data ? 'plan_fee' or public.business_tier(new.outlet) = 'free') then
        v_rate := coalesce((old.data->>'plan_fee_rate')::numeric,
                           (select coalesce((c.data->'planRules'->>'freeFee')::numeric, 0.40) from public.app_config c where c.id = 'main'));
        select coalesce(sum(greatest(coalesce((it->>'qty')::int, 0), 0)), 0) into v_pcs from jsonb_array_elements(coalesce(new.data->'items', '[]'::jsonb)) it;
        if coalesce(v_rate, 0) > 0 and round(v_pcs * v_rate, 2) > coalesce((old.data->>'plan_fee')::numeric, 0) then
          new.data := new.data || jsonb_build_object('plan_fee', round(v_pcs * v_rate, 2), 'plan_fee_rate', v_rate, 'plan_fee_paid', false);
        end if;
      end if;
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

-- ---------- 5. Guest photo uploads: only into a new order's folder, with the app's own file names, at most 99 photos.
-- Before: anyone could upload any number of files anywhere under orders/. Uploads that never become an order are
-- removed by the nightly clean-up (orphan_order_photos below).
-- (Guests can't read orders, so the "order already exists" check runs as the database owner.)
create or replace function public.order_exists(p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders where id = p_id)
$$;
revoke all on function public.order_exists(text) from public;
grant execute on function public.order_exists(text) to anon, authenticated, service_role;
drop policy if exists "photos: anyone uploads order photos" on storage.objects;
create policy "photos: anyone uploads order photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos'
    and name ~ '^orders/[A-Za-z0-9_-]{1,64}/[a-z0-9]{4,32}/[1-9][0-9]?\.jpg$'
    and not public.order_exists((storage.foldername(name))[3]));

-- Photos uploaded more than a day ago whose order was never placed. Only the server (service role) can call this.
create or replace function public.orphan_order_photos(p_limit int default 500) returns setof text
language sql stable security definer set search_path = public, storage as $$
  select so.name from storage.objects so
  where so.bucket_id = 'photos' and so.name like 'orders/%' and so.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.orders o where o.id = (storage.foldername(so.name))[3])
  order by so.created_at limit greatest(1, least(coalesce(p_limit, 500), 1000))
$$;
revoke all on function public.orphan_order_photos(int) from public, anon, authenticated;
grant execute on function public.orphan_order_photos(int) to service_role;
