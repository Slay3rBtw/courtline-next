/** Keeps accounts, bets, feedback and settings in an online database (Turso), for hosts that wipe the disk on every restart.
 *  The site reads and writes its own SQLite file as always. Each changed row is copied online, and everything is copied back at the next start.
 *  Off unless TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set, and only on the published site, so a test copy never touches real accounts. */
import type { NextFunction, Request, Response } from 'express';
import { db, tx } from './db.ts';

/** Every table that holds something people did, with what makes a row unique. */
const KEYS: Record<string, string[]> = { users: ['id'], sessions: ['id'], visitors: ['id'], idents: ['provider', 'sub'], help: ['id'], helpmsg: ['id'], uses: ['day', 'k'], usevis: ['day', 'id'], adminlog: ['id'], kv: ['k'] };
/** The kv table also holds job times, which belong to one copy only. */
const MINE = (r: string) => `(${r}k='site' OR ${r}k LIKE 'oauth:%')`, PAGE = 200, BATCH = 100, MB = 1e6;
const env = (k: string) => (process.env[k] ?? '').trim();
const url = () => env('TURSO_DATABASE_URL').replace(/^(libsql|turso):/, 'https:').replace(/\/+$/, '');
export const cloudOn = () => process.env.NODE_ENV === 'production' && !!url() && !!env('TURSO_AUTH_TOKEN');

type Row = Record<string, unknown>;
const pack = (r: Row) => JSON.stringify(r, (_k, v) => (v instanceof Uint8Array ? { $b: Buffer.from(v).toString('base64') } : v));
const unpack = (s: string): Row => Object.fromEntries(Object.entries(JSON.parse(s) as Row).map(([k, v]) => [k, v && typeof v === 'object' ? Buffer.from((v as { $b: string }).$b, 'base64') : v]));

async function send(stmts: [string, ...string[]][]): Promise<string[][][]> {
  const r = await fetch(`${url()}/v2/pipeline`, { method: 'POST', signal: AbortSignal.timeout(20e3), headers: { Authorization: `Bearer ${env('TURSO_AUTH_TOKEN')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: [...stmts.map(([sql, ...a]) => ({ type: 'execute', stmt: { sql, args: a.map((value) => ({ type: 'text', value })) } })), { type: 'close' }] }) });
  if (!r.ok) throw new Error(`online database: HTTP ${r.status}`);
  const x = (await r.json()) as { results: { type: string; error?: { message: string }; response?: { result?: { rows: { value: string }[][] } } }[] };
  return x.results.slice(0, stmts.length).map((y) => { if (y.type !== 'ok') throw new Error(`online database: ${y.error?.message}`); return y.response!.result!.rows.map((c) => c.map((v) => v.value)); });
}

/* Rows changed here and not copied yet, as "table key". `since` also remembers the ones copied while a download is under way. */
const dirty = new Set<string>(); let since: Set<string> | null = null, quiet = false, ready = false;
export const cloud = { on: false, last: null as number | null, error: null as string | null, waiting: () => dirty.size };
const mark = (t: string, k: string) => { if (!quiet) { dirty.add(`${t} ${k}`); since?.add(`${t} ${k}`); } return null; };
const split = (x: string): [string, string] => [x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)];
const where = (t: string) => KEYS[t].map((c) => `${c}=?`).join(' AND ');
const mineOnly = (t: string) => (t === 'kv' ? ` WHERE ${MINE('')}` : '');

function watch() {
  db.function('cloud_mark', (t, k) => mark(String(t), String(k)));
  for (const [t, ks] of Object.entries(KEYS)) for (const [on, r] of [['INSERT', 'NEW'], ['UPDATE', 'NEW'], ['DELETE', 'OLD']])
    db.exec(`CREATE TEMP TRIGGER IF NOT EXISTS cloud_${t}_${on} AFTER ${on} ON main.${t} ${t === 'kv' ? `WHEN ${MINE(`${r}.`)} ` : ''}BEGIN SELECT cloud_mark('${t}',json_array(${ks.map((c) => `${r}.${c}`).join(',')})); END`);
}

let pushing: Promise<void> | null = null;
async function pushAll() {
  while (dirty.size) {
    const batch: string[] = [], stmts: [string, ...string[]][] = []; let size = 0;
    for (const x of dirty) {
      const [t, k] = split(x), row = db.prepare(`SELECT * FROM ${t} WHERE ${where(t)}`).get(...JSON.parse(k)) as Row | undefined, j = row && pack(row);
      if (batch.length && size + (j?.length ?? 0) > MB) break;
      batch.push(x); size += j?.length ?? 0; stmts.push(j ? ['INSERT OR REPLACE INTO courtline VALUES(?,?,?)', t, k, j] : ['DELETE FROM courtline WHERE t=? AND k=?', t, k]);
      if (batch.length >= BATCH) break;
    }
    for (const x of batch) dirty.delete(x);
    try { await send(stmts); cloud.last = Date.now(); cloud.error = null; } catch (e) { for (const x of batch) dirty.add(x); throw e; }
  }
}
/** Copies every waiting change online. Changes that fail stay in line for the next try. */
export function push(): Promise<void> {
  if (!ready) return Promise.resolve();
  return (pushing ??= pushAll().catch((e) => { cloud.error = (e as Error).message; console.warn('[cloud]', cloud.error); }).finally(() => { pushing = null; }));
}

/** Makes this copy the same as the online one, apart from rows changed here in the meantime. */
async function pull() {
  since = new Set(dirty);
  try {
    const rows: string[][] = []; let t = '', k = '';
    for (;;) { const [p] = await send([[`SELECT t,k,j FROM courtline WHERE (t,k)>(?,?) ORDER BY t,k LIMIT ${PAGE}`, t, k]]); rows.push(...p); if (p.length < PAGE) break; [t, k] = p[p.length - 1]; }
    if (!rows.some((x) => x[0] === '_')) {
      // The first start with this database: what is here becomes the online copy.
      for (const [t, ks] of Object.entries(KEYS)) for (const x of db.prepare(`SELECT json_array(${ks.join(',')}) k FROM ${t}${mineOnly(t)}`).all() as { k: string }[]) dirty.add(`${t} ${x.k}`);
      ready = true; await pushAll(); await send([["INSERT OR REPLACE INTO courtline VALUES('_','made',?)", String(Date.now())]]); return;
    }
    const keep = since, online = new Set(rows.map((x) => `${x[0]} ${x[1]}`));
    quiet = true;
    try {
      tx(() => {
        for (const [t, ks] of Object.entries(KEYS)) for (const x of db.prepare(`SELECT json_array(${ks.join(',')}) k FROM ${t}${mineOnly(t)}`).all() as { k: string }[]) if (!online.has(`${t} ${x.k}`) && !keep.has(`${t} ${x.k}`)) db.prepare(`DELETE FROM ${t} WHERE ${where(t)}`).run(...JSON.parse(x.k));
        for (const [t, k, j] of rows) {
          if (!KEYS[t] || keep.has(`${t} ${k}`)) continue;
          const have = new Set((db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name)), row = Object.entries(unpack(j)).filter(([c]) => have.has(c));
          db.prepare(`INSERT OR REPLACE INTO ${t}(${row.map(([c]) => c).join(',')}) VALUES(${row.map(() => '?').join(',')})`).run(...(row.map(([, v]) => v) as any[]));
        }
      });
    } finally { quiet = false; }
    ready = true;
  } finally { since = null; }
}

/** Run once before the site opens. `changed` is called after each download. */
export async function connect(changed: () => void) {
  if (!cloudOn()) { if (process.env.NODE_ENV === 'production' && process.env.K_SERVICE) console.warn('[cloud] No online database is set, so accounts and bets are lost when this server restarts'); return; }
  cloud.on = true; watch();
  const get = async () => { await send([['CREATE TABLE IF NOT EXISTS courtline(t TEXT, k TEXT, j TEXT, PRIMARY KEY(t,k)) WITHOUT ROWID']]); await pull(); cloud.last = Date.now(); cloud.error = null; changed(); };
  const attempt = () => get().then(() => true, (e) => { cloud.error = (e as Error).message; console.warn('[cloud]', cloud.error); return false; });
  const later = async () => { if (!(await attempt())) setTimeout(later, 15e3).unref(); };
  for (let i = 0; i < 3 && !ready; i++) { if (i) await new Promise((s) => setTimeout(s, 1000 * i)); await attempt(); }
  if (ready) console.log('[cloud] Accounts loaded from the online database'); else setTimeout(later, 15e3).unref();
  // While a new version starts, the old one may still take sign-ups. Look once more after it has closed.
  setTimeout(async () => { await push(); if (ready && !dirty.size) await attempt(); }, 90e3).unref();
  setInterval(push, 5e3).unref();
}

/** Holds the answer to anything that changes an account until the change is safe online, for three seconds at most. */
export function hold(r: Request, w: Response, next: NextFunction) {
  if (!ready || r.path === '/view' || (r.method === 'GET' && !r.path.startsWith('/auth/via/')) || r.method === 'HEAD') return next();
  const end = w.end;
  w.end = function (this: Response, ...a: any[]) { w.end = end; let t: NodeJS.Timeout; Promise.race([(async () => { await push(); if (dirty.size) await push(); })(), new Promise((s) => { t = setTimeout(s, 3000); })]).finally(() => { clearTimeout(t); (end as any).apply(w, a); }); return w; } as typeof w.end;
  next();
}
