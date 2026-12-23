# Learning engines: reference

Data, numbers, threats, AI benchmark and test report for the four engine services. How they work: [LEARNING_ENGINES.md](LEARNING_ENGINES.md). Why: [LEARNING_ENGINES_AUDIT.md](LEARNING_ENGINES_AUDIT.md).

## Data dictionary
Ids are UUIDs unless a text id is shown. Every table is closed to browsers. `tenant_key` is `school:<id>`, or `learner:<id>` for a student with no school. `correlation_id` joins one request across services.

### Assessment Engine
| Table | Columns that need explaining |
|---|---|
| `assessment_items` | One question version: `item_id` + `version`. `concept_id`, `micro_skill_id`: what it asks about. `type`: integer, decimal, fraction, mcq, division, unit, explain. `dimension`: accuracy, conceptual, application or reasoning. `unfamiliar`: a new kind of situation. `answer`, `hints`, `solution`: never sent early. `misconceptions`: wrong answer → mix-up id. `provenance`: where it came from. `review_status`: in_review, approved, rejected, retired |
| `assessment_sessions` | One check. `purpose`: diagnostic, check or retention. `items`: the exact question versions, in order. `hints_used`: opened hints for each question. `blueprint_version`, `content_version`: the plan and skill map it used |
| `assessment_responses` | One answer, which is the evidence. `verdict`: correct, partial, incorrect, skipped, written. `score`: 0 to 1, empty for written ones. `prompted`: explained only after a second question. `answer`, `follow_up_answer`: **the student's words**, cleaned |
| `assessment_evaluations` | Readings of a written answer. `kind`: advisory (computer) or teacher. `evaluation`: the result. `meta`: reader, attempts, time, wait and tokens |
| `assessment_mastery` | Latest result. `state`: not_started, insufficient_evidence, developing, provisional_mastery, retained_mastery, retention_not_confirmed. `result`: the five scores and what is missing. `retention_due_at`: when the memory check opens |
| `assessment_audit` | `action` and `details` of approvals and erasures, `actor_id`: the staff member |

### Content Engine
| Table | Columns that need explaining |
|---|---|
| `content_releases` | One published skill map. `snapshot`: skills, sub-concepts, small parts, learning objectives, classes and order. One is `active` |
| `content_lessons` | One lesson version. `kind`: idea, see_it, worked, less_help, use_it. `steps`: text, pictures and practice **with answers** |
| `content_chapters` | A textbook chapter. `source_type`: `source_extracted` (copied from a named source) or `proposed` |
| `content_chapter_concepts` | Which chapters and skills belong together |
| `content_audit` | As above |

### Teaching Engine
| Table | Columns that need explaining |
|---|---|
| `teaching_sessions` | One lesson taken. `trace`: the rule, reason and evidence that chose it. `practice`: for each question alone, with_help or shown. `pre_score`, `post_score`: share right in the check before and after. `post_check_id`: that later check |
| `teaching_attempts` | One practice try: `verdict` and `hints_open`. What was typed is not kept |
| `teaching_events` | Ids of events already handled |

### Registry
| Table | Columns that need explaining |
|---|---|
| `engine_registry` | `engine_id`, `base_url`, `contract`, `version`, `manifest` (what it says it can do), `status`, `verified_at` |
| `engine_events` | `payload` (ids and marks, no names), `deliveries` for each receiver, `delivered`, `attempts` |
| `engine_audit` | Who added, switched or turned off an engine |

How long each is kept: [ASSESSMENT_ENGINE.md](ASSESSMENT_ENGINE.md#data) and [LEARNING_ENGINES.md](LEARNING_ENGINES.md#data).

## What each number means
All cover the last N days chosen on the page, except the mastery states, which are the current ones. An empty base shows "No data yet". These are counts of use, not proof that children learn better.

| Number | Top / bottom | Take care |
|---|---|---|
| Checks finished | finished / started checks | A check still open counts as not finished |
| Right answers | correct / marked answers | Written answers are not in it. Harder questions lower it |
| Answers with a hint | with a hint / marked answers | |
| Memory checks passed | passed / done | Only students who came back |
| Explanations read by a teacher | with a teacher score / written answers | |
| Computer could not judge | no reading / written answers | High is safer than guessing |
| Computer agrees with teacher | within 0.25 / answers with both scores | The teacher sees the suggestion first, which can raise it |
| Mix-ups confirmed | teacher said yes / teacher said yes or no | A sample chosen by teachers |
| Practice alone | first try, no hint / practice questions in finished lessons | |
| Better after a lesson | later check higher / lessons with a check before and after | Does not prove that the lesson caused it |

| Computer scored too high (too low) | more than 0.25 above (below) the teacher / answers with both scores | Few answers have both |
| Called strong, then forgot | memory check not passed / memory checks done | A sign of false mastery, not proof: the student may have learnt it and forgotten |
| Cost of AI | tokens x price | 0 when no AI reads. Not known without a price |
| By skill, class and kind of check | the same counts, split. Strong is out of students with enough answers | The class is the one the student is in now |

**In the brief but not measured:** share of the syllabus covered (no approved syllabus), false mastery and false failure with real students (needs an expert's judgement; [made-up students](#mastery-rules-on-made-up-students) only), availability and response times of the live server (only in Cloud Run's own charts).

## Threat model
What is protected: children's answers and results, answer keys, and what children are taught.

| Threat | What stops it | Test |
|---|---|---|
| A student, parent, teacher or school reads another's results | Role, school, class and child links come from the database on every request; an unknown student looks the same as a forbidden one | Assessment and Engines API tests; the browser journey |
| A teacher or student acts as admin | Only addresses in `ADMIN_EMAILS` reach admin routes | SEC-002 and "only the platform admin…" |
| A user without a school | Staff are refused; a student gets a private space | "staff without a school are refused" |
| Answers read from the network | Keys, solutions and unopened hints stay on the server | "answer keys… never reach the browser early" |
| The same request sent twice | `Idempotency-Key`; one row per question | "the same key gives the same check" |
| A student's text gives orders to an AI | Such text is never sent; the rest is fenced as data; replies need the exact format and the child's own words as proof; no effect on mastery | LLM-002 to LLM-005 |
| Personal data in logs or AI requests | Names, emails, phones and links are removed; logs hold ids and times | SEC-006, "sends cleaned words" |
| A secret in an answer or log | Errors are general; keys go in headers, not addresses | `engines-alone.test.js`, "the key is never in the address" |
| A false engine or event | Fixed list of hosts, https, contract check, and a secret between engines made at each start | SEC-005, "at an allowed address" |
| A slow AI model holds everyone up | 4 calls at once, 12 waiting, then plain code | "a busy model" and the load test |
| Too many requests | 120 a minute for each user, fewer for writing | "too many requests are slowed down" |
| Loss of the database | [Backup runbook](../../03-runbooks/backup-and-restore.md) | `backup.test.js` |

**Left over:** `profile-service` can create a student or add a role without a sign-in check. Rate limits are in memory, so they do not add up over several servers. Anyone with the Supabase service key can read everything. This is not a compliance certificate.

## AI benchmark
2026-12-23, `npm run benchmark`, 30 made-up sentences labelled by the developer, not by teachers. No child's words were used. It shows which reader is better on these sentences, not how good it is with real children.

| | Plain code (used today) | Gemini 3.5 Flash-Lite, run 1 | Run 2 |
|---|---|---|---|
| Sentences read | 30 of 30 | 30 of 30 | 26 of 30, 4 times too busy |
| Mix-ups found (recall) | 8 of 15 | 12 of 15 | 12 of 14 |
| Right when it named one (precision) | 8 of 9 | 12 of 12 | 12 of 12 |
| Found in the 20 new sentences | 2 of 9 | 7 of 9 | 7 of 9 |
| Judged when it should not | 0 of 5 | 1 of 5 | 1 of 3 |
| Said "can't tell" when it could judge | 9 of 25 | 0 of 25 | 0 of 23 |
| Time, middle / 95 of 100 | under 1 / 2 ms | 2.7 / 5.6 s | 2.3 / 5.3 s |
| Words in / out (tokens) | none | 13,409 / 5,074 | 11,657 / 4,536 |

- **Gemini 3.6 Flash and 3.8 Flash gave no result:** they were too busy, and the key's free plan allows 20 requests a day for 3.6 Flash.
- **Accuracy** (right mix-up, or rightly none): plain code 22 of 30, Gemini 27 of 30 and 24 of 26. F1: 0.67, 0.89 and 0.92. The admin page shows all of this under **Skill Checks, AI test results**.
- **Cost** was not measured: the key is on the free plan.
- **Release gate: closed.** No limits are agreed, no teacher has checked the labels, and Google's terms do not allow use by children.
- Qwen3 8B and Phi-4-mini were replaced by Gemini at the owner's request on 2026-12-23 and were never run.

## Mastery rules on made-up students
`npm run benchmark:mastery`: 6 kinds of students with a known ability, 1,000 of each, judged by the real rules. It assumes a teacher scored every written answer. It shows how the rules behave, not how real children do.

| | After 2 checks | 3 | 4 |
|---|---|---|---|
| Called strong, but is not (false mastery) | 232 of 4,000 (6%) | 209 of 4,000 (5%) | 216 of 4,000 (5%) |
| Called not yet, but is strong (false failure) | 208 of 2,000 (10%) | 149 of 2,000 (8%) | 144 of 2,000 (7%) |
| Not enough answers to judge | 783 of 6,000 (13%) | 610 of 6,000 (10%) | 597 of 6,000 (10%) |

Nearly all false mastery is the "nearly there" student (right 70% of the time): about 1 in 5 of them is called strong. Raising the limits would lower this and raise false failure. A maths teacher should decide.
Memory check: still knows it but failed 44 of 1,000 (4%); forgot it but passed 87 of 1,000 (9%).

## Load test
2026-12-23, `npm run load` in `backend`: 4 x Intel(R) Xeon(R) Processor @ 2.30GHz, Node 22.24.0, Postgres on the same computer. The callers ran on it too. No network delay and no real AI model, so **these numbers do not predict the live server**; they compare one build with the next. No targets were agreed, so none are given. Times are the middle / 95 of 100 / 99 of 100, in milliseconds.

**Learners at once.** Each opens the learning path, takes a whole check and sees the next step.

| Learners | Requests | Errors | Requests a second | Marked answer | Start check | Next step | Most waiting for one of 10 database connections |
|---|---|---|---|---|---|---|---|
| 20 | 240 | 0 | 252 | 42 / 53 / 56 | 57 / 70 / 72 | 44 / 61 / 63 | 16 |
| 50 | 600 | 0 | 472 | 73 / 83 / 87 | 147 / 186 / 191 | 186 / 260 / 266 | 117 |
| 100 | 1,200 | 0 | 521 | 126 / 155 / 162 | 281 / 331 / 338 | 300 / 478 / 495 | 196 |

**Content:** 50 callers, 3,750 reads, 0 errors, 1,378 a second. One skill: 36 / 48 / 135.

**Database connections.** 60 learners at once. The connections were always in use, so the database is the limit. More connections helped only a little on this computer.

| Connections | Errors | Requests a second | Marked answer | Most waiting |
|---|---|---|---|---|
| 2 | 0 | 509 | 81 / 98 / 101 | 181 |
| 5 | 0 | 485 | 72 / 103 / 108 | 179 |
| 10 | 0 | 643 | 66 / 77 / 79 | 189 |
| 20 | 0 | 689 | 55 / 71 / 76 | 141 |

**Written answers with a pretend AI model** that takes 400 ms. Marking a sum uses no model and takes about 1.58 microseconds, without the database.

| Case | Answers | Read by the model | Read by plain code instead | Most calls at once | Wait in line | Whole reading |
|---|---|---|---|---|---|---|
| 10 at once | 10 | 10 | none | 4 | 408 / 813 / 813 | 813 / 1215 / 1215 |
| 100 at once | 100 | 16 | 84 busy | 4 | 407 / 1212 / 1212 | 3 / 1212 / 1614 |
| One every 150 ms | 60 | 60 | none | 3 | 0 / 0 / 0 | 402 / 404 / 407 |
| Model gives errors, 40 at once | 40 | 0 | 8 unavailable, 8 cooling down, 24 busy | 4 | none served | 1 / 2217 / 2217 |
| Model never answers, 40 at once | 40 | 0 | 4 timeout, 36 busy | 4 | none served | 1 / 4303 / 4304 |

Every answer was read by someone. Tokens are counted for each reading; the cost needs a price, and the pretend model has none.

**When something is away.** 40 learners at once.

| Away | What learners get |
|---|---|
| Content Engine away, seen before | 40 x 200 |
| Assessment Engine away, seen before | 40 x 200 |
| Assessment Engine away, never seen | 40 x 503 |
| Teaching Engine away: checks go on | 360 x 200, 40 x 201 |
| database away | 40 x 500 |
| database back | 40 x 200 |

`503` and `500` come as a short, clean message. One person sending 200 requests at once: 120 answered, 80 asked to wait with a time, and someone else was served normally.

## Test report
2026-12-23, late evening, on one Linux computer with Node 22, after the gaps in documents 03, 09, 12 and 14 were built.

| Command | Where | Result |
|---|---|---|
| `npm test`, `npm run test:db` | `backend/assessment-service` | 152 passed, 29 passed |
| `npm test` | `backend/content-service` | 25 passed |
| `npm test`, `npm run test:db` | `backend/teaching-service` | 47 passed, 11 passed |
| `npm run test:db` | `backend/engines-service` | 28 passed |
| `npm test` | `backend` | 8 passed |
| `npm run load` with `LOAD_PG_URL` | `backend` | All checks held, see above |
| `npm test` with `PG_TEST_URL` | `database` | 151 passed (all migrations from an empty database, backup and restore) |
| `npm run learning:build`, `npm run learning` | `tests/e2e` | 1 journey passed in Chrome, now with the new admin pages |
| `npx jest` for the engine pages | `frontend` | 27 passed |
| `npx tsc --noEmit` | `frontend` | **24 errors**, none new |

Not run: the full frontend suite after this change, the main browser suite in `tests/e2e` (it needs its own test accounts), a load test on the live server, a restore of the live database.

## Acceptance points of the master brief
| Point | State |
|---|---|
| Each engine starts and is tested alone | Yes, `engines-alone.test.js` |
| Gateway routes; registry adds, checks, turns off and replaces engines; wrong contracts are refused | Yes |
| No engine reads another's tables | Yes, tested |
| Schools are kept apart | Yes |
| Marking gives the same result every time | Yes |
| AI can say "can't tell"; marking works when AI is down | Yes |
| Enough evidence before mastery; remembering is separate | Yes |
| No paid AI key needed | Yes |
| Student and admin pages work | Yes, also signed in on the live website |
| Three separately deployed services | **Partly.** Separate versions and APIs, one shared release |
| Full test suite passes | **Partly.** All engine tests pass. The 46 older frontend tests were fixed; the full frontend suite was not run again after this change |
| Approved content | **No.** Needs the manager and a maths teacher |

## Backlog
1. A maths teacher reads the questions, lessons and benchmark labels.
2. Add sign-in checks to `profile-service` (create a student, add a role).
3. Paid Supabase plan or weekly backups, and one real restore.
4. A workflow in the top folder so tests run on every change.
5. A written answer about AI and children before any AI reader is switched on.
6. The approved curriculum and golden data; more skills and classes.
