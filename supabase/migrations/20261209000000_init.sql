-- Magnetize Studios: initial schema
-- Run this once in Supabase (SQL Editor, or `supabase db push`).
--
-- Security model
--   * Guests (anonymous) can read the public shop config, upload photos and place orders
--     through place_order(). They can never list orders. A guest sees only the status of
--     orders carrying their own device token (guest_orders()).
--   * Staff log in with Supabase Auth (no public sign-up). A row in public.staff links a login to an outlet.
--     role 'hq' sees every outlet; other roles see only their own outlet's orders and photos.

-- ---------------------------------------------------------------- tables
create table if not exists public.app_config (      -- public shop config: outlets, events, prices
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_private (     -- staff-only config: kiosk PIN, claim codes, client contacts, royalties
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  outlet_id text,                                    -- null for HQ
  role text not null default 'staff' check (role in ('hq', 'owner', 'staff')),
  name text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  outlet text not null,
  event text,
  no integer not null,
  ref text not null,
  status text not null default 'new' check (status in ('new', 'printing', 'ready', 'collected')),
  guest_token uuid,
  data jsonb not null,                               -- full order (items, totals, name, mobile, printed pieces); photos live in Storage
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists orders_number_uniq on public.orders (outlet, coalesce(event, ''), no);
create index if not exists orders_event_idx on public.orders (event);
create index if not exists orders_token_idx on public.orders (guest_token);

create table if not exists public.sheets (           -- print sheet log
  id text primary key,
  outlet text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.enquiries (        -- B2B event enquiries from the website
  id bigint generated always as identity primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
drop trigger if exists app_config_touch on public.app_config;
create trigger app_config_touch before update on public.app_config for each row execute function public.touch_updated_at();
drop trigger if exists app_private_touch on public.app_private;
create trigger app_private_touch before update on public.app_private for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- helpers
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid())
$$;

create or replace function public.is_hq() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and role = 'hq')
$$;

create or replace function public.can_outlet(p_outlet text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff
    where user_id = auth.uid() and (role = 'hq' or outlet_id = p_outlet)
  )
$$;

-- ---------------------------------------------------------------- row level security
alter table public.app_config  enable row level security;
alter table public.app_private enable row level security;
alter table public.staff       enable row level security;
alter table public.orders      enable row level security;
alter table public.sheets      enable row level security;
alter table public.enquiries   enable row level security;

drop policy if exists "config: anyone reads" on public.app_config;
create policy "config: anyone reads" on public.app_config for select to anon, authenticated using (true);
drop policy if exists "config: hq creates" on public.app_config;
create policy "config: hq creates" on public.app_config for insert to authenticated with check (public.is_hq());
drop policy if exists "config: staff edits" on public.app_config;
create policy "config: staff edits" on public.app_config for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "private: staff reads" on public.app_private;
create policy "private: staff reads" on public.app_private for select to authenticated using (public.is_staff());
drop policy if exists "private: staff creates" on public.app_private;
create policy "private: staff creates" on public.app_private for insert to authenticated with check (public.is_staff());
drop policy if exists "private: staff edits" on public.app_private;
create policy "private: staff edits" on public.app_private for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "staff: see self or hq" on public.staff;
create policy "staff: see self or hq" on public.staff for select to authenticated using (user_id = auth.uid() or public.is_hq());

drop policy if exists "orders: staff of outlet reads" on public.orders;
create policy "orders: staff of outlet reads" on public.orders for select to authenticated using (public.can_outlet(outlet));
drop policy if exists "orders: staff of outlet inserts" on public.orders;
create policy "orders: staff of outlet inserts" on public.orders for insert to authenticated with check (public.can_outlet(outlet));
drop policy if exists "orders: staff of outlet updates" on public.orders;
create policy "orders: staff of outlet updates" on public.orders for update to authenticated using (public.can_outlet(outlet)) with check (public.can_outlet(outlet));
drop policy if exists "orders: staff of outlet deletes" on public.orders;
create policy "orders: staff of outlet deletes" on public.orders for delete to authenticated using (public.can_outlet(outlet));

drop policy if exists "sheets: staff of outlet" on public.sheets;
create policy "sheets: staff of outlet" on public.sheets for all to authenticated using (public.can_outlet(outlet)) with check (public.can_outlet(outlet));

drop policy if exists "enquiries: anyone submits" on public.enquiries;
create policy "enquiries: anyone submits" on public.enquiries for insert to anon, authenticated with check (octet_length(data::text) < 5000);
drop policy if exists "enquiries: staff reads" on public.enquiries;
create policy "enquiries: staff reads" on public.enquiries for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------- guest functions
-- Places an order with a server-assigned number. Checks the complimentary quota for
-- keepsake-station events and the claim code for prepaid events.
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

  -- one order number at a time per outlet + event
  perform pg_advisory_xact_lock(hashtext('order:' || v_outlet || ':' || coalesce(v_event, '')));

  if v_ev->>'type' = 'station' then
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
  elsif v_pay = 'comp' then
    v_pay := 'booth';                                   -- complimentary only exists at station events
  end if;

  select coalesce(max(no), 0) + 1 into v_no from public.orders
  where outlet = v_outlet and coalesce(event, '') = coalesce(v_event, '');
  v_ref := v_prefix || '-' || lpad(v_no::text, 3, '0');

  insert into public.orders (id, outlet, event, no, ref, status, guest_token, data)
  values (v_id, v_outlet, v_event, v_no, v_ref, 'new', p_token,
    (p_order - 'refPrefix' - 'claim') || jsonb_build_object(
      'no', v_no, 'ref', v_ref, 'status', 'new', 'staff', v_staff,
      'pay', v_pay, 'paid', v_pay <> 'booth', 'printed', '{}'::jsonb));

  return jsonb_build_object('no', v_no, 'ref', v_ref, 'pay', v_pay);
end $$;

-- A guest's phone asks for the status of its own orders only.
create or replace function public.guest_orders(p_token uuid, p_ids text[])
returns table (id text, status text, paid boolean, no integer, ref text)
language sql stable security definer set search_path = public as $$
  select o.id, o.status, coalesce((o.data->>'paid')::boolean, false), o.no, o.ref
  from public.orders o
  where p_token is not null and o.guest_token = p_token and o.id = any (p_ids)
  limit 200
$$;

-- How many pieces have been ordered at an event (for "complimentary left").
create or replace function public.event_pieces(p_event text) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(coalesce((it->>'qty')::int, 0)), 0)::int
  from public.orders o, jsonb_array_elements(o.data->'items') it where o.event = p_event
$$;

-- ---------------------------------------------------------------- staff functions
-- There is no self sign-up. The first HQ admin is created by the owner (see README),
-- and HQ invites everyone else from Franchise HQ -> Team logins (api/invite.js).
drop function if exists public.claim_first_admin();

-- Used only by the server (api/invite.js, service role) to find an existing login.
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;

create or replace function public.list_staff()
returns table (user_id uuid, email text, outlet_id text, role text, name text)
language sql stable security definer set search_path = public as $$
  select s.user_id, u.email::text, s.outlet_id, s.role, s.name
  from public.staff s join auth.users u on u.id = s.user_id
  where public.is_hq()
  order by s.created_at
$$;

-- Link an existing login (the person signs up first) to an outlet.
create or replace function public.add_staff(p_email text, p_outlet text, p_role text default 'staff')
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  if not public.is_hq() then raise exception 'NOT_HQ'; end if;
  if p_role not in ('hq', 'owner', 'staff') then raise exception 'BAD_ROLE'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'NO_SUCH_USER'; end if;
  insert into public.staff (user_id, outlet_id, role)
  values (v_uid, case when p_role = 'hq' then null else p_outlet end, p_role)
  on conflict (user_id) do update set outlet_id = excluded.outlet_id, role = excluded.role;
  return v_uid;
end $$;

create or replace function public.remove_staff(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_hq() then raise exception 'NOT_HQ'; end if;
  if p_user = auth.uid() then raise exception 'CANNOT_REMOVE_SELF'; end if;
  delete from public.staff where user_id = p_user;
end $$;

revoke execute on function public.list_staff() from public, anon;
revoke execute on function public.add_staff(text, text, text) from public, anon;
revoke execute on function public.remove_staff(uuid) from public, anon;
grant execute on function public.list_staff() to authenticated;
grant execute on function public.add_staff(text, text, text) to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;

-- ---------------------------------------------------------------- photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- paths: orders/<outlet>/<order id>/<n>.jpg
drop policy if exists "photos: anyone uploads order photos" on storage.objects;
create policy "photos: anyone uploads order photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'orders');
drop policy if exists "photos: staff of outlet reads" on storage.objects;
create policy "photos: staff of outlet reads" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.can_outlet((storage.foldername(name))[2]));
drop policy if exists "photos: staff of outlet deletes" on storage.objects;
create policy "photos: staff of outlet deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.can_outlet((storage.foldername(name))[2]));

-- ---------------------------------------------------------------- realtime
do $$
begin
  begin alter publication supabase_realtime add table public.orders;      exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.app_config;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.app_private; exception when duplicate_object then null; end;
end $$;
