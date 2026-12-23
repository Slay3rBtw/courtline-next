process.env.DB_FILE = '/tmp/courtline-test.db';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backText, injTag } from '../shared/inj.ts';
import { fairOver, nearest, realPrices, sane } from '../shared/quote.ts';
import { byDay, perRow, stripGames } from '../shared/strip.ts';
const { assemble, kambiMarket } = await import('../server/props.ts');

const books = [{ b: 'DraftKings', l: 24.5, o: -110, u: -110 }, { b: 'Bovada', l: 24.5, o: -105, u: -125 }], ladders = [{ b: 'DraftKings', r: [[24.5, -115, null], [29.5, 220, null]] as [number, number, null][] }, { b: 'Bovada', r: [[25.5, 110, -140], [26.5, 130, -170]] as [number, number, number][] }];
test('the price follows the line, and only real offers count', () => {
  assert.deepEqual(realPrices('over', 24.5, books, ladders), [{ b: 'Bovada', a: -105 }, { b: 'DraftKings', a: -110 }]);
  assert.deepEqual(realPrices('over', 25.5, books, ladders), [{ b: 'Bovada', a: 110 }]); assert.deepEqual(realPrices('under', 26.5, books, ladders), [{ b: 'Bovada', a: -170 }]);
  assert.deepEqual(realPrices('over', 27.5, books, ladders), []); assert.deepEqual(realPrices('under', 29.5, books, ladders), []);
  assert.deepEqual(nearest('over', 27.5, books, ladders), [{ l: 26.5, a: 130, b: 'Bovada' }, { l: 29.5, a: 220, b: 'DraftKings' }]);
});
test('the fair estimate stays between its neighbours and never leaves the priced range', () => {
  const a = fairOver(26.5, books, ladders)!, m = fairOver(27.5, books, ladders)!, z = fairOver(29.5, books, ladders)!;
  assert.ok(a > m && m > z, `${a} ${m} ${z}`); assert.ok(z < 100 / 320, 'the margin comes off a one-sided price');
  assert.equal(fairOver(30.5, books, ladders), null); assert.equal(fairOver(23.5, books, ladders), null); assert.equal(fairOver(27, books, ladders), null);
  assert.equal(fairOver(24.5, [], [{ b: 'X', r: [[20.5, -200], [30.5, 200]] }]), null, 'no two-sided price, no estimate');
});
test('prices that contradict their ladder are dropped', () => {
  assert.deepEqual(sane([[0.5, -550], [1.5, 115, -150], [4.5, -1000]]), [[0.5, -550, null], [1.5, 115, -150]]);
  assert.equal(sane([[10.5, -300], [12.5, -200], [14.5, -110], [16.5, 150]]).length, 4);
});
test('alternate unders are kept', () => {
  const r = assemble([{ name: 'A', market: 'pts', line: 20.5, side: 'o', price: -110, mile: false }, { name: 'A', market: 'pts', line: 20.5, side: 'u', price: -110, mile: false }, { name: 'A', market: 'pts', line: 22.5, side: 'o', price: 150, mile: false }, { name: 'A', market: 'pts', line: 22.5, side: 'u', price: -190, mile: false }], () => 'p');
  assert.deepEqual(r.alts.get('p')!.pts, [[20.5, -110, -110], [22.5, 150, -190]]); assert.equal(r.quotes[0].line, 20.5);
});
test('first-half prices are never read as full-game ones', () => {
  assert.equal(kambiMarket('NFL', '2+ Receptions By The Player - First Half'), null); assert.equal(kambiMarket('NFL', '2+ Receptions By The Player - Including Overtime'), 'rec');
  assert.equal(kambiMarket('NFL', 'Total Rushing & Receiving Yards by the Player - Including Overtime'), 'rushRec'); assert.equal(kambiMarket('NFL', 'Player to score a Touchdown - 2nd Half Including Overtime'), null);
  assert.equal(kambiMarket('NBA', 'Points, rebounds & assists by the player - Including Overtime'), 'pra'); assert.equal(kambiMarket('NBA', '3-point field goals made by the player - Including Overtime'), 'tpm'); assert.equal(kambiMarket('NBA', 'To record a double-double - Including Overtime'), 'dd');
});
test('injury tags use the word the report uses', () => {
  const t = (status: string, note = '', fs = '') => injTag({ status, note, fs })?.t;
  assert.equal(t('Questionable'), 'Q'); assert.equal(t('Injured Reserve'), 'IR'); assert.equal(t('Out'), 'OUT'); assert.equal(t('Out', '', 'PUP-R'), 'PUP'); assert.equal(t('Doubtful'), 'D'); assert.equal(t('Active'), undefined); assert.equal(injTag(null), null);
  assert.equal(t('Day-To-Day', "Smart (back) is questionable for Wednesday's game against the 76ers."), 'Q'); assert.equal(t('Day-To-Day', "Furphy (knee) is listed as questionable for Wednesday's game."), 'Q'); assert.equal(t('Day-To-Day', 'Rupert (personal) is doubtful to play Wednesday.'), 'D');
  assert.equal(t('Day-To-Day', "Queta (right knee contusion) is listed as probable for Wednesday's game."), 'P'); assert.equal(t('Day-To-Day', 'Brown (back) scored eight points in the loss.'), 'DTD'); assert.equal(t('Out', "Matkovic (Achilles) is listed as questionable for Wednesday's game.", 'GTD'), 'Q'); assert.equal(t('Out', 'Smith is out for Wednesday.', 'GTD'), 'OUT'); assert.equal(injTag({ status: 'Out', fs: 'OFS' })!.name, 'Out for the season');
});
test('a return date after the season is said as such', () => {
  const now = new Date(2026, 11, 23, 16).getTime(), b = (l: 'NBA' | 'NFL', back: string) => backText(l, { status: 'Out', back }, now)!;
  assert.equal(b('NFL', '2027-02-15').t, 'Not this season'); assert.equal(b('NBA', '2027-10-01').t, 'Not this season'); assert.match(b('NBA', '2027-03-02').t, /2027/); assert.equal(b('NBA', '2026-12-25').soon, true); assert.equal(backText('NBA', { status: 'Out' }, now), null);
});
test('the sliding row shows live games and the next days only', () => {
  const now = new Date(2026, 11, 23, 16).getTime(), g = (id: string, d: number, h: number, state = 'pre') => ({ id, state, start: new Date(2026, 11, d, h).getTime() }), ids = (a: any[]) => stripGames(a, now).map((x) => x.id);
  assert.deepEqual(ids([g('old', 23, 13), g('done', 23, 10, 'post'), g('live', 23, 15, 'in'), g('a', 24, 5), g('b', 24, 6), g('c', 24, 8), g('later', 25, 22)]), ['live', 'a', 'b', 'c']);
  assert.deepEqual(ids([g('a', 25, 6), g('b', 25, 23), g('c', 26, 3), g('d', 26, 6), g('e', 27, 3)]), ['a', 'b', 'c', 'd'], 'a quiet week reaches a little further');
  assert.deepEqual(ids([g('a', 31, 5), g('b', 31, 6), g('c', 32, 5)]), ['a', 'b'], 'a long break shows the next game day');
});

test('next games keeps every game of a day together, on the reader\'s clock', () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime(), now = at(23, 18), g = (id: string, start: number, state = 'pre') => ({ id, start, state });
  const all = [...Array.from({ length: 15 }, (_, i) => g(`a${i}`, at(24, 5) + i * 6e5)), g('late', at(24, 23)), g('next', at(25, 1)), g('live', at(23, 17), 'in'), g('done', at(23, 10), 'post')];
  assert.deepEqual(byDay(all, now).map((x) => x.games.length), [1, 16, 1]);
});
test('rows of game cards end as full as they can', () => {
  assert.equal(perRow(15, [5, 4, 3]), 5); assert.equal(perRow(12, [5, 4, 3]), 4); assert.equal(perRow(9, [5, 4, 3]), 3); assert.equal(perRow(4, [5, 4, 3]), 4); assert.equal(perRow(1, [5, 4, 3]), 1);
});
