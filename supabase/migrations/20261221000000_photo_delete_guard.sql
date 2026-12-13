-- Guest photo deletion: locked to the server.
--
-- Guest photos may only be deleted by the server (api/cleanup.js, using the service role key):
--   * the nightly clean-up,
--   * HQ "Delete this guest's photos now": event orders only, 12 hours after Picked up, typed DELETE,
--   * HQ "Delete Shop photos now": shipped Shop orders older than the chosen number of days, typed DELETE.
--
-- This migration closes the ways around that from a staff login:
--   1) Staff can no longer delete files in the photos bucket directly. Only dispatch photos stay deletable by staff.
--   2) The pickup time (data.collectedAt) is set by the database when an order becomes 'collected',
--      so it cannot be back-dated to skip the 12-hour wait. Leaving 'collected' clears it; picking up again restarts it.
--   3) Only the server can mark an order's photos as deleted (data.purged / data.purgedAt) or undo that.
--   4) The order time (data.t, created_at) cannot be changed after the order is placed, so the 12-hour wait
--      for older orders without a pickup time cannot be skipped either.
--   5) Only HQ admins can delete a whole order. (Deleting an order also removes its photos the next night.)
--
-- Run once in Supabase → SQL Editor. Safe to run again.

-- 1) Storage: no direct deletes of order photos by signed-in users.
drop policy if exists "photos: staff of outlet deletes" on storage.objects;
drop policy if exists "photos: staff deletes dispatch photos" on storage.objects;
create policy "photos: staff deletes dispatch photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'dispatch' and public.can_outlet((storage.foldername(name))[2]));

-- 2) and 3) Orders: pickup time and deleted flag are controlled here, not by the browser.
create or replace function public.orders_guard_photo_delete() returns trigger
language plpgsql as $$
declare
  v_role text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  v_now  bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  -- The server (service role) and the SQL Editor are trusted. Browsers (signed-in staff, guests) are not.
  if v_role not in ('authenticated', 'anon') then return new; end if;

  new.data := coalesce(new.data, '{}'::jsonb);

  -- Pickup time
  if new.status = 'collected' then
    if tg_op = 'INSERT' or old.status is distinct from 'collected' then
      new.data := jsonb_set(new.data, '{collectedAt}', to_jsonb(v_now));
    elsif old.data ? 'collectedAt' then
      new.data := jsonb_set(new.data, '{collectedAt}', old.data -> 'collectedAt');
    else
      new.data := new.data - 'collectedAt';
    end if;
  else
    new.data := new.data - 'collectedAt';
  end if;

  -- Order time is fixed once placed.
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    if old.data ? 't' then new.data := jsonb_set(new.data, '{t}', old.data -> 't'); end if;
  end if;

  -- Deleted flag: whatever the browser sends, keep what the server last set.
  new.data := new.data - 'purged' - 'purgedAt';
  if tg_op = 'UPDATE' and old.data ? 'purged' then
    new.data := new.data || jsonb_build_object('purged', old.data -> 'purged');
    if old.data ? 'purgedAt' then new.data := new.data || jsonb_build_object('purgedAt', old.data -> 'purgedAt'); end if;
  end if;

  return new;
end $$;

drop trigger if exists orders_b_guard_photo_delete on public.orders;
create trigger orders_b_guard_photo_delete before insert or update on public.orders
  for each row execute function public.orders_guard_photo_delete();

-- 5) Whole orders: HQ admins only.
drop policy if exists "orders: staff of outlet deletes" on public.orders;
drop policy if exists "orders: hq deletes" on public.orders;
create policy "orders: hq deletes" on public.orders for delete to authenticated using (public.is_hq());
