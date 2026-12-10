-- Privacy-friendly site measurement and error log (Phase 3c).
-- First-party only: rows live in our own Supabase. No cookies, no IP addresses, no names, emails or photos.
-- Browsers write only through public.track() (validated, max 20 events per call, allowed event names only).
-- Only HQ admins can read, through public.site_stats(). Rows older than 90 days are removed automatically.
--
-- Rollback:
--   drop function if exists public.site_stats(int);
--   drop function if exists public.track(text, jsonb);
--   drop table if exists public.site_events;

create table if not exists public.site_events (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  sid    text not null check (length(sid) between 6 and 40),
  kind   text not null check (kind in ('event', 'error')),
  name   text not null check (length(name) between 1 and 60),
  path   text check (length(path) <= 200),
  props  jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 2048)
);
create index if not exists site_events_at_idx on public.site_events (at);
create index if not exists site_events_name_at_idx on public.site_events (kind, name, at);

alter table public.site_events enable row level security;
-- No direct access for browsers; HQ reads through site_stats().
revoke all on public.site_events from anon, authenticated;
drop policy if exists "hq reads site events" on public.site_events;
create policy "hq reads site events" on public.site_events for select to authenticated using (public.is_hq());
grant select on public.site_events to authenticated;

create or replace function public.track(p_sid text, p_events jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  e jsonb; n int := 0; d jsonb;
begin
  if p_sid is null or length(p_sid) not between 6 and 40 or p_events is null or jsonb_typeof(p_events) <> 'array' then return; end if;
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

-- HQ dashboard numbers: unique visits reaching each step, events by day, recent errors.
create or replace function public.site_stats(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 90)));
begin
  if not public.is_hq() then return null; end if;
  return jsonb_build_object(
    'days', greatest(1, least(coalesce(p_days, 30), 90)),
    'visits', (select count(distinct sid) from public.site_events where at >= since),
    'steps', (select coalesce(jsonb_object_agg(name, c), '{}'::jsonb) from (
        select name, count(distinct sid) c from public.site_events where kind = 'event' and at >= since group by name) x),
    'shopFunnel', (select coalesce(jsonb_object_agg(name, c), '{}'::jsonb) from (
        select name, count(distinct sid) c from public.site_events
        where kind = 'event' and at >= since and (name <> 'photo_added' or (props->>'shop')::boolean is true)
          and (name <> 'page_view' or props->>'page' = 'shop') group by name) y),
    'errorCount', (select count(*) from public.site_events where kind = 'error' and at >= since),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'kind', name, 'path', path, 'msg', coalesce(props->>'msg', props->>'url'), 'status', props->>'status', 'src', props->>'src', 'line', props->>'line') order by at desc), '[]'::jsonb)
        from (select * from public.site_events where kind = 'error' and at >= since order by at desc limit 30) z)
  );
end $$;
revoke all on function public.site_stats(int) from public;
grant execute on function public.site_stats(int) to authenticated;
