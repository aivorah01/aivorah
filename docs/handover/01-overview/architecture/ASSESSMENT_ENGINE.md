# Assessment Engine: decisions, data and risks

Run and release steps: [`backend/assessment-service/README.md`](../../../../backend/assessment-service/README.md).

## Flow
1. The student opens Skill Check. The server lists the skills for their class that have enough approved questions.
2. Starting a check fixes 8 questions (5 in a memory check) and their versions. Opening it again continues the same check.
3. Each answer is marked by plain code. A written explanation is read by the `rules` reader, which only makes a suggestion and may ask one more question.
4. The answer row is the learning evidence. Mastery is worked out from all evidence, so it can be rebuilt at any time.
5. A teacher scores the explanations. Only that score counts for them.
6. A strong result opens a memory check 7 days later. Passing it gives "Strong and remembered".

## Decisions
| Decision | Why |
|---|---|
| Node service in the existing backend, not FastAPI or Next.js | The live app is Expo, Node on Cloud Run and Supabase. A second stack would need its own hosting, sign-in and deploy |
| Plain code marks answers | The brief asks for it: same answer, same mark, no cost |
| AI never sets mastery | A wrong reading must not change a child's result. Teacher scores do |
| No AI model by default | None is approved. `rules` keeps children's words inside our systems. A model needs an entry in `data/model-gate.json` before it is used |
| Gemini is the AI option, not Qwen3 8B or Phi-4-mini | Asked for on 2026-12-23. It is measured but off: Google's Gemini API terms do not allow apps for people under 18 |
| Mastery is a pure function of evidence plus a versioned settings file | Results can be explained and worked out again |
| Answer and evidence are one row | They cannot be saved apart, so no outbox is needed inside this engine |
| One tenant per school, or per student with no school | A student who changes school does not carry results to the new school |
| Questions start as `in_review` | They are generated and no curriculum expert has read them |
| At most 4 calls to an AI model at once and 12 waiting for up to 3 seconds; the rest get the `rules` reader | A slow model must not hold up a class |
| Repeated taps use `Idempotency-Key` | An answer is counted once, even when the network fails |

## Data
| Table | Holds | Personal data | Kept |
|---|---|---|---|
| `assessment_items` | Questions, versions, answer keys, review status | No | Always |
| `assessment_sessions` | One check and its question versions | User id | Until the account or evidence is erased |
| `assessment_responses` | Answers, marks, hints used | User id, the student's own words | Words 365 days, marks as above |
| `assessment_evaluations` | Reader suggestions and teacher scores, append only | Quotes from the answer | As the answer |
| `assessment_mastery` | Latest result for a student and skill | User id | As above |
| `assessment_audit` | Who approved questions or erased evidence | Staff user id | Always |

No names or emails are stored in these tables. Browsers have no access to them (RLS on, no grants).

## Numbers on the admin page
| Number | Formula |
|---|---|
| Checks finished | finished checks / started checks |
| Right answers, hints | correct (or hinted) marked answers / marked answers |
| Memory checks passed | passed / done |
| Computer agrees with teacher | same score / explanations with both scores |
| Computer scored too high, too low | more than 0.25 above (below) the teacher / explanations with both scores |
| Called strong, then forgot | memory checks not passed / memory checks done |
| Cost of AI | tokens x `ASSESSMENT_LLM_PRICE`; 0 without AI readings; "Not known" without a price |
| Mix-ups confirmed | confirmed by a teacher / checked by a teacher |

Counts are always shown, and "No data yet" is never shown as 0%.

## Risks and what stops them
| Risk | Protection | Left over |
|---|---|---|
| Reading another student's results | Token on every route; role, school and class come from the database | Linking a child needs a code sent to the student's email, or the school |
| Answer keys leaking | Never sent before the answer; tables closed to browsers | The solution is shown after answering, so students can share it |
| A student's text giving orders to an AI model | Text is cleaned and marked as data; replies must match a schema and quote the answer; no mastery effect | Test again with any new model |
| Personal data in logs | Logs hold ids and timings only, never answers or names | |
| Heavy use | 120 requests and 40 writes a minute for each user, in memory | Needs a shared store with more than one instance |

## Known limits
- Only maths, 5 skills, Grades 3 to 5. The skill list is a proposal, not taken from a CBSE or ICSE document.
- Mastery limits are starting values from the brief, not validated.
- The `rules` reader found 8 of 15 mix-ups in the 30 labelled sentences, and 2 of 9 in the 20 sentences it was not tuned on. The labels were written by the developer, not by teachers.
- Gemini found 12 of 15 mix-ups in the same sentences ([results](LEARNING_ENGINES_REFERENCE.md#ai-benchmark)). An AI reader stays off until limits are agreed and met, and its use with children is allowed in writing.
- The skill map now comes from the Content Engine; `data/content-snapshot.json` is the copy used until it answers. See [LEARNING_ENGINES.md](LEARNING_ENGINES.md).
