-- Snavvo customers: accounts, roles, plan tiers and online-shop orders.
--
--   profiles.role   'customer' | 'operator'  (operator = has a row in public.staff; kept in sync)
--   profiles.tier   'free' | 'basic' | 'pro' (pro = everything unlocked). Gate features with has_tier().
--
-- Customers sign up with email + password (Supabase sends a verification email).
-- Only HQ operators (or the server) can change a role or tier.

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'operator')),
  tier text not null default 'free' check (tier in ('free', 'basic', 'pro')),
  tier_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Customers may edit their name and phone only.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_hq() then
    new.id := old.id; new.email := old.email; new.role := old.role;
    new.tier := old.tier; new.tier_expires_at := old.tier_expires_at; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles for each row execute function public.protect_profile();

-- Every new login gets a profile (free customer, or operator if already on the team).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
          case when exists (select 1 from public.staff s where s.user_id = new.id) then 'operator' else 'customer' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Keep profiles.role in step with the team list.
create or replace function public.sync_operator_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.profiles set role = 'customer' where id = old.user_id;
    return old;
  end if;
  insert into public.profiles (id, email, role)
  select new.user_id, u.email, 'operator' from auth.users u where u.id = new.user_id
  on conflict (id) do update set role = 'operator';
  return new;
end $$;
drop trigger if exists staff_sync_role on public.staff;
create trigger staff_sync_role after insert or update or delete on public.staff for each row execute function public.sync_operator_role();

-- Backfill logins that already exist.
insert into public.profiles (id, email, role)
select u.id, u.email, case when s.user_id is not null then 'operator' else 'customer' end
from auth.users u left join public.staff s on s.user_id = u.id
on conflict (id) do update set role = excluded.role;

alter table public.profiles enable row level security;
drop policy if exists "profiles: read own or staff" on public.profiles;
create policy "profiles: read own or staff" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
drop policy if exists "profiles: edit own or hq" on public.profiles;
create policy "profiles: edit own or hq" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_hq()) with check (id = auth.uid() or public.is_hq());

grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- Feature gating: has_tier('basic') is true for basic and pro; has_tier('pro') only for pro.
create or replace function public.tier_rank(p text) returns int
language sql immutable as $$ select case p when 'pro' then 3 when 'basic' then 2 else 1 end $$;
create or replace function public.has_tier(p_min text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select public.tier_rank(tier) >= public.tier_rank(p_min)
           and (tier_expires_at is null or tier_expires_at > now())
    from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.tier_rank(text) to anon, authenticated;
grant execute on function public.has_tier(text) to authenticated;

-- ---------------------------------------------------------------- customer orders
alter table public.orders add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists orders_user_idx on public.orders (user_id);

drop policy if exists "orders: customer reads own" on public.orders;
create policy "orders: customer reads own" on public.orders for select to authenticated using (user_id = auth.uid());

-- Customers can view the photos of their own orders (orders/<outlet>/<order id>/<n>.jpg).
drop policy if exists "photos: customer reads own" on storage.objects;
create policy "photos: customer reads own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and exists (
    select 1 from public.orders o where o.id = (storage.foldername(name))[3] and o.user_id = auth.uid()));

-- place_order: now records the signed-in customer, and handles online-shop orders
-- (event type 'online': sign-in required, paid by PayNow after the order is placed).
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
    (p_order - 'refPrefix' - 'claim') || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay in ('prepaid', 'comp'), 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;

-- Plan interest from the Pricing page (paid plans are not on sale yet).
-- Stored with event enquiries; data.kind = 'plan'.
