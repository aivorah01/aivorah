// Full backup of the app's data (schema "public"), and proof that it can be restored.
//   node scripts/backup.js save  <folder>   reads DATABASE_URL, writes a new folder with data.dump and manifest.json
//   node scripts/backup.js check <folder>   restores it into SCRATCH_DATABASE_URL (an EMPTY database) and compares every table
//
// Needs pg_dump, pg_restore and psql, the same major version as the database or
// newer (Supabase: 17). PG_BIN can name their folder. The database is only read
// by "save". Addresses hold a password: they are passed through the
// environment, never printed.
// The files hold children's data: see docs/handover/03-runbooks/backup-and-restore.md.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const bin = (name) => (process.env.PG_BIN ? path.join(process.env.PG_BIN, name) : name);
const sha256 = (file) => new Promise((resolve, reject) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});

/** libpq settings for one address, so the password is not visible in the process list. */
function pgEnv(url) {
  const u = new URL(url);
  const env = { ...process.env, PGHOST: decodeURIComponent(u.hostname) || u.searchParams.get('host'), PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) || 'postgres' };
  if (u.searchParams.get('sslmode')) env.PGSSLMODE = u.searchParams.get('sslmode');
  return env;
}

function run(name, args, url) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin(name), args, { env: pgEnv(url), stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', () => reject(new Error(`${name} was not found. Install the PostgreSQL client tools or set PG_BIN.`)));
    p.on('close', (code) => (code ? reject(new Error(`${name} failed: ${err.trim().slice(0, 800)}`)) : resolve()));
  });
}

/** One open psql connection, so several reads see the same moment. */
function session(url) {
  const p = spawn(bin('psql'), ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], { env: pgEnv(url), stdio: 'pipe' });
  let out = ''; let err = ''; let waiting = null; let dead = null;
  const settle = () => {
    if (!waiting) return;
    const end = out.indexOf(waiting.mark);
    if (end >= 0) { const text = out.slice(0, end).trim(); out = out.slice(end + waiting.mark.length); const w = waiting; waiting = null; w.resolve(text); } else if (dead) { const w = waiting; waiting = null; w.reject(dead); }
  };
  p.stdout.on('data', (d) => { out += d; settle(); });
  p.stderr.on('data', (d) => { err += d; });
  p.stdin.on('error', () => {});
  p.on('error', () => { dead = new Error('psql was not found. Install the PostgreSQL client tools or set PG_BIN.'); settle(); });
  p.on('close', () => { dead ||= new Error(`psql stopped: ${err.trim().slice(0, 800)}`); settle(); });
  return {
    ask: (sql) => new Promise((resolve, reject) => {
      const mark = `--done-${crypto.randomUUID()}--`;
      waiting = { mark, resolve, reject };
      if (dead) settle(); else p.stdin.write(`${sql};\n\\echo ${mark}\n`);
    }),
    end: () => p.stdin.end(),
  };
}

const quote = (name) => `"${name.replace(/"/g, '""')}"`;
const TABLES = `select coalesce(json_agg(tablename order by tablename), '[]') from pg_tables where schemaname = 'public'`;

/** Rows and a checksum for every table. The checksum does not depend on row order. */
async function describe(db) {
  await db.ask(`set timezone = 'UTC'; set datestyle = 'ISO'; set intervalstyle = 'postgres'; set bytea_output = 'hex'; set extra_float_digits = 1`);
  const tables = {};
  for (const name of JSON.parse(await db.ask(TABLES))) {
    tables[name] = JSON.parse(await db.ask(`select json_build_object('rows', count(*), 'checksum', md5(coalesce(string_agg(md5(t::text), '' order by md5(t::text)), ''))) from public.${quote(name)} t`));
  }
  return tables;
}

async function save(url, folder) {
  if (fs.existsSync(folder)) throw new Error(`${folder} exists already. Name a new folder.`);
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const db = session(url);
  try {
    await db.ask('begin isolation level repeatable read read only');
    const snapshot = await db.ask('select pg_export_snapshot()');
    const startedAt = new Date().toISOString();
    const file = path.join(folder, 'data.dump');
    await run('pg_dump', ['--format=custom', '--schema=public', '--no-owner', `--snapshot=${snapshot}`, `--file=${file}`], url);
    fs.chmodSync(file, 0o600);
    const tables = await describe(db);
    const manifest = { startedAt, finishedAt: new Date().toISOString(), sha256: await sha256(file), tables };
    fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
    return manifest;
  } finally { db.end(); }
}

// What Supabase has and an ordinary empty Postgres does not.
const STAND_INS = `do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I', r); end if;
  end loop; end $$;
  create schema if not exists extensions; create schema if not exists auth;
  create extension if not exists pgcrypto with schema extensions; create extension if not exists "uuid-ossp" with schema extensions;
  create table if not exists auth.users (id uuid primary key, email text);
  do $$ begin
    if to_regprocedure('auth.uid()') is null then create function auth.uid() returns uuid language sql as 'select null::uuid'; end if;
    if to_regprocedure('auth.jwt()') is null then create function auth.jwt() returns jsonb language sql as 'select ''{}''::jsonb'; end if;
    if to_regprocedure('auth.role()') is null then create function auth.role() returns text language sql as 'select ''service_role''::text'; end if;
  end $$`;

async function check(url, folder) {
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
  const file = path.join(folder, 'data.dump');
  if (await sha256(file) !== manifest.sha256) throw new Error('data.dump is damaged: its checksum is not the one written when it was made.');
  const db = session(url);
  try {
    if ((await db.ask(TABLES)) !== '[]') throw new Error('The scratch database already has tables. Give an empty one; nothing was changed.');
    await db.ask(STAND_INS);
    await db.ask('drop schema public');
    const t = Date.now();
    await run('pg_restore', ['--no-owner', '--exit-on-error', `--dbname=${pgEnv(url).PGDATABASE}`, file], url);
    const seconds = Math.round((Date.now() - t) / 100) / 10;
    const now = await describe(db);
    const names = [...new Set([...Object.keys(manifest.tables), ...Object.keys(now)])];
    const different = names.filter((n) => JSON.stringify(manifest.tables[n]) !== JSON.stringify(now[n]));
    return { tables: names.length, rows: Object.values(now).reduce((sum, x) => sum + x.rows, 0), different, seconds };
  } finally { db.end(); }
}

module.exports = { save, check };

if (require.main === module) {
  const [what, folder] = process.argv.slice(2);
  const [job, variable] = { save: [save, 'DATABASE_URL'], check: [check, 'SCRATCH_DATABASE_URL'] }[what] || [];
  if (!job || !folder) { console.error('Usage: node scripts/backup.js <save|check> <folder>'); process.exit(1); }
  if (!process.env[variable]) { console.error(`Set ${variable} first.`); process.exit(1); }
  job(process.env[variable], path.resolve(folder)).then((r) => {
    if (what === 'save') console.log(`Saved ${Object.keys(r.tables).length} tables, ${Object.values(r.tables).reduce((s, x) => s + x.rows, 0)} rows. Now run "check".`);
    else if (r.different.length) { console.error(`NOT the same after restoring: ${r.different.join(', ')}`); process.exitCode = 1; } else console.log(`Restored ${r.tables} tables, ${r.rows} rows in ${r.seconds} s. Every table is the same.`);
  }).catch((err) => { console.error(err.message); process.exitCode = 1; });
}
