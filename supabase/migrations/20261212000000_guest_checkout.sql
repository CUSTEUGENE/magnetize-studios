-- Guest checkout for the Shop.
--
-- Shoppers can pay without creating an account first. The app starts a Supabase anonymous session
-- just before the order is placed, so place_order, row-level security and the "customer reads own
-- orders" rules work unchanged: a guest is an ordinary signed-in customer whose account has no email yet.
-- Needs "Allow anonymous sign-ins" switched on in Supabase (Authentication > Sign In / Providers).
-- While it is off, the app falls back to asking the shopper to sign in, exactly as before.
--
-- When a guest later saves their account (Supabase emails them a confirmation link), or any customer
-- changes their email, copy the confirmed email onto their profile so it shows in the operator portal.

create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    -- This runs inside Supabase Auth, not as the customer: clear any request claims for this
    -- transaction so the profile guard (protect_profile) treats it as a system update.
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{}', true);
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email on auth.users;
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Rollback (nothing else changes):
--   drop trigger if exists on_auth_user_email on auth.users;
--   drop function if exists public.sync_profile_email();
