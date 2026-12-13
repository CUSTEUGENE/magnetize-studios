-- PDPA records: event consent checks and an export/delete log.
--
-- 1) Event orders (not Shop orders) must carry the guest's consent. If the person in the photo is under 13, a parent or
--    guardian's name is required. For staff-captured orders the database records which staff login confirmed consent,
--    and when; for every order placed from a browser the consent time is the database's time.
-- 2) audit_log: who exported or deleted customer data, when, and how much. HQ can read it; nobody can edit it.
--    Browsers write to it only through log_action(); the server writes directly with the service role.
--
-- Run once in Supabase → SQL Editor. Safe to run again.

create or replace function public.orders_check_consent() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  v_now  bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_old  jsonb;
begin
  if v_role not in ('authenticated', 'anon') then return new; end if;   -- server and SQL Editor: trusted
  new.data := coalesce(new.data, '{}'::jsonb);
  -- Consent details are fixed once an order exists. (The app saves with upsert, which also runs insert triggers
  -- for orders that already exist, so look the order up rather than trusting tg_op.)
  if tg_op = 'UPDATE' then v_old := old.data; else select o.data into v_old from public.orders o where o.id = new.id; end if;
  if v_old is not null then
    new.data := (new.data - 'consent' - 'consentAt' - 'consentBy' - 'u13' - 'guardian')
      || jsonb_strip_nulls(jsonb_build_object('consent', v_old->'consent', 'consentAt', v_old->'consentAt', 'consentBy', v_old->'consentBy',
                                              'u13', v_old->'u13', 'guardian', v_old->'guardian'));
    return new;
  end if;
  -- A new order. Shop orders have their own checkout consent; event orders are checked here.
  if coalesce(new.event, '') = 'online' or new.data ? 'fulfil' then return new; end if;
  if not coalesce((new.data->>'consent')::boolean, false) then raise exception 'CONSENT_REQUIRED' using errcode = 'P0001'; end if;
  if coalesce((new.data->>'u13')::boolean, false) and length(trim(coalesce(new.data->>'guardian', ''))) < 3 then
    raise exception 'GUARDIAN_REQUIRED' using errcode = 'P0001';
  end if;
  new.data := new.data || jsonb_build_object('consentAt', v_now);
  if coalesce((new.data->>'staff')::boolean, false) and public.is_staff() then
    new.data := new.data || jsonb_build_object('consentBy', auth.uid());
  else
    new.data := new.data - 'consentBy';
  end if;
  return new;
end $$;

drop trigger if exists orders_c_check_consent on public.orders;
create trigger orders_c_check_consent before insert or update on public.orders
  for each row execute function public.orders_check_consent();

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  email text,
  action text not null,
  outlet text,
  count integer,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
drop policy if exists "audit_log: hq reads" on public.audit_log;
create policy "audit_log: hq reads" on public.audit_log for select to authenticated using (public.is_hq());
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;                 -- rows limited to HQ by the policy above
grant all on public.audit_log to service_role;
grant usage, select on sequence public.audit_log_id_seq to service_role;

create or replace function public.log_action(p_action text, p_outlet text, p_count integer, p_detail jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'NOT_STAFF'; end if;
  if p_action not in ('export_customers', 'export_marketing', 'export_orders', 'export_photos', 'export_proof_pack', 'download_photo', 'print_pdf', 'delete_photos', 'delete_shop_photos', 'delete_order') then
    raise exception 'BAD_ACTION';
  end if;
  if p_outlet is not null and not public.can_outlet(p_outlet) then raise exception 'NOT_YOUR_OUTLET'; end if;
  insert into public.audit_log (user_id, email, action, outlet, count, detail)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), p_action, left(p_outlet, 64),
          greatest(0, least(coalesce(p_count, 0), 1000000)),
          case when p_detail is not null and jsonb_typeof(p_detail) = 'object' and pg_column_size(p_detail) <= 2048 then p_detail else '{}'::jsonb end);
end $$;
revoke all on function public.log_action(text, text, integer, jsonb) from public;
grant execute on function public.log_action(text, text, integer, jsonb) to authenticated;
