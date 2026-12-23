process.env.DB_FILE = '/tmp/courtline-test.db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const { parseFlow } = await import('../server/flow.ts');
const { parsePbp } = await import('../server/nfl.ts');

/** Home players 1-6 and away players 11-15. Player 6 replaces 5 halfway through the first quarter. */
const row = (id: number, home: number, min: number, pm: number, st = 1) => ({ player: `NBA:${id}`, team: home ? 'LAL' : 'BOS', opp: home ? 'BOS' : 'LAL', home, name: `P${id}`, pos: 'G', s: { min, pm, st } as any });
function game(final = [24, 22]) {
  let id = 0, h = 0, a = 0; const plays: any[] = [], add = (per: number, clock: string, type: string, who: number[], o: any = {}) => { h += o.h ?? 0; a += o.a ?? 0; plays.push({ id: String(++id), period: { number: per }, clock: { displayValue: clock }, type: { text: type }, participants: who.map((x) => ({ athlete: { id: String(x) } })), homeScore: h, awayScore: a, ...(o.h || o.a ? { scoringPlay: true, shootingPlay: true, scoreValue: o.h ?? o.a } : {}) }); };
  add(1, '12:00', 'Jumpball', [1, 11, 2]);
  add(1, '11:50', 'Free Throw - 1 of 1', [12], { a: 1 });
  add(1, '11:30', 'Jump Shot', [3], { h: 3 });
  add(1, '6:00', 'Shooting Foul', [14, 1]); add(1, '6:00', 'Substitution', [6, 5]); add(1, '6:00', 'Free Throw - 1 of 1', [1], { h: 1 });
  for (let per = 1; per <= 4; per++) for (let i = 0; i < 6; i++) { const t = `${5 - (i >> 1)}:${i % 2 ? '10' : '40'}`; add(per, t, 'Layup Shot', [[1, 2, 3, 4, 6, 1][i]], i < 5 && h < final[0] ? { h: Math.min(2, final[0] - h) } : {}); add(per, t, 'Layup Shot', [[11, 12, 13, 14, 15, 11][i]], a < final[1] ? { a: Math.min(2, final[1] - a) } : {}); }
  while (plays.length < 60) add(4, '0:10', 'Defensive Rebound', [1]);
  const comp = { competitors: [{ homeAway: 'home', score: String(h) }, { homeAway: 'away', score: String(a) }] };
  return { d: { plays, header: { competitions: [comp] }, winprobability: [] } as any, h, a };
}
test('game flow finds the tip, the first basket and the lead', () => {
  const { d, h, a } = game(), rows = [...[1, 2, 3, 4].map((x) => row(x, 1, 48, h - a)), row(5, 1, 6, 3), row(6, 1, 42, h - a - 3, 0), ...[11, 12, 13, 14, 15].map((x) => row(x, 0, 48, a - h))], f = parseFlow(d, rows)!;
  assert.equal(f.tip?.w, 'LAL'); assert.equal(f.first?.p, 'NBA:3', 'a free throw is not a first basket'); assert.equal(f.first?.three, 1); assert.equal(f.tf.BOS.p, 'NBA:11'); assert.deepEqual(f.sc.slice(0, 6), [10, 0, 1, 30, 3, 1]); assert.equal(f.sc.at(-2), h);
  // The foul came before the change, so the free throw belongs to player 5's group.
  assert.ok(f.st.h); assert.deepEqual(f.st.h![0], { a: 0, b: 360, p: ['NBA:1', 'NBA:2', 'NBA:3', 'NBA:4', 'NBA:5'], f: 4, g: 1 }); assert.ok(f.st.h!.slice(1).every((s) => s.p.includes('NBA:6') && !s.p.includes('NBA:5')));
});
test('lineups are dropped when they disagree with the official box score', () => { const { d, h, a } = game(), rows = [...[1, 2, 3, 4].map((x) => row(x, 1, 48, h - a)), row(5, 1, 6, 9), row(6, 1, 42, h - a - 3, 0), ...[11, 12, 13, 14, 15].map((x) => row(x, 0, 48, a - h))], f = parseFlow(d, rows)!; assert.equal(f.st.h, null); assert.ok(f.st.a); });
test('a play-by-play that misses the final score is thrown away', () => { const { d } = game(); d.header.competitions[0].competitors[0].score = '99'; assert.equal(parseFlow(d, [row(1, 1, 48, 0), row(11, 0, 48, 0)]), null); });
test('football flow keeps the score, win chance and first touchdown', () => {
  const K = ['game_id', 'qtr', 'home_team', 'away_team', 'game_seconds_remaining', 'total_home_score', 'total_away_score', 'home_wp', 'touchdown', 'td_player_id', 'td_player_name', 'td_team'], rows = [['g', '1', 'KC', 'DEN', '3600', '0', '0', '0.6', '0', '', '', ''], ['g', '1', 'KC', 'DEN', '3300', '0', '3', '0.5', '0', '', '', ''], ['g', '2', 'KC', 'DEN', '2000', '6', '3', '0.71', '1', 'p9', 'T.Kelce', 'KC'], ['g', '2', 'KC', 'DEN', '2000', '7', '3', '0.72', '0', '', '', '']], fl = new Map<string, any>();
  parsePbp([K.join(','), ...rows.map((r) => r.join(','))].join('\n'), fl); const f = fl.get('g'); assert.deepEqual(f.sc, [300, 0, 3, 1600, 6, 3, 1600, 7, 3]); assert.deepEqual(f.wp, [50, 71, 72]); assert.equal(f.first.n, 'T.Kelce'); assert.equal(f.lead.ch, 1);
});
