/** Accounts, sessions, and the free views a visitor gets before signing up. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db, kvGet, kvSet, newId } from './db.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT, hash TEXT, created INT, data TEXT);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INT, exp INT) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS s_user ON sessions(user);
CREATE TABLE IF NOT EXISTS visitors(id TEXT PRIMARY KEY, j TEXT, ts INT) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS idents(provider TEXT, sub TEXT, user INT, created INT, PRIMARY KEY(provider,sub)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS i_user ON idents(user);
CREATE TABLE IF NOT EXISTS help(id INTEGER PRIMARY KEY, user INT, visitor TEXT, kind TEXT, page TEXT, ver TEXT, dev TEXT, shot BLOB, status TEXT, created INT, updated INT, unread INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS helpmsg(id INTEGER PRIMARY KEY, help INT, admin INT, msg TEXT, ts INT);
CREATE INDEX IF NOT EXISTS hm_help ON helpmsg(help);
`);
/** Adds a column that older databases do not have yet. */
const column = (t: string, c: string, def: string) => { if (!(db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).some((x) => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
column('users', 'role', 'TEXT'); column('users', 'off', 'INT DEFAULT 0'); column('users', 'seen', 'INT'); column('users', 'n', 'INT DEFAULT 0'); column('sessions', 'seen', 'INT'); column('sessions', 'dev', 'TEXT');

/** What the admin can change about the whole site. */
export interface Site { free: number; signups: boolean; notice: { id: number; t: string; tone: 'info' | 'warn' } | null }
export const site: Site = { free: 3, signups: true, notice: null, ...kvGet<Partial<Site>>('site') };
export const setSite = (p: Partial<Site>) => { Object.assign(site, p); kvSet('site', site); };
export type Kind = 'player' | 'team' | 'game';
export interface User { id: number; email: string; name: string; role: string | null }
type Seen = { day: string } & Record<Kind, string[]>;
const DAY = 864e5, KEEP = 60 * DAY, derive = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>, sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPw(p: string) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(p, salt, 64)).toString('hex')}`; }
export async function checkPw(p: string, h: string) { const [s, k] = h.split(':'), a = Buffer.from(k, 'hex'), b = await derive(p, Buffer.from(s, 'hex'), 64); return a.length === b.length && timingSafeEqual(a, b); }
export const cleanEmail = (x: unknown) => { const e = String(x ?? '').trim().toLowerCase(); return e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null; };
const blank = hashPw(randomBytes(12).toString('hex'));

export const https = (r: Request) => r.secure || r.headers['x-forwarded-proto'] === 'https';
export const cookies = (r: Request) => Object.fromEntries(String(r.headers.cookie ?? '').split(';').map((x) => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
export const put = (r: Request, w: Response, k: string, v: string, ms: number, opts?: { partition?: boolean }) => w.append('Set-Cookie', `${k}=${v}; Path=/; HttpOnly; ${https(r) ? `SameSite=None; Secure${opts?.partition === false ? '' : '; Partitioned'}` : 'SameSite=Lax'}; Max-Age=${Math.floor(ms / 1000)}`);
export const clearCookie = (r: Request, w: Response, k: string) => { put(r, w, k, '', 0, { partition: false }); if (https(r)) put(r, w, k, '', 0, { partition: true }); };
/** False when another website sent this change. The cookies also work inside Google AI Studio's frame, so they cannot stop that by themselves. */
export const sameSite = (r: Request) => { if (['GET', 'HEAD', 'OPTIONS'].includes(r.method) || !r.headers.origin) return true; try { return new URL(r.headers.origin).host === String(r.headers['x-forwarded-host'] ?? r.headers.host ?? '').split(',')[0].trim(); } catch { return false; } };
export function userOf(r: Request): User | null {
  const t = cookies(r).cl_s; if (!t) return null;
  const now = Date.now(), u = db.prepare('SELECT u.id,u.email,u.name,u.role,s.seen FROM sessions s JOIN users u ON u.id=s.user WHERE s.id=? AND s.exp>? AND u.off=0').get(sha(t), now) as (User & { seen: number | null }) | undefined;
  if (!u) return null;
  if (now - (u.seen ?? 0) > 60e3) { db.prepare('UPDATE sessions SET seen=? WHERE id=?').run(now, sha(t)); db.prepare('UPDATE users SET seen=? WHERE id=?').run(now, u.id); }
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}
/** "Chrome on Mac", from what the browser says about itself. */
export const device = (r: Request) => { const a = String(r.headers['user-agent'] ?? ''), b = /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Firefox|FxiOS/.test(a) ? 'Firefox' : /Chrome|CriOS/.test(a) ? 'Chrome' : /Safari/.test(a) ? 'Safari' : 'Browser', o = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Mac OS/.test(a) ? 'Mac' : /Windows/.test(a) ? 'Windows' : /Linux/.test(a) ? 'Linux' : ''; return o ? `${b} on ${o}` : b; };
/** Starts a session, finishes a waiting Google or Apple link, and moves help messages sent before logging in to the account. */
export const open = (r: Request, w: Response, user: number, opts?: { partition?: boolean }) => {
  const t = randomBytes(32).toString('hex'), now = Date.now(), v = cookies(r).cl_v; db.prepare('INSERT INTO sessions(id,user,exp,seen,dev) VALUES(?,?,?,?,?)').run(sha(t), user, now + KEEP, now, device(r)); put(r, w, 'cl_s', t, KEEP, opts);
  db.prepare('UPDATE users SET seen=? WHERE id=?').run(now, user); if (v) db.prepare('UPDATE help SET user=?,visitor=NULL WHERE visitor=?').run(user, v); finishLink(r, w, user);
};

/* Someone arrives from Google with an email that already has an account. Nobody checked that email at sign-up, so they log in to that account once before the two are joined. */
const links = new Map<string, { p: string; sub: string; email: string; exp: number }>();
export const waitLink = (r: Request, w: Response, p: string, sub: string, email: string, opts?: { partition?: boolean }) => { const t = randomBytes(24).toString('hex'); links.set(t, { p, sub, email, exp: Date.now() + 15 * 60e3 }); put(r, w, 'cl_l', t, 15 * 60e3, opts); };
export const linkOf = (r: Request) => { const x = links.get(cookies(r).cl_l ?? ''); return x && x.exp > Date.now() ? x : null; };
function finishLink(r: Request, w: Response, user: number) {
  const x = linkOf(r); if (!x) return; const u = db.prepare('SELECT email FROM users WHERE id=?').get(user) as { email: string }; if (u.email !== x.email) return;
  db.prepare('INSERT OR IGNORE INTO idents VALUES(?,?,?,?)').run(x.p, x.sub, user, Date.now()); links.delete(cookies(r).cl_l); clearCookie(r, w, 'cl_l');
}
/** Makes an account. `hash` is null for people who joined with Google, Apple or Discord. */
export const addUser = (email: string, name: string, hash: string | null) => Number(db.prepare('INSERT INTO users(id,email,name,hash,created,data) VALUES(?,?,?,?,?,?)').run(newId(), email, name, hash, Date.now(), '{}').lastInsertRowid);
/** The owner's account, from ADMIN_EMAIL and ADMIN_PASSWORD, for hosts without a command line. Emails are not verified, so whoever holds that address without being an admin loses it. An account that is already an admin is left alone, password included. */
export async function ownerAccount() {
  const email = cleanEmail(process.env.ADMIN_EMAIL), pw = process.env.ADMIN_PASSWORD ?? ''; if (!email || !pw) return;
  if (pw.length < 8) { console.warn('ADMIN_PASSWORD needs at least 8 characters'); return; }
  const role = () => (db.prepare('SELECT id,role FROM users WHERE email=?').get(email) as { id: number; role: string | null } | undefined); if (role()?.role === 'admin') return;
  const hash = await hashPw(pw), u = role(), id = u?.id ?? addUser(email, 'Admin', hash);
  if (u) for (const t of ['sessions', 'idents']) db.prepare(`DELETE FROM ${t} WHERE user=?`).run(id);
  db.prepare("UPDATE users SET role='admin',off=0,hash=? WHERE id=?").run(hash, id);
}
/** Reads the site's settings again after they were replaced from outside. */
export const readSite = () => { Object.assign(site, { free: 3, signups: true, notice: null }, kvGet<Partial<Site>>('site')); };
export const dropUser = (id: number) => { db.prepare('DELETE FROM helpmsg WHERE help IN (SELECT id FROM help WHERE user=?)').run(id); for (const [t, c] of [['help', 'user'], ['sessions', 'user'], ['idents', 'user'], ['users', 'id']]) db.prepare(`DELETE FROM ${t} WHERE ${c}=?`).run(id); };
/** Everything the browser may know about its own account. */
export const mine = (u: User) => { const h = db.prepare('SELECT hash IS NOT NULL pw FROM users WHERE id=?').get(u.id) as { pw: number }; return { id: u.id, name: u.name, email: u.email, admin: u.role === 'admin', pw: !!h.pw, via: (db.prepare('SELECT provider FROM idents WHERE user=? ORDER BY 1').all(u.id) as { provider: string }[]).map((x) => x.provider) }; };

/** The day where the server runs. Free views start again when it changes. */
export const dayOf = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Milliseconds until that happens. */
const newDay = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return +d - Date.now(); };
const none = (): Seen => ({ day: dayOf(), player: [], team: [], game: [] });
/** What this visitor has opened today. The id cookie is set on first contact. */
export function visitor(r: Request, w: Response): { id: string; seen: Seen } {
  let id = (r as any).cv ?? cookies(r).cl_v;
  if (!/^[0-9a-f]{32}$/.test(id ?? '')) { id = randomBytes(16).toString('hex'); put(r, w, 'cl_v', id, 365 * DAY); }
  (r as any).cv = id;
  const x = db.prepare('SELECT j FROM visitors WHERE id=?').get(id) as { j: string } | undefined;
  const old = x && (JSON.parse(x.j) as Partial<Seen>);
  return { id, seen: old && old.day === dayOf() ? { ...none(), ...old } : none() };
}
export const leftOf = (s: Seen) => ({ player: Math.max(0, site.free - s.player.length), team: Math.max(0, site.free - s.team.length), game: Math.max(0, site.free - s.game.length) });
/** Opens one page for a visitor, or says no when the free ones are gone. Coming back to a page the same day never costs a second view. */
export function unlock(seen: Seen, kind: Kind, id: string): 'had' | 'new' | null { if (seen[kind].includes(id)) return 'had'; if (seen[kind].length >= site.free) return null; seen[kind].push(id); return 'new'; }

const OPEN = /^\/(boot|slate|upcoming|foe|allow|home|injuries|tags|status|loading|stream|me|auth|site|view|help)(\/|$)/, TRIM = /^\/(board|trends)\//;
const VIEW: [RegExp, Kind, (m: RegExpExecArray) => string][] = [
  [/^\/(?:player|shots|assists|more|fieldmap|playerwx)\/([^/]+)/, 'player', (m) => m[1]], [/^\/hist\/[^/]+\/([^/]+)\//, 'player', (m) => m[1]],
  [/^\/team\/([^/]+)\/([^/]+)/, 'team', (m) => `${m[1].toUpperCase()}:${m[2]}`], [/^\/(?:lineups|arenaof)\/([^/]+)/, 'team', (m) => `NBA:${m[1]}`],
  [/^\/(?:game|flow|pairs|arena|weather(?!\/week))\/([^/]+)/, 'game', (m) => m[1]],
];
/** Runs before every data route. Members pass; visitors get the open pages, trimmed lists and their free views. */
export function guard(r: Request, w: Response, next: NextFunction) {
  w.setHeader('Vary', 'Cookie');
  const u = userOf(r); let path = r.path; try { path = decodeURIComponent(path); } catch { w.status(400).json({ error: 'Bad address' }); return; } (r as any).user = u;
  if (u) return next();
  (r as any).trim = TRIM.test(path);
  if (OPEN.test(path) || TRIM.test(path)) return next();
  for (const [x, kind, id] of VIEW) {
    const m = x.exec(path); if (!m) continue;
    const v = visitor(r, w), ok = unlock(v.seen, kind, id(m));
    if (!ok) { w.setHeader('Cache-Control', 'no-store'); w.status(401).json({ locked: kind, error: `You have opened your ${site.free} free ${kind}s for today` }); return; }
    if (ok === 'new') db.prepare('INSERT OR REPLACE INTO visitors VALUES(?,?,?)').run(v.id, JSON.stringify(v.seen), Date.now());
    return next();
  }
  w.setHeader('Cache-Control', 'no-store'); w.status(401).json({ locked: 'page', error: 'This page needs a free account' });
}
export const access = (r: Request) => ((r as any).user ? 'm' : 'v');

/* A few wrong passwords are fine. A stream of them from one place, or against one account, has to wait. */
const tries = new Map<string, { n: number; t: number }>(), WAIT = 15 * 60e3;
export const busy = (k: string, max: number) => { const x = tries.get(k); if (x && Date.now() - x.t > WAIT) tries.delete(k); return (tries.get(k)?.n ?? 0) >= max; };
export const miss = (k: string) => { const x = tries.get(k); tries.set(k, x ? { n: x.n + 1, t: x.t } : { n: 1, t: Date.now() }); };
setInterval(() => { for (const [k, x] of tries) if (Date.now() - x.t > WAIT) tries.delete(k); db.prepare('DELETE FROM sessions WHERE exp<?').run(Date.now()); db.prepare('DELETE FROM visitors WHERE ts<?').run(Date.now() - 365 * DAY); }, 3600e3).unref();

export const auth = express.Router();
const body = express.json({ limit: '20kb' }), no = (w: Response, code: number, error: string, field?: string) => { w.status(code).json({ error, field }); };
const me = (r: Request, w: Response) => { const u = userOf(r); (r as any).user = u; return u ? { user: mine(u) } : { user: null, free: site.free, left: leftOf(visitor(r, w).seen), resets: newDay() }; };
auth.use((r, w, n) => { w.setHeader('Cache-Control', 'no-store'); if (!sameSite(r)) return no(w, 403, 'Cross-origin request blocked'); n(); });
auth.get('/me', (r, w) => { w.json(me(r, w)); });
auth.post('/auth/signup', body, async (r, w) => {
  const email = cleanEmail(r.body?.email), pw = String(r.body?.password ?? ''), name = String(r.body?.name ?? '').trim().slice(0, 60), ip = `s${r.ip}`;
  if (!site.signups) return no(w, 403, 'New accounts are closed right now');
  if (!name) return no(w, 400, 'Tell us what to call you', 'name');
  if (!email) return no(w, 400, 'That does not look like an email address', 'email');
  if (pw.length < 8 || pw.length > 200) return no(w, 400, 'Use at least 8 characters', 'password');
  if (busy(ip, 20)) return no(w, 429, 'Too many accounts from here. Try again in 15 minutes');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) { miss(ip); return no(w, 409, 'There is already an account with this email. Log in instead', 'email'); }
  const hash = await hashPw(pw); let id: number;
  try { id = addUser(email, name, hash); } catch { return no(w, 409, 'There is already an account with this email. Log in instead', 'email'); }
  miss(ip); open(r, w, id); w.json({ user: mine({ id, name, email, role: null }) });
});
auth.post('/auth/login', body, async (r, w) => {
  const email = cleanEmail(r.body?.email), pw = String(r.body?.password ?? '').slice(0, 200), a = `e${email}`, b = `i${r.ip}`;
  if (busy(a, 8) || busy(b, 40)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const u = email ? (db.prepare('SELECT id,name,email,role,hash,off FROM users WHERE email=?').get(email) as (User & { hash: string | null; off: number }) | undefined) : undefined, ok = await checkPw(pw, u?.hash ?? (await blank));
  if (!u || !ok) { miss(a); miss(b); return no(w, 401, 'Email or password is wrong', 'password'); }
  if (u.off) return no(w, 403, 'This account is suspended. Use Help to ask why');
  tries.delete(a); open(r, w, u.id); w.json({ user: mine(u) });
});
auth.post('/auth/logout', (r, w) => { const t = cookies(r).cl_s; if (t) db.prepare('DELETE FROM sessions WHERE id=?').run(sha(t)); clearCookie(r, w, 'cl_s'); w.json({ ok: true }); });
auth.post('/auth/password', body, async (r, w) => {
  const u = userOf(r), pw = String(r.body?.next ?? ''); if (!u) return no(w, 401, 'Log in first');
  if (busy(`p${u.id}`, 8)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const h = (db.prepare('SELECT hash FROM users WHERE id=?').get(u.id) as { hash: string | null }).hash;
  if (h && !(await checkPw(String(r.body?.now ?? '').slice(0, 200), h))) { miss(`p${u.id}`); return no(w, 401, 'Your current password is wrong', 'now'); }
  if (pw.length < 8 || pw.length > 200) return no(w, 400, 'Use at least 8 characters', 'next');
  db.prepare('UPDATE users SET hash=? WHERE id=?').run(await hashPw(pw), u.id); db.prepare('DELETE FROM sessions WHERE user=?').run(u.id); open(r, w, u.id); w.json({ ok: true });
});
auth.post('/auth/delete', body, async (r, w) => {
  const u = userOf(r); if (!u) return no(w, 401, 'Log in first'); if (busy(`p${u.id}`, 8)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const h = (db.prepare('SELECT hash FROM users WHERE id=?').get(u.id) as { hash: string | null }).hash;
  if (!h && cleanEmail(r.body?.password) !== u.email) return no(w, 400, 'Type the email of this account to confirm', 'password');
  if (u.role === 'admin' && (db.prepare("SELECT count(*) n FROM users WHERE role='admin'").get() as { n: number }).n < 2) return no(w, 400, 'This is the only admin account. Make someone else an admin first');
  if (h && !(await checkPw(String(r.body?.password ?? '').slice(0, 200), h))) { miss(`p${u.id}`); return no(w, 401, 'That password is wrong', 'password'); }
  dropUser(u.id); clearCookie(r, w, 'cl_s'); w.json({ ok: true });
});
/** Stops a Google, Apple or Discord login from opening this account, as long as another way in is left. */
auth.post('/auth/unlink', body, (r, w) => { const u = userOf(r); if (!u) return no(w, 401, 'Log in first'); const m = mine(u); if (!m.pw && m.via.length < 2) return no(w, 400, 'Set a password first, or there would be no way to log in'); db.prepare('DELETE FROM idents WHERE user=? AND provider=?').run(u.id, String(r.body?.p)); w.json({ user: mine(u) }); });
/** Saved bets, pins and views, so they follow the account to another browser. */
auth.get('/me/data', (r, w) => { const u = userOf(r); if (!u) return no(w, 401, 'Log in first'); w.type('json').send((db.prepare('SELECT data FROM users WHERE id=?').get(u.id) as { data: string }).data || '{}'); });
auth.put('/me/data', express.json({ limit: '3mb' }), (r, w) => { const u = userOf(r), b = r.body; if (!u) return no(w, 401, 'Log in first'); if (!b || !Array.isArray(b.bets) || !Array.isArray(b.pins) || !Array.isArray(b.views)) return no(w, 400, 'Nothing to save'); db.prepare('UPDATE users SET data=? WHERE id=?').run(JSON.stringify({ bets: b.bets, pins: b.pins, views: b.views }), u.id); w.json({ ok: true }); });
