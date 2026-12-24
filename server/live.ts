/** Box scores for games in progress, and for NFL games still waiting on the official overnight file. */
import type { StatLine } from '../shared/markets.ts';
import { getJson } from './http.ts';
import { SPORT } from './ingest.ts';
import { db } from './db.ts';
import { parseOdds, parseSummary, type PgRow } from './nba.ts';
import { readNow, type Now } from './now.ts';
import { abbr } from './teams.ts';
import type { League } from '../shared/markets.ts';

export interface LiveBox { rows: Omit<PgRow, 'jersey'>[]; ts: number; now?: Now | null }
export const live = new Map<string, LiveBox>();

export function parseNflBox(d: any): PgRow[] {
  const c = d.header.competitions[0].competitors, home = abbr('NFL', c.find((x: any) => x.homeAway === 'home').team.abbreviation), away = abbr('NFL', c.find((x: any) => x.homeAway === 'away').team.abbreviation);
  const out = new Map<string, PgRow>();
  for (const t of d.boxscore?.players ?? []) {
    const team = abbr('NFL', t.team.abbreviation);
    for (const cat of t.statistics ?? []) for (const a of cat.athletes ?? []) {
      const v = Object.fromEntries((cat.keys as string[]).map((k, i) => [k, a.stats[i]])), n = (k: string) => { const x = Number(v[k]); return Number.isFinite(x) ? x : 0; }, id = `NFL:${a.athlete.id}`;
      const get = () => out.get(id) ?? out.set(id, { player: id, team, opp: team === home ? away : home, home: team === home ? 1 : 0, name: a.athlete.displayName, pos: '', s: { passYds: 0, passTd: 0, cmp: 0, passAtt: 0, int: 0, rushYds: 0, rushAtt: 0, longRush: 0, rushTd: 0, recYds: 0, rec: 0, tgts: 0, longRec: 0, recTd: 0, atd: 0, fgm: 0, xpm: 0, kpts: 0 } as StatLine }).get(id)!;
      const pair = (k: string) => String(v[k] ?? '0/0').split(/[/-]/).map(Number);
      if (cat.name === 'passing') { const s = get().s, [cm, at] = pair('completions/passingAttempts'); Object.assign(s, { cmp: cm, passAtt: at, passYds: n('passingYards'), passTd: n('passingTouchdowns'), int: n('interceptions') }); }
      if (cat.name === 'rushing') { const s = get().s; Object.assign(s, { rushAtt: n('rushingAttempts'), rushYds: n('rushingYards'), rushTd: n('rushingTouchdowns'), longRush: n('longRushing') }); s.atd = s.rushTd + s.recTd; }
      if (cat.name === 'receiving') { const s = get().s; Object.assign(s, { rec: n('receptions'), recYds: n('receivingYards'), recTd: n('receivingTouchdowns'), longRec: n('longReception'), tgts: n('receivingTargets') }); s.atd = s.rushTd + s.recTd; }
      if (cat.name === 'kicking') { const s = get().s; s.fgm = pair('fieldGoalsMade/fieldGoalAttempts')[0]; s.xpm = pair('extraPointsMade/extraPointAttempts')[0]; s.kpts = n('totalKickingPoints'); }
    }
  }
  // Longest completion is not in this feed, so it stays missing until the official file lands.
  return [...out.values()];
}
export async function syncLive(id: string) {
  const l = id.slice(0, 3) as League, d = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${SPORT[l]}/summary?event=${id.slice(4)}`, 'ESPN', { tries: 2 });
  // First seen after tip-off: pick up the pre-game line from the game page.
  const od = parseOdds(d.pickcenter); if (od) db.prepare('UPDATE games SET odds=COALESCE(odds,?) WHERE id=?').run(JSON.stringify(od), id);
  const b = l === 'NBA' ? parseSummary(d) : null, rows = b?.rows ?? parseNflBox(d); let now: Now | null = null;
  // The extras never stand in the way of the box score.
  try { now = readNow(l, d, rows, b?.team ?? null); } catch (e) { console.warn(`[live] ${id}`, (e as Error).message); }
  live.set(id, { rows, ts: Date.now(), now });
}
