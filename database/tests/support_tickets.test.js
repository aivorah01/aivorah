// Runs 0042 and 0043 on PGlite: Help Center tickets and their ticks.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PGlite } = require('@electric-sql/pglite');

const MIGRATION = ['0042_support_tickets.sql', '0043_support_message_ticks.sql']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', f), 'utf8')).join('\n');
const U = '11111111-1111-4111-8111-111111111111';

test('tickets get a number and status, reject bad values, and go away with the account', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create table users (id uuid primary key, email text); insert into users values ('${U}', 'a@x.com');`);
  await db.exec(MIGRATION);
  await db.exec(MIGRATION); // safe to re-run

  const t = (await db.query(`insert into support_tickets (user_id, subject) values ('${U}', 'Help') returning *`)).rows[0];
  assert.equal(Number(t.number), 1);
  assert.equal(t.status, 'open');
  await db.query(`insert into support_ticket_messages (ticket_id, author, body) values ($1, 'user', 'It broke')`, [t.id]);
  const m = (await db.query('select delivered_at, seen_at from support_ticket_messages')).rows[0];
  assert.deepEqual(m, { delivered_at: null, seen_at: null }); // a new message is only sent
  await assert.rejects(db.query(`insert into support_ticket_messages (ticket_id, author, body) values ($1, 'robot', 'x')`, [t.id]));
  await assert.rejects(db.query(`insert into support_ticket_messages (ticket_id, author, body) values ($1, 'user', '')`, [t.id]));
  await assert.rejects(db.query(`update support_tickets set status = 'lost'`));

  const rls = (await db.query(`select bool_and(relrowsecurity) ok from pg_class where relname in ('support_tickets', 'support_ticket_messages')`)).rows[0];
  assert.equal(rls.ok, true);
  await db.query(`delete from users`);
  assert.equal((await db.query('select count(*)::int n from support_ticket_messages')).rows[0].n, 0);
});
