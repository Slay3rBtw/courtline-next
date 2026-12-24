import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { addTo, at, flat, measures, sumOf, zoneName } from '../shared/field.ts';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { parsePbp } = await import('../server/nfl.ts');

const K = ['game_id', 'qtr', 'play_type', 'two_point_attempt', 'complete_pass', 'pass_attempt', 'rush_attempt', 'sack', 'air_yards', 'pass_location', 'run_location', 'run_gap', 'yardline_100', 'passer_player_id', 'passing_yards', 'receiver_player_id', 'receiving_yards', 'rusher_player_id', 'rushing_yards', 'pass_touchdown', 'rush_touchdown', 'td_player_id', 'touchdown', 'interception', 'yards_gained', 'posteam', 'defteam', 'lateral_reception', 'lateral_rush', 'td_player_name', 'td_team', 'home_team', 'away_team', 'game_seconds_remaining', 'total_home_score', 'total_away_score', 'home_wp', 'first_down', 'epa', 'yards_after_catch'];
const play = (o: Record<string, unknown>) => { const r: Record<string, unknown> = { game_id: 'g', qtr: 1, sack: 0, two_point_attempt: 0, yardline_100: 50, ...o }; return K.map((k) => r[k] ?? '').join(','); };
const thr = (o: Record<string, unknown>) => play({ pass_attempt: 1, passer_player_id: 'Q', receiver_player_id: 'W', air_yards: 6, pass_location: 'right', ...o }), run = (o: Record<string, unknown>) => play({ rush_attempt: 1, rusher_player_id: 'R', run_location: 'left', run_gap: 'tackle', ...o });
const g = parsePbp([K.join(','), thr({ complete_pass: 1, yards_gained: 24, passing_yards: 24, receiving_yards: 24, first_down: 1, epa: 1.4, yards_after_catch: 18 }), thr({ complete_pass: 1, yards_gained: 5, passing_yards: 5, receiving_yards: 5, pass_touchdown: 1, epa: 2, yards_after_catch: -1 }), thr({ interception: 1, epa: -4, yards_gained: 0 }), thr({ air_yards: 25, pass_location: 'left', epa: -0.5 }),
  run({ rushing_yards: 12, first_down: 1, epa: 0.8 }), run({ rushing_yards: 0, epa: -0.6 }), run({ rushing_yards: 3, epa: -0.1 }), run({ rushing_yards: 1, rush_touchdown: 1, epa: 0.4, run_location: 'middle', run_gap: '' })].join('\n')).get('g')!;

test('every throw lands in one zone with what came of it, for the thrower and the target', () => {
  for (const [id, who] of [['Q', 'p'], ['W', 'r']] as const) {
    const f = flat('pass', g.get(id), who)!; assert.equal(f.more, true); assert.equal(sumOf('pass', f.v, 'a'), 4);
    assert.deepEqual(at('pass', f.v, 5), { a: 3, c: 2, y: 29, td: 1, fd: 1, int: 1, ok: 2, yac: 17, big: 1 }); assert.equal(zoneName('pass', 5), 'Short, right');
    assert.equal(at('pass', f.v, 9).a, 1); assert.equal(zoneName('pass', 9), 'Deep, left');
  }
});
test('every run lands in one gap, and no gain counts as stopped', () => {
  const f = flat('run', g.get('R'), 'r')!; assert.deepEqual(at('run', f.v, 1), { a: 3, y: 15, td: 0, fd: 1, ok: 1, stuff: 1, big: 1 }); assert.deepEqual(at('run', f.v, 3), { a: 1, y: 1, td: 1, fd: 0, ok: 1, stuff: 0, big: 0 });
});
test('older data without the outcomes still gives throws and yards, and says so', () => { const f = flat('pass', { pz: g.get('Q')!.pz }, 'p')!; assert.equal(f.more, false); assert.equal(at('pass', f.v, 5).y, 29); assert.equal(at('pass', f.v, 5).td, 0); assert.equal(flat('run', {}, 'r'), null); });
test('measures are a game, a play or a share, and never a made-up zero', () => {
  const f = flat('pass', g.get('W'), 'r')!, two = addTo(addTo([], f.v), f.v), m = measures('pass', at('pass', two, 5), 2, 8);
  assert.equal(m.y, 29); assert.equal(m.a, 3); assert.equal(m.cp, 4 / 6); assert.equal(m.per, 58 / 6); assert.equal(m.yac, 34 / 4); assert.equal(m.share, 6 / 8);
  const none = measures('pass', at('pass', two, 0), 2, 8); assert.equal(none.y, 0); assert.equal(none.per, null); assert.equal(none.cp, null); assert.equal(none.yac, null);
});
