/** The admin area: who uses the site, what they open, the help inbox, and the controls. Counting starts with the version that added it. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { randomBytes } from 'node:crypto';
import { busy, cookies, dayOf, device, dropUser, hashPw, https, linkOf, miss, sameSite, setSite, site, userOf, visitor, type User } from './auth.ts';
import { db, newId, tx } from './db.ts';
import { health } from './http.ts';
import { jobs, runNow } from './jobs.ts';
import { doneUrl, fromEnv, PROVIDERS, ready, savedKeys, setKeys, type Keys } from './oauth.ts';
import { bump, players } from './store.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS uses(day TEXT, k TEXT, n INT, PRIMARY KEY(day,k)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS usevis(day TEXT, id TEXT, PRIMARY KEY(day,id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS adminlog(id INTEGER PRIMARY KEY, ts INT, who TEXT, what TEXT);
`);
const DAY = 864e5;
/** The day by the server's own clock, which on a home computer is the owner's day. */

/* ---------- counting ---------- */
/* Counts are kept in memory and written every few seconds, so a busy page never waits for the disk. Only totals are kept, never who opened what. */
let held = new Map<string, number>(), heldU = new Map<number, number>(); const seenToday = new Set<string>();
export const count = (k: string, n = 1) => { const x = `${dayOf()} ${k}`; held.set(x, (held.get(x) ?? 0) + n); };
export function flush() {
  if (!held.size && !heldU.size) return; const a = held, b = heldU; held = new Map(); heldU = new Map();
  tx(() => { for (const [x, n] of a) db.prepare('INSERT INTO uses VALUES(?,?,?) ON CONFLICT(day,k) DO UPDATE SET n=n+excluded.n').run(x.slice(0, 10), x.slice(11), n); for (const [u, n] of b) db.prepare('UPDATE users SET n=coalesce(n,0)+? WHERE id=?').run(n, u); });
}
setInterval(flush, 5000).unref(); setInterval(() => { seenToday.clear(); db.prepare('DELETE FROM usevis WHERE day<?').run(dayOf(Date.now() - 120 * DAY)); }, 6 * 3600e3).unref();
process.once('exit', () => { try { flush(); } catch { /* closing anyway */ } });
const SKIP = /^\/(stream|loading|admin|site)(\/|$)/;
export function counter(r: Request, w: Response, next: NextFunction) {
  const path = r.path; if (!SKIP.test(path)) w.on('finish', () => { const u = (r as any).user as User | undefined; count('req'); if (w.statusCode >= 500) count('err'); if (u) { count('req.m'); heldU.set(u.id, (heldU.get(u.id) ?? 0) + 1); } }); next();
}
const here = new Set<{ user: number | null; vis: string }>();
/** Marks someone as on the site for as long as their page holds its connection open. */
export function enter(r: Request) { const x = { user: ((r as any).user as User | undefined)?.id ?? null, vis: cookies(r).cl_v ?? '' }; here.add(x); return () => { here.delete(x); }; }

/* ---------- open to everyone ---------- */
const PAGES = new Set(['home', 'games', 'live', 'weather', 'props', 'sheet', 'combos', 'trends', 'first', 'odds', 'leaders', 'compare', 'explore', 'teams', 'power', 'defense', 'refs', 'injuries', 'stadiums', 'tester', 'alts', 'roles', 'boost', 'calc', 'model', 'bets', 'player', 'team', 'game', 'settings', 'status', 'guide', 'signup', 'login', 'help', 'admin']);
const KINDS = new Set(['bug', 'idea', 'help', 'other']), STATES = new Set(['new', 'progress', 'done']);
const json = (limit = '20kb') => express.json({ limit }), no = (w: Response, code: number, error: string, field?: string) => { w.status(code).json({ error, field }); };
const text = (x: unknown, max: number) => String(x ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
/** PNG, JPEG or WebP by its first bytes, whatever the sender calls it. */
export const pictureType = (b: Uint8Array) => (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : Buffer.from(b.subarray(0, 4)).toString() === 'RIFF' && Buffer.from(b.subarray(8, 12)).toString() === 'WEBP' ? 'image/webp' : null);
/** Whose messages these are: the account, or this browser when nobody is logged in. */
const owner = (r: Request, w: Response): [string, string | number] => { const u = (r as any).user as User | undefined; return u ? ['user', u.id] : ['visitor', visitor(r, w).id]; };
const thread = (id: number) => db.prepare('SELECT admin,msg,ts FROM helpmsg WHERE help=? ORDER BY id').all(id);

export const people = express.Router();
people.use((r, w, n) => { if (/^\/(site|view|help)(\/|$)/.test(r.path)) w.setHeader('Cache-Control', 'no-store'); n(); });
people.get('/site', (r, w) => {
  const u = (r as any).user as User | undefined, [c, v] = owner(r, w), x = linkOf(r), n = (q: string, ...a: any[]) => (db.prepare(q).get(...a) as { n: number }).n;
  w.json({ free: site.free, signups: site.signups, notice: site.notice, via: Object.keys(PROVIDERS).filter((p) => ready(p) && (p !== 'apple' || https(r))), link: x ? { p: x.p, email: x.email } : null, replies: n(`SELECT count(*) n FROM help WHERE ${c}=? AND unread=1`, v), inbox: u?.role === 'admin' ? n("SELECT count(*) n FROM help WHERE status='new'") : 0 });
});
people.post('/view', json('2kb'), (r, w) => {
  const p = String(r.body?.p ?? ''), id = String(r.body?.id ?? ''), u = (r as any).user as User | undefined; if (!PAGES.has(p)) return no(w, 400, 'Unknown page');
  count('view'); count(`pg:${p}`); if (p === 'player' && players.has(id)) count(`pl:${id}`);
  if (!u) { const v = visitor(r, w).id, d = dayOf(), k = `${d}${v}`; if (!seenToday.has(k)) { seenToday.add(k); db.prepare('INSERT OR IGNORE INTO usevis VALUES(?,?)').run(d, v); } }
  w.json({ ok: true });
});
people.get('/help', (r, w) => { const [c, v] = owner(r, w); w.json((db.prepare(`SELECT id,kind,page,status,created,updated,unread,shot IS NOT NULL shot FROM help WHERE ${c}=? ORDER BY updated DESC LIMIT 100`).all(v) as any[]).map((x) => ({ ...x, msgs: thread(x.id) }))); });
people.post('/help', json('5mb'), (r, w) => {
  const [c, v] = owner(r, w), b = r.body ?? {}, msg = text(b.msg, 4000), kind = String(b.kind), now = Date.now(), k = `h${c}${v}`, ip = `hi${r.ip}`; let shot: Buffer | null = null;
  if (!KINDS.has(kind)) return no(w, 400, 'Pick what this is about', 'kind'); if (msg.length < 3) return no(w, 400, 'Write a few words first', 'msg');
  if (busy(k, 10) || busy(ip, 30)) return no(w, 429, 'That is a lot of messages. Wait 15 minutes and try again');
  if (b.shot) { shot = Buffer.from(String(b.shot).replace(/^data:[^,]*,/, ''), 'base64'); if (!pictureType(shot) || shot.length > 3.5e6) return no(w, 400, 'The picture has to be a PNG, JPEG or WebP under 3 MB', 'shot'); }
  miss(k); miss(ip);
  const id = Number(db.prepare(`INSERT INTO help(id,${c},kind,page,ver,dev,shot,status,created,updated) VALUES(?,?,?,?,?,?,?,'new',?,?)`).run(newId(), v, kind, text(b.page, 300), text(b.ver, 20), device(r), shot, now, now).lastInsertRowid);
  db.prepare('INSERT INTO helpmsg(id,help,admin,msg,ts) VALUES(?,?,0,?,?)').run(newId(), id, msg, now); count('help'); w.json({ id });
});
people.post('/help/read', (r, w) => { const [c, v] = owner(r, w); db.prepare(`UPDATE help SET unread=0 WHERE ${c}=?`).run(v); w.json({ ok: true }); });
people.post('/help/:id/reply', json(), (r, w) => {
  const [c, v] = owner(r, w), id = Number(r.params.id), msg = text(r.body?.msg, 4000), k = `h${c}${v}`; if (!msg) return no(w, 400, 'Write a few words first'); if (busy(k, 10)) return no(w, 429, 'That is a lot of messages. Wait 15 minutes and try again');
  if (!db.prepare(`SELECT 1 FROM help WHERE id=? AND ${c}=?`).get(id, v)) return no(w, 404, 'Not found');
  miss(k); db.prepare('INSERT INTO helpmsg(id,help,admin,msg,ts) VALUES(?,?,0,?,?)').run(newId(), id, msg, Date.now()); db.prepare("UPDATE help SET status='new',updated=? WHERE id=?").run(Date.now(), id); w.json({ ok: true });
});

/* ---------- admins only ---------- */
export const admin = express.Router();
/* Everyone else gets the same answer as for a page that does not exist. */
admin.use((r, w, n) => { w.setHeader('Cache-Control', 'no-store'); if (!sameSite(r)) return no(w, 403, 'Cross-origin request blocked'); const u = userOf(r); if (u?.role !== 'admin') return no(w, 404, 'Not found'); (r as any).user = u; n(); });
const log = (r: Request, what: string) => db.prepare('INSERT INTO adminlog(id,ts,who,what) VALUES(?,?,?,?)').run(newId(), Date.now(), ((r as any).user as User).email, what);
const one = (q: string, ...a: any[]) => (db.prepare(q).get(...a) as { n: number | null } | undefined)?.n ?? 0;
admin.get('/summary', (_r, w) => {
  flush(); const now = Date.now(), today = dayOf(), days = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return dayOf(+d); }), k = (d: string, x: string) => one('SELECT n FROM uses WHERE day=? AND k=?', d, x);
  const top = (p: string, n: number) => db.prepare('SELECT substr(k,4) k,sum(n) n FROM uses WHERE k LIKE ? AND day>=? GROUP BY 1 ORDER BY 2 DESC LIMIT ?').all(`${p}:%`, days[0], n) as { k: string; n: number }[], seen = (db.prepare('SELECT j FROM visitors').all() as { j: string }[]).map((x) => JSON.parse(x.j));
  w.json({
    now: { members: new Set([...here].filter((x) => x.user).map((x) => x.user)).size, visitors: new Set([...here].filter((x) => !x.user).map((x) => x.vis)).size },
    accounts: one('SELECT count(*) n FROM users'), week: one('SELECT count(*) n FROM users WHERE created>?', now - 7 * DAY), signedIn: one('SELECT count(DISTINCT user) n FROM sessions WHERE exp>?', now), active7: one('SELECT count(*) n FROM users WHERE seen>?', now - 7 * DAY),
    visitors: { total: seen.length, used: seen.filter((x) => x.day === today && (['player', 'team', 'game'] as const).some((q) => (x[q]?.length ?? 0) >= site.free)).length },
    today: { req: k(today, 'req'), view: k(today, 'view'), err: k(today, 'err'), vis: one('SELECT count(*) n FROM usevis WHERE day=?', today) },
    total: { req: one("SELECT sum(n) n FROM uses WHERE k='req'"), view: one("SELECT sum(n) n FROM uses WHERE k='view'"), since: (db.prepare('SELECT min(day) d FROM uses').get() as { d: string | null }).d },
    help: { new: one("SELECT count(*) n FROM help WHERE status='new'"), progress: one("SELECT count(*) n FROM help WHERE status='progress'"), total: one('SELECT count(*) n FROM help') },
    days: days.map((d) => ({ d, req: k(d, 'req'), view: k(d, 'view'), vis: one('SELECT count(*) n FROM usevis WHERE day=?', d) })),
    pages: top('pg', 8), players: top('pl', 8).map((x) => ({ ...x, name: players.get(x.k)?.name ?? x.k })), jobs, health, at: now,
  });
});
admin.get('/people', (_r, w) => {
  flush(); const now = Date.now(), on = new Set([...here].map((x) => x.user)), via = db.prepare('SELECT user,provider FROM idents').all() as { user: number; provider: string }[], ses = db.prepare('SELECT user,seen,dev FROM sessions WHERE exp>? ORDER BY seen DESC').all(now) as { user: number; seen: number | null; dev: string | null }[];
  w.json((db.prepare("SELECT id,name,email,role,off,created,seen,n,hash IS NOT NULL pw,json_array_length(json_extract(data,'$.bets')) bets FROM users ORDER BY coalesce(seen,created) DESC").all() as any[]).map((u) => ({ ...u, on: on.has(u.id), via: via.filter((x) => x.user === u.id).map((x) => x.provider), ses: ses.filter((x) => x.user === u.id).map(({ seen, dev }) => ({ seen, dev })) })));
});
admin.post('/people/:id', json(), async (r, w) => {
  const id = Number(r.params.id), act = String(r.body?.act), me = (r as any).user as User, u = db.prepare('SELECT id,email,role FROM users WHERE id=?').get(id) as User | undefined; if (!u) return no(w, 404, 'That account is gone');
  if (id === me.id && ['suspend', 'member', 'delete', 'reset'].includes(act)) return no(w, 400, 'You cannot do that to your own account here');
  const out = () => db.prepare('DELETE FROM sessions WHERE user=?').run(id);
  if (act === 'suspend') { db.prepare('UPDATE users SET off=1 WHERE id=?').run(id); out(); log(r, `Suspended ${u.email}`); }
  else if (act === 'restore') { db.prepare('UPDATE users SET off=0 WHERE id=?').run(id); log(r, `Restored ${u.email}`); }
  else if (act === 'logout') { out(); log(r, `Logged ${u.email} out everywhere`); }
  else if (act === 'admin') { db.prepare("UPDATE users SET role='admin' WHERE id=?").run(id); log(r, `Made ${u.email} an admin`); }
  else if (act === 'member') { db.prepare('UPDATE users SET role=NULL WHERE id=?').run(id); log(r, `Removed ${u.email} as an admin`); }
  else if (act === 'reset') { const pw = randomBytes(9).toString('base64url'); db.prepare('UPDATE users SET hash=? WHERE id=?').run(await hashPw(pw), id); out(); log(r, `Reset the password of ${u.email}`); return void w.json({ ok: true, pw }); }
  else if (act === 'delete') { if (String(r.body?.confirm ?? '').trim().toLowerCase() !== u.email) return no(w, 400, 'Type the email of the account to confirm'); dropUser(id); log(r, `Deleted ${u.email}`); }
  else return no(w, 400, 'Unknown action');
  w.json({ ok: true });
});
admin.get('/inbox', (_r, w) => { w.json((db.prepare('SELECT h.id,h.kind,h.page,h.ver,h.dev,h.status,h.created,h.updated,h.shot IS NOT NULL shot,u.name,u.email FROM help h LEFT JOIN users u ON u.id=h.user ORDER BY h.updated DESC LIMIT 500').all() as any[]).map((x) => ({ ...x, msgs: thread(x.id) }))); });
admin.get('/shot/:id', (r, w) => { const x = db.prepare('SELECT shot FROM help WHERE id=?').get(Number(r.params.id)) as { shot: Uint8Array | null } | undefined, t = x?.shot && pictureType(x.shot); if (!t) return no(w, 404, 'Not found'); w.type(t).setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); w.send(Buffer.from(x!.shot!)); });
admin.post('/inbox/:id', json(), (r, w) => {
  const id = Number(r.params.id), msg = text(r.body?.msg, 4000), st = r.body?.status == null ? null : String(r.body.status), x = db.prepare('SELECT status FROM help WHERE id=?').get(id) as { status: string } | undefined; if (!x) return no(w, 404, 'Not found'); if (st && !STATES.has(st)) return no(w, 400, 'Unknown status');
  if (r.body?.remove === true) { db.prepare('DELETE FROM helpmsg WHERE help=?').run(id); db.prepare('DELETE FROM help WHERE id=?').run(id); log(r, `Deleted help message ${id}`); return void w.json({ ok: true }); }
  if (msg) db.prepare('INSERT INTO helpmsg(id,help,admin,msg,ts) VALUES(?,?,1,?,?)').run(newId(), id, msg, Date.now());
  db.prepare('UPDATE help SET status=?,updated=?,unread=CASE WHEN ? THEN 1 ELSE unread END WHERE id=?').run(st ?? (msg && x.status === 'new' ? 'progress' : x.status), Date.now(), msg ? 1 : 0, id); w.json({ ok: true });
});
admin.get('/controls', (r, w) => { w.json({ site, https: https(r), via: Object.entries(PROVIDERS).map(([p, x]) => { const k = savedKeys(p), saved = !!k && x.need.every((f) => k[f]); return { p, name: x.name, need: x.need, on: ready(p), saved, env: fromEnv(p), url: doneUrl(r, p), id: k?.id ?? '', team: k?.team ?? '', kid: k?.kid ?? '', secret: !!(k?.secret || k?.key) }; }), jobs: Object.keys(jobs), log: db.prepare('SELECT ts,who,what FROM adminlog ORDER BY id DESC LIMIT 60').all() }); });
admin.put('/site', json(), (r, w) => {
  const b = r.body ?? {};
  if (b.free != null) { const n = Number(b.free); if (!Number.isInteger(n) || n < 0 || n > 1000) return no(w, 400, 'Free views must be a whole number from 0 to 1000'); if (n !== site.free) { setSite({ free: n }); log(r, `Set free views to ${n}`); } }
  if (typeof b.signups === 'boolean' && b.signups !== site.signups) { setSite({ signups: b.signups }); log(r, b.signups ? 'Opened sign-ups' : 'Closed sign-ups'); }
  if (b.notice !== undefined) { const t = text(b.notice?.t, 300); setSite({ notice: t ? { id: Date.now(), t, tone: b.notice.tone === 'warn' ? 'warn' : 'info' } : null }); log(r, t ? `Posted a notice: ${t}` : 'Took the notice down'); }
  bump('live'); w.json({ site });
});
admin.post('/visitors/reset', (r, w) => { db.exec('DELETE FROM visitors'); log(r, 'Gave every visitor their free views back'); w.json({ ok: true }); });
admin.put('/keys/:p', json(), (r, w) => {
  const p = String(r.params.p); if (!Object.hasOwn(PROVIDERS, p)) return no(w, 404, 'Not found'); const P = PROVIDERS[p], old = savedKeys(p), k: Keys = { id: '' };
  if (r.body?.off === true) { setKeys(p, null); log(r, `Turned off ${P.name} sign-in`); bump('live'); return void w.json({ ok: true }); }
  for (const f of P.need) { const v = String(r.body?.[f] ?? '').trim().slice(0, 4000) || (f === 'secret' || f === 'key' ? old?.[f] : ''); if (!v) return no(w, 400, 'Fill in every box', f); k[f] = v; }
  try { setKeys(p, k); } catch { return no(w, 400, 'That does not look like the .p8 key file from Apple', 'key'); }
  log(r, `Set up ${P.name} sign-in`); bump('live'); w.json({ ok: true });
});
admin.post('/jobs/:name', (r, w) => { const n = String(r.params.name); if (!runNow(n)) return no(w, 409, 'That is already running, or does not exist'); log(r, `Started a refresh: ${n}`); w.json({ ok: true }); });
