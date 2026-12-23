# Learning engines: repository audit and decisions

What was in the repository before the engines (commit `cf301055`), what was missing for the manager's brief, and what was decided. Written up on 2026-12-23. The code was built before the manager approved this plan, which is not the order the brief asks for.

## Repository map
| Folder | What it is | Technology | Runs on |
|---|---|---|---|
| `frontend/` | The app for all five roles, web and mobile | Expo, React Native, TypeScript, Jest | Vercel, from `main` |
| `backend/` | One server (`server.js`) that loads every `*-service` under its own path. 20 services before the engines, 24 now | Node 22, Express, Jest | Google Cloud Run, by `deploy.ps1` |
| `backend/ai-mentor/` | The old server. Some app calls still go to it at `aivorah.ai`, which does not answer today | Node, Python | Nowhere working |
| `database/` | Every table change as a numbered file | SQL, PGlite tests | Supabase Postgres 17 |
| `tests/e2e/` | Browser tests against the deployed app | Playwright | By hand |
| `docs/handover/` | Access, runbooks, architecture | | |

- **APIs:** REST with a Firebase sign-in token. People, schools and classes are in `users`, `schools`, `teacher_class_assignments`, `teacher_student` and `parent_children`.
- **Settings:** `.env.example` in each service; real values only in Cloud Run and Vercel.
- **Docker:** one `backend/Dockerfile` for the whole server. No Compose file.
- **CI:** workflow files exist inside `frontend/`, `database/`, `tests/e2e/` and most services. GitHub only runs workflows from the top folder, and there are none, so **no test runs by itself in this repository.**

## Test baseline
The frontend tests that fail were run again on `cf301055` and on the engines branch: the same 46 tests in the same 9 files fail in both. They are about current affairs, the schedule, worksheets, the teacher menu and published learning paths.

## Gaps found, and what happened to them
| Missing for the brief | Now |
|---|---|
| Question bank with versions, marking by code, evidence, mastery | Assessment Engine |
| Skill map with order, reviewed lessons, sources | Content Engine |
| A next step chosen from evidence, hints, remediation | Teaching Engine |
| Knowing which engine is in use, health, switching, events | Registry and gateway |
| Curriculum approved by an expert, golden data | **Still missing.** Not in the files received |
| Backups | Tool and runbook. The live project itself has **no automatic backups** |
| Tests that run by themselves on GitHub | **Still missing** |

## Plan that was followed
1. Assessment Engine: tables, marking, API, pages. Live 12:49 on 2026-12-23 (IST).
2. Content and Teaching Engines, registry, pages. Live about 13:50.
3. Signed-in test on the live website with an admin, a student, a parent and a teacher.
4. Gemini connection, backup tool, saved browser test, these documents.
5. Next: a maths teacher reads the questions and lessons, then one class tries it.

## Risks
| Risk | State |
|---|---|
| A parent can link any student by email with no proof, and then sees results too | **Open.** In `students-service`, older than the engines |
| Questions and lessons were written by Claude and read by no teacher | Closed to students until an admin approves them |
| Mastery limits are the brief's starting values | Shown as provisional to adults |
| One server runs everything: one crash stops all services | Accepted for cost. Each engine can start alone |
| Children's data sent to an AI company | Off, behind three locks: a setting, a permission setting and an approved model |

## Decisions (ADRs)

### ADR-1 Engine boundaries
**Decision:** four services with their own tables, code, version and API: `assessment`, `content`, `teaching`, `engines` (registry). They run in the existing server and talk only over HTTP and events, through the gateway.
**Why:** the brief's boundaries without the cost of four servers.
**Price:** they share one process and one release. **Checked by** `backend/tests/engines-alone.test.js`: each starts alone, and none reads another's tables or code.

### ADR-2 Technology and storage
**Decision:** Node, Expo and the existing Supabase database, with a name prefix for each engine's tables. Not FastAPI, Next.js or separate databases.
**Why:** sign-in, schools and classes are already there; a second stack needs its own hosting and sign-in.
**Price:** differs from document 02. Only naming, tests and closed access keep the tables apart, not separate database users.

### ADR-3 Contracts
**Decision:** each engine publishes a contract name (`assessment.v1`) and an OpenAPI file. The registry refuses an engine with another contract. Events carry a version in their type and are delivered at least once; the receiver ignores repeats.
**Why:** an engine can be replaced without changing the others.

### ADR-4 Evidence and mastery
**Decision:** the answer row is the evidence. Mastery is a pure function of evidence and a versioned settings file. Remembering is a separate check after 7 days.
**Why:** a result can be explained and worked out again.
**Price:** the limits are not validated.

### ADR-5 AI
**Decision:** plain code marks answers. AI may only suggest a reading of a written explanation; the teacher's score counts. The default reader is plain code. Gemini is the AI option, off until it is approved in `data/model-gate.json`.
**Why:** a wrong reading must not change a child's result. Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) do not allow apps likely to be used by people under 18, and on the free plan Google may use what is sent.

### ADR-6 Privacy
**Decision:** user ids only, no names or emails in engine tables, logs, events or AI requests. Written words are erased after 365 days. Every row belongs to one school or one family.
**Why:** the learners are children. **Price:** a student who changes school starts again.
