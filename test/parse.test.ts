process.env.DB_FILE = '/tmp/courtline-test.db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const { zoneOf, shotType, parseOdds } = await import('../server/nba.ts');
const { csv, easternToUtc, buildNfl } = await import('../server/nfl.ts');
const { marketFromLabel, findEvent } = await import('../server/props.ts');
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
