# Content Engine (`/content`)

Keeps the skill map (skills, sub-concepts, small parts, learning objectives, classes and order), the lessons, and the textbook chapters linked to skills. How the engines fit together: [LEARNING_ENGINES.md](../../docs/handover/01-overview/architecture/LEARNING_ENGINES.md).

| Folder | What is in it |
|---|---|
| `domain/contracts.js` | What may be published: ids, order without loops, valid lessons |
| `data/` | The newest skill map, the first one (`releases/1.0.0.json`) and the 25 starter lessons |
| `services/content.js`, `routes/v1.js` | Database work and API |
| `docs/openapi.json` | The API contract |

From this folder: `npm start` (port 3026), `npm test`. The API tests are in `engines-service`, where all engines run together.

## Change something
- **A lesson:** `POST /v1/admin/lessons` with the same `id` adds a new version. Students in the old version finish it.
- **Starter lessons:** edit `data/lessons.js`, run `npm run build:lessons`, and put the result in a **new** migration once 0047 has been applied anywhere.
- **The skill map:** `POST /v1/admin/releases` with all skills. A skill or small part in use cannot be removed, and a map that already has sub-concepts and learning objectives cannot lose them. The Assessment Engine picks the new map up within 10 minutes.
