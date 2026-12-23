/** In-memory index over SQLite. All analytics read from here. */
import type { League, StatLine } from '../shared/markets.ts';
import { db } from './db.ts';
import { currentSeason } from './ingest.ts';

export interface Team { league: League; abbr: string; eid: string; city: string; nick: string; name: string; color: string; alt: string; logo: string; conf: string | null; div: string | null }
export interface Player { id: string; league: League; name: string; pos: string; team: string; jersey: string | null; ht: string | null; age: number | null; exp: number | null; roster: boolean; depth: number | null; inj: any | null; img: string | null }
export interface Game { id: string; league: League; season: number; stype: number; week: number | null; start: number; state: 'pre' | 'in' | 'post' | 'off'; home: string; away: string; hs: number | null; as: number | null; odds: any; j: any; stats: number }
export interface PG { g: Game; p: string; team: string; opp: string; home: boolean; s: StatLine }
export interface Line { book: string; line: number; o: number | null; u: number | null; l0: number | null; o0: number | null; u0: number | null; ts: number }

export const teams = new Map<string, Team>();
export const players = new Map<string, Player>();
export const games = new Map<string, Game>();
export const byPlayer = new Map<string, PG[]>();
export const byGame = new Map<string, PG[]>();
/** game|player -> market -> book lines */
export const lines = new Map<string, Record<string, Line[]>>();
export let version = 1;
const listeners = new Set<() => void>();
export const onChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const memo = new Map<string, unknown>();
/** 'live' keeps everything that only depends on finished games, so a price update never retrains the model. */
export function bump(kind: 'all' | 'live' = 'all') {
  version++;
  if (kind === 'all') memo.clear(); else for (const k of memo.keys()) if (/^(board|tr|mv|up|ros|us|sh|cb|un|fb):/.test(k)) memo.delete(k);
  for (const f of listeners) f();
}
/** Caches a derived result until the data changes. */
export function cached<T>(k: string, fn: () => T): T { if (!memo.has(k)) memo.set(k, fn()); return memo.get(k) as T; }

export function loadTeams() {
  for (const r of db.prepare('SELECT * FROM teams').all() as any[]) { const j = JSON.parse(r.j); teams.set(`${r.league}:${r.abbr}`, { league: r.league, abbr: r.abbr, eid: r.eid, ...j }); }
}
const NB: Record<string, string> = { G: 'G', F: 'F', C: 'C' };
export function loadPlayers() {
  for (const r of db.prepare('SELECT * FROM players').all() as any[]) {
    const j = JSON.parse(r.j || '{}');
    players.set(r.id, { id: r.id, league: r.league, name: r.name, pos: j.pos5 ?? NB[r.pos] ?? r.pos, team: r.team, jersey: j.jersey ?? null, ht: j.ht ?? null, age: j.age ?? null, exp: j.exp ?? null, roster: j.roster === 1, depth: j.depth ?? null, inj: r.inj ? JSON.parse(r.inj) : null, img: j.eid ? `https://a.espncdn.com/combiner/i?img=/i/headshots/${r.league.toLowerCase()}/players/full/${j.eid}.png&w=350&h=254` : null });
  }
}
const toGame = (r: any): Game => ({ id: r.id, league: r.league, season: r.season, stype: r.stype, week: r.week, start: r.start, state: r.state, home: r.home, away: r.away, hs: r.hs, as: r.aws, odds: r.odds ? JSON.parse(r.odds) : null, j: JSON.parse(r.j || '{}'), stats: r.stats });
/** Refreshes games in place so existing references stay valid. */
export function loadGames(ids?: string[]) {
  const rows = ids ? ids.map((i) => db.prepare('SELECT * FROM games WHERE id=?').get(i)) : db.prepare('SELECT * FROM games WHERE stype IN (2,3,5) ORDER BY start').all();
  for (const r of rows as any[]) if (r && r.stype !== 1) { const g = toGame(r), cur = games.get(g.id); if (cur) Object.assign(cur, g); else games.set(g.id, g); }
}
/** The first season with the heave rule, 2025-26. */
export const HEAVE = 2026;
const addPg = (r: any) => {
  const g = games.get(r.game);
  if (!g) return;
  const x: PG = { g, p: r.player, team: r.team, opp: r.opp, home: !!r.home, s: JSON.parse(r.s) };
  // Since 2025-26 a missed heave at the end of a quarter is not the player's shot. Play-by-play still lists it, so it is taken out of the zones to match the box score.
  const z = (x.s as any).z as number[] | undefined, over = z && g.season >= HEAVE ? Math.min(z.reduce((a, v, i) => a + (i % 2 ? v : 0), 0) - (x.s.fga ?? 0), z[11] - z[10]) : 0;
  if (z && over > 0) { z[11] -= over; const t = (x.s as any).t as number[] | undefined; if (t) t[17] -= Math.min(over, t[17] - t[16]); }
  (byPlayer.get(r.player) ?? byPlayer.set(r.player, []).get(r.player)!).push(x);
  (byGame.get(r.game) ?? byGame.set(r.game, []).get(r.game)!).push(x);
};
export function loadPg(ids?: string[]) {
  if (!ids) { byPlayer.clear(); byGame.clear(); for (const r of db.prepare('SELECT * FROM pg').iterate()) addPg(r); for (const a of byPlayer.values()) a.sort((x, y) => x.g.start - y.g.start); return; }
  for (const id of ids) {
    for (const x of byGame.get(id) ?? []) byPlayer.set(x.p, byPlayer.get(x.p)!.filter((y) => y.g.id !== id));
    byGame.delete(id);
    for (const r of db.prepare('SELECT * FROM pg WHERE game=?').all(id)) addPg(r);
    for (const x of byGame.get(id) ?? []) byPlayer.get(x.p)!.sort((a, b) => a.g.start - b.g.start);
  }
}
export function loadLines(ids?: string[]) {
  const put = (r: any) => {
    const k = `${r.game}|${r.player}`, m = lines.get(k) ?? lines.set(k, {}).get(k)!;
    (m[r.market] ??= []).push({ book: r.book, line: r.line, o: r.o, u: r.u, l0: r.l0, o0: r.o0, u0: r.u0, ts: r.ts });
  };
  if (!ids) { lines.clear(); for (const r of db.prepare('SELECT * FROM lines').iterate()) put(r); return; }
  const set = new Set(ids);
  for (const k of lines.keys()) if (set.has(k.slice(0, k.indexOf('|')))) lines.delete(k);
  for (const id of ids) for (const r of db.prepare('SELECT * FROM lines WHERE game=?').all(id)) put(r);
}
export function loadAll() { loadTeams(); loadGames(); loadPlayers(); loadPg(); loadLines(); bump(); }

export const played = (x: PG) => !x.s.dnp && (x.g.league === 'NFL' ? (x.s.snaps ?? 1) > 0 : x.s.min > 0);
export const season = (l: League) => {
  const want = currentSeason(l);
  return cached(`season:${l}`, () => { let best = 0; for (const g of games.values()) if (g.league === l && g.state === 'post' && g.stats === 2 && g.season <= want) best = Math.max(best, g.season); return best || want; });
};
/** The one line we show for a finished game: DraftKings' last pre-game number. */
export const closing = (gid: string, pid: string, mk: string): Line | null => { const a = lines.get(`${gid}|${pid}`)?.[mk]; return a?.find((x) => x.book === 'DraftKings') ?? a?.[0] ?? null; };
export const teamOf = (l: League, a: string) => teams.get(`${l}:${a}`);
export const leagueGames = (l: League, s: number) => cached(`lg:${l}:${s}`, () => [...games.values()].filter((g) => g.league === l && g.season === s).sort((a, b) => a.start - b.start));
/** The next set of games: today's in the NBA, this week's in the NFL. */
export const upcomingGames = (l: League) => cached(`un:${l}`, () => { const a = [...games.values()].filter((g) => g.league === l && g.state === 'pre' && g.start > Date.now() - 3600e3).sort((x, y) => x.start - y.start), t = a[0]?.start ?? 0; return a.filter((g) => (l === 'NBA' ? g.start - t < 14 * 3600e3 : g.season === a[0].season && g.week === a[0].week)); });
export const posGroup = (p: Player | undefined): string => (!p ? '?' : p.league === 'NFL' ? (p.pos === 'FB' || p.pos === 'HB' ? 'RB' : p.pos) : p.pos);
