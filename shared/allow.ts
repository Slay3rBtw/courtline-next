import { market, supportsPeriods, type League } from './markets.ts';

/** What a defense gives up. Rates are built from two totals, so they are never an average of averages. */
export const RATE: Record<string, { n: string; of: [string, string]; d: number; pct?: true }> = {
  fgp: { n: 'FG%', of: ['fgm', 'fga'], d: 1, pct: true }, tpp: { n: '3-point %', of: ['tpm', 'tpa'], d: 1, pct: true }, ftp: { n: 'Free throw %', of: ['ftm', 'fta'], d: 1, pct: true },
  cmpp: { n: 'Completion %', of: ['cmp', 'passAtt'], d: 1, pct: true }, ypa: { n: 'Yards per pass', of: ['passYds', 'passAtt'], d: 1 }, ypc: { n: 'Yards per carry', of: ['rushYds', 'rushAtt'], d: 1 }, ypt: { n: 'Yards per target', of: ['recYds', 'tgts'], d: 1 },
};
export const ALLOW_POS: Record<League, string[]> = { NBA: ['PG', 'SG', 'SF', 'PF', 'C'], NFL: ['QB', 'RB', 'WR', 'TE'] };
/** Every stat counted per position. */
export const ALLOW: Record<League, string[]> = {
  NBA: ['pts', 'reb', 'ast', 'tpm', 'pra', 'pr', 'pa', 'ra', 'stl', 'blk', 'sb', 'fgm', 'fga', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'tov', 'fpts'],
  NFL: ['passYds', 'passTd', 'cmp', 'passAtt', 'int', 'rushYds', 'rushAtt', 'recYds', 'rec', 'tgts', 'rushRec', 'passRush', 'atd'],
};
export const ALLOW_PER: Record<League, string[]> = { NBA: ['q1', 'h1', 'h2'], NFL: ['q1', 'h1', 'h2'] };
/** Column order of the numbers the server sends. */
export const allowKeys = (l: League): string[] => [...ALLOW[l], ...Object.keys(RATE).filter((k) => RATE[k].of.every((x) => ALLOW[l].includes(x))), ...ALLOW_PER[l].flatMap((p) => ALLOW[l].filter((k) => supportsPeriods(l, k)).map((k) => `${p}.${k}`))];

const HOW: Record<string, string[]> = { pts: ['fgm', 'fga', 'fgp', 'tpm', 'tpa', 'tpp', 'ftm', 'fta', 'ftp'], reb: ['oreb', 'dreb', 'fga', 'fgp'], ast: ['fgm', 'fga', 'fgp', 'tpm', 'tov'], tpm: ['tpa', 'tpp', 'fgm', 'fga', 'fgp'], stl: ['tov', 'ast'], blk: ['fga', 'fgm', 'fgp'], tov: ['stl', 'ast'], passYds: ['cmp', 'passAtt', 'cmpp', 'ypa', 'passTd', 'int'], rushYds: ['rushAtt', 'ypc'], recYds: ['rec', 'tgts', 'ypt', 'atd'] };
const NEAR: Record<string, string> = { longCmp: 'passYds', longRush: 'rushYds', longRec: 'recYds', cmp: 'passYds', passAtt: 'passYds', passTd: 'passYds', int: 'passYds', rushAtt: 'rushYds', rec: 'recYds', tgts: 'recYds', fga: 'pts', fgm: 'pts', tpa: 'tpm', fta: 'pts', ftm: 'pts', oreb: 'reb', dreb: 'reb' };
/** The rows that matter for one prop: the prop and its parts, what drives them, then the prop itself by period. */
export function allowRows(l: League, base: string): [title: string, keys: string[]][] {
  const has = new Set(allowKeys(l)), parts = market(l, base)?.stats ?? [base], main = [...new Set([base, ...parts])].filter((k) => has.has(k));
  if (!main.length && !has.has(NEAR[base])) return [];
  const top = main.length ? main : [NEAR[base]], how = [...new Set([...parts, NEAR[base]].filter(Boolean).flatMap((k) => [...(NEAR[base] === k ? [k] : []), ...(HOW[k] ?? [])]))].filter((k) => has.has(k) && !top.includes(k));
  return ([['Full game', top], ['What drives it', how], ['By period', ALLOW_PER[l].map((p) => `${p}.${top[0]}`).filter((k) => has.has(k))]] as [string, string[]][]).filter((x) => x[1].length);
}
/** 1 good for the over, -1 bad, 0 in between, by thirds of the league. Rank 1 allows the least. */
export const lean = (r: number | null | undefined, of: number) => (!r ? null : r <= of / 3 ? -1 : r > (2 * of) / 3 ? 1 : 0);
