import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type { Server } from 'node:http';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { auth, guard, checkPw, cleanEmail, hashPw } = await import('../server/auth.ts'), express = (await import('express')).default;
let srv: Server, U = '';
before(async () => { const a = express(); a.use('/api', auth, guard, (r, w) => { w.json({ ok: r.path }); }); await new Promise<void>((ok) => { srv = a.listen(0, '127.0.0.1', () => ok()); }); U = `http://127.0.0.1:${(srv.address() as any).port}/api`; });
after(() => srv.close());
/** A browser: keeps the cookies it is given. */
const browser = () => { const jar = new Map<string, string>(); return async (path: string, o: { body?: unknown; method?: string } = {}) => { const r = await fetch(U + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { ...(o.body ? { 'Content-Type': 'application/json' } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: o.body ? JSON.stringify(o.body) : undefined }); for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/); } return { s: r.status, d: await r.json() as any }; }; };

test('passwords are stored as salted hashes', async () => { const a = await hashPw('correct horse'), b = await hashPw('correct horse'); assert.notEqual(a, b); assert.ok(!a.includes('correct')); assert.ok(await checkPw('correct horse', a)); assert.ok(!(await checkPw('wrong', a))); });
test('emails are cleaned', () => { assert.equal(cleanEmail('  A@B.co '), 'a@b.co'); assert.equal(cleanEmail('nope'), null); });
test('a visitor gets three of each, and a page already opened stays open', async () => {
  const b = browser();
  for (const i of [1, 2, 3]) assert.equal((await b(`/player/NBA%3A${i}`)).s, 200);
  const no = await b('/player/NBA%3A4'); assert.equal(no.s, 401); assert.equal(no.d.locked, 'player');
  assert.equal((await b('/player/NBA%3A2')).s, 200); assert.equal((await b('/shots/NBA%3A2/2027')).s, 200); assert.equal((await b('/shots/NBA%3A9/2027')).s, 401); assert.equal((await b('/more/NBA%3A1')).s, 200);
  for (const t of ['LAL', 'BOS', 'MIA']) assert.equal((await b(`/team/NBA/${t}`)).s, 200); assert.equal((await b('/team/nba/LAL')).s, 200); assert.equal((await b('/team/NBA/DEN')).s, 401);
  assert.deepEqual((await b('/me')).d.left, { player: 0, team: 0, game: 3 });
});
test('free views start again the next day, and never carry over', async () => {
  const b = browser(), { db } = await import('../server/db.ts');
  for (const i of [1, 2, 3]) await b(`/player/NBA%3A7${i}`); assert.equal((await b('/player/NBA%3A74')).s, 401);
  const x = (db.prepare("SELECT id,j FROM visitors WHERE j LIKE '%NBA:71%'").get() as any), put = (day?: string) => db.prepare('UPDATE visitors SET j=? WHERE id=?').run(JSON.stringify({ ...JSON.parse(x.j), day }), x.id);
  put('2020-01-01'); const m = (await b('/me')).d; assert.deepEqual(m.left, { player: 3, team: 3, game: 3 }); assert.ok(m.resets > 0 && m.resets <= 25 * 3600e3);
  assert.equal((await b('/player/NBA%3A74')).s, 200); assert.equal((await b('/me')).d.left.player, 2); assert.equal((await b('/player/NBA%3A71')).s, 200); assert.equal((await b('/me')).d.left.player, 1);
  put(undefined); assert.equal((await b('/me')).d.left.player, 3);
});
test('everything else needs an account, except the open pages', async () => { const b = browser(); for (const p of ['/leaders/NBA/2027', '/tester/NBA', '/alts/NBA/pts', '/movers/NBA', '/unknown', '/teams/NBA/2027']) assert.equal((await b(p)).s, 401, p); for (const p of ['/boot', '/slate/NBA', '/home', '/board/NBA', '/upcoming/NBA', '/status']) assert.equal((await b(p)).s, 200, p); });
test('signing up opens everything, logging out closes it, logging in opens it again', async () => {
  const b = browser(), who = { name: 'Ann', email: 'ann@example.com', password: 'longenough' };
  assert.equal((await b('/auth/signup', { body: { ...who, password: 'short' } })).d.field, 'password'); assert.equal((await b('/auth/signup', { body: who })).d.user.name, 'Ann'); assert.equal((await b('/leaders/NBA/2027')).s, 200);
  assert.equal((await b('/me/data', { method: 'PUT', body: { bets: [{ id: 'x' }], pins: [], views: [] } })).s, 200);
  await b('/auth/logout', { body: {} }); assert.equal((await b('/leaders/NBA/2027')).s, 401); assert.equal((await b('/me/data')).s, 401);
  assert.equal((await b('/auth/signup', { body: who })).s, 409); assert.equal((await b('/auth/login', { body: { ...who, password: 'wrongwrong' } })).s, 401);
  assert.equal((await b('/auth/login', { body: { ...who, email: 'ANN@example.com' } })).s, 200); assert.deepEqual((await b('/me/data')).d.bets, [{ id: 'x' }]);
});
test('changing the password logs out other browsers', async () => { const a = browser(), c = browser(), who = { name: 'Bo', email: 'bo@example.com', password: 'longenough' }; await a('/auth/signup', { body: who }); await c('/auth/login', { body: who }); assert.equal((await a('/auth/password', { body: { now: 'nope', next: 'anotherone' } })).s, 401); assert.equal((await a('/auth/password', { body: { now: who.password, next: 'anotherone' } })).s, 200); assert.equal((await c('/leaders/NBA/2027')).s, 401); assert.equal((await a('/leaders/NBA/2027')).s, 200); });
test('guessing a password gets slowed down', async () => { const a = browser(); await a('/auth/signup', { body: { name: 'Cy', email: 'cy@example.com', password: 'longenough' } }); const b = browser(); let last = 0; for (let i = 0; i < 9; i++) last = (await b('/auth/login', { body: { email: 'cy@example.com', password: `guess${i}xx` } })).s; assert.equal(last, 429); });
test('deleting an account removes it', async () => { const a = browser(), who = { name: 'Di', email: 'di@example.com', password: 'longenough' }; await a('/auth/signup', { body: who }); assert.equal((await a('/auth/delete', { body: { password: 'nope' } })).s, 401); assert.equal((await a('/auth/delete', { body: { password: who.password } })).s, 200); assert.equal((await a('/auth/login', { body: who })).s, 401); });
