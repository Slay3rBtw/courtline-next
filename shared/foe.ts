import type { League } from './markets.ts';
/** What an opponent can be ranked on. Rank 1 allows the least and the last rank allows the most, except pace, where 1 is the fastest. */
export interface Foe { k: string; n: string; s: string; g: string; m: string[]; fast?: true; tip?: string }
const pts = ['pts', 'pr', 'pa', 'pra', 'fpts'], reb = ['reb', 'pr', 'ra', 'pra', 'fpts'], ast = ['ast', 'pa', 'ra', 'pra', 'fpts'], pass = ['passYds', 'passTd', 'cmp', 'passAtt', 'longCmp', 'passRush'], rec = ['recYds', 'rec', 'tgts', 'longRec', 'rushRec'], run = ['rushYds', 'rushAtt', 'longRush', 'rushRec', 'passRush'];
export const FOE: Record<League, Foe[]> = {
  NBA: [
    { k: 'def', n: 'Defensive rating', s: 'DefRtg', g: 'Team defense', m: [...pts, 'tpm'], tip: 'Points allowed per 100 possessions' },
    { k: 'pace', n: 'Pace', s: 'Pace', g: 'Team defense', m: [...pts, ...reb, ...ast, 'tpm'], fast: true, tip: '1 is the fastest team' },
    { k: 'efg', n: 'Effective FG% allowed', s: 'eFG%', g: 'Team defense', m: pts },
    { k: 'paint', n: 'Paint points allowed', s: 'Paint points', g: 'Team defense', m: pts },
    { k: 'fb', n: 'Fast break points allowed', s: 'Fast break', g: 'Team defense', m: pts },
    { k: 'tpa', n: '3-point attempts allowed', s: '3PA', g: 'Team defense', m: ['tpm', 'pts'] },
    { k: 'tpm', n: 'Threes allowed', s: '3PM', g: 'Team defense', m: ['tpm'] },
    { k: 'tpp', n: '3-point % allowed', s: '3P%', g: 'Team defense', m: ['tpm'] },
    { k: 'fta', n: 'Free throws allowed', s: 'FTA', g: 'Team defense', m: pts },
    { k: 'reb', n: 'Rebounds allowed', s: 'Rebounds', g: 'Team defense', m: reb },
    { k: 'oreb', n: 'Offensive rebounds allowed', s: 'Off rebounds', g: 'Team defense', m: ['reb'] },
    { k: 'ast', n: 'Assists allowed', s: 'Assists', g: 'Team defense', m: ast },
    { k: 'stl', n: 'Steals allowed', s: 'Steals', g: 'Team defense', m: ['stl', 'sb'] },
    { k: 'blk', n: 'Blocks allowed', s: 'Blocks', g: 'Team defense', m: ['blk', 'sb'] },
    { k: 'tov', n: 'Turnovers forced', s: 'Turnovers', g: 'Team defense', m: ['tov'], tip: 'The last rank forces the most' },
    ...['At the rim', 'Paint, not at the rim', 'Mid-range', 'Left corner 3', 'Right corner 3', 'Above the break 3'].map((n, i): Foe => ({ k: `z${i}`, n, s: n, g: 'Shooting zones', m: i > 2 ? ['pts', 'tpm'] : ['pts'], tip: 'Accuracy allowed from there' })),
    ...([[1, 'Layups'], [0, 'Dunks'], [2, 'Floaters'], [3, 'Hooks'], [4, 'Pull-ups'], [5, 'Step-backs'], [6, 'Fadeaways'], [8, 'Other jump shots']] as [number, string][]).map(([i, n]): Foe => ({ k: `t${i}`, n, s: n, g: 'Shot types', m: ['pts'], tip: 'Accuracy allowed on this kind of shot' })),
    ...['at the rim', 'in the paint', 'from mid-range', 'to the left corner', 'to the right corner', 'above the break'].map((n, i): Foe => ({ k: `a${i}`, n: `Assists allowed ${n}`, s: `Assists, ${['rim', 'paint', 'mid-range', 'left corner', 'right corner', 'above the break'][i]}`, g: 'Assist zones', m: ['ast'], tip: 'Assists a game on baskets scored from there' })),
  ],
  NFL: [
    { k: 'def', n: 'Yards allowed', s: 'Yards', g: 'Team defense', m: [] },
    { k: 'opp', n: 'Points allowed', s: 'Points', g: 'Team defense', m: ['atd', 'passTd', 'kpts', 'fgm', 'xpm'] },
    { k: 'pace', n: 'Plays per game', s: 'Plays', g: 'Team defense', m: [...pass, ...rec, ...run], fast: true, tip: '1 runs the most plays' },
    { k: 'epa', n: 'Expected points allowed', s: 'EPA', g: 'Team defense', m: ['passTd', 'atd'] },
    { k: 'fd', n: 'First downs allowed', s: 'First downs', g: 'Team defense', m: ['kpts'] },
    { k: 'sack', n: 'Sacks made', s: 'Sacks', g: 'Team defense', m: ['passYds', 'cmp'], tip: '1 gets the most sacks' },
    { k: 'tk', n: 'Interceptions and fumbles forced', s: 'Takeaways', g: 'Team defense', m: ['int'], tip: 'The last rank takes the ball away most' },
    { k: 'pass', n: 'Passing yards allowed', s: 'Pass yards', g: 'Passing', m: [...pass, ...rec] },
    { k: 'att', n: 'Pass attempts faced', s: 'Pass attempts', g: 'Passing', m: ['passAtt', 'cmp', 'rec', 'tgts'] },
    { k: 'ypa', n: 'Yards per attempt allowed', s: 'Yards per attempt', g: 'Passing', m: ['passYds', 'recYds'] },
    ...['Behind the line', 'Short throws', 'Medium throws', 'Deep throws'].map((n, i): Foe => ({ k: `d${i}`, n: `${n} allowed`, s: n, g: 'Passing', m: i === 3 ? ['longCmp', 'longRec', 'recYds', 'passYds'] : ['recYds', 'passYds'], tip: 'Yards allowed per throw' })),
    ...['Left side', 'Middle', 'Right side'].map((n, i): Foe => ({ k: `s${i}`, n: `Throws, ${n.toLowerCase()}`, s: n, g: 'Passing', m: ['recYds'], tip: 'Yards allowed per throw' })),
    { k: 'rush', n: 'Rushing yards allowed', s: 'Rush yards', g: 'Rushing', m: run },
    { k: 'car', n: 'Carries faced', s: 'Carries', g: 'Rushing', m: ['rushAtt', 'rushYds'] },
    { k: 'ypc', n: 'Yards per carry allowed', s: 'Yards per carry', g: 'Rushing', m: ['rushYds', 'longRush'] },
    ...['Inside runs', 'Off-tackle runs', 'Outside runs'].map((n, i): Foe => ({ k: `r${i}`, n: `${n} allowed`, s: n, g: 'Rushing', m: ['rushYds'], tip: 'Yards allowed per carry' })),
  ],
};
export const WINS: Record<League, number[]> = { NBA: [0, 5, 10, 15], NFL: [0, 3, 5, 8] };
