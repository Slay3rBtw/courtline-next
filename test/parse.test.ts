process.env.DB_FILE = '/tmp/courtline-test.db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const { zoneOf, shotType, parseOdds, parseSummary } = await import('../server/nba.ts');
const { csv, easternToUtc, buildNfl } = await import('../server/nfl.ts');
const { marketFromLabel, findEvent, polyPrices, polyPropPrices, polymarketGame, parsePolymarketProps } = await import('../server/props.ts');
const { abbr, normName } = await import('../server/teams.ts');
const { countProb, normalProb } = await import('../server/model.ts');
const { parseNflBox } = await import('../server/live.ts');

test('ESPN, nflverse and book codes land on one team', () => { for (const [a, b] of [['SA', 'SAS'], ['NY', 'NYK'], ['GS', 'GSW'], ['NO', 'NOP'], ['UTAH', 'UTA'], ['WSH', 'WAS']]) assert.equal(abbr('NBA', a), abbr('NBA', b), a); assert.equal(abbr('NFL', 'WSH'), abbr('NFL', 'WAS')); assert.equal(abbr('NFL', 'LA'), abbr('NFL', 'LAR')); });
test('names match across accents, suffixes and order', () => { assert.equal(normName('Luka Dončić'), normName('Luka Doncic')); assert.equal(normName('Gary Trent Jr.'), normName('Gary Trent')); assert.equal(normName('Jokic, Nikola'), 'nikola jokic'); });
test('shots fall in the right zone', () => { assert.equal(zoneOf(25, 1, false), 0); assert.equal(zoneOf(25, 9, false), 1); assert.equal(zoneOf(8, 8, false), 2); assert.equal(zoneOf(2, 4, true), 3); assert.equal(zoneOf(48, 4, true), 4); assert.equal(zoneOf(25, 26, true), 5); assert.equal(shotType('Step Back Jump Shot'), 5); });
test('csv handles quotes, commas and empty cells', () => assert.deepEqual([...csv('a,b,c\n"x, y","say ""hi""",\n1,2,3')], [{ a: 'x, y', b: 'say "hi"', c: '' }, { a: '1', b: '2', c: '3' }]));
test('Eastern kickoffs convert in both halves of the year', () => { assert.equal(new Date(easternToUtc('2026-09-13', '13:00')).toISOString(), '2026-09-13T17:00:00.000Z'); assert.equal(new Date(easternToUtc('2026-12-20', '13:00')).toISOString(), '2026-12-20T18:00:00.000Z'); });
test('book labels map to one market or to nothing', () => { assert.equal(marketFromLabel('NBA', 'Total Points, Rebounds and Assists'), 'pra'); assert.equal(marketFromLabel('NFL', 'Total Receiving Yards'), 'recYds'); assert.equal(marketFromLabel('NBA', 'First basket scorer'), null); for (const t of ['Made 3 Points Shots', '3-Point Field Goals', 'Made Threes', 'Three Pointers Made', '3-pointers made']) assert.equal(marketFromLabel('NBA', t), 'tpm', t); assert.equal(marketFromLabel('NBA', 'Points'), 'pts'); });
test('events need both teams and a close start time', () => { const e = [{ home: 'Boston Celtics', away: 'New York Knicks', start: 1e9 }]; assert.ok(findEvent(e, 'Celtics', 'Knicks', 1e9 + 6e5)); assert.equal(findEvent(e, 'Celtics', 'Nets', 1e9), undefined); assert.equal(findEvent(e, 'Celtics', 'Knicks', 1e9 + 864e5 * 2), undefined); });
test('probabilities are complete', () => { for (const p of [countProb(6.2, 9, 5.5), countProb(6, 9, 6), normalProb(60, 900, 55.5)]) { assert.ok(p.over > 0 && p.under > 0 && p.over + p.under <= 1.0001); } const w = countProb(6, 9, 6); assert.ok(w.over + w.under < 0.95, 'a whole-number line can push'); });
test('a player on the field with no touches is a zero, not a gap', () => {
  const stats = 'game_id,player_id,player_display_name,position,team,opponent_team,receptions,targets,receiving_yards\n2026_01_A_B,g1,One,WR,KC,DEN,3,5,40', snaps = 'game_id,pfr_player_id,player,position,team,opponent,offense_snaps,offense_pct\n2026_01_A_B,p1,One,WR,KC,DEN,50,0.8\n2026_01_A_B,p2,Two,WR,KC,DEN,31,0.5\n2026_01_A_B,p3,Three,WR,KC,DEN,0,0';
  const r = buildNfl(stats, snaps, null, (g) => `NFL:${g}`, (g) => ({ g1: 'p1' })[g], () => 'KC', (p) => ({ p1: 'g1', p2: 'g2', p3: 'g3' })[p]); assert.equal(r.length, 2); assert.equal(r[1].row.player, 'NFL:g2'); assert.equal(r[1].row.s.recYds, 0); assert.equal(r[1].row.s.snapPct, 50);
});
test('live NFL box score reads the stats that props use', () => {
  const T = (a: string, h: string) => ({ homeAway: h, team: { abbreviation: a } }), d = { header: { competitions: [{ competitors: [T('WSH', 'home'), T('DAL', 'away')] }] }, boxscore: { players: [{ team: { abbreviation: 'WSH' }, statistics: [{ name: 'passing', keys: ['completions/passingAttempts', 'passingYards', 'passingTouchdowns', 'interceptions'], athletes: [{ athlete: { id: '1', displayName: 'Q' }, stats: ['21/30', '244', '2', '1'] }] }, { name: 'rushing', keys: ['rushingAttempts', 'rushingYards', 'rushingTouchdowns', 'longRushing'], athletes: [{ athlete: { id: '1', displayName: 'Q' }, stats: ['5', '31', '1', '14'] }] }] }] } };
  const [r] = parseNflBox(d); assert.equal(r.team, abbr('NFL', 'WAS')); assert.equal(r.s.cmp, 21); assert.equal(r.s.passYds, 244); assert.equal(r.s.rushYds, 31); assert.equal(r.s.atd, 1); assert.equal(r.s.longCmp, undefined);
});
void parseOdds;

test('assists keep the spot the teammate scored from, and nothing is counted twice', () => {
  const ath = (id: string, ast: string) => ({ athlete: { id, displayName: id, position: { abbreviation: 'G' } }, starter: true, stats: ['30', '4', '0', ast, '0', '0', '0', '1-2', '0-0', '0-0'] });
  const play = (who: string[], text: string, x: number, y: number, made: boolean, pts = 2) => ({ shootingPlay: true, scoringPlay: made, scoreValue: made ? pts : 0, pointsAttempted: pts, text, type: { text: 'Jump Shot' }, period: { number: 1 }, coordinate: { x, y }, participants: who.map((id) => ({ athlete: { id } })) });
  const d = { header: { competitions: [{ competitors: [{ homeAway: 'home', team: { id: '1', abbreviation: 'LAL' }, linescores: [] }, { homeAway: 'away', team: { id: '2', abbreviation: 'DEN' }, linescores: [] }] }] },
    boxscore: { players: [{ team: { id: '1', abbreviation: 'LAL' }, statistics: [{ keys: ['minutes', 'points', 'rebounds', 'assists', 'steals', 'blocks', 'turnovers', 'fieldGoalsMade-fieldGoalsAttempted', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'freeThrowsMade-freeThrowsAttempted'], athletes: [ath('10', '3'), ath('11', '0')] }] }], teams: [] },
    plays: [play(['11', '10'], 'A makes layup (B assists)', 25, 1, true), play(['11', '10'], 'A makes three point jumper (B assists)', 2, 3, true, 3), play(['11', '10'], 'A misses jumper (B blocks)', 25, 12, false), play(['11'], 'A makes jumper', 25, 12, true), play(['11', '10'], 'A makes jumper (B assists)', -214748340, 0, true)] };
  const r = parseSummary(d), me = r.rows.find((x) => x.player === 'NBA:10')!;
  assert.deepEqual(me.s.az, [1, 0, 0, 1, 0, 0]); assert.deepEqual(r.assists, [{ player: 'NBA:10', d: [[25, 1, 2, 1, 8, 11], [2, 3, 3, 1, 8, 11]] }]);
  assert.deepEqual(r.rows.find((x) => x.player === 'NBA:11')!.s.az, [0, 0, 0, 0, 0, 0], 'read, none found');
});

test('polymarket converts tight bid/ask to executable American odds and drops wide or closed books', () => {
  assert.deepEqual(polyPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.49, bestAsk: 0.50 }), [100, -104]);
  assert.equal(polyPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.03, bestAsk: 0.97 }), null);
  assert.equal(polyPrices({ active: true, closed: true, acceptingOrders: true, bestBid: 0.49, bestAsk: 0.50 }), null);
  assert.equal(polyPrices({ active: true, closed: false, acceptingOrders: false, bestBid: 0.49, bestAsk: 0.50 }), null);
  assert.equal(polyPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.01, bestAsk: 0.015 }), null);
});

test('polymarket parses full-game spreads (with away/home sign flip), totals, team totals, and props', () => {
  const mk = (x: Record<string, unknown>) => ({ active: true, closed: false, acceptingOrders: true, bestBid: 0.49, bestAsk: 0.50, ...x });
  const markets = [
    mk({ sportsMarketType: 'spreads', question: 'Spread: Spurs (-1.5)', line: -1.5, outcomes: '["Spurs", "Knicks"]', bestBid: 0.59, bestAsk: 0.60 }),
    mk({ sportsMarketType: 'spreads', question: 'Spread: Knicks (-4.5)', line: -4.5, outcomes: '["Knicks", "Spurs"]', bestBid: 0.24, bestAsk: 0.26 }),
    mk({ sportsMarketType: 'first_half_spreads', question: 'Spread: Spurs (-0.5)', line: -0.5, outcomes: '["Spurs", "Knicks"]' }),
    mk({ sportsMarketType: 'totals', question: 'Spurs vs. Knicks: O/U 214.5', line: 214.5, outcomes: '["Over", "Under"]' }),
    mk({ sportsMarketType: 'team_totals', question: 'Knicks Team Total: O/U 108.5', line: 108.5, outcomes: '["Over", "Under"]' }),
    mk({ sportsMarketType: 'points', question: 'Jalen Brunson: Points O/U 25.5', line: 25.5, outcomes: '["Yes", "No"]', bestBid: 0.44, bestAsk: 0.52 }),
    mk({ sportsMarketType: 'threes', question: 'Jalen Brunson: 3-Pointers Made O/U 2.5', line: 2.5, outcomes: '["Yes", "No"]', bestBid: 0.03, bestAsk: 0.72 }),
    mk({ sportsMarketType: 'anytime_touchdowns', question: 'C.J. Stroud: Anytime Touchdown', outcomes: '["Yes", "No"]', bestBid: 0.16, bestAsk: 0.19 }),
  ];
  const gl = polymarketGame(markets, 'Knicks', 'Spurs');
  assert.deepEqual(gl.margin, [[-1.5, 144, -150], [4.5, 285, -317]]);
  assert.deepEqual(gl.total, [[214.5, 100, -104]]);
  assert.deepEqual(gl.home, [[108.5, 100, -104]]);
  assert.equal(gl.away, undefined);

  assert.deepEqual(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.03, bestAsk: 0.55 }), [-122, null]);
  assert.deepEqual(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.03, bestAsk: 0.17 }), [488, null]);
  assert.deepEqual(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.18, bestAsk: 0.22 }), [355, -456]);
  assert.equal(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.03, bestAsk: 0.97 }), null);
  assert.equal(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.01, bestAsk: 0.90 }), null);
  assert.equal(polyPropPrices({ active: true, closed: false, acceptingOrders: true, bestBid: 0.001, bestAsk: 0.002 }), null);
  const nba = parsePolymarketProps('NBA', [
    ...markets,
    mk({ sportsMarketType: 'points', question: 'Dylan Harper: Points O/U 17.5', line: 17.5, outcomes: '["Yes", "No"]', bestBid: 0.03, bestAsk: 0.55 }),
    mk({ sportsMarketType: 'points', question: 'Dylan Harper: Points O/U 24.5', line: 24.5, outcomes: '["Yes", "No"]', bestBid: 0.03, bestAsk: 0.23 }),
  ], (n) => (n === 'Jalen Brunson' ? 'NBA:3934672' : n === 'Dylan Harper' ? 'NBA:999' : null), 'Knicks', 'Spurs');
  assert.equal(nba.quotes.find((q) => q.player === 'NBA:3934672')?.market, 'pts');
  assert.deepEqual(nba.quotes.find((q) => q.player === 'NBA:999'), { player: 'NBA:999', market: 'pts', line: 17.5, o: -122, u: null });
  assert.deepEqual(nba.alts.get('NBA:999')?.pts, [[17.5, -122, null], [24.5, 335, null]]);
  assert.equal(nba.quotes[0].line, 25.5);
  assert.equal(nba.quotes[0].o, -108);
  assert.equal(nba.quotes[0].u, -127);

  const nfl = parsePolymarketProps('NFL', markets, (n) => (n === 'C.J. Stroud' ? 'NFL:4432577' : null), 'Eagles', 'Texans');
  assert.equal(nfl.quotes.length, 1);
  assert.deepEqual(nfl.quotes[0], { player: 'NFL:4432577', market: 'atd', line: 0.5, o: 426, u: null });
});
