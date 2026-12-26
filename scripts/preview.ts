/** Copies a running site into dist-preview/ as plain files, for sharing a frozen look without a server. */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pool } from '../server/http.ts';
import { ARENAS } from '../shared/arenas.ts';
import { START } from '../shared/start.ts';
const base = process.argv[2] ?? 'http://localhost:3000', out = 'dist-preview/', core: Record<string, unknown> = { taken: Date.now() }, img = new Set<string>();
/** Most of the site needs an account. This one is made for the copy and deleted at the end. */
const who = { name: 'Preview', email: `preview-${Date.now()}@example.com`, password: randomUUID() }, json = { 'Content-Type': 'application/json' };
const cookie = (await fetch(`${base}/api/auth/signup`, { method: 'POST', headers: json, body: JSON.stringify(who) })).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const get = async (u: string) => { const r = await fetch(`${base}/api/${u}`, { headers: { cookie } }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() as Promise<any>; };
const add = async (to: Record<string, unknown>, u: string) => (to[u] = await get(u)) as any;
const deep: Record<string, unknown> = {}, boot = await add(core, 'boot');
for (const l of ['NBA', 'NFL'] as const) {
  const s = boot.season[l], now = await add(core, `slate/${l}?d=`), i = now.days.findIndex((d: any) => d.k === now.day), days = now.days.slice(Math.max(0, i - 2), i + 3);
  now.days = days; core[`slate/${l}?d=${now.day}`] = now;
  const games = now.games.map((g: any) => g.id);
  for (const d of days) if (d.k !== now.day) { const x = await add(core, `slate/${l}?d=${d.k}`); x.days = days; games.push(...x.games.map((g: any) => g.id)); }
  const board = await add(core, `board/${l}`), people: Record<string, unknown> = {}, ids = new Set<string>(Object.keys(board.players));
  for (const u of [`upcoming/${l}`, `play/${l}`, `movers/${l}`, `trends/${l}`, `injuries/${l}`, `tags/${l}`, `lab/${l}`, `teams/${l}/${s}`, `leaders/${l}/${s}`, ...(l === 'NBA' ? [0, 5, 10, 15] : [0, 4, 6]).map((n) => `dvp/${l}/${s}/${n}`)]) await add(core, u);
  for (const x of (core[`leaders/${l}/${s}`] as any[]).sort((a, b) => (b.v.pts ?? b.v.fpts ?? b.v.recYds ?? 0) - (a.v.pts ?? a.v.fpts ?? a.v.recYds ?? 0)).slice(0, 60)) ids.add(x.id);
  for (const x of Object.keys((core[`play/${l}`] as any).players ?? {})) ids.add(x); // everyone in tonight's games, so their names open
  await pool(games, 6, (g: string) => add(core, `game/${g}`)); if (l === 'NBA') { await pool(games, 6, (g: string) => add(core, `arena/${g}`).catch(() => null)); await add(deep, 'arenas'); for (const t of boot.teams.filter((t: any) => t.league === l)) await add(deep, `arenaof/${t.abbr}`); } if (l === 'NFL') { const w = await add(core, 'weather/week'); await pool([...new Set<string>([...games, ...w.list.map((x: any) => x.g.id)])], 4, (g) => add(core, `weather/${g}`)); } await pool(boot.teams.filter((t: any) => t.league === l), 6, (t: any) => add(core, `team/${l}/${t.abbr}`));
  for (const u of [`sheet/${l}`, `firsts/${l}`, `power/${l}`, `quarters/${l}`, `refs/${l}/all`, ...boot.seasons[l].flatMap((y: number) => [`refs/${l}/${y}`, `advanced/${l}/${y}`]), ...(l === 'NBA' ? boot.teams.filter((t: any) => t.league === l).map((t: any) => `lineups/${t.abbr}`) : [])]) await add(deep, u);
  for (const u of [`foe/${l}`, `testmeta/${l}`, `boost/${l}`, `roles/${l}/${l === 'NBA' ? 5 : 3}`, `alts/${l}/${l === 'NBA' ? 'pts' : 'recYds'}`, ...['over', 'under'].map((side) => `tester/${l}?side=${side}&f=&m=`), ...START.map(([, side, f]) => `tester/${l}?side=${side}&f=${encodeURIComponent(f)}&m=`)]) await add(deep, u);
  for (const t of boot.teams.filter((x: any) => x.league === l)) await add(deep, `allow/${l}/${t.abbr}`);
  for (const y of boot.seasons[l]) if (y !== s) await add(deep, `teams/${l}/${y}`);
  await pool(games, 6, async (g: string) => { const st = (core[`game/${g}`] as any).game?.state; await add(deep, `pairs/${g}`); if (st !== 'pre') await add(deep, `flow/${g}`).catch(() => null); });
  await pool([...ids], 6, async (p) => { await add(people, `player/${p}`); await add(people, `more/${p}`); if (l === 'NFL') { await add(people, `fieldmap/${p}`); await add(people, `playerwx/${p}`); } else { await add(people, `shots/${p}/${s}`); await add(people, `assists/${p}/${s}`); } });
  for (const row of board.rows) if (row.books.length > 1) core[`hist/${row.g}/${row.p}/${row.m}`] = await get(`hist/${row.g}/${row.p}/${row.m}`);
  ids.forEach((x) => img.add(x)); for (let k = 0; k < 10; k++) writeFileSync(`${out}players-${l.toLowerCase()}-${k}.json`, JSON.stringify(Object.fromEntries(Object.entries(people).filter(([u]) => u.split('/')[1].endsWith(String(k)))))); console.log(l, ids.size, 'players', games.length, 'games');
}
await add(core, 'home'); core.status = await get('status');
await fetch(`${base}/api/auth/delete`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ password: who.password }) });
const pics: Record<string, string> = {}, load = async (k: string, u: string) => { const r = await fetch(u); if (r.ok) pics[k] = Buffer.from(await r.arrayBuffer()).toString('base64'); };
await pool([...img], 10, (id) => load(id, `https://a.espncdn.com/combiner/i?img=/i/headshots/${id.slice(0, 3).toLowerCase()}/players/full/${id.slice(4)}.png&w=350&h=254`));
await pool(boot.teams, 10, (t: any) => load(`${t.league}:${t.abbr}`, `https://a.espncdn.com/combiner/i?img=${new URL(t.logo).pathname}&w=300&h=300`));
await pool(Object.keys(ARENAS).filter((v) => ARENAS[v].pic), 3, (v) => load(`ARENA:${v}`, `${base}/api/photo/${encodeURIComponent(v)}/1280`));
// The light versions of the logos that are too dark for a dark page. Same list as in src/lib.ts.
await pool(['NBA:UTA', 'NBA:PHI', 'NFL:LAR', 'NFL:NYG', 'NFL:NYJ', 'NFL:DAL'], 6, (k) => { const t = boot.teams.find((x: any) => `${x.league}:${x.abbr}` === k); return load(`${k}:d`, `https://a.espncdn.com/combiner/i?img=${new URL(t.logo).pathname.replace('/500/', '/500-dark/')}&w=300&h=300`); });
writeFileSync(`${out}core.json`, JSON.stringify(core)); writeFileSync(`${out}deep.json`, JSON.stringify(deep)); writeFileSync(`${out}pictures.json`, JSON.stringify(pics));
