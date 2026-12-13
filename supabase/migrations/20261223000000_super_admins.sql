-- Super admins: HQ admins who may also delete Shop order photos by hand.
--
-- Super admins are HQ admins with super_admin = true. Only they can delete Shop order photos by hand (from the Orders
-- list once an order is Shipped and 12 hours have passed, or Settings → Shop order photos), always with the typed DELETE.
-- Order records are never deleted this way. The server (api/cleanup.js) checks this flag; browsers can't change it,
-- because the staff table has no insert or update rules for signed-in users. Set it only here, in the SQL Editor.
--
-- Run once in Supabase → SQL Editor. Safe to run again.

alter table public.staff add column if not exists super_admin boolean not null default false;

update public.staff s set super_admin = true
from auth.users u
where u.id = s.user_id and s.role = 'hq'
  and lower(u.email) in ('eugene@custominations.com', 'edwinkohzm@gmail.com');

-- Keep the flag only on HQ admins.
update public.staff set super_admin = false where role <> 'hq' and super_admin;
