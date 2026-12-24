/** How a game unfolded, from ESPN's NBA play-by-play: the score over time, who was on the floor, and who scored first. */
import type { PgRow } from './nba.ts';

/** One group of five and what happened while they played together. Times are seconds since tip-off. */
export interface Stint { a: number; b: number; p: string[]; f: number; g: number }
export interface First { p: string; t: string; s: number; three: number }
export interface Flow {
  /** Flat triples: seconds played, home score, away score. One for every change of score. */
  sc: number[];
  /** ESPN's chance of a home win, in percent, at each score in `sc`. */
  wp: number[] | null;
  end: number;
  /** First basket of the game and of each team. Free throws do not count, which matches how books grade it. */
  first: First | null; tf: Record<string, First>;
  /** Opening jump ball: who took it and which team got it. */
  tip: { w: string; h: string | null; a: string | null } | null;
  lead: { ch: number; tie: number; h: number; a: number; run: [string, number] };
  st: { h: Stint[] | null; a: Stint[] | null };
}
const LEN = 720, OT = 300;
export const startOf = (per: number) => (per <= 4 ? (per - 1) * LEN : 4 * LEN + (per - 5) * OT);
const clock = (s: string | undefined) => { const p = String(s ?? '0').split(':').map(Number); return p.length === 2 ? p[0] * 60 + p[1] : p[0]; };
/** Things a player can be charged with from the bench, so they do not prove he was on the floor. */
const BENCH = /technical|ejection|timeout|review|challenge|substitution/i;

/** With `on`, the game is still being played: the score so far is enough, and lineups are left for the final. */
export function parseFlow(d: any, rows: PgRow[], on = false): Flow | null {
  const plays: any[] = d.plays ?? [], comp = d.header?.competitions?.[0]; if (plays.length < (on ? 5 : 50) || !comp) return null;
  const home = rows.find((r) => r.home)?.team, away = rows.find((r) => !r.home)?.team; if (!home || !away) return null;
  const side = new Map(rows.map((r) => [r.player.slice(4), r]));
  const at = (p: any) => { const per = p.period?.number ?? 1; return Math.round(startOf(per) + (per <= 4 ? LEN : OT) - clock(p.clock?.displayValue)); };
  const wpBy = new Map<string, number>((d.winprobability ?? []).map((x: any) => [String(x.playId), Math.round(1000 * x.homeWinPercentage) / 10]));
  const sc: number[] = [], wp: number[] = [], tf: Record<string, First> = {}, lead = { ch: 0, tie: 0, h: 0, a: 0, run: ['', 0] as [string, number] };
  let first: First | null = null, h = 0, a = 0, last = 0, run = 0, who = '', w = 50, end = 0;
  for (const p of plays) {
    const t = at(p); end = Math.max(end, t); if (wpBy.has(String(p.id))) w = wpBy.get(String(p.id))!;
    const H = p.homeScore ?? h, A = p.awayScore ?? a; if (H < h || A < a) continue;
    if (H !== h || A !== a) {
      const tm = H !== h ? home : away, n = H - h + A - a; if (tm === who) run += n; else { who = tm; run = n; } if (run > lead.run[1]) lead.run = [tm, run];
      h = H; a = A; const s = Math.sign(h - a); if (!s) lead.tie++; else { if (last && s !== last) lead.ch++; last = s; } lead.h = Math.max(lead.h, h - a); lead.a = Math.max(lead.a, a - h);
      sc.push(t, h, a); wp.push(w);
    }
    const id = p.participants?.[0]?.athlete?.id;
    if (p.shootingPlay && p.scoringPlay && id && !/free throw/i.test(p.type?.text ?? '')) {
      const r = side.get(String(id)); if (!r) continue; const f: First = { p: r.player, t: r.team, s: t, three: p.scoreValue === 3 ? 1 : 0 };
      first ??= f; tf[r.team] ??= f;
    }
  }
  // The feed's final score has to match, or nothing here can be trusted.
  const fin = (x: string) => Number(comp.competitors.find((c: any) => c.homeAway === x).score); if (!on && (h !== fin('home') || a !== fin('away'))) return null;
  const j = plays.find((p) => /jump ?ball/i.test(p.type?.text ?? '') && (p.period?.number ?? 1) === 1 && at(p) === 0), jp = (j?.participants ?? []).slice(0, 2).map((x: any) => side.get(String(x.athlete.id))).filter(Boolean) as PgRow[];
  // The third name is the player who came up with the ball.
  const got = j?.participants?.[2] ? side.get(String(j.participants[2].athlete.id))?.team : null;
  const tip = got ? { w: got, h: jp.find((r) => r.team === home)?.player ?? null, a: jp.find((r) => r.team === away)?.player ?? null } : null;
  return { sc, wp: wpBy.size ? wp : null, end, first, tf, tip, lead, st: on ? { h: null, a: null } : { h: stints(plays, rows.filter((r) => r.home), true, at), a: stints(plays, rows.filter((r) => !r.home), false, at) } };
}

/**
 * Rebuilds who was on the floor. ESPN lists every substitution inside a period but not the changes made between periods, so each
 * period's starting five is worked out from who acts before being subbed in. The result is kept only if it reproduces every
 * player's official plus-minus and minutes. Otherwise this team's lineups are left out for this game.
 */
export function stints(plays: any[], mine: PgRow[], home: boolean, at: (p: any) => number): Stint[] | null {
  const ids = new Map(mine.filter((r) => !r.s.dnp).map((r) => [r.player.slice(4), r])), out: Stint[] = [], nPer = Math.max(...plays.map((p) => p.period?.number ?? 1));
  let on: Set<string> = new Set(), h = 0, a = 0;
  for (let per = 1; per <= nPer; per++) {
    const ps = plays.filter((p) => (p.period?.number ?? 1) === per), seen = new Set<string>(), start = new Set<string>(), subbed = new Set<string>();
    for (const p of ps) {
      const who = (p.participants ?? []).map((x: any) => String(x.athlete.id)), sub = /substitution/i.test(p.type?.text ?? '');
      if (sub) { const [i, o] = who; if (ids.has(o) && !seen.has(o)) { seen.add(o); start.add(o); } if (ids.has(i) && !seen.has(i)) { seen.add(i); subbed.add(i); } continue; }
      if (BENCH.test(p.type?.text ?? '')) continue;
      for (const x of who) if (ids.has(x) && !seen.has(x)) { seen.add(x); start.add(x); }
    }
    if (per === 1) { const s = mine.filter((r) => r.s.st).map((r) => r.player.slice(4)); if (s.length === 5) { start.clear(); s.forEach((x) => start.add(x)); } }
    // Someone who played the whole period without a single event was most likely already on the floor.
    if (start.size < 5) for (const x of on) if (start.size < 5 && !seen.has(x)) start.add(x);
    if (start.size !== 5) return null;
    on = new Set(start);
    const open = (t: number): Stint => ({ a: t, b: t, p: [...on].sort(), f: 0, g: 0 });
    let cur = open(startOf(per)), foul: { t: number; s: Stint } | null = null; out.push(cur);
    for (const p of ps) {
      const ty = p.type?.text ?? '', t = at(p);
      if (/substitution/i.test(ty)) {
        const [i, o] = (p.participants ?? []).map((x: any) => String(x.athlete.id)); if (!ids.has(i) && !ids.has(o)) continue;
        if (!on.has(o) || on.has(i)) return null; cur.b = t; on.delete(o); on.add(i); cur = open(t); out.push(cur);
      } else if (/foul/i.test(ty)) foul = { t, s: cur };
      const dh = Math.max(0, (p.homeScore ?? h) - h), da = Math.max(0, (p.awayScore ?? a) - a); h += dh; a += da;
      // Free throws count for the five on the floor when the foul was called, even if someone checks in before they are shot.
      if (dh || da) { const to = foul && foul.t === t && /free throw/i.test(ty) ? foul.s : cur; to.f += home ? dh : da; to.g += home ? da : dh; }
    }
    cur.b = startOf(per) + (per <= 4 ? LEN : OT);
  }
  const M = new Map<string, [number, number]>(); for (const s of out) for (const x of s.p) { const m = M.get(x) ?? [0, 0]; m[0] += s.b - s.a; m[1] += s.f - s.g; M.set(x, m); }
  for (const [x, r] of ids) { const m = M.get(x) ?? [0, 0]; if (Math.abs(m[0] / 60 - r.s.min) > 1.01 || (r.s.pm != null && m[1] !== r.s.pm)) return null; }
  return out.filter((s) => s.b > s.a || s.f || s.g).map((s) => ({ ...s, p: s.p.map((x) => `NBA:${x}`) }));
}
