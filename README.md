# Aivorah

The whole Aivorah platform in one repository: the app (frontend), the services (backend) and the database.

Each folder was merged in from its own repository **with its full git history**. The code is unchanged: only where it sits in the tree is new.

```
aivorah/
├── frontend/                 Expo / React Native web app (students, teachers, parents, admins)
├── backend/                  One Node service per folder
│   ├── ai-coach-service/
│   ├── assessment-service/
│   ├── assignments-service/
│   ├── attendance-service/
│   ├── auth-service/
│   ├── bedtime-stories-service/
│   ├── challenges-service/
│   ├── content-service/
│   ├── current-affairs-service/
│   ├── daily-habits-service/
│   ├── engines-service/
│   ├── help-center-service/
│   ├── leaderboard-service/
│   ├── learning-paths-service/
│   ├── messages-service/
│   ├── parental-controls-service/
│   ├── platform-admin-service/
│   ├── profile-service/
│   ├── schedule-service/
│   ├── school-admin-service/
│   ├── students-service/
│   ├── teacher-dashboard-service/
│   ├── teaching-service/
│   ├── timetable-resources-service/
│   ├── world-and-you-service/
│   └── ai-mentor/            aivorah.ai (Cloud Run)
├── database/                 Supabase schema, migrations and scripts
├── tests/e2e/                End-to-end tests
└── docs/handover/            Overview, access, runbooks, open work
```

## Where each folder came from

| Folder | Original repository | Branch |
|---|---|---|
| `frontend/` | aivorah01/aivorah-frontend | master |
| `backend/ai-coach-service/` | aivorah01/aivorah-ai-coach-service | main |
| `backend/assessment-service/` | new in this repository | main |
| `backend/assignments-service/` | aivorah01/aivorah-assignments-service | main |
| `backend/attendance-service/` | aivorah01/aivorah-attendance-service | main |
| `backend/auth-service/` | aivorah01/aivorah-auth-service | main |
| `backend/bedtime-stories-service/` | aivorah01/aivorah-bedtime-stories-service | master |
| `backend/challenges-service/` | aivorah01/aivorah-challenges-service | main |
| `backend/content-service/`, `teaching-service/`, `engines-service/` | new in this repository | main |
| `backend/current-affairs-service/` | aivorah01/aivorah-current-affairs-service | main |
| `backend/daily-habits-service/` | aivorah01/aivorah-daily-habits-service | master |
| `backend/help-center-service/` | aivorah01/aivorah-help-center-service | main |
| `backend/leaderboard-service/` | aivorah01/aivorah-leaderboard-service | main |
| `backend/learning-paths-service/` | aivorah01/aivorah-learning-paths-service | main |
| `backend/messages-service/` | aivorah01/aivorah-messages-service_v1 | main |
| `backend/parental-controls-service/` | aivorah01/aivorah-parental-controls-service | main |
| `backend/platform-admin-service/` | aivorah01/aivorah-platform-admin-service | main |
| `backend/profile-service/` | aivorah01/aivorah-profile-service | main |
| `backend/schedule-service/` | aivorah01/aivorah-schedule-service | main |
| `backend/school-admin-service/` | aivorah01/aivorah-school-admin-service | master |
| `backend/students-service/` | aivorah01/aivorah-students-service | main |
| `backend/teacher-dashboard-service/` | aivorah01/aivorah-teacher-dashboard-service | main |
| `backend/timetable-resources-service/` | aivorah01/aivorah-timetable-resources-service | main |
| `backend/world-and-you-service/` | aivorah01/aivorah-world-and-you-service | master |
| `backend/ai-mentor/` | aivorah01/ai-mentor | master |
| `database/` | aivorah01/aivorah-db | main |
| `tests/e2e/` | aivorah01/aivorah-e2e-tests | main |
| `docs/handover/` | aivorah01/aivorah-handover | main |

## Good to know

- **Deploys still use the original repositories.** Render, Vercel and Cloud Run are connected to the repositories in the table above. To deploy from here, point each one at this repository and set its *root directory* to the folder (for example `backend/auth-service`).
- **GitHub Actions only run from the root `.github/`.** The workflow files kept inside each folder (for example `backend/learning-paths-service/.github/workflows/`) do not run here until they are moved up.
- **History:** `git log -- backend/auth-service` shows that service's commits. In older commits the files sit at the root of the tree, so use `git log --follow` on a single file.
- Each service still has its own `package.json`, `.env.example` and README. Run it from its folder as before.
