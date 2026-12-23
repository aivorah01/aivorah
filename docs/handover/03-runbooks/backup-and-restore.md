# Runbook: back up the database and prove it can be restored

The live project (Test, `xmwzifxlpmgsrxgxsgan`) is on Supabase's **free plan** (checked 2026-12-23), which has no automatic backups to restore from. Until that changes, the copies made here are the only ones. A paid plan with daily backups is the better answer; keep this for an extra copy.

`database/scripts/backup.js` copies the whole `public` schema (all app data, access rules and functions). Sign-in accounts are in Firebase and files are in Cloudinary: they are not in this copy.

## What you need
- PostgreSQL client tools, version **17 or newer** (`pg_dump`, `pg_restore`, `psql`).
- The connection address: Supabase dashboard, Connect, **Session pooler**. It holds the database password. Put it in the environment, never in a file, a chat or a command you share.
- An empty Postgres for the check, for example one on your computer.

## Steps
1. **Save** (only reads the live database):
   ```bash
   cd database
   DATABASE_URL='...' node scripts/backup.js save ../../aivorah-backup-2026-12-23
   ```
2. **Prove it** by restoring into an empty database. The tool refuses a database that already has tables:
   ```bash
   SCRATCH_DATABASE_URL='postgres://postgres@localhost:5432/scratch' node scripts/backup.js check ../../aivorah-backup-2026-12-23
   ```
   It must end with `Every table is the same.` It compares the row count and a checksum of every table.
3. **Delete the scratch database.** It is a full copy of children's data.

## Keep the copy safe
- It holds real students' names, emails and answers. Store it encrypted, outside this repository, where only the people in [access-inventory.md](../02-access/access-inventory.md) can open it.
- Suggested: once a week and before every migration; keep four, delete older ones. The company has to confirm this.

## If the live database is lost
1. Stop writes: in Cloud Run, set the service's ingress to "Internal".
2. Make a **new** Supabase project. Never restore over the damaged one.
3. Restore: `pg_restore --no-owner --exit-on-error --dbname=<new address> data.dump` after `drop schema public` in the new, empty project.
4. Run the erasures again that happened after the copy was made: `assessment_audit` in the old project lists them. Otherwise data that a family asked to erase comes back.
5. Point `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` of the backend at the new project, then open `/assessment/ready`, `/content/ready`, `/teaching/ready` and `/engines/ready`.

## Tested
`database/tests/backup.test.js` saves a database with all migrations, restores it and compares. It also checks that a missing row, a damaged file and a used database are noticed, and that the engine tables stay closed to browsers. It needs a throwaway local Postgres (`PG_TEST_URL`) and is skipped without one. **A copy of the live database has not been made or restored yet.**
