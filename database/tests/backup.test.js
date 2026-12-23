// Saves a real Postgres database, restores it into an empty one and compares.
// Needs a throwaway Postgres where databases may be created and dropped:
//   PG_TEST_URL=postgres://user@localhost:5432/postgres node --test tests/backup.test.js
// Never point it at a real project. Without PG_TEST_URL the tests are skipped.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { save, check } = require('../scripts/backup');

const URL_ = process.env.PG_TEST_URL;
const opts = { skip: URL_ ? false : 'set PG_TEST_URL to a throwaway Postgres' };
const psql = (url, args, input) => execFileSync(process.env.PG_BIN ? path.join(process.env.PG_BIN, 'psql') : 'psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', ...args, url], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const on = (name) => { const u = new URL(URL_); u.pathname = `/${name}`; return u.toString(); };
const NAMES = ['backup_src', 'backup_dst', 'backup_used'];
const KID = '10000000-0000-4000-8000-000000000001';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));

before(() => {
  if (!URL_) return;
  assert.match(new URL(URL_).hostname || 'localhost', /^(localhost|127\.0\.0\.1)$/, 'only a local Postgres');
  for (const n of NAMES) { psql(URL_, ['-c', `drop database if exists ${n}`]); psql(URL_, ['-c', `create database ${n}`]); }
  const migrations = path.join(__dirname, '..', 'supabase', 'migrations');
  const sql = fs.readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(path.join(migrations, f), 'utf8').replace(/^create extension.*$/gim, '')).join('\n');
  psql(on('backup_src'), [], `
    do $$ declare r text; begin foreach r in array array['anon', 'authenticated', 'service_role'] loop if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if; end loop; end $$;
    create schema extensions; create schema auth; create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql as 'select null::uuid'; create function auth.jwt() returns jsonb language sql as 'select ''{}''::jsonb'; create function auth.role() returns text language sql as 'select ''service_role''::text';
    ${sql}
    insert into users (id, name, email, role, grade) values ('${KID}', 'आशा', 'asha@alpha.test', 'student', 'Grade 3');
    insert into assessment_sessions (tenant_key, learner_id, concept_id, purpose, items, blueprint_version, content_version, idempotency_key) values ('learner:${KID}', '${KID}', 'math.addition.regrouping', 'diagnostic', '[]', '1', '1', 'key-00000001');
    insert into assessment_mastery (tenant_key, learner_id, concept_id, state, result, config_version) values ('learner:${KID}', '${KID}', 'math.addition.regrouping', 'developing', '{"overall":0.714,"note":"a \\"quote\\""}', '1');`);
});
after(() => { fs.rmSync(dir, { recursive: true, force: true }); if (URL_) for (const n of NAMES) psql(URL_, ['-c', `drop database if exists ${n}`]); });

test('everything comes back the same, and stays closed to browsers', opts, async () => {
  const folder = path.join(dir, 'one');
  const saved = await save(on('backup_src'), folder);
  assert.equal(saved.tables.assessment_items.rows, 160);
  assert.equal(saved.tables.content_lessons.rows, 25);
  const r = await check(on('backup_dst'), folder);
  assert.deepEqual(r.different, []);
  assert.equal(r.tables, Object.keys(saved.tables).length);
  assert.equal(psql(on('backup_dst'), ['-c', `select name || ' ' || (select result ->> 'overall' from assessment_mastery) from users`]), 'आशा 0.714');
  assert.equal(psql(on('backup_dst'), ['-c', `select count(*) from pg_tables where schemaname = 'public' and tablename ~ '^(assessment|content|teaching|engine)_' and (not rowsecurity or has_table_privilege('anon', 'public.' || tablename, 'select'))`]), '0');
  assert.equal(psql(on('backup_dst'), ['-c', `select has_function_privilege('anon', 'assessment_purge_text(integer)', 'execute')`]), 'f');
  assert.equal((fs.statSync(path.join(folder, 'data.dump')).mode & 0o077), process.platform === 'win32' ? fs.statSync(path.join(folder, 'data.dump')).mode & 0o077 : 0);
});

test('a lost row, a damaged file and a used database are all noticed', opts, async () => {
  const folder = path.join(dir, 'two');
  await save(on('backup_src'), folder);
  psql(on('backup_used'), ['-c', 'create table mine (id int)']);
  await assert.rejects(check(on('backup_used'), folder), /already has tables/);
  assert.equal(psql(on('backup_used'), ['-c', 'select count(*) from mine']), '0');

  const manifest = path.join(folder, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  psql(on('backup_used'), ['-c', 'drop table mine']);
  fs.writeFileSync(manifest, JSON.stringify({ ...m, tables: { ...m.tables, users: { ...m.tables.users, rows: 2 } } }));
  assert.deepEqual((await check(on('backup_used'), folder)).different, ['users']);

  fs.appendFileSync(path.join(folder, 'data.dump'), 'x');
  await assert.rejects(check(on('backup_used'), folder), /damaged/);
  await assert.rejects(save(on('backup_src'), folder), /exists already/);
});
