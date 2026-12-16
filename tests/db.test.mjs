import { PGlite } from '@electric-sql/pglite'; import fs from 'fs'; import { fileURLToPath } from 'url';
const db = new PGlite(); const sql = fs.readFileSync(fileURLToPath(new URL('../supabase/migrations/20261216120000_contact_messages.sql', import.meta.url)), 'utf8');
// Supabase-like setup: roles, auth.jwt(), default grants on public
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.jwt() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;`);
await db.exec(sql); await db.exec(sql); // run twice: must be safe to repeat
const R = [];
const t = async (name, role, claims, q, expect) => {
  let out;
  try { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims || {})]); if (role) await db.exec(`set role ${role}`);
    const r = await db.query(q); out = !/^\s*select/i.test(q) && r.affectedRows !== undefined && !r.rows.length ? `ok affected=${r.affectedRows}` : `ok rows=${r.rows.length}`; }
  catch (e) { out = 'ERR ' + e.message.slice(0, 70); }
  finally { await db.exec('reset role'); }
  const pass = expect instanceof RegExp ? expect.test(out) : out === expect;
  R.push(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${out}`);
};
await db.exec(`insert into public.inbox_owners values ('owner@example.com')`);
const ins = (n) => `insert into public.messages (name,email,topic,message) values ('Ada','ada@example.com','Speaking','Hello ${n}')`;
await t('server key inserts a message', 'service_role', null, ins(1), 'ok affected=1');
await t('server key inserts a second', 'service_role', null, ins(2), 'ok affected=1');
await t('public visitor cannot read', 'anon', null, 'select * from public.messages', /ERR permission denied/);
await t('public visitor cannot insert', 'anon', null, ins(3), /ERR permission denied/);
await t('public visitor cannot read owners', 'anon', null, 'select * from public.inbox_owners', /ERR permission denied/);
await t('other signed-in user sees nothing', 'authenticated', { email: 'stranger@example.com' }, 'select * from public.messages', 'ok rows=0');
await t('other signed-in user cannot mark read', 'authenticated', { email: 'stranger@example.com' }, 'update public.messages set is_read=true', 'ok affected=0');
await t('other signed-in user cannot delete', 'authenticated', { email: 'stranger@example.com' }, 'delete from public.messages', 'ok affected=0');
await t('signed-in user cannot insert', 'authenticated', { email: 'owner@example.com' }, ins(4), /ERR permission denied/);
await t('signed-in user cannot read owners list', 'authenticated', { email: 'owner@example.com' }, 'select * from public.inbox_owners', /ERR permission denied/);
await t('owner reads messages', 'authenticated', { email: 'owner@example.com' }, 'select * from public.messages', 'ok rows=2');
await t('owner email in capitals still works', 'authenticated', { email: 'Owner@Example.com' }, 'select * from public.messages', 'ok rows=2');
await t('owner marks one read', 'authenticated', { email: 'owner@example.com' }, 'update public.messages set is_read=true where id=1', 'ok affected=1');
await t('owner cannot edit message text', 'authenticated', { email: 'owner@example.com' }, "update public.messages set message='x' where id=1", /ERR permission denied/);
await t('owner deletes one', 'authenticated', { email: 'owner@example.com' }, 'delete from public.messages where id=2', 'ok affected=1');
await t('bad email rejected', 'service_role', null, "insert into public.messages (name,email,message) values ('A','not-an-email','x')", /ERR .*check constraint/);
await t('unknown topic rejected', 'service_role', null, "insert into public.messages (name,email,topic,message) values ('A','a@b.co','Spam','x')", /ERR .*check constraint/);
await t('over-long message rejected', 'service_role', null, `insert into public.messages (name,email,message) values ('A','a@b.co',repeat('x',5001))`, /ERR .*check constraint/);
await t('empty name rejected', 'service_role', null, "insert into public.messages (name,email,message) values ('','a@b.co','x')", /ERR .*check constraint/);
await t('visitor cannot run tidy-up', 'anon', null, 'select public.tidy_old_messages()', /ERR permission denied/);
await db.exec(`insert into public.messages (name,email,message,created_at,sender_hash) values ('Old','o@b.co','old',now()-interval '25 months',repeat('a',64)),('Mid','m@b.co','mid',now()-interval '40 days',repeat('b',64))`);
await t('tidy-up runs for the database owner', null, null, 'select public.tidy_old_messages()', 'ok rows=1');
const left = await db.query(`select name, sender_hash is null as cleared from public.messages order by id`);
R.push(`${JSON.stringify(left.rows) === JSON.stringify([{name:'Ada',cleared:true},{name:'Mid',cleared:true}]) ? 'PASS' : 'FAIL'}  tidy-up kept recent, removed 25-month-old, cleared old hash: ${JSON.stringify(left.rows)}`);
console.log(R.join('\n')); console.log(R.filter(x => x.startsWith('FAIL')).length + ' failed of ' + R.length);
