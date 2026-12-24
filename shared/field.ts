/** The football field in zones: twelve for throws, by depth and side, and seven gaps for runs. */
export const DEPTH = ['Behind the line', 'Short', 'Medium', 'Deep'], SIDES = ['left', 'middle', 'right'], GAPS = ['Left end', 'Left tackle', 'Left guard', 'Up the middle', 'Right guard', 'Right tackle', 'Right end'];
export type Kind = 'pass' | 'run';
/** What is counted in every zone, in the order the numbers are kept. `ok` is a play that raised the points the offense expects. */
export const COUNTS = { pass: ['a', 'c', 'y', 'td', 'fd', 'int', 'ok', 'yac', 'big'], run: ['a', 'y', 'td', 'fd', 'ok', 'stuff', 'big'] } as const;
export type Tally = Record<string, number>;
export const ZONES = { pass: 12, run: 7 };
export const zoneName = (k: Kind, i: number) => (k === 'run' ? GAPS[i] : `${DEPTH[Math.floor(i / 3)]}, ${SIDES[i % 3]}`);
/** One flat list per game, joined from the plays and from what came of them. Older copies of the data have only the first part, and then the rest is left out. */
export function flat(k: Kind, s: any, who: 'p' | 'r'): { v: number[]; more: boolean } | null {
  const a: number[] | undefined = k === 'run' ? s.rg : who === 'p' ? s.pz : s.rz, b: number[] | undefined = k === 'run' ? s.gx : who === 'p' ? s.px : s.rx; if (!a) return null;
  const n = ZONES[k], w = COUNTS[k].length, x = k === 'run' ? 2 : 3, v = new Array(n * w).fill(0);
  for (let i = 0; i < n; i++) { for (let j = 0; j < x; j++) v[i * w + j] = a[i * x + j]; if (b) for (let j = x; j < w; j++) v[i * w + j] = b[i * (w - x) + j - x]; }
  return { v, more: !!b };
}
export const addTo = (o: number[], v: number[]) => { for (let i = 0; i < v.length; i++) o[i] = (o[i] ?? 0) + v[i]; return o; };
export const at = (k: Kind, v: number[], i: number): Tally => Object.fromEntries(COUNTS[k].map((c, j) => [c, v[i * COUNTS[k].length + j] ?? 0]));
export const sumOf = (k: Kind, v: number[], c: string) => { const w = COUNTS[k].length, j = (COUNTS[k] as readonly string[]).indexOf(c); let t = 0; for (let i = j; i < v.length; i += w) t += v[i]; return t; };
/** Every measure of a zone from its counts, over `n` games. `tries` is all throws or runs, for the share. */
export function measures(k: Kind, t: Tally, n: number, tries: number): Record<string, number | null> {
  const g = (x: number) => (n ? x / n : null), p = (x: number) => (t.a ? x / t.a : null), m: Record<string, number | null> = { a: g(t.a), y: g(t.y), per: p(t.y), td: g(t.td), fd: g(t.fd), ok: p(t.ok), big: g(t.big), share: tries ? t.a / tries : null };
  return k === 'run' ? { ...m, stuff: p(t.stuff) } : { ...m, c: g(t.c), cp: p(t.c), int: g(t.int), yac: t.c ? t.yac / t.c : null };
}
/** Measures where a high number is good for the defense. */
export const GOOD_D = new Set(['int', 'stuff']);
