-- Private (B2C) event booking quotes with online acceptance ("type your name and agree").
-- Corporate bookings are not offered online: they email Snavvo and get a formal contract.
--
-- quotes: one row per quote. HQ admins create and edit them; customers never read the table directly.
--   Customers open /quote?t=<token> and use get_quote / accept_quote, which return only what the customer needs.
--   version = SHA-256 of the quote's contents (incl. the terms text), so we record exactly which version was accepted.
--   Once accepted or paid, the contents can't be changed.
-- Also: event enquiries (names, emails, mobiles) were readable by every staff login incl. other vendors; now HQ only.

create table if not exists public.quotes (
  id          text primary key,
  token       text not null unique check (token ~ '^[a-f0-9]{48}$'),
  enquiry_id  bigint references public.enquiries (id) on delete set null,
  status      text not null default 'sent' check (status in ('sent', 'accepted', 'paid', 'cancelled')),
  data        jsonb not null,
  version     text not null default '',
  accepted    jsonb,
  payment     jsonb,
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists quotes_enquiry on public.quotes (enquiry_id);
alter table public.quotes enable row level security;
drop policy if exists "quotes: hq reads" on public.quotes;
create policy "quotes: hq reads" on public.quotes for select to authenticated using (public.is_hq());
drop policy if exists "quotes: hq creates" on public.quotes;
create policy "quotes: hq creates" on public.quotes for insert to authenticated with check (public.is_hq());
drop policy if exists "quotes: hq edits" on public.quotes;
create policy "quotes: hq edits" on public.quotes for update to authenticated using (public.is_hq()) with check (public.is_hq());
revoke all on public.quotes from anon;
grant select, insert, update on public.quotes to authenticated;
do $$ begin
  begin alter publication supabase_realtime add table public.quotes; exception when duplicate_object then null; when undefined_object then null; end;
end $$;

-- Version stamp, and the lock: an accepted or paid quote's contents can't be changed (HQ can still cancel it, or mark it
-- paid). Only accept_quote can record an acceptance; nobody can mark a quote accepted or paid without one.
create or replace function public.quotes_guard() returns trigger
language plpgsql as $$
declare v_accepting boolean := coalesce(current_setting('snavvo.quote_accept', true), '') = '1';
begin
  new.version := encode(sha256(convert_to(new.data::text, 'UTF8')), 'hex');
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.accepted := null; new.payment := null; new.paid_at := null; new.status := 'sent';
    return new;
  end if;
  new.id := old.id; new.token := old.token; new.created_at := old.created_at;
  if old.status = 'cancelled' and new.status <> 'cancelled' then raise exception 'QUOTE_CANCELLED'; end if;
  if old.status in ('accepted', 'paid') then
    if new.data is distinct from old.data then raise exception 'QUOTE_LOCKED'; end if;
    if new.status = 'sent' or (old.status = 'paid' and new.status = 'accepted') then raise exception 'QUOTE_LOCKED'; end if;
  end if;
  if not v_accepting then
    new.accepted := old.accepted;
    if old.status = 'sent' and new.status in ('accepted', 'paid') then raise exception 'QUOTE_NOT_ACCEPTED'; end if;
  end if;
  if new.status = 'paid' and old.status <> 'paid' then new.paid_at := coalesce(new.paid_at, now()); end if;
  if new.status <> 'paid' then new.payment := case when old.status = 'paid' then old.payment else null end; new.paid_at := old.paid_at; end if;
  return new;
end $$;
drop trigger if exists quotes_guard on public.quotes;
create trigger quotes_guard before insert or update on public.quotes for each row execute function public.quotes_guard();

-- What the customer sees (by the private link only). No internal notes, no enquiry link.
create or replace function public.get_quote(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q public.quotes; v_exp date;
begin
  if coalesce(p_token, '') !~ '^[a-f0-9]{48}$' then return null; end if;
  select * into q from public.quotes where token = p_token;
  if not found then return null; end if;
  v_exp := nullif(q.data->>'expires', '')::date;
  return jsonb_build_object(
    'ref', q.data->>'ref', 'status', q.status, 'version', q.version,
    'expired', q.status = 'sent' and v_exp is not null and v_exp < (now() at time zone 'Asia/Singapore')::date,
    'quote', q.data - 'internal',
    'accepted', case when q.accepted is null then null else q.accepted - 'ip' - 'ua' end,
    'paidAt', q.paid_at);
end $$;
grant execute on function public.get_quote(text) to anon, authenticated;

-- Accept: full name typed, terms ticked, and the exact version the customer was shown.
create or replace function public.accept_quote(p_token text, p_name text, p_agree boolean, p_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q public.quotes; v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_exp date; v_h json;
begin
  if coalesce(p_token, '') !~ '^[a-f0-9]{48}$' then raise exception 'NOT_FOUND'; end if;
  select * into q from public.quotes where token = p_token for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if q.status in ('accepted', 'paid') then return jsonb_build_object('ok', true, 'already', true); end if;
  if q.status <> 'sent' then raise exception 'QUOTE_CANCELLED'; end if;
  v_exp := nullif(q.data->>'expires', '')::date;
  if v_exp is not null and v_exp < (now() at time zone 'Asia/Singapore')::date then raise exception 'QUOTE_EXPIRED'; end if;
  if coalesce(p_version, '') <> q.version then raise exception 'QUOTE_CHANGED'; end if;
  if not coalesce(p_agree, false) then raise exception 'AGREE_REQUIRED'; end if;
  if length(v_name) < 3 or v_name !~ '[[:alpha:]]' or length(v_name) > 100 then raise exception 'NAME_REQUIRED'; end if;
  begin v_h := nullif(current_setting('request.headers', true), '')::json; exception when others then v_h := null; end;
  perform set_config('snavvo.quote_accept', '1', true);
  update public.quotes set status = 'accepted',
    accepted = jsonb_build_object('name', v_name, 'at', now(), 'version', q.version, 'terms', q.data->>'termsVersion',
                                  'ip', left(coalesce(v_h->>'x-forwarded-for', v_h->>'x-real-ip', ''), 100),
                                  'ua', left(coalesce(v_h->>'user-agent', ''), 300))
  where id = q.id;
  perform set_config('snavvo.quote_accept', '', true);
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.accept_quote(text, text, boolean, text) to anon, authenticated;

-- Enquiries: HQ only (they hold customers' names, emails and mobiles).
drop policy if exists "enquiries: staff reads" on public.enquiries;
drop policy if exists "enquiries: hq reads" on public.enquiries;
create policy "enquiries: hq reads" on public.enquiries for select to authenticated using (public.is_hq());
