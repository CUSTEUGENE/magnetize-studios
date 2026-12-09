-- Event activations tools: plan per event business, custom machine templates, 7-day photo clean-up.
-- The online Shop is not affected by anything in this file.

-- 1. Plan per event business (outlet). Everyone can read it, because the guest photo
--    editor at a booth needs to know which tools to show. Only HQ admins can change it.
create table if not exists public.business_plans (
  outlet_id  text primary key,
  tier       text not null default 'free' check (tier in ('free', 'basic', 'pro')),
  updated_at timestamptz not null default now()
);
alter table public.business_plans enable row level security;

drop policy if exists "plans: anyone reads" on public.business_plans;
create policy "plans: anyone reads" on public.business_plans for select to anon, authenticated using (true);
drop policy if exists "plans: hq writes" on public.business_plans;
create policy "plans: hq writes" on public.business_plans for all to authenticated
  using (public.is_hq()) with check (public.is_hq());

grant select on public.business_plans to anon, authenticated;
grant insert, update, delete on public.business_plans to authenticated;
grant all on public.business_plans to service_role;

insert into public.business_plans (outlet_id, tier) values ('hq', 'pro') on conflict (outlet_id) do nothing;

create or replace function public.business_tier(p_outlet text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select tier from public.business_plans where outlet_id = p_outlet), 'free')
$$;
grant execute on function public.business_tier(text) to anon, authenticated;

-- 2. Custom machine templates live in the public config (data.machines.custom).
--    A new or changed custom template is only accepted for a Pro business.
create or replace function public.guard_machine_templates()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_bad text;
begin
  select m->>'outlet' into v_bad
  from jsonb_array_elements(coalesce(new.data->'machines'->'custom', '[]'::jsonb)) m
  where not exists (
          select 1 from jsonb_array_elements(coalesce(old.data->'machines'->'custom', '[]'::jsonb)) o
          where o = m)
    and public.business_tier(m->>'outlet') <> 'pro'
  limit 1;
  if found then raise exception 'PRO_REQUIRED:%', v_bad; end if;
  if octet_length(coalesce(new.data->'machines', '{}'::jsonb)::text) > 3000000 then
    raise exception 'TEMPLATES_TOO_LARGE';
  end if;
  return new;
end $$;

drop trigger if exists app_config_machines on public.app_config;
create trigger app_config_machines before update on public.app_config
  for each row execute function public.guard_machine_templates();
