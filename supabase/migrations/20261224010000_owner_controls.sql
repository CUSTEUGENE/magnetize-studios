-- Option B (14 Dec 2026): only HQ admins and outlet owners change event setup; owners manage their own helpers.
--   1. Basic staff can't change events, prices, hours, limits, outlet details or templates (app_config), or an
--      outlet's private settings such as claim codes and the staff PIN (outlet_private). They still read them.
--   2. Outlet owners (two-step sign-in) can list, add and remove basic staff ("helpers") for their own outlet only,
--      up to 25. They can't add owners or HQ admins, touch other outlets, or take over anyone already on a team.
-- Safe to run more than once.

-- ---------- helpers
-- Can the signed-in user change this outlet's setup? HQ admins, or this outlet's owner, both with two-step sign-in.
create or replace function public.can_manage_outlet(p_outlet text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_hq() or exists (
    select 1 from public.staff where user_id = auth.uid() and role = 'owner' and outlet_id = p_outlet and public.mfa_ok())
$$;
revoke all on function public.can_manage_outlet(text) from public;
grant execute on function public.can_manage_outlet(text) to authenticated;

-- The outlet this user owns (two-step signed in), or null.
create or replace function public.my_owned_outlet() returns text
language sql stable security definer set search_path = public as $$
  select outlet_id from public.staff where user_id = auth.uid() and role = 'owner' and public.mfa_ok() limit 1
$$;
revoke all on function public.my_owned_outlet() from public;
grant execute on function public.my_owned_outlet() to authenticated;

-- ---------- 1a. Shared settings: owners only (basic staff changes are ignored, as for other outlets' data)
create or replace function public.guard_vendor_config() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mine text[];
  v_events jsonb; v_outlets jsonb; v_custom jsonb;
begin
  if new.id <> 'main' then return new; end if;
  -- System updates (no signed-in user, e.g. migrations and server jobs) and HQ admins: unchanged.
  if auth.uid() is null or public.is_hq() then return new; end if;
  -- Only an outlet's owner (signed in with two-step) may change its events, outlet details and templates.
  -- Basic staff run the booth but can't change event setup: for them every part of the settings stays as it was.
  select coalesce(array_agg(outlet_id) filter (where outlet_id is not null), '{}') into v_mine
  from public.staff where user_id = auth.uid() and role = 'owner' and public.mfa_ok();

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


-- ---------- 1b. Outlet private settings: everyone on the outlet reads; only HQ and the owner write
drop policy if exists "outlet_private: own outlet creates" on public.outlet_private;
create policy "outlet_private: own outlet creates" on public.outlet_private for insert to authenticated
  with check (public.can_manage_outlet(outlet_id));
drop policy if exists "outlet_private: own outlet edits" on public.outlet_private;
create policy "outlet_private: own outlet edits" on public.outlet_private for update to authenticated
  using (public.can_manage_outlet(outlet_id)) with check (public.can_manage_outlet(outlet_id));

-- ---------- 2. Team logins: HQ manages everyone; owners manage their own helpers
create or replace function public.list_staff()
returns table (user_id uuid, email text, outlet_id text, role text, name text)
language sql stable security definer set search_path = public as $$
  select s.user_id, u.email::text, s.outlet_id, s.role, s.name
  from public.staff s join auth.users u on u.id = s.user_id
  where public.is_hq() or (s.outlet_id is not null and s.outlet_id = public.my_owned_outlet())
  order by s.created_at
$$;

create or replace function public.add_staff(p_email text, p_outlet text, p_role text default 'staff')
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_mine text := public.my_owned_outlet(); v_cur record;
begin
  if p_role not in ('hq', 'owner', 'staff') then raise exception 'BAD_ROLE'; end if;
  if not public.is_hq() then
    if v_mine is null then raise exception 'NOT_ALLOWED'; end if;
    if p_role <> 'staff' or p_outlet is distinct from v_mine then raise exception 'OWNER_ADDS_HELPERS_ONLY'; end if;
    if (select count(*) from public.staff where outlet_id = v_mine and role = 'staff') >= 25 then raise exception 'HELPER_LIMIT'; end if;
  end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'NO_SUCH_USER'; end if;
  if not public.is_hq() then
    select * into v_cur from public.staff where user_id = v_uid;
    if found and not (v_cur.role = 'staff' and v_cur.outlet_id = v_mine) then raise exception 'ALREADY_ON_A_TEAM'; end if;
  end if;
  insert into public.staff (user_id, outlet_id, role)
  values (v_uid, case when p_role = 'hq' then null else p_outlet end, p_role)
  on conflict (user_id) do update set outlet_id = excluded.outlet_id, role = excluded.role;
  return v_uid;
end $$;

create or replace function public.remove_staff(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_mine text := public.my_owned_outlet();
begin
  if p_user = auth.uid() then raise exception 'CANNOT_REMOVE_SELF'; end if;
  if public.is_hq() then
    delete from public.staff where user_id = p_user;
  elsif v_mine is not null then
    delete from public.staff where user_id = p_user and outlet_id = v_mine and role = 'staff';
    if not found then raise exception 'NOT_YOUR_HELPER'; end if;
  else
    raise exception 'NOT_ALLOWED';
  end if;
end $$;

revoke execute on function public.list_staff() from public, anon;
revoke execute on function public.add_staff(text, text, text) from public, anon;
revoke execute on function public.remove_staff(uuid) from public, anon;
grant execute on function public.list_staff() to authenticated;
grant execute on function public.add_staff(text, text, text) to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;
