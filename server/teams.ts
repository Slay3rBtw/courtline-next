import type { League } from '../shared/markets.ts';
/** One place that turns every source's team code into ours. */
const ALIAS: Record<League, Record<string, string>> = {
  NBA: { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', BRK: 'BKN', PHO: 'PHX', CHO: 'CHA' },
  NFL: { WSH: 'WAS', LA: 'LAR', JAC: 'JAX', OAK: 'LV', SD: 'LAC', STL: 'LAR', ARZ: 'ARI', BLT: 'BAL', CLV: 'CLE', HST: 'HOU' },
};
export const abbr = (l: League, raw: string): string => ALIAS[l][raw.toUpperCase()] ?? raw.toUpperCase();

export const normName = (s: string): string => {
  let x = s.trim();
  if (x.includes(',')) { const [a, b] = x.split(',').map((y) => y.trim()); if (b && !/^(jr|sr|i+v?)\.?$/i.test(b)) x = `${b} ${a}`; }
  return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[.'’`]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
};
