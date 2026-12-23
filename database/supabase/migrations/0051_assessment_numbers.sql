-- 0051_assessment_numbers.sql
-- More numbers for the Skill Checks admin page: by skill, class and kind of
-- check, where the computer scored higher or lower than the teacher, and the
-- tokens AI readings used. Nothing that was there before changes, so the older
-- backend and website keep working. No table changes. Safe to run again.

-- Counts for the admin page. Every number comes with what it is counted out of.
create or replace function public.assessment_kpis(p_days integer)
returns jsonb
language sql
stable
set search_path = public
as $$
  with r as (select * from assessment_responses where answered_at >= now() - make_interval(days => p_days)),
  marked as (
    select r.*, coalesce(substring(u.grade from '\d+'), '') as grade
      from r join users u on u.id = r.learner_id where r.verdict <> 'written'),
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
    'agreement', jsonb_build_object('compared', (select count(*) from both_read where a is not null and t is not null), 'same', (select count(*) from both_read where abs(a - t) <= 0.25),
      'computerHigher', (select count(*) from both_read where a - t > 0.25), 'computerLower', (select count(*) from both_read where t - a > 0.25)),
    'misconceptions', jsonb_build_object('checked', (select count(*) from both_read where mis is not null), 'confirmed', (select count(*) from both_read where mis)),
    'readerMs', (select jsonb_build_object('p50', percentile_cont(0.5) within group (order by (meta ->> 'latencyMs')::numeric), 'p95', percentile_cont(0.95) within group (order by (meta ->> 'latencyMs')::numeric), 'p99', percentile_cont(0.99) within group (order by (meta ->> 'latencyMs')::numeric)) from adv),
    -- Only readings by an AI model count tokens. Every reading is counted, also ones that were replaced later.
    'aiReadings', (select jsonb_build_object('total', count(*), 'busy', count(*) filter (where meta ->> 'problem' = 'busy'),
        'tokens', jsonb_build_object('input', coalesce(sum((meta -> 'tokens' ->> 'input')::bigint), 0), 'output', coalesce(sum((meta -> 'tokens' ->> 'output')::bigint), 0)))
      from assessment_evaluations where kind = 'advisory' and created_at >= now() - make_interval(days => p_days) and (meta ? 'tokens' or meta ->> 'problem' = 'busy')),
    -- The same counts, split by skill, class and kind of check.
    'byConcept', coalesce((select jsonb_agg(to_jsonb(x) order by x."conceptId") from (
        select c.concept_id as "conceptId",
               (select count(distinct learner_id) from marked where concept_id = c.concept_id) as learners,
               (select count(*) from marked where concept_id = c.concept_id) as answers,
               (select count(*) from marked where concept_id = c.concept_id and verdict = 'correct') as correct,
               (select count(*) from marked where concept_id = c.concept_id and hints_used > 0) as "withHints",
               (select count(*) from assessment_mastery where concept_id = c.concept_id and state not in ('not_started', 'insufficient_evidence')) as judged,
               (select count(*) from assessment_mastery where concept_id = c.concept_id and state in ('provisional_mastery', 'retained_mastery')) as strong
          from (select concept_id from marked union select concept_id from assessment_mastery) c) x), '[]'::jsonb),
    'byGrade', coalesce((select jsonb_agg(to_jsonb(x) order by length(x.grade), x.grade) from (
        select grade, count(distinct learner_id) as learners, count(*) as answers, count(*) filter (where verdict = 'correct') as correct from marked group by grade) x), '[]'::jsonb),
    'byPurpose', coalesce((select jsonb_agg(to_jsonb(x) order by x.purpose) from (
        select purpose, count(distinct learner_id) as learners, count(*) as answers, count(*) filter (where verdict = 'correct') as correct from marked group by purpose) x), '[]'::jsonb)
  );
$$;

revoke all on function public.assessment_kpis(integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assessment_kpis(integer) to service_role;
  end if;
end $$;

update public.engine_registry set version = '1.2.0', manifest = manifest || jsonb_build_object('version', '1.2.0')
 where engine_id = 'assessment' and base_url = 'self:/assessment' and version = '1.1.0';
