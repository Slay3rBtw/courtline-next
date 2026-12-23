/** Accounts, sessions, and the free views a visitor gets before signing up. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT, hash TEXT, created INT, data TEXT);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INT, exp INT) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS s_user ON sessions(user);
CREATE TABLE IF NOT EXISTS visitors(id TEXT PRIMARY KEY, j TEXT, ts INT) WITHOUT ROWID;
`);
export const FREE = 3;
export type Kind = 'player' | 'team' | 'game';
export interface User { id: number; email: string; name: string }
type Seen = Record<Kind, string[]>;
const DAY = 864e5, KEEP = 60 * DAY, derive = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>, sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPw(p: string) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(p, salt, 64)).toString('hex')}`; }
export async function checkPw(p: string, h: string) { const [s, k] = h.split(':'), a = Buffer.from(k, 'hex'), b = await derive(p, Buffer.from(s, 'hex'), 64); return a.length === b.length && timingSafeEqual(a, b); }
export const cleanEmail = (x: unknown) => { const e = String(x ?? '').trim().toLowerCase(); return e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null; };
const blank = hashPw(randomBytes(12).toString('hex'));

const cookies = (r: Request) => Object.fromEntries(String(r.headers.cookie ?? '').split(';').map((x) => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
const put = (r: Request, w: Response, k: string, v: string, ms: number) => w.append('Set-Cookie', `${k}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${r.secure || r.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`);
export function userOf(r: Request): User | null {
  const t = cookies(r).cl_s; if (!t) return null;
  const u = db.prepare('SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user WHERE s.id=? AND s.exp>?').get(sha(t), Date.now()) as User | undefined;
  return u ?? null;
}
const open = (r: Request, w: Response, user: number) => { const t = randomBytes(32).toString('hex'); db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(t), user, Date.now() + KEEP); put(r, w, 'cl_s', t, KEEP); };

const none = (): Seen => ({ player: [], team: [], game: [] });
/** What this visitor has opened. The id cookie is set on first contact. */
function visitor(r: Request, w: Response): { id: string; seen: Seen } {
  let id = (r as any).cv ?? cookies(r).cl_v;
  if (!/^[0-9a-f]{32}$/.test(id ?? '')) { id = randomBytes(16).toString('hex'); put(r, w, 'cl_v', id, 365 * DAY); }
  (r as any).cv = id;
  const x = db.prepare('SELECT j FROM visitors WHERE id=?').get(id) as { j: string } | undefined;
  return { id, seen: x ? { ...none(), ...JSON.parse(x.j) } : none() };
}
export const leftOf = (s: Seen) => ({ player: FREE - s.player.length, team: FREE - s.team.length, game: FREE - s.game.length });
/** Opens one page for a visitor, or says no when the free ones are gone. Coming back to a page never costs a second view. */
export function unlock(seen: Seen, kind: Kind, id: string): 'had' | 'new' | null { if (seen[kind].includes(id)) return 'had'; if (seen[kind].length >= FREE) return null; seen[kind].push(id); return 'new'; }

const OPEN = /^\/(boot|slate|upcoming|foe|allow|home|injuries|tags|status|loading|stream|me|auth)(\/|$)/, TRIM = /^\/(board|trends)\//;
const VIEW: [RegExp, Kind, (m: RegExpExecArray) => string][] = [
  [/^\/(?:player|shots|assists|more)\/([^/]+)/, 'player', (m) => m[1]], [/^\/hist\/[^/]+\/([^/]+)\//, 'player', (m) => m[1]],
  [/^\/team\/([^/]+)\/([^/]+)/, 'team', (m) => `${m[1].toUpperCase()}:${m[2]}`], [/^\/lineups\/([^/]+)/, 'team', (m) => `NBA:${m[1]}`],
  [/^\/(?:game|flow|pairs)\/([^/]+)/, 'game', (m) => m[1]],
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
    if (!ok) { w.setHeader('Cache-Control', 'no-store'); w.status(401).json({ locked: kind, error: `You have opened your ${FREE} free ${kind}s` }); return; }
    if (ok === 'new') db.prepare('INSERT OR REPLACE INTO visitors VALUES(?,?,?)').run(v.id, JSON.stringify(v.seen), Date.now());
    return next();
  }
  w.setHeader('Cache-Control', 'no-store'); w.status(401).json({ locked: 'page', error: 'This page needs a free account' });
}
export const access = (r: Request) => ((r as any).user ? 'm' : 'v');

/* A few wrong passwords are fine. A stream of them from one place, or against one account, has to wait. */
const tries = new Map<string, { n: number; t: number }>(), WAIT = 15 * 60e3;
const busy = (k: string, max: number) => { const x = tries.get(k); if (x && Date.now() - x.t > WAIT) tries.delete(k); return (tries.get(k)?.n ?? 0) >= max; };
const miss = (k: string) => { const x = tries.get(k); tries.set(k, x ? { n: x.n + 1, t: x.t } : { n: 1, t: Date.now() }); };
setInterval(() => { for (const [k, x] of tries) if (Date.now() - x.t > WAIT) tries.delete(k); db.prepare('DELETE FROM sessions WHERE exp<?').run(Date.now()); db.prepare('DELETE FROM visitors WHERE ts<?').run(Date.now() - 365 * DAY); }, 3600e3).unref();

export const auth = express.Router();
const body = express.json({ limit: '20kb' }), no = (w: Response, code: number, error: string, field?: string) => { w.status(code).json({ error, field }); };
const me = (r: Request, w: Response) => { const u = userOf(r); return u ? { user: { id: u.id, name: u.name, email: u.email } } : { user: null, free: FREE, left: leftOf(visitor(r, w).seen) }; };
auth.use((_r, w, n) => { w.setHeader('Cache-Control', 'no-store'); n(); });
auth.get('/me', (r, w) => { w.json(me(r, w)); });
auth.post('/auth/signup', body, async (r, w) => {
  const email = cleanEmail(r.body?.email), pw = String(r.body?.password ?? ''), name = String(r.body?.name ?? '').trim().slice(0, 60), ip = `s${r.ip}`;
  if (!name) return no(w, 400, 'Tell us what to call you', 'name');
  if (!email) return no(w, 400, 'That does not look like an email address', 'email');
  if (pw.length < 8 || pw.length > 200) return no(w, 400, 'Use at least 8 characters', 'password');
  if (busy(ip, 20)) return no(w, 429, 'Too many accounts from here. Try again in 15 minutes');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) { miss(ip); return no(w, 409, 'There is already an account with this email. Log in instead', 'email'); }
  const hash = await hashPw(pw); let id: number;
  try { id = Number(db.prepare('INSERT INTO users(email,name,hash,created,data) VALUES(?,?,?,?,?)').run(email, name, hash, Date.now(), '{}').lastInsertRowid); } catch { return no(w, 409, 'There is already an account with this email. Log in instead', 'email'); }
  miss(ip); open(r, w, id); w.json({ user: { id, name, email } });
});
auth.post('/auth/login', body, async (r, w) => {
  const email = cleanEmail(r.body?.email), pw = String(r.body?.password ?? '').slice(0, 200), a = `e${email}`, b = `i${r.ip}`;
  if (busy(a, 8) || busy(b, 40)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const u = email ? (db.prepare('SELECT id,name,email,hash FROM users WHERE email=?').get(email) as (User & { hash: string }) | undefined) : undefined, ok = await checkPw(pw, u?.hash ?? (await blank));
  if (!u || !ok) { miss(a); miss(b); return no(w, 401, 'Email or password is wrong', 'password'); }
  tries.delete(a); open(r, w, u.id); w.json({ user: { id: u.id, name: u.name, email: u.email } });
});
auth.post('/auth/logout', (r, w) => { const t = cookies(r).cl_s; if (t) db.prepare('DELETE FROM sessions WHERE id=?').run(sha(t)); put(r, w, 'cl_s', '', 0); w.json({ ok: true }); });
auth.post('/auth/password', body, async (r, w) => {
  const u = userOf(r), pw = String(r.body?.next ?? ''); if (!u) return no(w, 401, 'Log in first');
  if (busy(`p${u.id}`, 8)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const h = (db.prepare('SELECT hash FROM users WHERE id=?').get(u.id) as { hash: string }).hash;
  if (!(await checkPw(String(r.body?.now ?? '').slice(0, 200), h))) { miss(`p${u.id}`); return no(w, 401, 'Your current password is wrong', 'now'); }
  if (pw.length < 8 || pw.length > 200) return no(w, 400, 'Use at least 8 characters', 'next');
  db.prepare('UPDATE users SET hash=? WHERE id=?').run(await hashPw(pw), u.id); db.prepare('DELETE FROM sessions WHERE user=?').run(u.id); open(r, w, u.id); w.json({ ok: true });
});
auth.post('/auth/delete', body, async (r, w) => {
  const u = userOf(r); if (!u) return no(w, 401, 'Log in first'); if (busy(`p${u.id}`, 8)) return no(w, 429, 'Too many tries. Wait 15 minutes and try again');
  const h = (db.prepare('SELECT hash FROM users WHERE id=?').get(u.id) as { hash: string }).hash;
  if (!(await checkPw(String(r.body?.password ?? '').slice(0, 200), h))) { miss(`p${u.id}`); return no(w, 401, 'That password is wrong', 'password'); }
  db.prepare('DELETE FROM sessions WHERE user=?').run(u.id); db.prepare('DELETE FROM users WHERE id=?').run(u.id); put(r, w, 'cl_s', '', 0); w.json({ ok: true });
});
/** Saved bets, pins and views, so they follow the account to another browser. */
auth.get('/me/data', (r, w) => { const u = userOf(r); if (!u) return no(w, 401, 'Log in first'); w.type('json').send((db.prepare('SELECT data FROM users WHERE id=?').get(u.id) as { data: string }).data || '{}'); });
auth.put('/me/data', express.json({ limit: '3mb' }), (r, w) => { const u = userOf(r), b = r.body; if (!u) return no(w, 401, 'Log in first'); if (!b || !Array.isArray(b.bets) || !Array.isArray(b.pins) || !Array.isArray(b.views)) return no(w, 400, 'Nothing to save'); db.prepare('UPDATE users SET data=? WHERE id=?').run(JSON.stringify({ bets: b.bets, pins: b.pins, views: b.views }), u.id); w.json({ ok: true }); });
