-- Attack test fixes (14 Dec 2026).
-- 1. An order's owner (user_id) can't be changed by staff or customers; only HQ admins and the server can.
-- 2. Flood limits on the three things strangers can write: enquiries, guest photo uploads and visit tracking.
-- Safe to run more than once.

-- ---------- 1. Order owner is fixed once set
create or replace function public.orders_keep_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_role text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '');
begin
  -- Only signed-in or anonymous API callers are limited; the server (service role), the SQL Editor and
  -- security-definer functions such as place_order run without these claims or as service_role.
  if v_role in ('authenticated', 'anon') and not public.is_hq() then
    if tg_op = 'UPDATE' then
      new.user_id := old.user_id;
    elsif new.user_id is not null and new.user_id is distinct from auth.uid() then
      new.user_id := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_d_keep_owner on public.orders;
create trigger orders_d_keep_owner before insert or update on public.orders
  for each row execute function public.orders_keep_owner();

-- ---------- 2a. Enquiries: at most 40 in any 10 minutes across the whole site (normal use is a few a day)
create or replace function public.enquiries_throttle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') in ('authenticated', 'anon')
     and (select count(*) from public.enquiries where created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'TOO_MANY_REQUESTS' using errcode = 'P0001', hint = 'Please try again in a few minutes.';
  end if;
  return new;
end $$;
drop trigger if exists enquiries_throttle on public.enquiries;
create trigger enquiries_throttle before insert on public.enquiries
  for each row execute function public.enquiries_throttle();
create index if not exists enquiries_created_at_idx on public.enquiries (created_at desc);

-- ---------- 2b. Guest photo uploads: at most 1,500 in any 10 minutes site-wide (a busy event is ~200),
-- and at most 60 files per order (the largest order allowed).
create or replace function public.photo_upload_ok(p_name text) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select (select count(*) from storage.objects
          where bucket_id = 'photos' and name like 'orders/%' and created_at > now() - interval '10 minutes') < 1500
     and (select count(*) from storage.objects
          where bucket_id = 'photos' and name like (array_to_string((storage.foldername(p_name))[1:3], '/') || '/%')) < 60
$$;
revoke all on function public.photo_upload_ok(text) from public;
grant execute on function public.photo_upload_ok(text) to anon, authenticated;

drop policy if exists "photos: anyone uploads order photos" on storage.objects;
create policy "photos: anyone uploads order photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos'
    and name ~ '^orders/[A-Za-z0-9_-]{1,64}/[a-z0-9]{4,32}/[1-9][0-9]?\.jpg$'
    and not public.order_exists((storage.foldername(name))[3])
    and public.photo_upload_ok(name));

-- ---------- 2c. Visit tracking: stop recording above 5,000 events in any 10 minutes
create or replace function public.track(p_sid text, p_events jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  e jsonb; n int := 0; d jsonb;
begin
  if p_sid is null or length(p_sid) not between 6 and 40 or p_events is null or jsonb_typeof(p_events) <> 'array' then return; end if;
  if (select count(*) from public.site_events where at > now() - interval '10 minutes') >= 5000 then return; end if;
  for e in select value from jsonb_array_elements(p_events) loop
    n := n + 1; exit when n > 20;
    continue when jsonb_typeof(e) <> 'object';
    continue when not (
      (e->>'k' = 'event' and e->>'n' in ('page_view','bundle_selected','photo_added','checkout_started','payment_succeeded','kiosk_started','event_order_placed'))
      or (e->>'k' = 'error' and e->>'n' in ('js','promise','api')));
    d := case when jsonb_typeof(e->'d') = 'object' and pg_column_size(e->'d') <= 2048 then e->'d' else '{}'::jsonb end;
    insert into public.site_events (sid, kind, name, path, props)
    values (p_sid, e->>'k', e->>'n', left(coalesce(e->>'p', ''), 200), d);
  end loop;
  if random() < 0.02 then delete from public.site_events where at < now() - interval '90 days'; end if;
end $$;
revoke all on function public.track(text, jsonb) from public;
grant execute on function public.track(text, jsonb) to anon, authenticated;
create index if not exists site_events_at_idx on public.site_events (at desc);
