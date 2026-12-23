# Aivorah backend

One server runs all the services in this folder. Each service keeps its own folder, routes and tests, and is reached under its own path:

`POST /auth/user/sync` → `auth-service`, route `/user/sync`

| File | What it does |
|---|---|
| `server.js` | Starts the server and sends each path to its service |
| `package.json` | One install for every service (npm workspaces) |
| `Dockerfile` | The Cloud Run image, including Chrome for Word uploads |
| `deploy.ps1` | Deploys to Cloud Run and checks all services |

## Run it
```
npm install
npm start        # http://localhost:4000/health
npm test         # checks every service is reachable
```
Settings go in `backend/.env` (never in git). Set `BACKGROUND_JOBS=off` locally so your PC does not process the live upload queue.

Settings are shared by all services. Three have their own value for one service: `ASSIGNMENTS_GEMINI_API_KEY`, `ASSIGNMENTS_GEMINI_MODEL` and `BEDTIME_ELEVENLABS_API_KEY`.

## Deploy
```powershell
.\deploy.ps1 -ProjectId <project-id>
```
It uploads this folder from your PC, and reads settings from `%USERPROFILE%\aivorah-cloud-run-env\aivorah-backend.env`.

## Good to know
- It runs as **one instance**, because live chat connections are kept in memory. Move them to a shared store before raising `--max-instances`.
- `current-affairs-service` is not loaded: its API is in `world-and-you-service`. `ai-mentor` is the old app, with its own deploy.
- `assessment-service`, `content-service`, `teaching-service` and `engines-service` are new here and never ran on Render. See their READMEs.
- Add a service: create `<name>-service/` exporting its Express app from `index.js`, then add `<name>` to `SERVICES` in `server.js`.
