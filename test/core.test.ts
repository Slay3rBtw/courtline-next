import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clv, gradeBet, gradeLeg, type Bet, type Leg, type TrackGame } from '../shared/grade.ts';
import { marketName, statValue } from '../shared/markets.ts';
import { ev, noVig, parlayDecimal, parseAmerican, profit, toAmerican, toDecimal } from '../shared/odds.ts';

const near = (a: number | null, b: number, e = 1e-6) => assert.ok(a != null && Math.abs(a - b) < e, `${a} is not ${b}`);

test('odds convert both ways and refuse bad input', () => {
  near(toDecimal(150), 2.5); near(toDecimal(-110), 1 + 100 / 110); assert.equal(toDecimal(null), null); assert.equal(toDecimal(50), null);
  for (const a of [-1200, -110, 100, 105, 2500]) assert.equal(toAmerican(toDecimal(a)), a);
  assert.equal(parseAmerican('EVEN'), 100); assert.equal(parseAmerican('+120'), 120); assert.equal(parseAmerican('abc'), null);
});
test('no-vig needs both sides', () => { assert.equal(noVig(-110, null), null); const n = noVig(-110, -110)!; near(n.over, 0.5); near(n.over + n.under, 1); near(n.hold, 0.047619, 1e-5); });
test('value, profit and parlays', () => { near(ev(0.5, 100), 0); near(profit('win', -110, 1.1), 1); assert.equal(profit('loss', -110, 2), -2); assert.equal(profit('push', -110, 2), 0); near(parlayDecimal([100, 100]), 4); assert.equal(parlayDecimal([100, null]), null); });
test('combos and periods add up, and missing stays missing', () => {
  const s = { pts: 20, reb: 5, ast: 3, q: { pts: [5, 5, 4, 4, 2] } };
  assert.equal(statValue('NBA', s, 'pra'), 28); assert.equal(statValue('NBA', s, 'h1.pts'), 10); assert.equal(statValue('NBA', s, 'h2.pts'), 10, 'second half includes overtime');
  assert.equal(statValue('NBA', s, 'q1.reb'), null); assert.equal(statValue('NBA', { pts: 20 }, 'pra'), null); assert.equal(marketName('NBA', 'q1.pts'), '1Q Points');
});

const leg = (o: Partial<Leg> = {}): Leg => ({ kind: 'prop', g: 'NBA:1', league: 'NBA', label: '', sub: '', side: 'over', line: 20.5, odds: -110, book: null, p: 'NBA:9', m: 'pts', start: 0, ...o });
const game = (o: Partial<TrackGame> = {}, s: any = { min: 30, pts: 25 }): TrackGame => ({ state: 'post', final: true, start: 0, detail: null, home: 'BOS', away: 'NYK', hs: 100, as: 110, close: { spread: -3.5, total: 215.5, sh: -110, sa: -110, o: -105, u: -115 }, p: { 'NBA:9': { s, official: true, listed: !!s, line: { pts: [21.5, -110, -110] } } }, ...o });
test('props grade from the box score', () => {
  assert.equal(gradeLeg(leg(), game()).r, 'win'); assert.equal(gradeLeg(leg({ side: 'under' }), game()).r, 'loss'); assert.equal(gradeLeg(leg({ line: 25 }), game()).r, 'push');
  assert.equal(gradeLeg(leg(), game({}, { dnp: 'Rest' })).r, 'void'); assert.equal(gradeLeg(leg(), game({}, null)).r, 'void', 'never listed means did not play');
  const live = gradeLeg(leg(), game({ state: 'in', final: false })); assert.equal(live.r, 'pending'); assert.equal(live.now, 25);
  assert.equal(gradeLeg(leg(), undefined).r, 'pending'); assert.equal(gradeLeg(leg(), game({ state: 'off' })).r, 'void');
});
test('a stat that was not recorded never settles a bet', () => { const r = gradeLeg(leg({ m: 'q1.pts' }), game()); assert.equal(r.r, 'pending'); assert.match(r.note!, /by hand/); });
test('game lines grade with the right sign on both sides', () => {
  const g = game(); // away won by 10
  assert.equal(gradeLeg(leg({ kind: 'spread', side: 'home', line: -3.5 }), g).r, 'loss'); assert.equal(gradeLeg(leg({ kind: 'spread', side: 'away', line: 3.5 }), g).r, 'win');
  assert.equal(gradeLeg(leg({ kind: 'spread', side: 'home', line: 10 }), g).r, 'push'); assert.equal(gradeLeg(leg({ kind: 'ml', side: 'away', line: null }), g).r, 'win'); assert.equal(gradeLeg(leg({ kind: 'total', side: 'under', line: 210.5 }), g).r, 'win');
});
test('parlays drop pushed legs and lose on any loss', () => {
  const b: Bet = { id: 'x', at: 0, type: 'parlay', stake: 1, odds: 264, legs: [leg({ odds: -110 }), leg({ odds: -110 })] }, S = (r: any) => ({ r, now: null, note: null, live: false });
  near(gradeBet(b, [S('win'), S('win')]).pnl, 2.64); near(gradeBet(b, [S('win'), S('push')]).pnl, 100 / 110); assert.equal(gradeBet(b, [S('loss'), S('pending')]).r, 'loss'); assert.equal(gradeBet(b, [S('win'), S('pending')]).r, 'pending'); assert.equal(gradeBet({ ...b, manual: 'void' }, [S('loss'), S('loss')]).pnl, 0);
});
test('closing-line value points the right way', () => {
  assert.equal(clv(leg({ line: 20.5 }), game())!.dl, 1); assert.equal(clv(leg({ line: 20.5, side: 'under' }), game())!.dl, -1);
  assert.equal(clv(leg({ kind: 'spread', side: 'home', line: -2.5 }), game())!.dl, 1, 'laying fewer points is better'); assert.equal(clv(leg({ kind: 'spread', side: 'away', line: 4.5 }), game())!.dl, 1);
  near(clv(leg({ line: 21.5, odds: 110 }), game())!.ev, 0.05);
});
