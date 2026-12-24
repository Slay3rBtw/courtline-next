/** NFL from nflverse: official weekly player stats, snap counts, schedules and play-by-play. */
import { gunzipSync } from 'node:zlib';
import { abbr } from './teams.ts';
import { getText } from './http.ts';
import type { StatLine } from '../shared/markets.ts';
import type { PgRow } from './nba.ts';

const REL = 'https://github.com/nflverse/nflverse-data/releases/download/';
export async function* csvRows(text: string): AsyncGenerator<Record<string, string>> { yield* csv(text); }
export function* csv(t: string, want?: string[]): Generator<Record<string, string>> {
  let i = 0; const n = t.length;
  const row = (): string[] | null => {
    if (i >= n) return null;
    const out: string[] = [];
    for (;;) {
      if (t.charCodeAt(i) === 34) {
        let s = ''; i++;
        for (;;) { const j = t.indexOf('"', i); if (j < 0) { s += t.slice(i); i = n; break; } s += t.slice(i, j); if (t.charCodeAt(j + 1) === 34) { s += '"'; i = j + 2; } else { i = j + 1; break; } }
        out.push(s);
      } else { let j = i; while (j < n) { const c = t.charCodeAt(j); if (c === 44 || c === 10) break; j++; } out.push(t.charCodeAt(j - 1) === 13 ? t.slice(i, j - 1) : t.slice(i, j)); i = j; }
      if (t.charCodeAt(i) === 13) i++;
      if (i >= n || t.charCodeAt(i) === 10) { i++; return out; }
      i++;
    }
  };
  const head = row();
  if (!head) return;
  const idx = (want ?? head).map((h) => [h, head.indexOf(h)] as const).filter((x) => x[1] >= 0);
  for (let r = row(); r; r = row()) { if (r.length < 2) continue; const o: Record<string, string> = {}; for (const [h, k] of idx) o[h] = r[k] ?? ''; yield o; }
}
export async function nflFile(path: string): Promise<string> {
  const b = Buffer.from(await (await getText(REL + path, 'nflverse', { timeout: 90000 })).arrayBuffer());
  return (path.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8');
}

export interface NflGame { gid: string; eid: string; season: number; week: number; stype: number; start: number; home: string; away: string; hs: number | null; as: number | null; odds: any; j: any }
export function parseSchedule(text: string, seasons: number[]): NflGame[] {
  const out: NflGame[] = [];
  const n = (s: string) => (s === '' ? null : Number(s));
  for (const r of csv(text)) {
    if (!seasons.includes(Number(r.season)) || !r.espn) continue;
    // nflverse: positive spread_line means the home team is favoured. We store the home handicap.
    const sp = n(r.spread_line);
    const spread = sp == null ? null : sp === 0 ? 0 : -sp;
    out.push({
      gid: r.game_id, eid: r.espn, season: Number(r.season), week: Number(r.week), stype: r.game_type === 'REG' ? 2 : 3,
      start: easternToUtc(r.gameday, r.gametime || '13:00'), home: abbr('NFL', r.home_team), away: abbr('NFL', r.away_team), hs: n(r.home_score), as: n(r.away_score),
      odds: spread == null && r.total_line === '' ? null : { book: 'Consensus (nflverse)', close: { spread, sh: n(r.home_spread_odds), sa: n(r.away_spread_odds), total: n(r.total_line), o: n(r.over_odds), u: n(r.under_odds), mh: n(r.home_moneyline), ma: n(r.away_moneyline) }, open: null },
      j: { venue: r.stadium, roof: r.roof, surface: r.surface, temp: n(r.temp), wind: n(r.wind), homeRest: n(r.home_rest), awayRest: n(r.away_rest), type: r.game_type, ref: r.referee || null },
    });
  }
  return out;
}
export function easternToUtc(day: string, time: string): number {
  const guess = Date.parse(`${day}T${time.padStart(5, '0')}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess).map((x) => [x.type, x.value]));
  return guess + (guess - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`));
}

export const DEPTHS = ['Behind the line', '0-9 yards', '10-19 yards', '20+ yards'];
export const GAPS = ['left end', 'left tackle', 'left guard', 'middle', 'right guard', 'right tackle', 'right end'];
const PBP = ['game_id', 'qtr', 'play_type', 'two_point_attempt', 'complete_pass', 'pass_attempt', 'rush_attempt', 'sack', 'air_yards', 'pass_location', 'run_location', 'run_gap', 'yardline_100', 'passer_player_id', 'passing_yards', 'receiver_player_id', 'receiving_yards', 'rusher_player_id', 'rushing_yards', 'pass_touchdown', 'rush_touchdown', 'td_player_id', 'touchdown', 'interception', 'yards_gained', 'posteam', 'defteam', 'lateral_reception', 'lateral_rush', 'td_player_name', 'td_team', 'home_team', 'away_team', 'game_seconds_remaining', 'total_home_score', 'total_away_score', 'home_wp', 'first_down', 'epa', 'yards_after_catch'];

/** Score by score, with nflverse's win probability, plus who reached the end zone first. */
export interface NflFlow { sc: number[]; wp: number[] | null; end: number; first: { p: string; n: string; t: string; s: number } | null; tf: Record<string, { p: string; n: string; t: string; s: number }>; lead: { ch: number; tie: number; h: number; a: number; run: [string, number] } }

interface PbpAcc { q: Record<string, number[]>; pz?: number[]; rz?: number[]; rg?: number[]; px?: number[]; rx?: number[]; gx?: number[]; longCmp?: number; longRec?: number; longRush?: number; rzt?: number; rzc?: number }
/**
 * Zone arrays hold [attempts, completions, yards] for 4 depths x 3 directions; gap arrays hold [carries, yards] x 7.
 * What came of those plays sits beside them: px (thrower) and rx (target) hold [touchdowns, first downs, interceptions, plays
 * that helped the offense, yards after the catch, gains of 20 or more] per zone, gx holds [touchdowns, first downs, plays that
 * helped, runs for no gain or a loss, runs of 10 or more] per gap. A play helped when it raised the points the offense expects.
 */
export function parsePbp(text: string, flows?: Map<string, NflFlow>): Map<string, Map<string, PbpAcc>> {
  const games = new Map<string, Map<string, PbpAcc>>();
  const last = new Map<string, { s: number; run: number; who: string }>();
  for (const r of csv(text, PBP)) {
    if (flows) addFlow(flows, last, r);
    if (r.two_point_attempt === '1') continue;
    const g = games.get(r.game_id) ?? games.set(r.game_id, new Map()).get(r.game_id)!;
    const P = (id: string) => g.get(id) ?? g.set(id, { q: {} }).get(id)!;
    const per = Number(r.qtr) - 1;
    const add = (id: string, k: string, n: number) => { const p = P(id); (p.q[k] ??= [0, 0, 0, 0, 0])[Math.min(4, per)] += n; };
    const y = Number(r.yards_gained) || 0, inside20 = Number(r.yardline_100) <= 20 && r.yardline_100 !== '';
    if (r.pass_attempt === '1' && r.sack !== '1' && r.passer_player_id) {
      const c = r.complete_pass === '1';
      add(r.passer_player_id, 'passAtt', 1);
      if (c) { add(r.passer_player_id, 'cmp', 1); add(r.passer_player_id, 'passYds', Number(r.passing_yards) || 0); P(r.passer_player_id).longCmp = Math.max(P(r.passer_player_id).longCmp ?? 0, Number(r.passing_yards) || 0); }
      if (r.pass_touchdown === '1') add(r.passer_player_id, 'passTd', 1);
      if (r.receiver_player_id) {
        const w = P(r.receiver_player_id);
        if (inside20) w.rzt = (w.rzt ?? 0) + 1;
        if (c) { add(r.receiver_player_id, 'rec', 1); add(r.receiver_player_id, 'recYds', Number(r.receiving_yards) || 0); w.longRec = Math.max(w.longRec ?? 0, Number(r.receiving_yards) || 0); }
      }
      if (r.air_yards !== '' && r.pass_location) {
        const a = Number(r.air_yards), d = a < 0 ? 0 : a < 10 ? 1 : a < 20 ? 2 : 3, x = r.pass_location === 'left' ? 0 : r.pass_location === 'middle' ? 1 : 2, i = (d * 3 + x) * 3;
        const p = P(r.passer_player_id); p.pz ??= new Array(36).fill(0); p.pz[i]++; if (c) { p.pz[i + 1]++; p.pz[i + 2] += y; }
        const more = [r.pass_touchdown === '1', r.first_down === '1', r.interception === '1', Number(r.epa) > 0, c ? Number(r.yards_after_catch) || 0 : 0, c && y >= 20].map(Number), put = (o: number[]) => more.forEach((v, k) => (o[(i / 3) * 6 + k] += v)); put((p.px ??= new Array(72).fill(0)));
        if (r.receiver_player_id) { const w = P(r.receiver_player_id); w.rz ??= new Array(36).fill(0); w.rz[i]++; if (c) { w.rz[i + 1]++; w.rz[i + 2] += y; } put((w.rx ??= new Array(72).fill(0))); }
      }
    } else if (r.rush_attempt === '1' && r.rusher_player_id) {
      const ry = Number(r.rushing_yards) || 0, p = P(r.rusher_player_id);
      add(r.rusher_player_id, 'rushAtt', 1); add(r.rusher_player_id, 'rushYds', ry);
      p.longRush = Math.max(p.longRush ?? 0, ry);
      if (inside20) p.rzc = (p.rzc ?? 0) + 1;
      if (r.run_location) {
        const k = r.run_location === 'middle' ? 3 : r.run_location === 'left' ? (r.run_gap === 'end' ? 0 : r.run_gap === 'tackle' ? 1 : 2) : r.run_gap === 'end' ? 6 : r.run_gap === 'tackle' ? 5 : 4;
        p.rg ??= new Array(14).fill(0); p.rg[k * 2]++; p.rg[k * 2 + 1] += ry;
        p.gx ??= new Array(35).fill(0); [r.rush_touchdown === '1', r.first_down === '1', Number(r.epa) > 0, ry <= 0, ry >= 10].forEach((v, j) => (p.gx![k * 5 + j] += Number(v)));
      }
    }
    if (r.touchdown === '1' && r.td_player_id) add(r.td_player_id, 'atd', 1);
  }
  return games;
}

function addFlow(flows: Map<string, NflFlow>, last: Map<string, { s: number; run: number; who: string }>, r: Record<string, string>) {
  const f = flows.get(r.game_id) ?? flows.set(r.game_id, { sc: [], wp: [], end: 3600, first: null, tf: {}, lead: { ch: 0, tie: 0, h: 0, a: 0, run: ['', 0] } }).get(r.game_id)!, L = last.get(r.game_id) ?? last.set(r.game_id, { s: 0, run: 0, who: '' }).get(r.game_id)!;
  if (r.game_seconds_remaining === '' || r.total_home_score === '') return;
  const q = Number(r.qtr), t = q <= 4 ? 3600 - Number(r.game_seconds_remaining) : 3600 + 600 - Number(r.game_seconds_remaining), H = Number(r.total_home_score), A = Number(r.total_away_score), n = f.sc.length, h = n ? f.sc[n - 2] : 0, a = n ? f.sc[n - 1] : 0;
  f.end = Math.max(f.end, t);
  if (H !== h || A !== a) {
    if (H < h || A < a) return;
    const who = abbr('NFL', H !== h ? r.home_team : r.away_team), pts = H - h + A - a; if (who === L.who) L.run += pts; else { L.who = who; L.run = pts; } if (L.run > f.lead.run[1]) f.lead.run = [who, L.run];
    const s = Math.sign(H - A); if (!s) f.lead.tie++; else { if (L.s && s !== L.s) f.lead.ch++; L.s = s; } f.lead.h = Math.max(f.lead.h, H - A); f.lead.a = Math.max(f.lead.a, A - H);
    f.sc.push(t, H, A); f.wp!.push(r.home_wp === '' ? 50 : Math.round(1000 * Number(r.home_wp)) / 10);
  }
  if (r.touchdown === '1' && r.td_player_id && r.td_team) { const x = { p: r.td_player_id, n: r.td_player_name, t: abbr('NFL', r.td_team), s: t }; f.first ??= x; f.tf[x.t] ??= x; }
}

const N = (s: string | undefined) => (s === '' || s == null ? 0 : Number(s));
const r2 = (x: number) => Math.round(x * 100) / 100;
export function buildNfl(stats: string, snaps: string | null, pbp: Map<string, Map<string, PbpAcc>> | null, idOf: (g: string) => string, pfrOf: (g: string) => string | undefined, homeOf: (gid: string) => string | undefined, gsisOf?: (pfr: string) => string | undefined): { gid: string; row: PgRow }[] {
  const sn = new Map<string, [number, number]>();
  if (snaps) for (const r of csv(snaps)) sn.set(`${r.game_id}|${r.pfr_player_id}`, [Number(r.offense_snaps), Math.round(Number(r.offense_pct) * 100)]);
  const out: { gid: string; row: PgRow }[] = [], seen = new Set<string>();
  const OFF = new Set(['QB', 'RB', 'FB', 'WR', 'TE', 'K', 'HB']);
  for (const r of csv(stats)) {
    if (!OFF.has(r.position) && !(N(r.targets) + N(r.carries) + N(r.attempts))) continue;
    const tdx = N(r.special_teams_tds) + N(r.fumble_recovery_tds) + N(r.def_tds);
    const s: StatLine = {
      cmp: N(r.completions), passAtt: N(r.attempts), passYds: N(r.passing_yards), passTd: N(r.passing_tds), int: N(r.passing_interceptions), sk: N(r.sacks_suffered),
      rushAtt: N(r.carries), rushYds: N(r.rushing_yards), rushTd: N(r.rushing_tds), rec: N(r.receptions), tgts: N(r.targets), recYds: N(r.receiving_yards), recTd: N(r.receiving_tds),
      airYds: N(r.receiving_air_yards), tshare: r.target_share ? Math.round(Number(r.target_share) * 1000) / 10 : 0, atd: N(r.rushing_tds) + N(r.receiving_tds) + tdx,
      fpts: Math.round(N(r.fantasy_points_ppr) * 10) / 10,
      epaP: r2(N(r.passing_epa)), epaR: r2(N(r.rushing_epa)), epaC: r2(N(r.receiving_epa)), yac: N(r.receiving_yards_after_catch), ays: Math.round(N(r.air_yards_share) * 1000) / 10, pAir: N(r.passing_air_yards), fdC: N(r.receiving_first_downs), fdR: N(r.rushing_first_downs),
    };
    if (r.passing_cpoe) s.cpoe = r2(N(r.passing_cpoe));
    if (r.position === 'K') { s.fgm = N(r.fg_made); s.fga = N(r.fg_att); s.xpm = N(r.pat_made); s.kpts = s.fgm * 3 + s.xpm; }
    const pfr = pfrOf(r.player_id), k = pfr ? sn.get(`${r.game_id}|${pfr}`) : undefined;
    // Kickers play no offensive snaps, so a zero there must not read as "did not play".
    if (k && r.position !== 'K') { s.snaps = k[0]; s.snapPct = k[1]; }
    const g = pbp?.get(r.game_id);
    if (g) {
      const p = g.get(r.player_id);
      s.longCmp = p?.longCmp ?? 0; s.longRec = p?.longRec ?? 0; s.longRush = p?.longRush ?? 0; s.rzt = p?.rzt ?? 0; s.rzc = p?.rzc ?? 0;
      const q: Record<string, number[]> = {};
      for (const f of ['passYds', 'cmp', 'passAtt', 'passTd', 'rushYds', 'rushAtt', 'recYds', 'rec', 'atd']) {
        const arr = p?.q[f] ?? [0, 0, 0, 0, 0];
        if (arr.reduce((a, b) => a + b, 0) === s[f]) q[f] = arr;
      }
      s.q = q;
      if (p?.pz) s.pz = p.pz; if (p?.rz) s.rz = p.rz; if (p?.rg) s.rg = p.rg; if (p?.px) s.px = p.px; if (p?.rx) s.rx = p.rx; if (p?.gx) s.gx = p.gx;
    }
    const team = abbr('NFL', r.team), opp = abbr('NFL', r.opponent_team);
    if (pfr) seen.add(`${r.game_id}|${pfr}`);
    out.push({ gid: r.game_id, row: { player: idOf(r.player_id), team, opp, home: homeOf(r.game_id) === team ? 1 : 0, s, name: r.player_display_name, pos: r.position } });
  }
  // Someone who played but never touched the ball is missing from the stats file. That is a real zero, and
  // leaving it out would flatter every over.
  if (snaps && gsisOf) for (const r of csv(snaps)) {
    if (!(Number(r.offense_snaps) > 0) || !['QB', 'RB', 'FB', 'WR', 'TE'].includes(r.position) || seen.has(`${r.game_id}|${r.pfr_player_id}`)) continue;
    const id = gsisOf(r.pfr_player_id); if (!id) continue;
    const s: StatLine = { snaps: Number(r.offense_snaps), snapPct: Math.round(Number(r.offense_pct) * 100), q: {} };
    for (const k of ['cmp', 'passAtt', 'passYds', 'passTd', 'int', 'sk', 'rushAtt', 'rushYds', 'rushTd', 'rec', 'tgts', 'recYds', 'recTd', 'airYds', 'tshare', 'atd', 'fpts', 'epaP', 'epaR', 'epaC', 'yac', 'ays', 'pAir', 'fdC', 'fdR', 'longCmp', 'longRec', 'longRush', 'rzt', 'rzc']) s[k] = 0;
    for (const f of ['passYds', 'cmp', 'passAtt', 'passTd', 'rushYds', 'rushAtt', 'recYds', 'rec', 'atd']) s.q![f] = [0, 0, 0, 0, 0];
    const team = abbr('NFL', r.team), opp = abbr('NFL', r.opponent);
    out.push({ gid: r.game_id, row: { player: idOf(id), team, opp, home: homeOf(r.game_id) === team ? 1 : 0, s, name: r.player, pos: r.position } });
  }
  return out;
}
