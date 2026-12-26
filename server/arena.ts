/**
 * The building an NBA game is played in: what it is, what games there look like, how far each team came, and how tonight's players
 * have done on that floor. Everything here is counted from finished games. The facts about the buildings are in shared/arenas.ts.
 */
import { ARENAS, homeOf, miles, offsetAt } from '../shared/arenas.ts';
import * as A from './analytics.ts';
import { byGame, byPlayer, cached, closing, games, played, season, teams, type Game } from './store.ts';

const DAY = 864e5, H = 3600e3, r1 = (x: number) => Math.round(x * 10) / 10, avg = (a: number[]) => (a.length ? a.reduce((p, x) => p + x, 0) / a.length : null), r = (x: number | null) => (x == null ? null : r1(x));
type Span = 'now' | 'all';
interface Sum { pts: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; reb: number; ast: number; tov: number; z: number[] }
const KEYS = ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'reb', 'ast', 'tov'] as const;
const zero = (): Sum => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, tov: 0, z: new Array(12).fill(0) });
const plus = (a: Sum, b: Sum) => { for (const k of KEYS) a[k] += b[k]; b.z.forEach((v, i) => (a.z[i] += v)); return a; };
/** One team's box score in one game. */
const box = (g: Game, t: string) => { const o = zero(); for (const x of byGame.get(g.id) ?? []) if (x.team === t && !x.s.dnp) { for (const k of KEYS) o[k] += Number(x.s[k]) || 0; (x.s as any).z?.forEach((v: number, i: number) => (o.z[i] += v)); } return o; };
const poss = (s: Sum) => s.fga + 0.44 * s.fta - s.oreb + s.tov;
/** Finished games that count. Preseason is left out because the stars sit. */
const done = () => cached('ar:done', () => [...games.values()].filter((g) => g.league === 'NBA' && g.state === 'post' && g.stype !== 1 && g.hs != null && g.as != null && g.stats === 2).sort((a, b) => a.start - b.start));
const within = (s: Span) => (s === 'all' ? done() : done().filter((g) => g.season === season('NBA')));
const place = (g: Game) => String(g.j.venue ?? '');
/** The game is on the home side's own floor, not a borrowed one. */
const own = (g: Game) => ARENAS[place(g)]?.team === g.home;

export interface Stat {
  venue: string; team: string | null; n: number; w: number; l: number; ats: [number, number, number]; ou: [number, number, number];
  /** Average points: the home side, the visitors, and both. */ pf: number; pa: number; tot: number; mar: number;
  /** The home team's away games, for the same three numbers. */ away: { n: number; tot: number; mar: number; w: number; l: number } | null;
  att: number | null; top: number | null; full: number; attN: number; pace: number | null;
  /** Visitors here, next to what the same teams do in all their other games, weighted by how much each shot here. */
  v3: number | null; v3u: number | null; vft: number | null; vftu: number | null; vpts: number | null; vptsu: number | null;
  /** Every shot by the visitors, by zone. */ z: number[];
}
const RATE: [keyof Sum, keyof Sum][] = [['tpm', 'tpa'], ['ftm', 'fta']];
/** Each building over this season, or over every season we hold. */
export const arenaStats = (s: Span) => cached(`ar:st:${s}`, () => {
  const all = within(s), bx = new Map<string, [Sum, Sum]>(), team = new Map<string, { s: Sum; n: number }>(), at = new Map<string, Game[]>(), road = new Map<string, Game[]>();
  for (const g of all) {
    const h = box(g, g.home), a = box(g, g.away); bx.set(g.id, [h, a]);
    for (const [t, x] of [[g.home, h], [g.away, a]] as const) { const q = team.get(t) ?? team.set(t, { s: zero(), n: 0 }).get(t)!; plus(q.s, x); q.n++; }
    (at.get(place(g)) ?? at.set(place(g), []).get(place(g))!).push(g); (road.get(g.away) ?? road.set(g.away, []).get(g.away)!).push(g);
  }
  const out = new Map<string, Stat>();
  for (const [venue, G] of at) {
    const f = ARENAS[venue], br = G.map((g) => A.betResult(g, true)), c = (k: 'ats' | 'ou', v: string) => br.filter((x) => x[k] === v).length, V = zero(), HH = zero(); for (const g of G) { plus(HH, bx.get(g.id)![0]); plus(V, bx.get(g.id)![1]); }
    // What the same visitors would have made at their usual rate, leaving their games in this building out.
    const mine = new Map<string, { s: Sum; n: number }>(); for (const g of G) for (const [t, x] of [[g.home, bx.get(g.id)![0]], [g.away, bx.get(g.id)![1]]] as const) { const q = mine.get(t) ?? mine.set(t, { s: zero(), n: 0 }).get(t)!; plus(q.s, x); q.n++; }
    const usual = (m: keyof Sum, a: keyof Sum) => { let e = 0, n = 0; for (const g of G) { const t = g.away, T = team.get(t)!, M = mine.get(t)!, den = (T.s[a] as number) - (M.s[a] as number), here = bx.get(g.id)![1][a] as number; if (den > 0) { e += (here * ((T.s[m] as number) - (M.s[m] as number))) / den; n += here; } } return n ? e / n : null; };
    const pu = avg(G.flatMap((g) => { const T = team.get(g.away)!, M = mine.get(g.away)!; return T.n > M.n ? [(T.s.pts - M.s.pts) / (T.n - M.n)] : []; })), crowd = G.map((g) => Number(g.j.att) || 0).filter((x) => x > 0), rd = f?.team ? road.get(f.team) ?? [] : [], tt = (g: Game) => g.hs! + g.as!;
    const [t3, ft] = RATE.map(([m, a]) => [V[a] ? (V[m] as number) / (V[a] as number) : null, usual(m, a)]);
    out.set(venue, {
      venue, team: f?.team ?? null, n: G.length, w: G.filter((g) => g.hs! > g.as!).length, l: G.filter((g) => g.hs! < g.as!).length, ats: [c('ats', 'W'), c('ats', 'L'), c('ats', 'P')], ou: [c('ou', 'O'), c('ou', 'U'), c('ou', 'P')],
      pf: r1(avg(G.map((g) => g.hs!))!), pa: r1(avg(G.map((g) => g.as!))!), tot: r1(avg(G.map(tt))!), mar: r1(avg(G.map((g) => g.hs! - g.as!))!),
      away: rd.length ? { n: rd.length, tot: r1(avg(rd.map(tt))!), mar: r1(avg(rd.map((g) => g.as! - g.hs!))!), w: rd.filter((g) => g.as! > g.hs!).length, l: rd.filter((g) => g.as! < g.hs!).length } : null,
      att: crowd.length ? Math.round(avg(crowd)!) : null, top: crowd.length ? Math.max(...crowd) : null, full: f?.cap ? crowd.filter((x) => x >= f.cap!).length : 0, attN: crowd.length,
      pace: r(avg(G.map((g) => { const [h, a] = bx.get(g.id)!, ot = Math.max(0, (g.j.q?.home?.length ?? 4) - 4); return ((poss(h) + poss(a)) / 2) * (48 / (48 + 5 * ot)); }))),
      v3: t3[0], v3u: t3[1], vft: ft[0], vftu: ft[1], vpts: r1(avg(G.map((g) => g.as!))!), vptsu: r(pu), z: V.z,
    });
  }
  return out;
});
/** The whole league over the same games, for "average" marks. */
export const leagueLine = (s: Span) => cached(`ar:lg:${s}`, () => { const G = within(s), z = new Array(12).fill(0) as number[], crowd = G.map((g) => Number(g.j.att) || 0).filter((x) => x > 0); let w = 0; for (const g of G) { if (g.hs! > g.as! && own(g)) w++; box(g, g.away).z.forEach((v, i) => (z[i] += v)); } const o = G.filter(own); return { n: G.length, tot: r(avg(G.map((g) => g.hs! + g.as!))), mar: r(avg(o.map((g) => g.hs! - g.as!))), win: o.length ? w / o.length : null, att: crowd.length ? Math.round(avg(crowd)!) : null, z }; });
/** The 30 homes, with only what a ranking needs. */
const homes = (s: Span) => cached(`ar:hm:${s}`, () => [...arenaStats(s).values()].filter((x) => x.team).map(({ z, ...x }) => x));

const face = (g: Game) => ({ id: g.id, start: g.start, state: g.state, season: g.season, stype: g.stype, home: g.home, away: g.away, hs: g.hs, as: g.as, att: Number(g.j.att) || null, note: g.j.note ?? null, ...A.betResult(g, true) });
/** How a team got here: from where, how far, how many hours the clock moved, and how much rest it had. */
export function trip(g: Game, t: string) {
  const to = ARENAS[place(g)], past = cached(`ar:sc:${t}`, () => [...games.values()].filter((x) => x.league === 'NBA' && x.state !== 'off' && (x.home === t || x.away === t)).sort((a, b) => a.start - b.start)), i = past.findIndex((x) => x.id === g.id), last = past[i - 1];
  if (!to || i < 1 || g.start - last.start > 12 * DAY || last.season !== g.season) return null;
  const from = ARENAS[place(last)]; if (!from) return null;
  let leg = 0; if (g.home !== t || !own(g)) for (let k = i; k >= 0 && !(past[k].home === t && own(past[k])) && past[k].season === g.season; k--) leg++;
  const et = (x: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(x), rest = Math.round((Date.parse(et(g.start)) - Date.parse(et(last.start))) / DAY) - 1;
  return { from: place(last), city: from.city, last: last.id, opp: last.home === t ? last.away : last.home, was: last.home === t, mi: Math.round(miles(from, to)), tz: offsetAt(to.tz, g.start) - offsetAt(from.tz, g.start), ft: to.ft - from.ft, rest, leg, week: past.slice(0, i + 1).filter((x) => x.start > g.start - 7 * DAY + H).length };
}
const PK = ['min', 'pts', 'reb', 'ast', 'tpm'] as const;
/** Players on either side who have played here before, next to what they do everywhere else over the same seasons. */
function people(venue: string, t: string, before: number) {
  const m = (a: any[], k: string) => r1(a.reduce((q, x) => q + (Number(x.s[k]) || 0), 0) / a.length), line = (a: any[]) => Object.fromEntries(PK.map((k) => [k, m(a, k)]));
  return A.roster('NBA', t).flatMap((p) => { const a = (byPlayer.get(p.id) ?? []).filter((x) => x.g.stype !== 1 && x.g.start < before && played(x)), h = a.filter((x) => place(x.g) === venue), o = a.filter((x) => place(x.g) !== venue); if (!h.length || o.length < 3) return []; const v = h.map((x) => { const c = closing(x.g.id, p.id, 'pts'); return c ? Math.sign((x.s.pts ?? 0) - c.line) : null; }).filter((x) => x != null); return [{ ...A.cardP(p.id), n: h.length, h: line(h), o: line(o), ov: [v.filter((x) => x! > 0).length, v.filter((x) => x! < 0).length], last: h.sort((x, y) => y.g.start - x.g.start).slice(0, 8).map((x) => [x.g.id, x.s.pts ?? 0]) }]; }).sort((x, y) => y.o.min - x.o.min).slice(0, 12);
}
/** The best nights anyone has had here in the seasons we hold. */
const bests = (venue: string) => cached(`ar:bs:${venue}`, () => {
  const rows = done().filter((g) => place(g) === venue).flatMap((g) => byGame.get(g.id) ?? []).filter(played), top = (k: string, f: (x: (typeof rows)[number]) => boolean) => { let b: (typeof rows)[number] | null = null; for (const x of rows) if (f(x) && (!b || (x.s[k] ?? 0) > (b.s[k] ?? 0))) b = x; return b && { ...A.cardP(b.p), team: b.team, v: b.s[k] ?? 0, opp: b.opp, g: b.g.id, start: b.g.start }; };
  return (['pts', 'reb', 'ast', 'tpm'] as const).map((k) => ({ k, home: top(k, (x) => x.home), away: top(k, (x) => !x.home) }));
});
/** Everything the Stadium section shows for one game. */
export function arenaView(id: string) {
  const g = games.get(id); if (!g || g.league !== 'NBA' || !place(g)) return null;
  const venue = place(g), here = done().filter((x) => place(x) === venue), v = here.filter((x) => (x.away === g.away || x.home === g.away) && x.id !== id && x.start < g.start);
  const st = (s: Span) => { const x = arenaStats(s).get(venue); return x ?? null; };
  return {
    venue, g: { ...face(g), detail: g.j.detail ?? null, tv: g.j.tv ?? [], refs: g.j.refs ?? [] }, season: season('NBA'), own: own(g), st: { now: st('now'), all: st('all') }, lg: { now: leagueLine('now'), all: leagueLine('all') }, homes: { now: homes('now'), all: homes('all') },
    games: here.slice(-24).map(face).reverse(), high: [...here].sort((a, b) => b.hs! + b.as! - a.hs! - a.as!).slice(0, 1).map(face), big: [...here].sort((a, b) => Math.abs(b.hs! - b.as!) - Math.abs(a.hs! - a.as!)).slice(0, 1).map(face), loud: here.filter((x) => Number(x.j.att) > 0).sort((a, b) => b.j.att - a.j.att).slice(0, 1).map(face),
    trip: { home: trip(g, g.home), away: trip(g, g.away) }, visits: v.map((x) => { const f = face(x), h = x.home === g.away; return { ...f, won: h ? x.hs! > x.as! : x.as! > x.hs! }; }).reverse(),
    who: { away: people(venue, g.away, g.start), home: people(venue, g.home, g.start) }, best: bests(venue),
  };
}
/** All 30 homes at once, each with its next game. */
export function arenaList() {
  const next = new Map<string, Game>(); for (const g of [...games.values()].filter((x) => x.league === 'NBA' && (x.state === 'in' || (x.state === 'pre' && x.start > Date.now() - 3 * H))).sort((a, b) => a.start - b.start)) if (own(g) && !next.has(g.home)) next.set(g.home, g);
  return { lg: { now: leagueLine('now'), all: leagueLine('all') }, homes: { now: homes('now'), all: homes('all') }, next: Object.fromEntries([...next].map(([t, g]) => [t, { id: g.id, away: g.away, start: g.start, state: g.state }])) };
}
/** A team's own floor, seen through its next game there, or the last one when none is planned. */
export function arenaOf(t: string) {
  const v = homeOf(t); if (!v || !teams.has(`NBA:${t}`)) return null;
  const a = [...games.values()].filter((g) => g.league === 'NBA' && g.state !== 'off' && place(g) === v && g.home === t).sort((x, y) => x.start - y.start), g = a.find((x) => x.state !== 'post') ?? a.at(-1);
  return g ? arenaView(g.id) : null;
}
