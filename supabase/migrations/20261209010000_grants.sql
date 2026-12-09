-- Explicit API permissions. Newer Supabase projects no longer grant table access to the
-- browser roles automatically; row level security still decides which rows each role sees.
grant usage on schema public to anon, authenticated, service_role;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

grant select on public.app_config to anon, authenticated;
grant insert, update on public.app_config to authenticated;
grant select, insert, update on public.app_private to authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.sheets to authenticated;
grant insert on public.enquiries to anon, authenticated;
grant select on public.enquiries to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_hq() to anon, authenticated;
grant execute on function public.can_outlet(text) to anon, authenticated;
grant execute on function public.place_order(jsonb, uuid) to anon, authenticated;
grant execute on function public.guest_orders(uuid, text[]) to anon, authenticated;
grant execute on function public.event_pieces(text) to anon, authenticated;
