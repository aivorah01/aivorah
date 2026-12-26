-- Indexes for 1,000 to 2,000 users. These lookups run every few seconds for every
-- open app and read the whole table today. Nothing changes in the data.
create index if not exists schedule_events_student_created_idx on public.schedule_events (student_id, created_at desc);
create index if not exists schedule_events_date_idx on public.schedule_events (event_date);
create index if not exists schedule_events_created_by_idx on public.schedule_events (created_by_id);
create index if not exists assignments_class_wide_idx on public.assignments (created_at desc) where student_id is null;
create index if not exists messages_unread_idx on public.messages (recipient_email, created_at desc) where read_at is null;
create index if not exists users_school_class_idx on public.users (school_id, role, grade, section);
create index if not exists users_role_grade_idx on public.users (role, grade);
create index if not exists challenge_assignments_assigned_by_idx on public.challenge_assignments (assigned_by_id);
