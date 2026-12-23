-- 0044_assessment_engine.sql
-- Assessment Engine (backend/assessment-service): question bank, checks,
-- answers, explanation reviews and mastery.
--
--   assessment_items        versioned questions with server-only answer keys.
--                           Learners only get 'approved' versions.
--   assessment_sessions     one check: the exact question versions it used.
--   assessment_responses    one answer to one question. This row IS the
--                           learning evidence, so an answer and its evidence
--                           can never be saved apart.
--   assessment_evaluations  what the reader (advisory) and the teacher said
--                           about a written explanation. Append only.
--   assessment_mastery      latest computed result per learner and concept.
--                           Can always be rebuilt from the evidence.
--   assessment_audit        who approved questions or erased evidence.
--
-- tenant_key is 'school:<id>' or, for a student with no school, 'learner:<id>'.
-- No names or emails are stored. Rows go when the user account is deleted.
-- Additive only. RLS on, no policies, no browser grants: service role only.
-- Undo: drop the six tables and the three functions below; nothing else uses them.

create table if not exists public.assessment_items (
  item_id        text not null,
  version        integer not null check (version > 0),
  concept_id     text not null,
  micro_skill_id text not null,
  type           text not null check (type in ('integer', 'decimal', 'fraction', 'mcq', 'division', 'unit', 'explain')),
  dimension      text not null check (dimension in ('accuracy', 'conceptual', 'application', 'reasoning')),
  unfamiliar     boolean not null default false,
  difficulty     smallint not null default 1 check (difficulty between 1 and 3),
  prompt         text not null check (char_length(prompt) between 1 and 600),
  options        jsonb,
  answer         jsonb not null,
  hints          jsonb not null default '[]'::jsonb,
  -- Wrong option id or wrong answer -> misconception id.
  misconceptions jsonb not null default '{}'::jsonb,
  solution       text not null,
  provenance     text not null,
  review_status  text not null default 'in_review' check (review_status in ('in_review', 'approved', 'rejected', 'retired')),
  reviewed_by    uuid references public.users(id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now(),
  primary key (item_id, version)
);
create unique index if not exists assessment_items_one_approved on public.assessment_items (item_id) where review_status = 'approved';
create index if not exists assessment_items_concept_idx on public.assessment_items (concept_id, review_status);

create table if not exists public.assessment_sessions (
  id                uuid primary key default gen_random_uuid(),
  tenant_key        text not null check (tenant_key ~ '^(school|learner):.+'),
  learner_id        uuid not null references public.users(id) on delete cascade,
  concept_id        text not null,
  purpose           text not null check (purpose in ('diagnostic', 'check', 'retention')),
  status            text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  -- [{ itemId, version }] in the order asked.
  items             jsonb not null,
  -- itemId -> hints opened.
  hints_used        jsonb not null default '{}'::jsonb,
  blueprint_version text not null,
  content_version   text not null,
  idempotency_key   text not null check (char_length(idempotency_key) between 8 and 100),
  created_at        timestamptz not null default now(),
  completed_at      timestamptz,
  constraint assessment_sessions_idempotency_key unique (learner_id, idempotency_key)
);
create unique index if not exists assessment_sessions_one_open on public.assessment_sessions (tenant_key, learner_id, concept_id) where status = 'in_progress';
create index if not exists assessment_sessions_learner_idx on public.assessment_sessions (learner_id, concept_id, created_at desc);

create table if not exists public.assessment_responses (
  id               uuid primary key default gen_random_uuid(),
  session_id       uuid not null references public.assessment_sessions(id) on delete cascade,
  tenant_key       text not null check (tenant_key ~ '^(school|learner):.+'),
  learner_id       uuid not null references public.users(id) on delete cascade,
  concept_id       text not null,
  item_id          text not null,
  item_version     integer not null,
  purpose          text not null check (purpose in ('diagnostic', 'check', 'retention')),
  dimension        text not null check (dimension in ('accuracy', 'conceptual', 'application', 'reasoning')),
  unfamiliar       boolean not null default false,
  -- Written explanations are stored with names, emails and phone numbers removed.
  answer           text,
  follow_up_answer text,
  -- 'written' = an explanation: no automatic score.
  verdict          text not null check (verdict in ('correct', 'partial', 'incorrect', 'skipped', 'written')),
  score            numeric(4,3) check (score between 0 and 1),
  reason           text,
  hints_used       smallint not null default 0 check (hints_used >= 0),
  prompted         boolean not null default false,
  misconception_id text,
  idempotency_key  text not null check (char_length(idempotency_key) between 8 and 100),
  correlation_id   text,
  answered_at      timestamptz not null default now(),
  foreign key (item_id, item_version) references public.assessment_items (item_id, version),
  -- A question counts once per check, however many times it is sent.
  constraint assessment_responses_once unique (session_id, item_id),
  check ((verdict = 'written') = (score is null))
);
create index if not exists assessment_responses_learner_idx on public.assessment_responses (learner_id, concept_id, answered_at desc);
create index if not exists assessment_responses_written_idx on public.assessment_responses (tenant_key, answered_at desc) where verdict = 'written';

create table if not exists public.assessment_evaluations (
  id            uuid primary key default gen_random_uuid(),
  response_id   uuid not null references public.assessment_responses(id) on delete cascade,
  kind          text not null check (kind in ('advisory', 'teacher')),
  -- advisory: the agreed LLM evaluation format. teacher: { score, misconceptionConfirmed }.
  evaluation    jsonb not null,
  -- advisory only: provider, attempts, fallback, latencyMs, rubricVersion.
  meta          jsonb not null default '{}'::jsonb,
  reviewer_id   uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists assessment_evaluations_response_idx on public.assessment_evaluations (response_id, created_at desc);

create table if not exists public.assessment_mastery (
  tenant_key       text not null,
  learner_id       uuid not null references public.users(id) on delete cascade,
  concept_id       text not null,
  state            text not null check (state in ('not_started', 'insufficient_evidence', 'developing', 'provisional_mastery', 'retained_mastery', 'retention_not_confirmed')),
  result           jsonb not null,
  config_version   text not null,
  retention_due_at timestamptz,
  computed_at      timestamptz not null default now(),
  primary key (tenant_key, learner_id, concept_id)
);

create table if not exists public.assessment_audit (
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
  foreach t in array array['assessment_items', 'assessment_sessions', 'assessment_responses', 'assessment_evaluations', 'assessment_mastery', 'assessment_audit'] loop
    execute format('alter table public.%I enable row level security', t); -- no policies: service role only
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Approve, reject or retire question versions. Approving a version retires the
-- approved one before it, in the same transaction.
create or replace function public.assessment_review_items(p_items jsonb, p_status text, p_actor uuid, p_correlation text)
returns integer
language plpgsql
set search_path = public
as $$
declare
  changed integer;
begin
  if p_status not in ('approved', 'rejected', 'retired') then raise exception 'bad status'; end if;
  if p_status = 'approved' then
    update assessment_items i set review_status = 'retired'
      from jsonb_to_recordset(p_items) as x("itemId" text, version integer)
     where i.item_id = x."itemId" and i.version <> x.version and i.review_status = 'approved';
  end if;
  update assessment_items i set review_status = p_status, reviewed_by = p_actor, reviewed_at = now()
    from jsonb_to_recordset(p_items) as x("itemId" text, version integer)
   where i.item_id = x."itemId" and i.version = x.version and i.review_status <> p_status;
  get diagnostics changed = row_count;
  insert into assessment_audit (actor_id, action, details, correlation_id)
  values (p_actor, 'items_' || p_status, jsonb_build_object('items', p_items, 'changed', changed), p_correlation);
  return changed;
end;
$$;

-- Removes the words of old written explanations; scores and results stay.
create or replace function public.assessment_purge_text(p_days integer)
returns integer
language plpgsql
set search_path = public
as $$
declare
  changed integer;
begin
  if p_days < 30 then raise exception 'keep at least 30 days'; end if;
  with old as (
    update assessment_responses set answer = null, follow_up_answer = null
     where verdict = 'written' and answer is not null and answered_at < now() - make_interval(days => p_days)
    returning id
  ), quotes as (
    update assessment_evaluations e
       set evaluation = e.evaluation || '{"evidence": [], "misconception_hypotheses": []}'::jsonb
      from old where e.response_id = old.id and e.kind = 'advisory'
  )
  select count(*) into changed from old;
  return changed;
end;
$$;

-- Counts for the admin page. Every number comes with what it is counted out of.
create or replace function public.assessment_kpis(p_days integer)
returns jsonb
language sql
stable
set search_path = public
as $$
  with r as (select * from assessment_responses where answered_at >= now() - make_interval(days => p_days)),
  adv as (select distinct on (e.response_id) e.* from assessment_evaluations e join r on r.id = e.response_id where e.kind = 'advisory' order by e.response_id, e.created_at desc),
  tea as (select distinct on (e.response_id) e.* from assessment_evaluations e join r on r.id = e.response_id where e.kind = 'teacher' order by e.response_id, e.created_at desc),
  both_read as (
    select (adv.evaluation -> 'rubric_scores' ->> 'explanation_reasoning')::numeric as a, (tea.evaluation ->> 'score')::numeric as t,
           (tea.evaluation ->> 'misconceptionConfirmed')::boolean as mis
      from adv join tea using (response_id))
  select jsonb_build_object(
    'answers', jsonb_build_object('total', (select count(*) from r where verdict <> 'written'), 'correct', (select count(*) from r where verdict = 'correct'), 'withHints', (select count(*) from r where verdict <> 'written' and hints_used > 0)),
    'checks', jsonb_build_object('started', (select count(*) from assessment_sessions where created_at >= now() - make_interval(days => p_days)), 'completed', (select count(*) from assessment_sessions where created_at >= now() - make_interval(days => p_days) and status = 'completed')),
    'learners', (select count(distinct learner_id) from r),
    'states', coalesce((select jsonb_object_agg(state, n) from (select state, count(*) as n from assessment_mastery group by state) s), '{}'::jsonb),
    'memoryChecks', jsonb_build_object(
      'due', (select count(*) from assessment_mastery where (state = 'provisional_mastery' and retention_due_at <= now()) or state in ('retained_mastery', 'retention_not_confirmed')),
      'done', (select count(*) from assessment_mastery where state in ('retained_mastery', 'retention_not_confirmed')),
      'passed', (select count(*) from assessment_mastery where state = 'retained_mastery')),
    'explanations', jsonb_build_object('total', (select count(*) from adv), 'notJudged', (select count(*) from adv where evaluation ->> 'evaluation_status' <> 'evaluated'), 'fallback', (select count(*) from adv where (meta ->> 'fallback')::boolean), 'teacherRead', (select count(*) from tea)),
    'agreement', jsonb_build_object('compared', (select count(*) from both_read where a is not null and t is not null), 'same', (select count(*) from both_read where abs(a - t) <= 0.25)),
    'misconceptions', jsonb_build_object('checked', (select count(*) from both_read where mis is not null), 'confirmed', (select count(*) from both_read where mis)),
    'readerMs', (select jsonb_build_object('p50', percentile_cont(0.5) within group (order by (meta ->> 'latencyMs')::numeric), 'p95', percentile_cont(0.95) within group (order by (meta ->> 'latencyMs')::numeric), 'p99', percentile_cont(0.99) within group (order by (meta ->> 'latencyMs')::numeric)) from adv)
  );
$$;

revoke all on function public.assessment_review_items(jsonb, text, uuid, text) from public, anon, authenticated;
revoke all on function public.assessment_purge_text(integer) from public, anon, authenticated;
revoke all on function public.assessment_kpis(integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assessment_review_items(jsonb, text, uuid, text), public.assessment_purge_text(integer), public.assessment_kpis(integer) to service_role;
  end if;
end $$;
