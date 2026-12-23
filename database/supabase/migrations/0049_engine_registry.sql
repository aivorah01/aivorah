-- 0049_engine_registry.sql
-- Engine registry and gateway (backend/engines-service).
--
--   engine_registry  which engine can do which job, and which one does it now.
--                    base_url 'self:/content' means "on this same server".
--   engine_events    events between engines and whether each was delivered.
--                    Holds ids only: no names, emails or answers.
--   engine_audit     who added, switched or turned off an engine.
--
-- Additive only. RLS on, no policies: service role only.
-- Undo: drop the three tables and the two functions; nothing else uses them.

create table if not exists public.engine_registry (
  id          uuid primary key default gen_random_uuid(),
  engine_id   text not null check (engine_id in ('content', 'assessment', 'teaching')),
  base_url    text not null,
  health_path text not null default '/ready',
  version     text not null,
  contract    text not null,
  -- What the engine said about itself: capabilities, publishes, accepts.
  manifest    jsonb not null default '{}'::jsonb,
  status      text not null default 'registered' check (status in ('registered', 'active', 'disabled')),
  verified_at timestamptz,
  created_at  timestamptz not null default now(),
  constraint engine_registry_once unique (engine_id, base_url)
);
-- One engine per job, on or turned off.
create unique index if not exists engine_registry_one_active on public.engine_registry (engine_id) where status in ('active', 'disabled');

create table if not exists public.engine_events (
  event_id       text primary key,
  type           text not null,
  payload        jsonb not null,
  deliveries     jsonb not null default '{}'::jsonb,
  delivered      boolean not null default false,
  attempts       integer not null default 0,
  correlation_id text,
  received_at    timestamptz not null default now()
);
create index if not exists engine_events_waiting_idx on public.engine_events (received_at) where not delivered;

create table if not exists public.engine_audit (
  id             uuid primary key default gen_random_uuid(),
  actor_id       uuid references public.users(id) on delete set null,
  action         text not null,
  details        jsonb not null default '{}'::jsonb,
  correlation_id text,
  created_at     timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['engine_registry', 'engine_events', 'engine_audit'] loop
    execute format('alter table public.%I enable row level security', t); -- no policies: service role only
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- The engine that had the job steps back in the same transaction.
create or replace function public.engine_activate(p_id uuid, p_manifest jsonb, p_actor uuid, p_correlation text)
returns void
language plpgsql
set search_path = public
as $$
declare
  job text;
begin
  select engine_id into job from engine_registry where id = p_id for update;
  if job is null then raise exception 'unknown engine'; end if;
  update engine_registry set status = 'registered' where engine_id = job and id <> p_id and status in ('active', 'disabled');
  update engine_registry set status = 'active', manifest = p_manifest, version = p_manifest ->> 'version', contract = p_manifest ->> 'contract', verified_at = now() where id = p_id;
  insert into engine_audit (actor_id, action, details, correlation_id)
  values (p_actor, 'engine_activated', jsonb_build_object('id', p_id, 'engineId', job, 'manifest', p_manifest), p_correlation);
end;
$$;

-- Delivered events are only needed for a while: they hold learner ids.
create or replace function public.engine_purge_events(p_days integer)
returns integer
language plpgsql
set search_path = public
as $$
declare
  removed integer;
begin
  if p_days < 7 then raise exception 'keep at least 7 days'; end if;
  delete from engine_events where delivered and received_at < now() - make_interval(days => p_days);
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.engine_purge_events(integer) from public, anon, authenticated;
revoke all on function public.engine_activate(uuid, jsonb, uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.engine_activate(uuid, jsonb, uuid, text), public.engine_purge_events(integer) to service_role; end if;
end $$;

-- The three engines that ship with the site.
insert into public.engine_registry (engine_id, base_url, version, contract, manifest, status, verified_at) values
  ('content', 'self:/content', '1.0.0', 'content.v1', '{"version":"1.0.0","contract":"content.v1","capabilities":["skill-map","lessons","chapters"],"publishes":[],"accepts":[]}', 'active', now()),
  ('assessment', 'self:/assessment', '1.1.0', 'assessment.v1', '{"version":"1.1.0","contract":"assessment.v1","capabilities":["checks","mastery","learner-model"],"publishes":["assessment.completed.v1"],"accepts":[]}', 'active', now()),
  ('teaching', 'self:/teaching', '1.0.0', 'teaching.v1', '{"version":"1.0.0","contract":"teaching.v1","capabilities":["path","lessons","practice"],"publishes":[],"accepts":["assessment.completed.v1"]}', 'active', now())
on conflict do nothing;
