/** What each NFL defense gives up in every part of the field, to everyone or to one position, with ranks, and who did it. */
import type { League } from '../shared/markets.ts';
import { addTo, at, COUNTS, flat, GOOD_D, type Kind, measures, sumOf, ZONES } from '../shared/field.ts';
import { byGame, byPlayer, cached, games, leagueGames, played, players, posGroup, season } from './store.ts';

interface Day { p: string; w: number; opp: string; a: number; c: number; y: number; td: number }
interface Side { n: number; v: number[]; g: { id: string; w: number; opp: string; v: number[] }[]; top: Day[][]; rk: Record<string, number[]> }
const L: League = 'NFL';
const list = (s: number) => leagueGames(L, s).filter((g) => g.state === 'post' && g.stats === 2 && g.stype !== 1 && g.hs != null);

/** `pos` is ALL, or a position to count alone. Every throw counts once: through the passer for ALL, through the target for a position. */
const allowed = (s: number, k: Kind, pos: string) => cached(`fa:${s}:${k}:${pos}`, () => {
  const by = new Map<string, Side>(), nz = ZONES[k], w = COUNTS[k].length, zero = () => new Array(nz * w).fill(0) as number[], lg = { n: 0, v: zero() }; let more = true;
  for (const g of list(s)) for (const [def, off] of [[g.home, g.away], [g.away, g.home]]) {
    const o = by.get(def) ?? by.set(def, { n: 0, v: zero(), g: [], top: Array.from({ length: nz }, () => []), rk: {} }).get(def)!, day = zero();
    for (const x of byGame.get(g.id) ?? []) {
      if (x.team !== off) continue;
      const mine = pos === 'ALL' || posGroup(players.get(x.p)) === pos, f = mine ? flat(k, x.s, pos === 'ALL' ? 'p' : 'r') : null; if (f) { addTo(day, f.v); more &&= f.more; }
      // The best days are always the target's, or the runner's, also when every throw is counted.
      const r = mine ? flat(k, x.s, 'r') : null; if (r) for (let i = 0; i < nz; i++) { const t = at(k, r.v, i); if (t.y > 0) o.top[i].push({ p: x.p, w: g.week ?? 0, opp: off, a: t.a, c: t.c ?? t.a, y: t.y, td: t.td }); }
    }
    o.n++; addTo(o.v, day); lg.n++; addTo(lg.v, day); o.g.push({ id: g.id, w: g.week ?? 0, opp: off, v: day });
  }
  const all = [...by.values()], tries = all.map((o) => sumOf(k, o.v, 'a'));
  for (const o of all) o.top = o.top.map((t) => t.sort((a, b) => b.y - a.y).slice(0, 4));
  for (let i = 0; i < nz; i++) { const m = all.map((o, j) => measures(k, at(k, o.v, i), o.n, tries[j])); for (const key of Object.keys(m[0] ?? {})) { const d = GOOD_D.has(key) ? -1 : 1; m.forEach((x, j) => { (all[j].rk[key] ??= [])[i] = x[key] == null ? 0 : 1 + m.filter((y) => y[key] != null && d * (y[key]! - x[key]!) < -1e-9).length; }); } }
  return { by, lg, more, of: all.length };
});

/** Yards of everyone at a position in every zone, for a player's own rank. */
const pack = (s: number, k: Kind, pos: string) => cached(`fp:${s}:${k}:${pos}`, () => {
  const m = new Map<string, number[]>();
  for (const [id, a] of byPlayer) { const p = players.get(id); if (p?.league !== L || posGroup(p) !== pos) continue; for (const x of a) { if (x.g.season !== s || x.g.stype === 1 || !played(x)) continue; const f = flat(k, x.s, pos === 'QB' ? 'p' : 'r'); if (f) addTo(m.get(id) ?? m.set(id, []).get(id)!, f.v); } }
  return m;
});

export function fieldMap(id: string) {
  const p = players.get(id); if (p?.league !== L) return null;
  const s = season(L), up = [...games.values()].filter((g) => g.league === L && g.state !== 'post' && (g.home === p.team || g.away === p.team)).sort((a, b) => a.start - b.start)[0], opp = up ? (up.home === p.team ? up.away : up.home) : null, pos = posGroup(p);
  const one = (k: Kind) => {
    const w = COUNTS[k].length, nz = ZONES[k], side = (q: string) => { const A = allowed(s, k, q), o = opp ? A.by.get(opp) : null; return o ? { n: o.n, v: o.v, rk: o.rk, of: A.of, lg: A.lg, g: o.g, top: o.top.map((t) => t.map((x) => ({ ...x, name: players.get(x.p)?.name ?? '' }))) } : null; };
    const own = q(k, pos), A = allowed(s, k, 'ALL'), M = pack(s, k, pos), me = M.get(id), mates = new Map<string, number[]>();
    for (const g of list(s)) if (g.home === p.team || g.away === p.team) for (const x of byGame.get(g.id) ?? []) if (x.team === p.team) { const f = flat(k, x.s, 'r'); if (f) addTo(mates.get(x.p) ?? mates.set(x.p, new Array(nz * w).fill(0)).get(x.p)!, f.v); }
    return { more: A.more, lg: A.lg, all: side('ALL'), pos: own ? side(own) : null, who: own,
      rank: me ? Array.from({ length: nz }, (_, i) => { const y = at(k, me, i).y; return y > 0 ? 1 + [...M.values()].filter((v) => at(k, v, i).y > y).length : 0; }) : null, field: M.size,
      mates: Array.from({ length: nz }, (_, i) => { const t = [...mates].map(([m, v]) => ({ p: m, name: players.get(m)?.name ?? '', ...(at(k, v, i) as { a: number; y: number; c?: number }) })).filter((x) => x.a > 0), all = t.reduce((q2, x) => q2 + x.a, 0); return t.sort((a, b) => b.a - a.a || b.y - a.y).slice(0, 4).map((x) => ({ p: x.p, name: x.name, a: x.a, c: x.c ?? x.a, y: x.y, sh: x.a / all })); }) };
  };
  return { season: s, opp, pos, pass: one('pass'), run: one('run') };
}
/** The position a defense can be read against alone: the player's own, where enough plays go to it. */
const q = (k: Kind, pos: string) => (k === 'pass' ? (['WR', 'TE', 'RB'].includes(pos) ? pos : null) : ['RB', 'QB'].includes(pos) ? pos : null);
