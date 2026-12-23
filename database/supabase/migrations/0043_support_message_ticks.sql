-- Support message ticks: sent (one tick), delivered (two), seen (two, green).
-- Additive only. Apply BEFORE deploying the messages service that reads these.
alter table public.support_ticket_messages add column if not exists "delivered_at" timestamptz;
alter table public.support_ticket_messages add column if not exists "seen_at" timestamptz;
