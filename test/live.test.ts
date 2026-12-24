import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeBet, gradeLeg, mismatch, standing, type Leg, type TrackGame } from '../shared/grade.ts';
import { dayKey, days, month, span, split, streak, total, within, type Settled } from '../shared/pnl.ts';
import { quarters } from '../shared/quarters.ts';
import { parseFlow } from '../server/flow.ts';
import { nbaCmp, onCourt, secondsLeft } from '../server/now.ts';

const leg = (o: Partial<Leg> = {}): Leg => ({ kind: 'prop', g: 'NBA:1', league: 'NBA', label: 'A', sub: '', side: 'over', line: 9.5, odds: -110, book: null, p: 'NBA:7', m: 'reb', start: 0, ...o });
const game = (s: any, o: Partial<TrackGame> = {}): TrackGame => ({ state: 'in', start: 0, detail: '', home: 'BOS', away: 'POR', hs: 82, as: 87, final: false, close: null, p: { 'NBA:7': { s: { min: 20, ...s }, official: false, listed: true, line: {} } }, ...o });
test('an over that is past its line is marked at once, and an under is lost at once', () => {
  assert.equal(gradeLeg(leg(), game({ reb: 10 })).sure, 'hit'); assert.equal(gradeLeg(leg({ side: 'under' }), game({ reb: 10 })).sure, 'out');
  assert.equal(gradeLeg(leg(), game({ reb: 9 })).sure, null); assert.equal(gradeLeg(leg({ side: 'under' }), game({ reb: 9 })).sure, null, 'an under is never safe early');
  assert.equal(gradeLeg(leg(), game({ reb: 10 })).r, 'pending', 'the final box score still settles it');
  assert.equal(gradeLeg(leg({ line: 10 }), game({ reb: 10 })).sure, null, 'level with a whole line is a push so far');
});
test('yards can be lost again, so a yardage prop is never called early', () => { const t = game({}); t.p['NBA:7'].s = { rushYds: 80 } as any; const x = gradeLeg(leg({ league: 'NFL', m: 'rushYds', line: 60.5 }), t); assert.equal(x.now, 80); assert.equal(x.sure, null); });
test('a game total is decided once it is passed, a spread only at the end', () => {
  assert.equal(gradeLeg(leg({ kind: 'total', line: 160.5 }), game({})).sure, 'hit'); assert.equal(gradeLeg(leg({ kind: 'total', side: 'under', line: 160.5 }), game({})).sure, 'out');
  const s = gradeLeg(leg({ kind: 'spread', side: 'away', line: 5.5 }), game({})); assert.equal(s.now, 5); assert.equal(s.sure, null);
});
test('a voided leg never makes a parlay pay more than the price taken', () => {
  const S = (r: any) => ({ r, now: null, note: null, live: false }), b: any = { id: '1', at: 0, type: 'parlay', legs: [leg({ odds: -2500 }), leg({ odds: 1000 })], stake: 1, odds: -333 };
  assert.ok(gradeBet(b, [S('void'), S('win')]).pnl! < 0.301); assert.ok(gradeBet(b, [S('win'), S('void')]).pnl! < 0.0401);
  assert.ok(mismatch(b)! > 11); assert.equal(mismatch({ ...b, odds: 1050 }), null); assert.equal(mismatch({ ...b, legs: [b.legs[0]] }), null);
});
test('a number stands over, under or level, and during a game only over is certain', () => { assert.equal(standing(10, 9.5, true), 'over'); assert.equal(standing(9, 9.5, true), null); assert.equal(standing(9, 9.5, false), 'under'); assert.equal(standing(9, 9, false), 'push'); });

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime(), S = (id: string, t: number, r: any, gain: number): Settled => ({ id, t, r, gain, size: 100 });
const A = [S('a', at(22), 'win', 90), S('b', at(22, 23), 'loss', -100), S('c', at(23), 'win', 150), S('d', at(24, 1), 'win', 50), S('e', at(24, 2), 'push', 0)];
test('each day adds up on its own, on the reader\'s clock', () => { assert.deepEqual(days(A).map((d) => [d.k, d.gain, d.w, d.l, d.n]), [['2026-12-22', -10, 1, 1, 2], ['2026-12-23', 150, 1, 0, 1], ['2026-12-24', 50, 1, 0, 2]]); assert.equal(total(A).size, 400, 'a push risks nothing'); assert.equal(dayKey(at(24, 0)), '2026-12-24'); });
test('dates pick whole days', () => { const now = at(24, 15), n = (r: any) => A.filter((x) => within(x.t, span(r, now))).length; assert.equal(n('today'), 2); assert.equal(n('yday'), 1); assert.equal(n('7'), 5); assert.equal(n('month'), 5); assert.equal(n(''), 5); assert.equal(within(at(17, 23), span('7', now)), false); assert.equal(within(at(18, 0), span('7', now)), true); });
test('a streak counts back from the latest result and skips pushes', () => { assert.deepEqual(streak(A), { r: 'win', n: 2 }); assert.equal(streak([]), null); });
test('splits leave out what has no heading', () => assert.deepEqual(split(A, (x) => (x.id === 'e' ? null : x.gain > 0 ? 'up' : 'down')).map((x) => [x.k, x.n]), [['up', 3], ['down', 1]]));
test('a month is whole weeks from Monday', () => { const m = month(2026, 11); assert.equal(m.length, 5); assert.ok(m.every((w) => w.length === 7)); assert.equal(m[0][0], null); assert.equal(m[0][1], '2026-12-01'); assert.equal(m[4][3], '2026-12-31'); });

test('the clock turns into time left', () => { assert.equal(secondsLeft('NBA', 1, '12:00'), 2880); assert.equal(secondsLeft('NBA', 4, '47.6'), 47.6); assert.equal(secondsLeft('NBA', 5, '3:00'), 0); assert.equal(secondsLeft('NFL', 2, '7:30'), 2250); assert.equal(secondsLeft('NBA', 0, null), 2880); });
const ath = (id: number, active: boolean) => ({ athlete: { id: String(id) }, active, stats: ['1'] }), box = (n: number, from: number) => ({ team: { id: String(from) }, statistics: [{ athletes: Array.from({ length: 8 }, (_, i) => ath(from * 10 + i, i < n)) }] });
const sum = (n: number) => ({ header: { competitions: [{ status: { period: 2, displayClock: '5:00' }, competitors: [{ homeAway: 'home', team: { id: '1', abbreviation: 'BOS' }, fouls: { teamFoulsCurrent: 3, bonusState: 'DOUBLE' }, timeoutsRemaining: 4 }, { homeAway: 'away', team: { id: '2', abbreviation: 'POR' }, fouls: { teamFoulsCurrent: 6, bonusState: 'NONE' } }] }] }, boxscore: { players: [box(n, 1), box(5, 2)] }, plays: [{ period: { number: 2 }, clock: { displayValue: '12:00' }, homeScore: 20, awayScore: 20 }, { period: { number: 2 }, clock: { displayValue: '8:00' }, homeScore: 25, awayScore: 22, type: { text: 'Substitution' }, team: { id: '1' }, participants: [{ athlete: { id: '14' } }, { athlete: { id: '15' } }] }, { period: { number: 2 }, clock: { displayValue: '5:00' }, homeScore: 31, awayScore: 24 }] });
test('the five on court come with when they came in and the score since', () => {
  const c = onCourt(sum(5)); assert.equal(c.BOS.p.length, 5); assert.deepEqual(c.BOS.since, { 'NBA:14': 'Q2 8:00' }); assert.equal(c.BOS.pm, 4); assert.equal(c.BOS.from, 'Q2 8:00'); assert.equal(c.POR.pm, -7); assert.equal(c.POR.from, null); assert.equal(c.BOS.bonus, true); assert.equal(c.POR.bonus, false); assert.equal(c.BOS.to, 4);
  assert.equal(onCourt(sum(6)).BOS, undefined, 'six names is not a lineup'); assert.equal(onCourt(sum(4)).BOS, undefined);
});
test('a game in progress has a flow before the score is final', () => {
  const rows: any = [{ player: 'NBA:1', team: 'BOS', home: 1, s: {} }, { player: 'NBA:2', team: 'POR', home: 0, s: {} }], play = (i: number, h: number, a: number) => ({ id: i, period: { number: 1 }, clock: { displayValue: `${11 - i}:00` }, homeScore: h, awayScore: a }), d = { header: { competitions: [{ competitors: [{ homeAway: 'home', score: '9' }, { homeAway: 'away', score: '4' }] }] }, plays: [play(0, 2, 0), play(1, 2, 3), play(2, 4, 3), play(3, 7, 3), play(4, 7, 4)] };
  const f = parseFlow(d, rows, true)!; assert.equal(f.lead.ch, 2); assert.equal(f.lead.h, 4); assert.equal(f.st.h, null); assert.equal(parseFlow(d, rows), null, 'a finished game still needs the full record');
});
test('team stats add up the players and leave out what the feed did not send', () => {
  const p = (team: string, o: any) => ({ team, s: { fgm: 4, fga: 10, tpm: 1, tpa: 4, ftm: 2, fta: 2, reb: 5, oreb: 1, ast: 3, tov: 2, stl: 1, blk: 0, pts: 11, st: 0, ...o } }), c = nbaCmp([p('POR', { st: 1 }), p('POR', {}), p('BOS', { fgm: 5 }), p('BOS', { dnp: 'Rest' })], 'POR', 'BOS', null, null), row = (k: string) => c.find((x) => x[0] === k);
  assert.equal(row('Field goals')![3], '8/20, 40%'); assert.equal(row('Field goals')![4], '5/10, 50%'); assert.equal(row('Bench points')![1], 11); assert.equal(row('Points in the paint'), undefined); assert.equal(row('Turnovers')![5], 1);
});
test('quarter scores come from the score over time only when no score sits on a break', () => {
  const sc = [390, 0, 3, 687, 6, 3, 693, 7, 3, 978, 7, 10, 1799, 10, 10, 2046, 10, 17, 3184, 17, 27, 3476, 24, 27];
  assert.deepEqual(quarters(sc, 900, 24, 27), { home: [7, 3, 0, 14], away: [3, 7, 7, 10] });
  assert.equal(quarters(sc, 900, 24, 30), null, 'an incomplete record'); assert.equal(quarters([1800, 7, 0], 900, 7, 0), null); assert.equal(quarters([], 900, 0, 0), null);
  assert.deepEqual(quarters([100, 3, 0, 200, 3, 3, 3700, 6, 3], 900, 6, 3), { home: [3, 0, 0, 0, 3], away: [3, 0, 0, 0, 0] });
});
