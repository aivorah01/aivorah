-- Results are now also shown by subject, chapter and class. The function behind the
-- list also returns the curriculum of each test, because the chapter of a topic is
-- looked up in that curriculum's syllabus. Everything else is as in 0053.
create or replace function public.assessment_practice_tests(p_learners uuid[], p_each integer default 2)
returns jsonb language sql stable set search_path = public as $$
  with kept as (
    select id, student_id, topic, subject, grade, curriculum, score, created_at, per_question_results,
           row_number() over (partition by student_id, lower(btrim(subject)), lower(btrim(topic)), regexp_replace(lower(btrim(grade)), '^(grade|class)\s*', '')
                              order by (jsonb_typeof(per_question_results) = 'array' and per_question_results <> '[]'::jsonb) desc nulls last, created_at desc, id) as rn,
           count(*) over (partition by student_id, lower(btrim(subject)), lower(btrim(topic)), regexp_replace(lower(btrim(grade)), '^(grade|class)\s*', '')) as tests,
           max(created_at) over (partition by student_id, lower(btrim(subject)), lower(btrim(topic)), regexp_replace(lower(btrim(grade)), '^(grade|class)\s*', '')) as last_at
      from topic_attempts
     -- Rows with no questions only mark a finished lesson; they are not tests.
     where student_id = any(p_learners) and total_questions > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'student_id', student_id, 'topic', topic, 'subject', subject, 'grade', grade, 'curriculum', curriculum, 'score', score,
           'created_at', created_at, 'tests', tests, 'last_at', last_at,
           'per_question_results', case when jsonb_typeof(per_question_results) = 'array' then (
             select coalesce(jsonb_agg(jsonb_build_object(
                      'isCorrect', q -> 'isCorrect', 'attempts', q -> 'attempts', 'hintShown', q -> 'hintShown', 'checked', q -> 'checked', 'type', q -> 'type',
                      'part', q -> 'part', 'evaluation', case when q ->> 'type' = 'spoken' then jsonb_build_object('score', q #> '{evaluation,score}', 'outOf', q #> '{evaluation,outOf}') end)), '[]'::jsonb)
               from jsonb_array_elements(per_question_results) q where jsonb_typeof(q) = 'object') else '[]'::jsonb end)
         order by student_id, last_at desc, rn), '[]'::jsonb)
    from kept where rn <= greatest(1, least(p_each, 10));
$$;

revoke all on function public.assessment_practice_tests(uuid[], integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assessment_practice_tests(uuid[], integer) to service_role;
  end if;
end $$;

update public.engine_registry set version = '1.5.0', manifest = manifest || jsonb_build_object('version', '1.5.0')
 where engine_id = 'assessment' and base_url = 'self:/assessment' and version = '1.4.0';
