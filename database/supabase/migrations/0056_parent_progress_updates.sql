-- Weekly Progress Report and Progress Nudges for parents (messages-service
-- services/parentUpdates.js). Keeps every type from 0040; entity_type is 'user' (the child).
alter table "public"."notifications" drop constraint if exists "notifications_type_check";
alter table "public"."notifications" add constraint "notifications_type_check"
  check (type in ('challenge_assigned', 'assignment_assigned', 'challenge_due', 'assignment_due', 'event_scheduled',
                  'account_updated', 'class_post', 'announcement', 'assignment_feedback', 'timetable_updated',
                  'weekly_report', 'progress_nudge'));
