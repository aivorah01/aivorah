-- 0046_content_engine.sql
-- Content Engine (backend/content-service): the skill map, lessons and chapters.
--
--   content_releases          one row per published skill map (skills, their
--                             micro-skills, classes and order). Never edited;
--                             exactly one is active.
--   content_lessons           versioned lessons with practice answers. Students
--                             only get 'approved' versions, through the
--                             Teaching Engine, without the answers.
--   content_chapters          textbook or syllabus chapters. source_type says
--                             whether a name was copied from a source document
--                             ('source_extracted') or is only our proposal.
--   content_chapter_concepts  many-to-many: chapters and skills.
--   content_audit             who published, approved or added what.
--
-- No personal data. Additive only. RLS on, no policies: service role only.
-- Undo: drop the five tables and the three functions; nothing else uses them.

create table if not exists public.content_releases (
  version       text primary key check (version ~ '^\d+\.\d+\.\d+$'),
  snapshot      jsonb not null,
  status        text not null default 'active' check (status in ('active', 'retired')),
  review_status text not null default 'in_review' check (review_status in ('in_review', 'approved')),
  published_by  uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index if not exists content_releases_one_active on public.content_releases (status) where status = 'active';

create table if not exists public.content_lessons (
  lesson_id      text not null,
  version        integer not null check (version > 0),
  concept_id     text not null,
  micro_skill_id text not null,
  kind           text not null check (kind in ('idea', 'see_it', 'worked', 'less_help', 'use_it')),
  title          text not null,
  goal           text not null,
  steps          jsonb not null check (jsonb_typeof(steps) = 'array'),
  provenance     text not null,
  review_status  text not null default 'in_review' check (review_status in ('in_review', 'approved', 'rejected', 'retired')),
  reviewed_by    uuid references public.users(id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now(),
  primary key (lesson_id, version)
);
create unique index if not exists content_lessons_one_approved on public.content_lessons (lesson_id) where review_status = 'approved';
create index if not exists content_lessons_concept_idx on public.content_lessons (concept_id, review_status);

create table if not exists public.content_chapters (
  id            uuid primary key default gen_random_uuid(),
  board         text not null,
  grade         smallint not null check (grade between 1 and 12),
  subject       text not null,
  title         text not null,
  source        text not null,
  source_type   text not null check (source_type in ('proposed', 'source_extracted')),
  review_status text not null default 'in_review' check (review_status in ('in_review', 'approved', 'rejected')),
  reviewed_by   uuid references public.users(id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create unique index if not exists content_chapters_once on public.content_chapters (lower(board), grade, lower(subject), lower(title)) where review_status <> 'rejected';

create table if not exists public.content_chapter_concepts (
  chapter_id uuid not null references public.content_chapters(id) on delete cascade,
  concept_id text not null,
  primary key (chapter_id, concept_id)
);

create table if not exists public.content_audit (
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
  foreach t in array array['content_releases', 'content_lessons', 'content_chapters', 'content_chapter_concepts', 'content_audit'] loop
    execute format('alter table public.%I enable row level security', t); -- no policies: service role only
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- The new skill map goes live and the old one steps back in one transaction.
create or replace function public.content_publish(p_version text, p_snapshot jsonb, p_actor uuid, p_correlation text)
returns text
language plpgsql
set search_path = public
as $$
begin
  update content_releases set status = 'retired' where status = 'active';
  insert into content_releases (version, snapshot, published_by) values (p_version, p_snapshot, p_actor);
  insert into content_audit (actor_id, action, details, correlation_id) values (p_actor, 'release_published', jsonb_build_object('version', p_version), p_correlation);
  return p_version;
end;
$$;

-- Approving a lesson version retires the approved one before it.
create or replace function public.content_review_lessons(p_lessons jsonb, p_status text, p_actor uuid, p_correlation text)
returns integer
language plpgsql
set search_path = public
as $$
declare
  changed integer;
begin
  if p_status not in ('approved', 'rejected', 'retired') then raise exception 'bad status'; end if;
  if p_status = 'approved' then
    update content_lessons l set review_status = 'retired'
      from jsonb_to_recordset(p_lessons) as x(id text, version integer)
     where l.lesson_id = x.id and l.version <> x.version and l.review_status = 'approved';
  end if;
  update content_lessons l set review_status = p_status, reviewed_by = p_actor, reviewed_at = now()
    from jsonb_to_recordset(p_lessons) as x(id text, version integer)
   where l.lesson_id = x.id and l.version = x.version and l.review_status <> p_status;
  get diagnostics changed = row_count;
  insert into content_audit (actor_id, action, details, correlation_id)
  values (p_actor, 'lessons_' || p_status, jsonb_build_object('lessons', p_lessons, 'changed', changed), p_correlation);
  return changed;
end;
$$;

create or replace function public.content_add_chapter(p_chapter jsonb, p_actor uuid, p_correlation text)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  new_id uuid;
begin
  insert into content_chapters (board, grade, subject, title, source, source_type)
  values (p_chapter ->> 'board', (p_chapter ->> 'grade')::smallint, p_chapter ->> 'subject', p_chapter ->> 'title', p_chapter ->> 'source', p_chapter ->> 'sourceType')
  returning id into new_id;
  insert into content_chapter_concepts (chapter_id, concept_id) select new_id, jsonb_array_elements_text(p_chapter -> 'conceptIds');
  insert into content_audit (actor_id, action, details, correlation_id) values (p_actor, 'chapter_added', jsonb_build_object('id', new_id), p_correlation);
  return new_id;
end;
$$;

revoke all on function public.content_publish(text, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function public.content_review_lessons(jsonb, text, uuid, text) from public, anon, authenticated;
revoke all on function public.content_add_chapter(jsonb, uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.content_publish(text, jsonb, uuid, text), public.content_review_lessons(jsonb, text, uuid, text), public.content_add_chapter(jsonb, uuid, text) to service_role;
  end if;
end $$;
