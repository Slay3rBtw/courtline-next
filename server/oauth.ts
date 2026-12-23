/** Continue with Google, Apple or Discord. A button only shows once the admin has saved that company's keys. */
import express, { type Request, type Response } from 'express';
import { createHash, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { addUser, cleanEmail, cookies, https, open, put, site, userOf, waitLink } from './auth.ts';
import { db, kvGet, kvSet } from './db.ts';

export interface Keys { id: string; secret?: string; team?: string; kid?: string; key?: string }
interface Provider { name: string; auth: string; token: string; me?: string; scope: string; iss?: string[]; need: (keyof Keys)[]; post?: boolean }
export const PROVIDERS: Record<string, Provider> = {
  google: { name: 'Google', auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile', iss: ['https://accounts.google.com', 'accounts.google.com'], need: ['id', 'secret'] },
  apple: { name: 'Apple', auth: 'https://appleid.apple.com/auth/authorize', token: 'https://appleid.apple.com/auth/oauth2/v2/token', scope: 'name email', iss: ['https://appleid.apple.com', 'https://account.apple.com'], need: ['id', 'team', 'kid', 'key'], post: true },
  discord: { name: 'Discord', auth: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', me: 'https://discord.com/api/users/@me', scope: 'identify email', need: ['id', 'secret'] },
};
export const keysOf = (p: string) => kvGet<Keys>(`oauth:${p}`);
export const ready = (p: string) => { const k = keysOf(p); return !!k && PROVIDERS[p].need.every((x) => k[x]); };
/** Saves one company's keys, or forgets them. Throws when Apple's key file cannot be read. */
export function setKeys(p: string, k: Keys | null) { if (k?.key) createPrivateKey(k.key); if (k) kvSet(`oauth:${p}`, k); else db.prepare('DELETE FROM kv WHERE k=?').run(`oauth:${p}`); }
export const base = (r: Request) => `${https(r) ? 'https' : 'http'}://${r.headers.host}`;
export const doneUrl = (r: Request, p: string) => `${base(r)}/api/auth/via/${p}/done`;

const b64 = (x: string | Buffer) => Buffer.from(x).toString('base64url');
/** Apple wants a short signed note in place of a fixed secret. */
export function appleSecret(k: Keys, now = Math.floor(Date.now() / 1000)) {
  const t = `${b64(JSON.stringify({ alg: 'ES256', kid: k.kid }))}.${b64(JSON.stringify({ iss: k.team, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: k.id }))}`;
  return `${t}.${sign('sha256', Buffer.from(t), { key: createPrivateKey(k.key!), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
/** Reads an ID token that came straight from the company's own server, and checks it was made for this site and this attempt. */
export function readToken(t: string, p: Provider, id: string, nonce: string, now = Date.now()) {
  const c = JSON.parse(Buffer.from(t.split('.')[1] ?? '', 'base64url').toString('utf8'));
  if (!p.iss!.includes(c.iss) || (Array.isArray(c.aud) ? !c.aud.includes(id) : c.aud !== id) || !(c.exp * 1000 > now) || c.nonce !== nonce || !c.sub) throw new Error('The sign-in answer did not match this request');
  return c as { sub: string; email?: string; email_verified?: boolean | string; name?: string };
}
/** Only paths on this site, so a link can never send someone elsewhere after they log in. */
export const safePath = (x: unknown) => { const s = String(x ?? ''); return /^\/(?![/\\])[^\\\s]*$/.test(s) && !s.startsWith('/api') && s.length < 300 ? s : '/'; };

const waiting = new Map<string, { p: string; nonce: string; verifier: string; to: string; user: number | null; redirect: string; exp: number }>(), MAX = 10 * 60e3;
export const oauth = express.Router();
oauth.get('/auth/via/:p', (r, w) => {
  const p = String(r.params.p), P = Object.hasOwn(PROVIDERS, p) ? PROVIDERS[p] : null; if (!P || !ready(p)) { w.redirect(303, '/login?e=off'); return; }
  const now = Date.now(); for (const [k, x] of waiting) if (x.exp < now) waiting.delete(k); if (waiting.size > 5000) { w.redirect(303, '/login?e=busy'); return; }
  const state = randomBytes(24).toString('hex'), nonce = randomBytes(16).toString('hex'), verifier = randomBytes(32).toString('base64url'), redirect = doneUrl(r, p), u = userOf(r);
  waiting.set(state, { p, nonce, verifier, redirect, to: safePath(r.query.to), user: r.query.link && u ? u.id : null, exp: now + MAX });
  // Apple answers with a form post from its own site, which only carries cookies marked None, and those need https.
  if (P.post) w.append('Set-Cookie', `cl_o=${state}; Path=/; HttpOnly; SameSite=None; Secure; Max-Age=600`); else put(r, w, 'cl_o', state, MAX);
  const q = new URLSearchParams({ client_id: keysOf(p)!.id, redirect_uri: redirect, response_type: 'code', scope: P.scope, state, ...(P.iss ? { nonce } : {}), ...(P.post ? { response_mode: 'form_post' } : { code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }), ...(p === 'google' ? { prompt: 'select_account' } : {}) });
  w.redirect(303, `${P.auth}?${q}`);
});
async function who(p: string, code: string, x: { nonce: string; verifier: string; redirect: string }, form: any) {
  const P = PROVIDERS[p], k = keysOf(p)!, r = await fetch(P.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: x.redirect, client_id: k.id, client_secret: p === 'apple' ? appleSecret(k) : k.secret!, ...(P.post ? {} : { code_verifier: x.verifier }) }), signal: AbortSignal.timeout(15000) });
  const d = (await r.json().catch(() => ({}))) as any; if (!r.ok) throw new Error(`${P.name} refused the sign-in: ${d.error ?? r.status}`);
  if (!P.me) { const c = readToken(String(d.id_token ?? ''), P, k.id, x.nonce); let n = c.name; try { const f = JSON.parse(form?.user ?? 'null')?.name; if (f) n = [f.firstName, f.lastName].filter(Boolean).join(' '); } catch { /* the name is optional */ } return { sub: c.sub, email: c.email, ok: String(c.email_verified) === 'true', name: n }; }
  const m = (await (await fetch(P.me, { headers: { Authorization: `Bearer ${d.access_token}` }, signal: AbortSignal.timeout(15000) })).json()) as any; if (!m?.id) throw new Error(`${P.name} did not say who this is`);
  return { sub: String(m.id), email: m.email as string | undefined, ok: m.verified === true, name: (m.global_name ?? m.username) as string | undefined };
}
async function done(r: Request, w: Response) {
  const p = String(r.params.p), q = r.method === 'POST' ? r.body ?? {} : r.query, state = String(q.state ?? ''), x = waiting.get(state), back = (e: string) => w.redirect(303, `/${x?.user ? 'settings' : 'login'}?e=${e}`);
  waiting.delete(state); put(r, w, 'cl_o', '', 0);
  if (!x || x.p !== p || x.exp < Date.now() || cookies(r).cl_o !== state) return back('stale');
  if (q.error || !q.code) return back('cancel');
  let c: Awaited<ReturnType<typeof who>>; try { c = await who(p, String(q.code), x, q); } catch (e) { console.warn(`[sign-in] ${(e as Error).message}`); return back('failed'); }
  const known = db.prepare('SELECT i.user id,u.off FROM idents i JOIN users u ON u.id=i.user WHERE i.provider=? AND i.sub=?').get(p, c.sub) as { id: number; off: number } | undefined;
  if (x.user) { if (known && known.id !== x.user) return back('taken'); db.prepare('INSERT OR IGNORE INTO idents VALUES(?,?,?,?)').run(p, c.sub, x.user, Date.now()); return w.redirect(303, '/settings'); }
  if (known) { if (known.off) return back('suspended'); open(r, w, known.id); return w.redirect(303, x.to); }
  const email = cleanEmail(c.email); if (!email || !c.ok) return back('email');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) { waitLink(r, w, p, c.sub, email); return w.redirect(303, '/login'); }
  if (!site.signups) return back('closed');
  const id = addUser(email, (c.name ?? '').trim().slice(0, 60) || email.split('@')[0], null); db.prepare('INSERT INTO idents VALUES(?,?,?,?)').run(p, c.sub, id, Date.now());
  open(r, w, id); w.redirect(303, x.to);
}
oauth.get('/auth/via/:p/done', done);
oauth.post('/auth/via/:p/done', express.urlencoded({ extended: false, limit: '50kb' }), done);
