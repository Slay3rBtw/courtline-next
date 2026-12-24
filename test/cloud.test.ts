import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { after, before, test } from 'node:test';

/* A stand-in for Turso that speaks the same HTTP format, and real copies of the server that each start with an empty disk. */
const far = new DatabaseSync(':memory:'); let down = false, farUrl = ''; const kids = new Set<ChildProcess>();
const srv = createServer((r, w) => {
  let b = ''; r.on('data', (x) => (b += x)); r.on('end', () => {
    if (down || r.url !== '/v2/pipeline' || r.headers.authorization !== 'Bearer t0k') { w.statusCode = 503; return w.end(); }
    const results = (JSON.parse(b).requests as any[]).map((q) => { if (q.type === 'close') return { type: 'ok', response: { type: 'close' } }; try { const s = far.prepare(q.stmt.sql); s.setReturnArrays(true); return { type: 'ok', response: { type: 'execute', result: { rows: (s.all(...q.stmt.args.map((a: any) => a.value)) as unknown as any[][]).map((x) => x.map((v) => ({ type: 'text', value: String(v) }))) } } }; } catch (e) { return { type: 'error', error: { message: (e as Error).message } }; } });
    w.end(JSON.stringify({ results }));
  });
});
before(() => new Promise<void>((ok) => { srv.listen(0, '127.0.0.1', () => { farUrl = `http://127.0.0.1:${(srv.address() as any).port}`; ok(); }); }));
after(() => { for (const k of kids) k.kill('SIGKILL'); srv.closeAllConnections(); srv.close(); });

let port = 4310;
async function site(env: Record<string, string> = {}) {
  const p = String(port++), k = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, NODE_ENV: 'production', OFFLINE: '1', HOST: '127.0.0.1', PORT: p, DB_FILE: `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`, TURSO_DATABASE_URL: farUrl, TURSO_AUTH_TOKEN: 't0k', ...env }, stdio: 'ignore' }); kids.add(k);
  const U = `http://127.0.0.1:${p}/api`; for (let i = 0; ; i++) { try { await fetch(`${U}/me`); break; } catch { if (i > 150) throw new Error('The site did not start'); await new Promise((s) => setTimeout(s, 100)); } }
  const browser = () => { const jar = new Map<string, string>(); return async (path: string, body?: unknown, method = body ? 'POST' : 'GET') => { const r = await fetch(U + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), cookie: [...jar].map((x) => x.join('=')).join('; ') }, body: body ? JSON.stringify(body) : undefined }); for (const c of r.headers.getSetCookie()) { const [a, v] = c.split(';')[0].split('='); jar.set(a, v); } return { s: r.status, d: await r.json().catch(() => null) as any }; }; };
  const kill = (s: NodeJS.Signals) => new Promise<void>((ok) => { k.once('exit', () => { kids.delete(k); ok(); }); k.kill(s); });
  return { browser, kill };
}
const A = { name: 'Ann', email: 'ann@x.io', password: 'longenough1' }, bets = { bets: [{ id: 'b1' }], pins: [], views: [] };

test('accounts, bets, feedback and admin settings survive a wiped disk, even after a crash', async () => {
  const one = await site({ ADMIN_EMAIL: 'boss@x.io', ADMIN_PASSWORD: 'bosspass99' }), a = one.browser(), boss = one.browser(), shot = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 255, 7]).toString('base64');
  assert.equal((await a('/auth/signup', A)).s, 200); assert.equal((await a('/me/data', bets, 'PUT')).s, 200); assert.equal((await a('/help', { kind: 'bug', msg: 'It broke', shot })).s, 200);
  assert.equal((await boss('/auth/login', { email: 'boss@x.io', password: 'bosspass99' })).d.user.admin, true); assert.equal((await boss('/admin/site', { free: 5 }, 'PUT')).s, 200);
  await one.kill('SIGKILL');
  const two = await site(), b = two.browser(), boss2 = two.browser();
  assert.equal((await b('/me')).d.free, 5); assert.equal((await b('/auth/login', A)).s, 200); assert.deepEqual((await b('/me/data')).d, bets);
  await boss2('/auth/login', { email: 'boss@x.io', password: 'bosspass99' }); const box = (await boss2('/admin/inbox')).d; assert.equal(box[0].msgs[0].msg, 'It broke'); assert.equal(box[0].shot, 1);
  assert.equal((await b('/auth/delete', { password: A.password })).s, 200); await two.kill('SIGTERM');
  const three = await site(); assert.equal((await three.browser()('/auth/login', A)).s, 401); await three.kill('SIGTERM');
});
test('a sign-up made while the online database is down is copied once it is back', async () => {
  const one = await site(), a = one.browser(); down = true;
  assert.equal((await a('/auth/signup', { ...A, email: 'late@x.io' })).s, 200); down = false; await one.kill('SIGTERM');
  const two = await site(); assert.equal((await two.browser()('/auth/login', { ...A, email: 'late@x.io' })).s, 200); await two.kill('SIGTERM');
});
test('a site that starts while the database is down never overwrites the accounts there', async () => {
  const n = () => (far.prepare("SELECT count(*) n FROM courtline WHERE t='users'").get() as any).n, was = n(); assert.ok(was > 0);
  down = true; const one = await site(); assert.equal((await one.browser()('/auth/signup', { ...A, email: 'new@x.io' })).s, 200); down = false; await one.kill('SIGTERM'); assert.equal(n(), was);
});
test('the owner account takes the address back from someone who is not an admin', async () => {
  const one = await site(); await one.browser()('/auth/signup', { ...A, email: 'own@x.io' }); await one.kill('SIGTERM');
  const two = await site({ ADMIN_EMAIL: 'own@x.io', ADMIN_PASSWORD: 'therealone1' }); assert.equal((await two.browser()('/auth/login', { ...A, email: 'own@x.io' })).s, 401); assert.equal((await two.browser()('/auth/login', { email: 'own@x.io', password: 'therealone1' })).d.user.admin, true); await two.kill('SIGTERM');
});
