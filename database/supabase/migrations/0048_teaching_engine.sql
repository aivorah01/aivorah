-- 0048_teaching_engine.sql
-- Teaching Engine (backend/teaching-service): lessons students take.
--
--   teaching_sessions  one student, one lesson: which version, why it was
--                      chosen (trace), how the practice went, and the check
--                      that came after it. It never stores a mastery result
--                      of its own; post_state is what the Assessment Engine said.
--   teaching_attempts  one try at one practice question: right or wrong only.
--                      What the student typed is not stored.
--   teaching_events    events already handled, so a repeat changes nothing.
--
-- tenant_key is 'school:<id>' or 'learner:<id>', as in 0044. Rows go when the
-- user account is deleted. Additive only. RLS on, no policies: service role only.
-- Undo: drop the three tables and teaching_kpis; nothing else uses them.

create table if not exists public.teaching_sessions (
  id              uuid primary key default gen_random_uuid(),
  tenant_key      text not null check (tenant_key ~ '^(school|learner):.+'),
  learner_id      uuid not null references public.users(id) on delete cascade,
  concept_id      text not null,
  lesson_id       text not null,
  lesson_version  integer not null check (lesson_version > 0),
  kind            text not null,
  status          text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  trace           jsonb not null,
  -- practice id -> { wrong, hints, outcome: null | 'alone' | 'with_help' | 'shown' }
  practice        jsonb not null default '{}'::jsonb,
  pre_score       numeric(4,3) check (pre_score between 0 and 1),
  post_check_id   text,
  post_score      numeric(4,3) check (post_score between 0 and 1),
  post_state      text,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  correlation_id  text,
  created_at      timestamptz not null default now(),
  completed_at    timestamptz,
  constraint teaching_sessions_idempotency_key unique (learner_id, idempotency_key)
);
create unique index if not exists teaching_sessions_one_open on public.teaching_sessions (tenant_key, learner_id, concept_id) where status = 'in_progress';
create index if not exists teaching_sessions_learner_idx on public.teaching_sessions (learner_id, concept_id, completed_at desc);

create table if not exists public.teaching_attempts (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.teaching_sessions(id) on delete cascade,
  practice_id     text not null,
  verdict         text not null check (verdict in ('correct', 'incorrect')),
  hints_open      smallint not null default 0 check (hints_open >= 0),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_at      timestamptz not null default now(),
  constraint teaching_attempts_once unique (session_id, idempotency_key)
);

create table if not exists public.teaching_events (
  event_id    text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['teaching_sessions', 'teaching_attempts', 'teaching_events'] loop
    execute format('alter table public.%I enable row level security', t); -- no policies: service role only
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Counts for the admin page. Every number comes with what it is counted out of.
create or replace function public.teaching_kpis(p_days integer)
returns jsonb
language sql
stable
set search_path = public
as $$
  with s as (select * from teaching_sessions where created_at >= now() - make_interval(days => p_days)),
  p as (select e.value ->> 'outcome' as outcome from s, jsonb_each(s.practice) e where s.status = 'completed'),
  c as (select * from s where pre_score is not null and post_score is not null)
  select jsonb_build_object(
    'lessons', jsonb_build_object('started', (select count(*) from s), 'completed', (select count(*) from s where status = 'completed')),
    'learners', (select count(distinct learner_id) from s),
    'practice', jsonb_build_object('total', (select count(*) from p), 'alone', (select count(*) from p where outcome = 'alone'), 'withHelp', (select count(*) from p where outcome = 'with_help'), 'shown', (select count(*) from p where outcome = 'shown')),
    'checkedAfter', (select count(*) from s where post_check_id is not null),
    'gain', jsonb_build_object('compared', (select count(*) from c), 'better', (select count(*) from c where post_score > pre_score), 'average', (select round(avg(post_score - pre_score), 3) from c)),
    'mixUps', jsonb_build_object('compared', (select count(*) from c where trace ->> 'reason' = 'mix_up'), 'better', (select count(*) from c where trace ->> 'reason' = 'mix_up' and post_score > pre_score)),
    'reasons', coalesce((select jsonb_object_agg(reason, n) from (select trace ->> 'reason' as reason, count(*) as n from s group by 1) r), '{}'::jsonb)
  );
$$;
revoke all on function public.teaching_kpis(integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.teaching_kpis(integer) to service_role; end if;
end $$;
