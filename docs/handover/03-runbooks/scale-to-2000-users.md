# Running with 1,000 to 2,000 people online

_Measured 2026-12-26 on one computer with a real Postgres and PostgREST, 2,000 made-up people and no network delay. The numbers compare one build with the next; they do not predict the live site exactly._

| People online | Before: notifications answer (95 of 100 within) | After |
|---|---|---|
| 500 | 46 ms | not measured |
| 1,000 | 746 ms | 13 ms |
| 2,000 | 15 s (stuck) | 17 ms |

## What changed
- **Pace.** The open app asks for news every 8 s with up to 480 people online, about 17 s with 1,000 and 33 s with 2,000. `POLLS_PER_SECOND` (default 60) sets it: `messages-service/services/pollPace.js`. When the server is in trouble the app waits longer by itself.
- **Fewer database calls.** Who a person is and who teaches them is remembered for 90 s; the live announcements for 15 s.
- **Complete lists.** Supabase gives at most 1,000 rows per answer and refuses very long id lists. `backend/shared/bigReads.js` asks for the rest in parts. `.limit()` and `.range()` still mean what they say.
- **Indexes.** Migration `0057_indexes_for_scale.sql`.

## Put it live, in this order
1. Migration 0057.
2. Backend, with `--concurrency 1000 --min-instances 1 --max-instances 1` (in `deploy.ps1`).
3. Website. An old website works with the new backend, but keeps asking every 8 s.

Keep `--max-instances 1`: open chat connections, support ticks and the pace live in memory. More than one instance needs a shared store for these first.

## Settings outside the code
Supabase free plan (no backups, 5 GB traffic a month), Vercel Hobby plan and the daily limits of the AI accounts are each too small for 1,000 people.
