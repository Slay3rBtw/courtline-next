import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`; process.env.OFFLINE = '1';
const { api } = await import('../server/api.ts'), { db } = await import('../server/db.ts'), { setSite } = await import('../server/auth.ts'), { flush, pictureType } = await import('../server/admin.ts'), O = await import('../server/oauth.ts'), express = (await import('express')).default;
let srv: Server, idp: Server, U = '', M = '', next: any = null, asked: URLSearchParams | null = null;
const port = (s: Server) => `http://127.0.0.1:${(s.address() as any).port}`, listen = (s: Server) => new Promise<void>((ok) => { s.listen(0, '127.0.0.1', () => ok()); });
before(async () => {
  const a = express(); a.use('/api', api); srv = createServer(a); await listen(srv); U = `${port(srv)}/api`;
  // Stands in for Google, Apple and Discord. It answers with whatever `next` holds.
  idp = createServer((q, r) => { let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => { r.setHeader('Content-Type', 'application/json'); if (q.url === '/me') { r.end(JSON.stringify(next.me)); return; } asked = new URLSearchParams(b); r.statusCode = next.status ?? 200; r.end(JSON.stringify(next.token)); }); }); await listen(idp); M = port(idp);
  for (const p of Object.values(O.PROVIDERS)) { p.token = `${M}/token`; if (p.me) p.me = `${M}/me`; }
});
after(() => { srv.closeAllConnections(); srv.close(); idp.closeAllConnections(); idp.close(); });
beforeEach(() => { setSite({ free: 3, signups: true, notice: null }); });
const browser = () => { const jar = new Map<string, string>(); return async (path: string, o: { body?: unknown; form?: Record<string, string>; method?: string; https?: boolean } = {}) => { const r = await fetch(U + path, { redirect: 'manual', method: o.method ?? (o.body || o.form ? 'POST' : 'GET'), headers: { ...(o.body ? { 'Content-Type': 'application/json' } : {}), ...(o.https ? { 'X-Forwarded-Proto': 'https' } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }, body: o.form ? new URLSearchParams(o.form) : o.body ? JSON.stringify(o.body) : undefined }); for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); assert.match(c, /HttpOnly/); } const t = await r.text(); let d: any = t; try { d = JSON.parse(t); } catch { /* a picture or a redirect */ } return { s: r.status, d, to: r.headers.get('location') ?? '', set: r.headers.getSetCookie() }; }; };
let k = 0; const join = async (name: string) => { const b = browser(), who = { name, email: `${name.toLowerCase()}${++k}@example.com`, password: 'longenough' }, r = await b('/auth/signup', { body: who }); assert.equal(r.s, 200); return { b, who, id: r.d.user.id as number }; };
const boss = async () => { const x = await join('Boss'); db.prepare("UPDATE users SET role='admin' WHERE id=?").run(x.id); return x; };
const jwt = (c: object) => `x.${Buffer.from(JSON.stringify(c)).toString('base64url')}.y`;
/** Goes through a whole sign-in with the stand-in company. */
async function via(b: ReturnType<typeof browser>, p: string, c: any, o: { q?: string; form?: any; https?: boolean } = {}) {
  const a = await b(`/auth/via/${p}${o.q ?? ''}`, { https: o.https }), q = new URL(a.to).searchParams; if (O.PROVIDERS[p].me) next = { token: { access_token: 't' }, me: c }; else next = { token: { id_token: jwt({ iss: O.PROVIDERS[p].iss![0], aud: 'site-id', exp: Date.now() / 1000 + 600, nonce: q.get('nonce'), email_verified: true, ...c }) } };
  return p === 'apple' ? b(`/auth/via/${p}/done`, { form: { code: 'c', state: q.get('state')!, ...o.form }, https: o.https }) : b(`/auth/via/${p}/done?code=c&state=${q.get('state')}`);
}

test('only an admin can reach the admin area', async () => {
  const v = browser(), m = await join('Mem'), a = await boss();
  for (const p of ['/admin/summary', '/admin/people', '/admin/inbox', '/admin/controls', '/admin/shot/1']) { assert.equal((await v(p)).s, 404, p); assert.equal((await m.b(p)).s, 404, p); if (!p.includes('shot')) assert.equal((await a.b(p)).s, 200, p); }
  for (const [p, method] of [['/admin/site', 'PUT'], ['/admin/people/1', 'POST'], ['/admin/keys/google', 'PUT'], ['/admin/visitors/reset', 'POST'], ['/admin/jobs/Scores', 'POST'], ['/admin/inbox/1', 'POST']]) assert.equal((await m.b(p, { body: { free: 99, act: 'admin' }, method })).s, 404, p);
  assert.equal((await m.b('/me')).d.user.admin, false); assert.equal((await a.b('/me')).d.user.admin, true);
});
test('the people list never holds a password hash or a session', async () => { const a = await boss(), t = JSON.stringify((await a.b('/admin/people')).d); assert.ok(!/hash|cl_s/.test(t)); for (const x of db.prepare('SELECT id FROM sessions').all() as any[]) assert.ok(!t.includes(x.id)); for (const x of db.prepare('SELECT hash FROM users WHERE hash IS NOT NULL').all() as any[]) assert.ok(!t.includes(x.hash)); });
test('suspending logs someone out and keeps them out until restored', async () => {
  const a = await boss(), m = await join('Sus'), act = (act: string, more = {}) => a.b(`/admin/people/${m.id}`, { body: { act, ...more } });
  assert.equal((await act('suspend')).s, 200); assert.equal((await m.b('/me')).d.user, null); assert.equal((await m.b('/auth/login', { body: m.who })).s, 403); assert.equal((await act('restore')).s, 200); assert.equal((await m.b('/auth/login', { body: m.who })).s, 200);
  const pw = (await act('reset')).d.pw; assert.equal((await m.b('/me')).d.user, null); assert.equal((await m.b('/auth/login', { body: m.who })).s, 401); assert.equal((await m.b('/auth/login', { body: { ...m.who, password: pw } })).s, 200);
  assert.equal((await act('admin')).s, 200); assert.equal((await m.b('/admin/summary')).s, 200); assert.equal((await act('member')).s, 200); assert.equal((await m.b('/admin/summary')).s, 404);
  assert.equal((await act('delete')).s, 400); assert.equal((await act('delete', { confirm: m.who.email })).s, 200); assert.equal((await m.b('/me')).d.user, null);
  for (const x of ['suspend', 'member', 'delete', 'reset']) assert.equal((await a.b(`/admin/people/${a.id}`, { body: { act: x, confirm: a.who.email } })).s, 400, x);
});
test('site controls change what visitors get', async () => {
  const a = await boss(), v = browser(), put = (body: object) => a.b('/admin/site', { body, method: 'PUT' });
  assert.equal((await put({ free: 1 })).s, 200); assert.deepEqual((await v('/me')).d.left, { player: 1, team: 1, game: 1 }); await v('/player/NBA%3A1'); assert.equal((await v('/player/NBA%3A2')).s, 401); await a.b('/admin/visitors/reset', { body: {} }); assert.notEqual((await v('/player/NBA%3A2')).s, 401);
  for (const free of [-1, 1.5, 'x', 5000]) assert.equal((await put({ free })).s, 400); assert.equal((await put({ signups: false })).s, 200); assert.equal((await v('/auth/signup', { body: { name: 'N', email: 'n@example.com', password: 'longenough' } })).s, 403);
  await put({ notice: { t: 'Hello all' } }); assert.equal((await v('/site')).d.notice.t, 'Hello all'); await put({ notice: null }); assert.equal((await v('/site')).d.notice, null);
});
test('a help message reaches the inbox and the reply comes back', async () => {
  const a = await boss(), m = await join('Ask'), other = await join('Nosy'), png = Buffer.from('89504e470d0a1a0a0000', 'hex').toString('base64');
  const id = (await m.b('/help', { body: { kind: 'bug', msg: 'The <b>chart</b> is empty', page: '/nba/props', ver: '1', shot: `data:image/png;base64,${png}` } })).d.id, x = (await a.b('/admin/inbox')).d.find((y: any) => y.id === id); assert.equal(x.email, m.who.email); assert.equal(x.msgs[0].msg, 'The <b>chart</b> is empty'); assert.equal((await a.b(`/admin/shot/${id}`)).s, 200);
  await a.b(`/admin/inbox/${id}`, { body: { msg: 'Fixed now', status: 'done' } }); assert.equal((await m.b('/site')).d.replies, 1); const t = (await m.b('/help')).d[0]; assert.equal(t.status, 'done'); assert.equal(t.msgs[1].msg, 'Fixed now');
  await m.b('/help/read', { body: {} }); assert.equal((await m.b('/site')).d.replies, 0); assert.equal((await other.b('/help')).d.length, 0); assert.equal((await other.b(`/help/${id}/reply`, { body: { msg: 'hi' } })).s, 404); assert.equal((await m.b(`/help/${id}/reply`, { body: { msg: 'Still broken' } })).s, 200); assert.equal((await m.b('/help')).d[0].status, 'new');
  assert.equal((await m.b('/help', { body: { kind: 'bug', msg: 'A page pretending to be a picture', shot: Buffer.from('<svg onload=1>').toString('base64') } })).s, 400); assert.equal((await m.b('/help', { body: { kind: 'zzz', msg: 'hello' } })).s, 400);
});
test('a visitor can ask for help, and keeps the thread after signing up', async () => { const v = browser(); await v('/me'); assert.equal((await v('/help', { body: { kind: 'help', msg: 'How do I start?' } })).s, 200); assert.equal((await v('/help')).d.length, 1); await v('/auth/signup', { body: { name: 'Vi', email: 'vi@example.com', password: 'longenough' } }); assert.equal((await v('/help')).d.length, 1); assert.equal((await browser()('/help')).d.length, 0); });
test('help messages are limited', async () => { const v = browser(); await v('/me'); let s = 0; for (let i = 0; i < 11; i++) s = (await v('/help', { body: { kind: 'idea', msg: `Idea ${i}` } })).s; assert.equal(s, 429); });
test('requests and page views are counted', async () => { const a = await boss(), v = browser(), n = async () => (await a.b('/admin/summary')).d, one = await n(); await v('/me'); await v('/view', { body: { p: 'props' } }); await v('/view', { body: { p: 'home' } }); assert.equal((await v('/view', { body: { p: 'made-up' } })).s, 400); flush(); const two = await n(); assert.equal(two.today.view - one.today.view, 2); assert.equal(two.today.vis - one.today.vis, 1); assert.ok(two.today.req - one.today.req >= 3); });
test('pictures are known by their bytes', () => { assert.equal(pictureType(Buffer.from('ffd8ffe0', 'hex')), 'image/jpeg'); assert.equal(pictureType(Buffer.from('<html>')), null); });

test('Google keys are saved but never shown again, and the button follows them', async () => {
  const a = await boss(), v = browser(); assert.deepEqual((await v('/site')).d.via, []); assert.equal((await v('/auth/via/google')).to, '/login?e=off'); assert.equal((await a.b('/admin/keys/google', { body: { id: 'site-id' }, method: 'PUT' })).s, 400);
  await a.b('/admin/keys/google', { body: { id: 'site-id', secret: 'hush-hush' }, method: 'PUT' }); assert.deepEqual((await v('/site')).d.via, ['google']); assert.ok(!JSON.stringify((await a.b('/admin/controls')).d).includes('hush-hush')); const g = new URL((await v('/auth/via/google')).to); assert.equal(g.origin, 'https://accounts.google.com'); assert.equal(g.searchParams.get('code_challenge_method'), 'S256'); assert.match(g.searchParams.get('redirect_uri')!, /\/api\/auth\/via\/google\/done$/);
});
test('a new person can join with Google and come back', async () => {
  const b = browser(), c = { sub: 'g1', email: 'New@example.com', name: 'New Person' }, r = await via(b, 'google', c, { q: '?to=/nba/props' }); assert.equal(r.to, '/nba/props'); const u = (await b('/me')).d.user; assert.equal(u.email, 'new@example.com'); assert.equal(u.pw, false); assert.deepEqual(u.via, ['google']); assert.equal(asked!.get('client_secret'), 'hush-hush'); assert.ok(asked!.get('code_verifier'));
  const b2 = browser(); await via(b2, 'google', { ...c, email: 'changed@example.com' }); assert.equal((await b2('/me')).d.user.id, u.id); assert.equal((await browser()('/auth/login', { body: { email: u.email, password: 'whatever1' } })).s, 401);
  assert.equal((await b('/auth/unlink', { body: { p: 'google' } })).s, 400); assert.equal((await b('/auth/password', { body: { next: 'longenough' } })).s, 200); assert.equal((await b('/auth/unlink', { body: { p: 'google' } })).s, 200); assert.equal((await b('/auth/delete', { body: { password: 'nope' } })).s, 401);
});
test('a Google email that already has an account needs that password once', async () => {
  const m = await join('Own'), b = browser(), c = { sub: 'g2', email: m.who.email }, r = await via(b, 'google', c); assert.equal(r.to, '/login'); assert.equal((await b('/me')).d.user, null); assert.deepEqual((await b('/site')).d.link, { p: 'google', email: m.who.email });
  assert.equal((await b('/auth/login', { body: { ...m.who, password: 'wrongwrong' } })).s, 401); await b('/auth/login', { body: m.who }); const d = browser(); await via(d, 'google', c); assert.equal((await d('/me')).d.user.id, m.id);
});
test('odd answers from Google are refused', async () => {
  const bad = async (c: any, e: string) => { const b = browser(), r = await via(b, 'google', c); assert.equal(r.to, `/login?e=${e}`, JSON.stringify(c)); assert.equal((await b('/me')).d.user, null); }, ok = { sub: 'g9', email: 'g9@example.com' };
  await bad({ ...ok, aud: 'someone-else' }, 'failed'); await bad({ ...ok, iss: 'https://evil.example' }, 'failed'); await bad({ ...ok, exp: 5 }, 'failed'); await bad({ ...ok, nonce: 'old' }, 'failed'); await bad({ ...ok, email_verified: false }, 'email');
  const x = browser(), y = browser(), s = new URL((await x('/auth/via/google')).to).searchParams.get('state'); assert.equal((await y(`/auth/via/google/done?code=c&state=${s}`)).to, '/login?e=stale'); assert.equal((await x('/auth/via/google/done?code=c&state=nope')).to, '/login?e=stale');
  const z = browser(), s2 = new URL((await z('/auth/via/google')).to).searchParams.get('state'); assert.equal((await z(`/auth/via/google/done?error=access_denied&state=${s2}`)).to, '/login?e=cancel');
});
test('after logging in people stay on this site', () => { for (const x of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:1', '', '/api/auth/logout']) assert.equal(O.safePath(x), '/'); assert.equal(O.safePath('/nba/props?q=1'), '/nba/props?q=1'); });
test('Apple needs https, gets a signed secret, and answers with a form', async () => {
  const a = await boss(), { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), key = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, put = (key: string) => a.b('/admin/keys/apple', { body: { id: 'site-id', team: 'TEAM', kid: 'KID', key }, method: 'PUT' });
  assert.equal((await put('not a key')).s, 400); assert.equal((await put(key)).s, 200); const b = browser(); assert.ok(!(await b('/site')).d.via.includes('apple')); assert.ok((await b('/site', { https: true })).d.via.includes('apple'));
  const s = await b('/auth/via/apple', { https: true }); assert.ok(s.set.some((c) => /^cl_o=.*SameSite=None; Secure/.test(c)));
  const r = await via(b, 'apple', { sub: 'a1', email: 'a1@example.com', email_verified: 'true' }, { https: true, form: { user: JSON.stringify({ name: { firstName: 'Ada', lastName: 'L' } }) } }); assert.equal(r.to, '/'); assert.equal((await b('/me')).d.user.name, 'Ada L');
  const [h, p, g] = asked!.get('client_secret')!.split('.'); assert.ok(createVerify('sha256').update(`${h}.${p}`).verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(g, 'base64url'))); assert.equal(JSON.parse(Buffer.from(p, 'base64url').toString()).sub, 'site-id');
});
test('Discord only counts a confirmed email', async () => {
  const a = await boss(); await a.b('/admin/keys/discord', { body: { id: 'site-id', secret: 's' }, method: 'PUT' }); const b = browser(); assert.equal((await via(b, 'discord', { id: '7', email: 'd7@example.com', verified: false, username: 'dee' })).to, '/login?e=email'); assert.equal((await via(b, 'discord', { id: '7', email: 'd7@example.com', verified: true, username: 'dee' })).to, '/'); assert.equal((await b('/me')).d.user.name, 'dee');
});
