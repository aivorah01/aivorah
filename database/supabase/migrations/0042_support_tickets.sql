-- 0042_support_tickets.sql
-- Help Center tickets, saved with their replies. Until now a ticket was only
-- an email: no history, no status, and lost if the email failed.
--
-- Additive only: two new tables, RLS on, no policies, no browser grants.
-- Written by aivorah-messages-service routes/support.js (service role).

create table if not exists "public"."support_tickets" (
  "id"         uuid primary key default gen_random_uuid(),
  -- The number people see: "Ticket #12".
  "number"     bigint generated always as identity unique,
  "user_id"    uuid not null references public.users(id) on delete cascade,
  "subject"    text not null check (char_length(subject) between 1 and 200),
  -- open: waiting for the Aivorah team; answered: the team replied last.
  "status"     text not null default 'open' check (status in ('open', 'answered', 'closed')),
  "created_at" timestamptz not null default now(),
  "updated_at" timestamptz not null default now()
);
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, updated_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status, updated_at desc);

create table if not exists "public"."support_ticket_messages" (
  "id"         uuid primary key default gen_random_uuid(),
  "ticket_id"  uuid not null references public.support_tickets(id) on delete cascade,
  "author"     text not null check (author in ('user', 'team')),
  -- Which team member replied. Never sent to the user.
  "team_email" text,
  "body"       text not null check (char_length(body) between 1 and 5000),
  "created_at" timestamptz not null default now()
);
create index if not exists support_ticket_messages_ticket_idx on public.support_ticket_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;          -- no policies: service role only
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_tickets from anon, authenticated;
revoke all on public.support_ticket_messages from anon, authenticated;
