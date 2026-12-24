process.env.DB_FILE = '/tmp/courtline-test.db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOK_ORDER, bookMainLines, laddersFor, mainFor, readLine, record } from '../shared/gameline.ts';
import { gradeLeg, type Leg } from '../shared/grade.ts';
import { realPrices } from '../shared/quote.ts';
const { bovadaGame, kambiGame } = await import('../server/props.ts');

test('a typed line is read the way people write it', () => {
  assert.equal(readLine('+15.5', true), 15.5); assert.equal(readLine('+26.6', true), 26.6); assert.equal(readLine('15.5', true), 15.5); assert.equal(readLine('−3', true), -3); assert.equal(readLine('pk', true), 0); assert.equal(readLine('221,5', false), 221.5); assert.equal(readLine('232.25', false), 232.25);
  for (const x of ['', 'abc', '+', '1.2.3']) assert.equal(readLine(x, true), null); assert.equal(readLine('-4', false), null); assert.equal(readLine('0', false), null);
});
const k = (label: string, o: any[]) => ({ criterion: { englishLabel: label }, outcomes: o.map(([type, participant, line, oddsAmerican, status = 'OPEN']) => ({ type, participant, line, oddsAmerican, status })) });
test('only full-game lines are read, and both sides land on one rung', () => {
  const j = kambiGame([
    k('Point Spread - Including Overtime', [['OT_ONE', 'ATL Hawks', -4500, '115'], ['OT_TWO', 'DET Pistons', 4500, '-141']]), k('Point Spread - Including Overtime', [['OT_ONE', 'ATL Hawks', 6500, '-300'], ['OT_TWO', 'DET Pistons', -6500, '240', 'SUSPENDED']]),
    k('Spread - 1st Half', [['OT_ONE', 'ATL Hawks', -2500, '114']]), k('Total Points - 1st Half', [['OT_OVER', null, 112500, '-110']]), k('Total Points Odd/Even - Including Overtime', [['OT_ODD', null, null, '-124']]),
    k('Total Points - Including Overtime', [['OT_UNDER', null, 216500, '115'], ['OT_OVER', null, 216500, '-141']]), k('Total Points by Detroit Pistons - Including Overtime', [['OT_OVER', null, 108500, '-114']]), k('Total Points by Detroit Pistons - 1st Half', [['OT_OVER', null, 55500, '-114']]),
  ], 'Hawks', 'Pistons');
  assert.deepEqual(j, { margin: [[-6.5, -300, null], [4.5, 115, -141]], total: [[216.5, -141, 115]], away: [[108.5, -114, null]] });
  assert.deepEqual(realPrices('under', 4.5, mainFor({ spread: -4.5, sh: 110, sa: -130 }, 'DraftKings', 'margin'), laddersFor([{ b: 'Unibet', j }], 'margin')), [{ b: 'DraftKings', a: -130 }, { b: 'Unibet', a: -141 }]);
});
test('Bovada quarters and halves stay out of the full game', () => {
  const m = (description: string, main: boolean, o: any[]) => ({ description, status: 'O', period: { main, description: main ? 'Game' : 'First Half' }, outcomes: o.map(([d, type, handicap, american]) => ({ description: d, type, status: 'O', price: { handicap, american } })) });
  const j = bovadaGame([{ description: 'Alternate Lines', markets: [m('Spread', true, [['Charlotte Hornets', 'A', '15.5', '-1200'], ['Orlando Magic', 'H', '-15.5', '+700']]), m('Spread', false, [['Charlotte Hornets', 'A', '3.5', '-120']]), m('Total Points - Orlando Magic', true, [['Over', 'O', '104.5', '-120'], ['Under', 'U', '104.5', '-110']])] }, { description: 'Score Props', markets: [m('Total', true, [['Over', 'O', '50.5', '-120']])] }], 'Magic', 'Hornets');
  assert.deepEqual(j, { margin: [[15.5, 700, -1200]], home: [[104.5, -120, -110]] });
});
test('a custom line is graded on the final score', () => {
  const t = { state: 'post', final: true, start: 0, detail: null, home: 'ORL', away: 'CHA', hs: 120, as: 105, close: null, p: {} } as any, leg = (o: Partial<Leg>) => gradeLeg({ kind: 'spread', g: 'x', league: 'NBA', label: '', sub: '', side: 'away', line: 15.5, odds: -1200, book: null, start: 0, ...o }, t).r;
  assert.equal(leg({}), 'win'); assert.equal(leg({ line: 14.5 }), 'loss'); assert.equal(leg({ line: 15 }), 'push'); assert.equal(leg({ side: 'home', line: -15.5 }), 'loss'); assert.equal(leg({ kind: 'teamTotal', team: 'home', side: 'over', line: 119.5 }), 'win'); assert.equal(leg({ kind: 'total', side: 'under', line: 224.5 }), 'loss');
  const lal = { state: 'post', final: true, start: 0, detail: null, home: 'LAL', away: 'DEN', hs: 99, as: 125, close: null, p: {} } as any;
  assert.equal(gradeLeg({ kind: 'spread', g: 'x', league: 'NBA', label: '', sub: '', side: 'home', line: 26.6, odds: -110, book: null, start: 0 }, lal).r, 'win');
  assert.equal(gradeLeg({ kind: 'spread', g: 'x', league: 'NBA', label: '', sub: '', side: 'home', line: 25.6, odds: -110, book: null, start: 0 }, lal).r, 'loss');
  assert.deepEqual(record([15, 10, 20], 15, true), { w: 1, l: 1, p: 1 });
});
test('bookMainLines returns all books in order using the most balanced two-way rung', () => {
  const out = bookMainLines(
    { spread: -4.5, sh: -110, sa: -110, total: 224.5, o: -108, u: -112 },
    'Draft Kings',
    [
      { b: 'Polymarket', j: { margin: [[4.5, -104, -106], [6.5, 140, -160], [1.5, -200, null]] } },
      { b: 'Bovada', j: { margin: [[3.5, -135, 110], [4.5, -112, -108], [5.5, 115, -135]] } },
      { b: 'Unibet', j: { margin: [[2.5, -180, null], [5.0, -109, -111]] } },
      { b: 'DraftKings', j: { margin: [[5.5, 120, -140]] } },
    ],
    'margin',
  );
  assert.deepEqual(out.map((m) => m.b), [...BOOK_ORDER]);
  assert.deepEqual(out, [
    { b: 'DraftKings', l: 4.5, o: -110, u: -110 },
    { b: 'Unibet', l: 5.0, o: -109, u: -111 },
    { b: 'Bovada', l: 4.5, o: -112, u: -108 },
    { b: 'Polymarket', l: 4.5, o: -104, u: -106 },
  ]);
  const oneSided = bookMainLines(null, null, [{ b: 'Unibet', j: { total: [[220.5, -110, null]] } }], 'total');
  assert.deepEqual(oneSided, []);
});

