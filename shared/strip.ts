export interface StripGame { id: string; start: number; state: string }
const HOUR = 3600e3, midnight = (now: number, add: number) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime(); };
/**
 * What the sliding row shows: live games first, then today's and tomorrow's by the reader's own clock. When that is fewer
 * than four games, as it often is midweek in the NFL, the next days are added one at a time, five days ahead at most.
 */
export function stripGames<T extends StripGame>(all: T[], now = Date.now()): T[] {
  const live = all.filter((g) => g.state === 'in'), soon = all.filter((g) => g.state === 'pre' && g.start > now - HOUR).sort((a, b) => a.start - b.start);
  let end = midnight(now, 2), out = soon.filter((g) => g.start < end);
  for (let k = 3; k <= 5 && live.length + out.length < 4; k++) { end = midnight(now, k); out = soon.filter((g) => g.start < end); }
  // Nothing for days, as around the All-Star break: show the next day that has a game.
  if (!live.length && !out.length && soon.length) { end = midnight(soon[0].start, 1); out = soon.filter((g) => g.start < end); }
  return [...live, ...out];
}
/** Live games and all of today's and the next seven days', one group for each day on the reader's own clock. The server sends eight times 24 hours, so an eighth day could be cut short and is left out. */
export function byDay<T extends StripGame>(all: T[], now = Date.now()): { t: number; games: T[] }[] {
  const out = new Map<number, T[]>();
  for (const g of all.filter((x) => x.state === 'in' || (x.state === 'pre' && x.start > now - HOUR && x.start < midnight(now, 8))).sort((a, b) => a.start - b.start)) { const t = midnight(g.start, 0); (out.get(t) ?? out.set(t, []).get(t)!).push(g); }
  return [...out].map(([t, games]) => ({ t, games }));
}
/** How many cards to put in a row, from the widths allowed, so that the last row is as full as it can be. */
export function perRow(n: number, allowed: number[]): number {
  const room = Math.max(...allowed); if (n <= room) return n;
  return [...allowed].sort((a, b) => (n % b || b) / b - (n % a || a) / a || b - a)[0];
}
