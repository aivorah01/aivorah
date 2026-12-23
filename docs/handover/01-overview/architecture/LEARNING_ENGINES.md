# The learning engines: how they work together

| Engine | Path | Job | Contract |
|---|---|---|---|
| Content | `/content` | Skill map, lessons, chapters, review | `content.v1` |
| Assessment | `/assessment` | Questions, marking, mastery ([more](ASSESSMENT_ENGINE.md)) | `assessment.v1` |
| Teaching | `/teaching` | Next step, lessons, practice, hints | `teaching.v1` |
| Registry | `/engines` | Which engine is in use, health, gateway, events | `registry.v1` |

## Flow
1. The student opens Skill Lessons. The Teaching Engine asks the Content Engine for the skill map and the Assessment Engine for this student's evidence, both through the gateway.
2. Fixed rules choose the next step: a check, a lesson, a memory check, an earlier skill, or wait.
3. A lesson shows an idea or picture, then practice. A wrong answer opens the next hint. After three wrong tries the solution is shown.
4. After a lesson comes a Skill Check without that help. Only the check changes mastery.
5. The finished check is announced as `assessment.completed.v1`. The Teaching Engine joins it to the lesson before it, which gives the before and after numbers.

## Rules for the next step
In this order. The first that fits wins.

| What is known | Next step |
|---|---|
| A lesson or check is open | Carry on with it |
| Strong | Wait for the memory check, or take it when it is due |
| An earlier skill is not strong yet | That skill first |
| A lesson was finished after the last check | A check |
| Nothing yet, or fewer than 4 answers | A check |
| Only a teacher's reading is missing | Wait, and the next skill opens |
| A possible mix-up | The lesson with objects and pictures for it |
| Needs hints / not accurate / does not understand / cannot use it / cannot explain | Fewer hints / step by step / the idea / stories / the idea |

The same lesson is not given twice in a row. After three lessons on one skill the page suggests asking a teacher.

## Decisions
| Decision | Why |
|---|---|
| Engines never read each other's tables | The brief asks for it. They only use versioned HTTP calls and events |
| The student's own sign-in is passed on | The Assessment Engine decides who may see what, so the rule is in one place |
| A secret made at each start marks calls between engines | Lesson answers and possible mix-ups never go to a browser |
| When the Assessment Engine is away, its last answer is used for 15 minutes and marked "not live". After that, a clear error | Mastery is never made up |
| When the Content Engine is away, the last approved content is used for a day | A lesson version never changes, so a copy is right |
| Practice marks are kept apart from mastery | Practice comes with help |
| What a student types in practice is not stored, only right or wrong | Not needed |

## Data
| Tables | Hold | Personal data | Kept |
|---|---|---|---|
| `content_*` | Skill map, lessons, chapters, who approved them | Staff user id | Always |
| `teaching_sessions`, `teaching_attempts` | Lessons taken, why, how practice went | User id | Until the account is deleted, or `DELETE /teaching/v1/admin/learners/<id>/lessons` |
| `teaching_events` | Ids of events already handled | No | Always |
| `engine_registry`, `engine_audit` | Engines and who switched them | Staff user id | Always |
| `engine_events` | Events between engines | User id | 30 days after delivery |

All closed to browsers (RLS on, no grants).

## Release
1. Apply migrations `0046` to `0049`. They only add tables. Then `0050` (skill map 1.1.0) and `0051` (more numbers): no table changes, and the older backend and website keep working with them.
2. Deploy the backend. `/content/ready`, `/teaching/ready` and `/engines/ready` must say `ready`.
3. Deploy the frontend.
4. As the platform admin, open **Skill Lessons**, read the lessons and approve them. Students see a skill once one of its lessons is approved.

**Undo:** redeploy the previous backend revision and frontend. The tables can stay.

## Known limits
- 5 maths skills for Grades 3 to 5, and 25 lessons written for this product. No teacher has read them yet, and no syllabus chapter is linked.
- The rules and their limits are first versions, not proven with students.
- Before and after marks show a change, not that the lesson caused it.
- The engines run in one server process, so the registry is ready for separate servers but does not use them.
