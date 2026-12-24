/**
 * Points by quarter, worked out from the score over time, for games whose feed has no quarter scores.
 * `sc` is flat triples: seconds played, home score, away score. A score exactly on the break between two quarters could belong
 * to either one, one from a second overtime has no column, and a record that misses the final score is incomplete, so both give null instead of a guess.
 */
export function quarters(sc: number[], len: number, hs: number, as: number): { home: number[]; away: number[] } | null {
  const home = [0, 0, 0, 0], away = [0, 0, 0, 0]; let h = 0, a = 0;
  for (let i = 0; i < sc.length; i += 3) {
    const t = sc[i]; if (t > 0 && t <= len * 4 && t % len === 0 || t > len * 5) return null;
    const k = Math.min(4, Math.floor(t / len)); home[k] = (home[k] ?? 0) + sc[i + 1] - h; away[k] = (away[k] ?? 0) + sc[i + 2] - a; h = sc[i + 1]; a = sc[i + 2];
  }
  return sc.length && h === hs && a === as ? { home, away } : null;
}
