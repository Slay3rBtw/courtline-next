import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onCourt, swings } from '../server/now.ts';
import { ARENAS, homeOf, miles, offsetAt } from '../shared/arenas.ts';

test('every NBA team has one home, with sane facts', () => {
  const homes = Object.values(ARENAS).filter((a) => a.team); assert.equal(homes.length, 30); assert.equal(new Set(homes.map((a) => a.team)).size, 30);
  for (const [v, a] of Object.entries(ARENAS)) { assert.ok(Math.abs(a.la) < 65 && Math.abs(a.lo) <= 180, v); assert.ok(a.ft > -20 && a.ft < 7500, v); assert.ok(Number.isFinite(offsetAt(a.tz, Date.UTC(2026, 11, 25))), v); if (a.team) assert.ok(a.cap! > 15000 && a.cap! < 22000, v); if (a.pic) { assert.match(a.pic[0], /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//, v); assert.ok(a.pic[1] && a.pic[2] && a.pic[3], v); } }
  assert.equal(homeOf('MIN'), 'Target Center'); assert.equal(homeOf('XXX'), null);
});
test('distance and local time', () => {
  const d = miles(ARENAS[homeOf('BOS')!], ARENAS[homeOf('LAL')!]); assert.ok(d > 2580 && d < 2610, String(d)); assert.equal(miles(ARENAS[homeOf('LAL')!], ARENAS[homeOf('LAL')!]), 0);
  const w = Date.UTC(2026, 11, 25), s = Date.UTC(2026, 6, 1); assert.equal(offsetAt('America/Chicago', w), -6); assert.equal(offsetAt('America/Chicago', s), -5); assert.equal(offsetAt('America/Phoenix', s), -7); assert.equal(offsetAt('Asia/Kolkata', w), 5.5);
});
test('late corrections to the win chance do not make a false swing', () => {
  const plays = ['1', '2', '3', '4'].map((id) => ({ id, c: 'Q1', x: `play ${id}`, t: 'MIN', sc: '0-0' })), win = [['1', 0.5], ['2', 0.55], ['4', 0.8], ['3', 0.6]].map(([playId, homeWinPercentage]) => ({ playId, homeWinPercentage }));
  assert.deepEqual(swings({ winprobability: win }, plays, ['1', '2', '3', '4']).map((x) => [x.x, x.d]), [['play 4', 20], ['play 2', 5], ['play 3', 5]]);
  assert.deepEqual(swings({}, plays, ['1']), []);
});
test('starters are named before the box score has their line', () => {
  const men = [1, 2, 3, 4, 5].map((i) => ({ active: true, stats: ['-'], athlete: { id: i, displayName: `Player ${i}` } })), d = { header: { competitions: [{ status: { period: 1 }, competitors: [{ homeAway: 'home', team: { id: 9, abbreviation: 'MIN' } }] }] }, plays: [], boxscore: { players: [{ team: { id: 9 }, statistics: [{ athletes: men }] }] } };
  const c = onCourt(d).MIN; assert.deepEqual(c.n, ['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5']); assert.equal(c.p[0], 'NBA:1');
  men[0].active = false; assert.deepEqual(onCourt(d), {});
});
