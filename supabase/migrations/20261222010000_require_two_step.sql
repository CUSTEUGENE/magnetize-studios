-- Two-step sign-in for HQ admins and business owners, checked by the database.
--
-- HQ admins and business owners can read and export customer data, so their access counts only when the session
-- was verified with an authenticator-app code (aal2). Staff logins (role 'staff') are unchanged.
-- The app asks HQ admins and owners to set up the app at sign-in, before the portal opens.
--
-- Run AFTER the app version with two-step sign-in is live and you have signed in with it once.
-- Run once in Supabase → SQL Editor. Safe to run again. To undo, run the three original definitions from
-- 20261209000000_init.sql again.

create or replace function public.mfa_ok() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

create or replace function public.is_hq() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and role = 'hq') and public.mfa_ok()
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and (role = 'staff' or public.mfa_ok()))
$$;

create or replace function public.can_outlet(p_outlet text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff
    where user_id = auth.uid()
      and ((role = 'hq' and public.mfa_ok())
        or (outlet_id = p_outlet and (role = 'staff' or public.mfa_ok())))
  )
$$;

grant execute on function public.mfa_ok() to anon, authenticated;
