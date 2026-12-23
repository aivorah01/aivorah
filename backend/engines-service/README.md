# Engine registry and gateway (`/engines`)

Knows which engine does which job, checks its health, sends calls to it, and passes events between engines. How the engines fit together: [LEARNING_ENGINES.md](../../docs/handover/01-overview/architecture/LEARNING_ENGINES.md).

| Part | What it does |
|---|---|
| `/v1/route/<engine>/...` | Sends the call to the engine in use. 10 s limit; reads and calls with an idempotency key are tried up to 3 times; an engine that fails 3 times in a row rests for 15 s |
| `/v1/events` | Delivers an event once to each engine that accepts it |
| `/v1/admin/engines` | List, add, switch, turn off. An engine is refused when its `GET /version` does not offer the contract the job needs |

From this folder: `npm start` (port 3028), `npm run test:db` (all engines together).

## Replace an engine
1. Put its host in `ENGINE_ALLOWED_HOSTS` (https only), or run it on this server.
2. Admin page **Skill Lessons**, tab **Engines**: Add another engine. It is checked but not used yet.
3. Choose **Use this one**. It is checked again, then takes over. The old one stays in the list, so going back is one tap.
