export type League = 'NBA' | 'NFL';

export interface Market { key: string; label: string; short: string; stats: string[]; core?: boolean; group: string; pos?: string[]; binary?: boolean }

const m = (key: string, label: string, short: string, stats: string[], group: string, o: Partial<Market> = {}): Market =>
  ({ key, label, short, stats, group, ...o });

export const NBA_MARKETS: Market[] = [
  m('pts', 'Points', 'PTS', ['pts'], 'Main', { core: true }),
  m('reb', 'Rebounds', 'REB', ['reb'], 'Main', { core: true }),
  m('ast', 'Assists', 'AST', ['ast'], 'Main', { core: true }),
  m('tpm', 'Threes', '3PM', ['tpm'], 'Main', { core: true }),
  m('pra', 'Pts + Reb + Ast', 'PRA', ['pts', 'reb', 'ast'], 'Combos', { core: true }),
  m('pr', 'Pts + Reb', 'P+R', ['pts', 'reb'], 'Combos', { core: true }),
  m('pa', 'Pts + Ast', 'P+A', ['pts', 'ast'], 'Combos', { core: true }),
  m('ra', 'Reb + Ast', 'R+A', ['reb', 'ast'], 'Combos', { core: true }),
  m('stl', 'Steals', 'STL', ['stl'], 'Defense', { core: true }),
  m('blk', 'Blocks', 'BLK', ['blk'], 'Defense', { core: true }),
  m('sb', 'Steals + Blocks', 'S+B', ['stl', 'blk'], 'Defense', { core: true }),
  m('dd', 'Double-double', 'DD', ['dd'], 'Defense', { binary: true }),
  m('td', 'Triple-double', 'TD', ['td'], 'Defense', { binary: true }),
  m('min', 'Minutes', 'MIN', ['min'], 'Volume'),
  m('fga', 'Shots taken', 'FGA', ['fga'], 'Volume'),
  m('fgm', 'Shots made', 'FGM', ['fgm'], 'Volume'),
  m('tpa', 'Threes taken', '3PA', ['tpa'], 'Volume'),
  m('fta', 'Free throws taken', 'FTA', ['fta'], 'Volume'),
  m('ftm', 'Free throws made', 'FTM', ['ftm'], 'Volume'),
  m('oreb', 'Offensive rebounds', 'OREB', ['oreb'], 'Volume'),
  m('dreb', 'Defensive rebounds', 'DREB', ['dreb'], 'Volume'),
  m('tov', 'Turnovers', 'TOV', ['tov'], 'Volume'),
  m('pf', 'Fouls', 'PF', ['pf'], 'Volume'),
  m('fpts', 'Fantasy points', 'FPTS', ['fpts'], 'Volume'),
];

const QB = ['QB'], RUN = ['QB', 'RB', 'FB', 'WR'], REC = ['RB', 'FB', 'WR', 'TE'], K = ['K'];
export const NFL_MARKETS: Market[] = [
  m('passYds', 'Passing yards', 'PASS YDS', ['passYds'], 'Passing', { core: true, pos: QB }),
  m('passTd', 'Passing TDs', 'PASS TD', ['passTd'], 'Passing', { core: true, pos: QB }),
  m('cmp', 'Completions', 'CMP', ['cmp'], 'Passing', { core: true, pos: QB }),
  m('passAtt', 'Pass attempts', 'PASS ATT', ['passAtt'], 'Passing', { core: true, pos: QB }),
  m('int', 'Interceptions', 'INT', ['int'], 'Passing', { core: true, pos: QB }),
  m('longCmp', 'Longest completion', 'LONG CMP', ['longCmp'], 'Passing', { core: true, pos: QB }),
  m('rushYds', 'Rushing yards', 'RUSH YDS', ['rushYds'], 'Rushing', { core: true, pos: RUN }),
  m('rushAtt', 'Carries', 'CARRIES', ['rushAtt'], 'Rushing', { core: true, pos: RUN }),
  m('longRush', 'Longest rush', 'LONG RUSH', ['longRush'], 'Rushing', { core: true, pos: RUN }),
  m('recYds', 'Receiving yards', 'REC YDS', ['recYds'], 'Receiving', { core: true, pos: REC }),
  m('rec', 'Receptions', 'REC', ['rec'], 'Receiving', { core: true, pos: REC }),
  m('tgts', 'Targets', 'TGTS', ['tgts'], 'Receiving', { pos: REC }),
  m('longRec', 'Longest catch', 'LONG REC', ['longRec'], 'Receiving', { core: true, pos: REC }),
  m('rushRec', 'Rush + rec yards', 'RUSH+REC', ['rushYds', 'recYds'], 'Combos', { core: true, pos: ['RB', 'FB', 'WR', 'TE'] }),
  m('passRush', 'Pass + rush yards', 'PASS+RUSH', ['passYds', 'rushYds'], 'Combos', { core: true, pos: QB }),
  m('atd', 'Anytime TD', 'ATD', ['atd'], 'Touchdowns', { core: true, pos: ['QB', 'RB', 'FB', 'WR', 'TE'] }),
  m('kpts', 'Kicking points', 'KICK PTS', ['kpts'], 'Kicking', { core: true, pos: K }),
  m('fgm', 'Field goals made', 'FG MADE', ['fgm'], 'Kicking', { core: true, pos: K }),
  m('xpm', 'Extra points made', 'XP MADE', ['xpm'], 'Kicking', { core: true, pos: K }),
  m('snaps', 'Offensive snaps', 'SNAPS', ['snaps'], 'Volume', { pos: ['QB', 'RB', 'FB', 'WR', 'TE'] }),
];

export const PERIODS = [
  { key: '', label: 'Full game', q: [] as number[] },
  { key: 'q1', label: '1Q', q: [0] },
  { key: 'q2', label: '2Q', q: [1] },
  { key: 'q3', label: '3Q', q: [2] },
  { key: 'q4', label: '4Q', q: [3] },
  { key: 'h1', label: '1H', q: [0, 1] },
  { key: 'h2', label: '2H', q: [2, 3] },
];
/** Stats that are rebuilt per quarter from play-by-play. */
export const PERIOD_STATS: Record<League, string[]> = {
  NBA: ['pts', 'reb', 'ast', 'tpm'],
  NFL: ['passYds', 'cmp', 'passAtt', 'passTd', 'rushYds', 'rushAtt', 'recYds', 'rec', 'atd'],
};

export const marketsFor = (l: League) => (l === 'NBA' ? NBA_MARKETS : NFL_MARKETS);
const IDX: Record<League, Map<string, Market>> = {
  NBA: new Map(NBA_MARKETS.map((x) => [x.key, x])),
  NFL: new Map(NFL_MARKETS.map((x) => [x.key, x])),
};
export function splitKey(k: string): { period: string; base: string } {
  const i = k.indexOf('.');
  return i < 0 ? { period: '', base: k } : { period: k.slice(0, i), base: k.slice(i + 1) };
}
export const market = (l: League, k: string): Market | undefined => IDX[l].get(splitKey(k).base);
export function marketName(l: League, k: string, short = false): string {
  const { period } = splitKey(k);
  const x = market(l, k);
  const p = PERIODS.find((q) => q.key === period);
  const n = x ? (short ? x.short : x.label) : k;
  return period && p ? `${p.label} ${n}` : n;
}
export const supportsPeriods = (l: League, k: string) => !!market(l, k)?.stats.every((s) => PERIOD_STATS[l].includes(s));

export interface StatLine { [k: string]: any; q?: Record<string, number[]> }

/** The value of a market in one game, or null when the source did not record it. */
export function statValue(l: League, s: StatLine, key: string): number | null {
  const { period, base } = splitKey(key);
  const mk = IDX[l].get(base);
  if (!mk) return null;
  let t = 0;
  if (!period) {
    for (const f of mk.stats) {
      const v = s[f];
      if (typeof v !== 'number') return null;
      t += v;
    }
    return t;
  }
  const p = PERIODS.find((q) => q.key === period);
  if (!p) return null;
  for (const f of mk.stats) {
    const arr = s.q?.[f];
    if (!arr) return null;
    for (const i of p.q) t += arr[i] ?? 0;
    // Second half props include overtime.
    if (period === 'h2') for (let i = 4; i < arr.length; i++) t += arr[i];
  }
  return t;
}
