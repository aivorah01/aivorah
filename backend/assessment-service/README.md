# Assessment Engine (`/assessment`)

Short maths checks for Grades 3 to 5. It picks questions, marks answers with plain code, keeps the evidence, and works out what a student knows for each skill. Why it is built this way: [ASSESSMENT_ENGINE.md](../../docs/handover/01-overview/architecture/ASSESSMENT_ENGINE.md).

| Folder | What is in it |
|---|---|
| `domain/` | Marking, mastery, mix-up detection, question choice. No database, no network |
| `data/` | Skills, 160 starter questions, rubrics, blueprints, mastery settings |
| `llm/` | The reader for written explanations. Default `rules`: plain code, no AI, no cost |
| `services/`, `routes/v1.js`, `middleware/` | Database work, API, sign-in and rate limits |
| `docs/openapi.json` | The API contract, also served at `/assessment/openapi.json` |

## Run and test
From `backend/`: `npm install`, then in this folder:
```
npm start            # http://localhost:3025 (settings: .env.example)
npm test             # marking, mastery, reader, content
npm run test:db      # the whole API against a real Postgres in memory
npm run benchmark    # how well the reader does on 30 labelled sentences
npm run benchmark -- gemini:gemini-3.5-flash-lite   # the same with Gemini (needs GEMINI_API_KEY)
npm run benchmark -- --save     # also writes data/benchmark-report.json, which the admin page shows
npm run benchmark:mastery       # how often the mastery rules get made-up students wrong
```
Load tests for all engines are in `backend/tests/load` (`npm run load` in `backend/`, needs a throwaway Postgres on the same computer).

The pages find it through `frontend/src/config/assessmentServerUrl.ts`.

## Settings
Uses the shared `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, Firebase service account and `ADMIN_EMAILS`. No new setting is required.
- `ASSESSMENT_LLM_PROVIDER`: `rules` (default), `gemini`, `hosted` or `ollama`. `gemini` and `hosted` also need `ASSESSMENT_LLM_ALLOW_HOSTED=yes`, because children's words would leave our systems. Every AI model must be approved in `data/model-gate.json`; none is today. Without all of this the `rules` reader is used.
- `ASSESSMENT_LLM_PRICE`: US dollars for a million tokens, as `input/output`. Without it the admin page says that the cost of AI readings is not known.
- `ASSESSMENT_TEXT_RETENTION_DAYS`: written answers are erased after this many days (default 365). Scores stay.

## Release
1. Apply `0044_assessment_engine.sql` and `0045_assessment_starter_items.sql` ([runbook](../../docs/handover/03-runbooks/apply-db-migration.md)). They only add things. `0051_assessment_numbers.sql` replaces the function behind the numbers page; it keeps everything the older version returned. `0052_practice_results.sql` adds the function that lists practice test results (`/v1/practice/learners`), and `0053_practice_parts.sql` makes it return what the five bars need, and `0054_practice_curriculum.sql` adds the curriculum, which finds the chapter of a topic: apply all three (and `0055_assessment_1_6_0.sql`, which only updates the version in the registry) before this version of the service starts.
2. Deploy the backend, then open `/assessment/ready`. It must say `ready`.
3. Deploy the frontend.
4. Sign in as the platform admin, open **Skill Checks**, read the questions and approve them. Students see a skill only after enough of its questions are approved.

**Undo:** redeploy the previous backend revision and frontend. The tables can stay; nothing else uses them. To hide the feature without a deploy, choose "Stop using" on the approved questions.

## Change something
- **A question:** `POST /v1/admin/items` with the same `itemId` adds a new version. Answered versions never change.
- **Starter questions:** edit `data/item-bank.js`, run `npm run build:items`, and put the result in a **new** migration once 0045 has been applied anywhere.
- **Mastery settings:** edit `data/mastery-config.json` and raise its `version`. Results are worked out again from the evidence.
