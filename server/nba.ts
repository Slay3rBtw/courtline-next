/** NBA box score + play-by-play parsing. Source: ESPN game summary. */
import { zoneOf } from '../shared/court.ts';
import { abbr } from './teams.ts';
import type { StatLine } from '../shared/markets.ts';

export interface PgRow { player: string; team: string; opp: string; home: number; s: StatLine; name: string; pos: string; jersey?: string }
export interface ShotRow { player: string; d: number[][] }

export const ZONES = ['rim', 'paint', 'mid', 'lc3', 'rc3', 'ab3'] as const;
export { zoneOf };
export const SHOT_TYPES = ['Dunk', 'Layup', 'Floater', 'Hook', 'Pull-up', 'Step-back', 'Fadeaway', 'Tip / putback', 'Jump shot'];
export function shotType(t: string): number {
  if (/putback|tip/i.test(t)) return 7;
  if (/dunk/i.test(t)) return 0;
  if (/floating|floater/i.test(t)) return 2;
  if (/hook/i.test(t)) return 3;
  if (/layup|finger roll/i.test(t)) return 1;
  if (/step ?back/i.test(t)) return 5;
  if (/pull-?up/i.test(t)) return 4;
  if (/fade|turnaround/i.test(t)) return 6;
  return 8;
}
const split = (s: string) => s.split('-').map(Number);

export function parseSummary(d: any): { rows: PgRow[]; shots: ShotRow[]; assists: ShotRow[]; q: { home: number[]; away: number[] }; mismatches: number; team: Record<string, any> } {
  const comp = d.header.competitions[0];
  const side: Record<string, { ab: string; home: boolean }> = {};
  const q = { home: [] as number[], away: [] as number[] };
  for (const c of comp.competitors) {
    side[c.team.id] = { ab: abbr('NBA', c.team.abbreviation), home: c.homeAway === 'home' };
    q[c.homeAway as 'home' | 'away'] = (c.linescores ?? []).map((x: any) => Number(x.displayValue));
  }
  const abs = Object.values(side);
  const rows = new Map<string, PgRow>();
  for (const t of d.boxscore?.players ?? []) {
    const me = side[t.team.id];
    if (!me) continue;
    const opp = abs.find((x) => x !== me)!.ab;
    const st = t.statistics?.[0];
    for (const a of st?.athletes ?? []) {
      const base = { player: `NBA:${a.athlete.id}`, name: a.athlete.displayName, pos: a.athlete.position?.abbreviation ?? '', jersey: a.athlete.jersey, team: me.ab, opp, home: me.home ? 1 : 0 };
      if (a.didNotPlay || !a.stats?.length) {
        rows.set(a.athlete.id, { ...base, s: { dnp: a.reason || 'Did not play' } });
        continue;
      }
      const v: Record<string, string> = Object.fromEntries((st.keys as string[]).map((k, i) => [k, a.stats[i]]));
      const [fgm, fga] = split(v['fieldGoalsMade-fieldGoalsAttempted']);
      const [tpm, tpa] = split(v['threePointFieldGoalsMade-threePointFieldGoalsAttempted']);
      const [ftm, fta] = split(v['freeThrowsMade-freeThrowsAttempted']);
      const s: StatLine = {
        min: Number(v.minutes), pts: Number(v.points), reb: Number(v.rebounds), ast: Number(v.assists), stl: Number(v.steals), blk: Number(v.blocks), tov: Number(v.turnovers),
        fgm, fga, tpm, tpa, ftm, fta, oreb: Number(v.offensiveRebounds), dreb: Number(v.defensiveRebounds), pf: Number(v.fouls), pm: Number(v.plusMinus), st: a.starter ? 1 : 0,
      };
      if (!Number.isFinite(s.min)) continue;
      for (const k of Object.keys(s)) if (!Number.isFinite(s[k])) delete s[k];
      const tens = [s.pts, s.reb, s.ast, s.stl, s.blk].filter((x) => x >= 10).length;
      s.dd = tens >= 2 ? 1 : 0;
      s.td = tens >= 3 ? 1 : 0;
      s.fpts = Math.round((s.pts + 1.2 * s.reb + 1.5 * s.ast + 3 * s.stl + 3 * s.blk - s.tov) * 10) / 10;
      rows.set(a.athlete.id, { ...base, s });
    }
  }
  // Play-by-play: quarter splits, shots, shot types.
  const nq = Math.max(4, ...(d.plays ?? []).map((p: any) => p.period?.number ?? 0));
  const Q = new Map<string, Record<string, number[]>>();
  const add = (id: string, k: string, per: number, n: number) => {
    let r = Q.get(id);
    if (!r) Q.set(id, (r = {}));
    (r[k] ??= new Array(nq).fill(0))[per] += n;
  };
  const shots = new Map<string, number[][]>(), passes = new Map<string, number[][]>(), helped = new Map<string, [number, number]>();
  for (const p of d.plays ?? []) {
    const per = (p.period?.number ?? 1) - 1;
    const who = (p.participants ?? []).map((x: any) => String(x.athlete.id));
    const ty: string = p.type?.text ?? '';
    if (p.shootingPlay && who[0]) {
      const ft = /free throw/i.test(ty);
      const made = !!p.scoringPlay;
      if (made) add(who[0], 'pts', per, p.scoreValue || p.pointsAttempted || (ft ? 1 : 0));
      if (!ft) {
        const three = p.pointsAttempted === 3 || /three point/i.test(p.text ?? '');
        if (made && three) add(who[0], 'tpm', per, 1);
        if (made && who[1] && /assists\)/.test(p.text ?? '')) { add(who[1], 'ast', per, 1); const x = helped.get(who[0]) ?? [0, 0]; x[three ? 1 : 0]++; helped.set(who[0], x); }
        const x = p.coordinate?.x, y = p.coordinate?.y;
        if (Number.isFinite(x) && Math.abs(x) < 100 && Math.abs(y) < 100) {
          const list = shots.get(who[0]) ?? [];
          list.push([x, y, made ? 1 : 0, three ? 3 : 2, per + 1, zoneOf(x, y, three), shotType(ty)]);
          shots.set(who[0], list);
          // The feed names the passer on made baskets only, so this is where the teammate scored, not where the pass came from.
          if (made && who[1] && /assists\)/.test(p.text ?? '')) (passes.get(who[1]) ?? passes.set(who[1], []).get(who[1])!).push([x, y, three ? 3 : 2, per + 1, shotType(ty), Number(who[0])]);
        }
      }
    } else if (/rebound/i.test(ty) && who[0]) add(who[0], 'reb', per, 1);
  }
  let mismatches = 0;
  for (const [id, r] of rows) {
    if (r.s.dnp) continue;
    const got = Q.get(id) ?? {};
    const out: Record<string, number[]> = {};
    for (const k of ['pts', 'reb', 'ast', 'tpm']) {
      const arr = got[k] ?? new Array(nq).fill(0);
      // Only keep a quarter split when it adds up to the official box score.
      if (arr.reduce((a, b) => a + b, 0) === r.s[k]) out[k] = arr; else mismatches++;
    }
    if ((d.plays ?? []).length) { r.s.q = out; const x = helped.get(id) ?? [0, 0]; r.s.ah2 = x[0]; r.s.ah3 = x[1]; }
    // Zeros mean "read, none found"; a game without this field has not been read for passers yet.
    if (shots.size) { r.s.az = new Array(6).fill(0); for (const a of passes.get(id) ?? []) r.s.az[zoneOf(a[0], a[1], a[2] === 3)]++; }
    const sh = shots.get(id);
    if (sh) {
      const z = new Array(12).fill(0), t = new Array(SHOT_TYPES.length * 2).fill(0);
      for (const a of sh) { z[a[5] * 2] += a[2]; z[a[5] * 2 + 1]++; t[a[6] * 2] += a[2]; t[a[6] * 2 + 1]++; }
      r.s.z = z; r.s.t = t;
    }
  }
  const team: Record<string, any> = {};
  for (const t of d.boxscore?.teams ?? []) {
    const o: any = {};
    for (const x of t.statistics ?? []) {
      if (x.name === 'pointsInPaint') o.paint = Number(x.displayValue);
      if (x.name === 'fastBreakPoints') o.fb = Number(x.displayValue);
      if (x.name === 'totalTurnovers') o.tov = Number(x.displayValue);
      if (x.name === 'totalRebounds') o.reb = Number(x.displayValue);
      if (x.name === 'turnoverPoints') o.pto = Number(x.displayValue);
    }
    if (side[t.team.id]) team[side[t.team.id].ab] = o;
  }
  return { rows: [...rows.values()], shots: [...shots].map(([id, dd]) => ({ player: `NBA:${id}`, d: dd })), assists: [...passes].map(([id, dd]) => ({ player: `NBA:${id}`, d: dd })), q, mismatches, team };
}

/** Opening and closing game lines from the summary's sportsbook panel. */
export function parseOdds(pc: any): any | null {
  const x = Array.isArray(pc) ? pc[0] : pc;
  if (!x) return null;
  const n = (v: any) => { const k = Number(String(v ?? '').replace(/^[ou+]/i, '')); return v == null || v === '' || !Number.isFinite(k) ? null : k; };
  const am = (v: any) => { const s = String(v ?? '').toUpperCase(); if (s === 'EVEN') return 100; const k = n(v); return k != null && Math.abs(k) >= 100 ? k : null; };
  const pick = (w: 'close' | 'open') => {
    const o = {
      spread: n(x.pointSpread?.home?.[w]?.line), sh: am(x.pointSpread?.home?.[w]?.odds), sa: am(x.pointSpread?.away?.[w]?.odds),
      total: n(x.total?.over?.[w]?.line), o: am(x.total?.over?.[w]?.odds), u: am(x.total?.under?.[w]?.odds),
      mh: am(x.moneyline?.home?.[w]?.odds), ma: am(x.moneyline?.away?.[w]?.odds),
    };
    return Object.values(o).some((v) => v != null) ? o : null;
  };
  let close = pick('close');
  // Fall back to the flat fields, which carry the same book's numbers.
  if (!close || close.spread == null) {
    const s = n(x.spread);
    if (s != null || n(x.overUnder) != null) close = {
      spread: s, sh: am(x.homeTeamOdds?.spreadOdds), sa: am(x.awayTeamOdds?.spreadOdds), total: n(x.overUnder), o: am(x.overOdds), u: am(x.underOdds),
      mh: am(x.homeTeamOdds?.moneyLine), ma: am(x.awayTeamOdds?.moneyLine),
    };
  }
  if (!close) return null;
  return { book: x.provider?.name ?? null, close, open: pick('open') };
}
