# Teaching Engine (`/teaching`)

Reads what the Assessment Engine knows about a student, chooses what comes next, and runs short lessons with practice and hints. Plain rules, no AI. How the engines fit together: [LEARNING_ENGINES.md](../../docs/handover/01-overview/architecture/LEARNING_ENGINES.md).

| Folder | What is in it |
|---|---|
| `domain/policy.js` | The rules that choose the next step |
| `domain/practice.js` | Marks practice and opens hints |
| `services/engines.js` | The only place that calls the other engines |
| `services/lessons.js`, `routes/v1.js` | A lesson from start to finish, and the API |
| `docs/openapi.json` | The API contract |

From this folder: `npm start` (port 3027), `npm test`, `npm run test:db` (this engine alone, with stand-ins for the other two).

To change a rule, edit `policy.js` and raise its `VERSION`. Every lesson keeps the version, the reason and the evidence it was chosen with (`teaching_sessions.trace`).
