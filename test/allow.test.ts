import assert from 'node:assert/strict';
import test from 'node:test';
import { allowKeys, allowRows, lean } from '../shared/allow.ts';
import { since } from '../shared/inj.ts';
import { marketsFor, type League } from '../shared/markets.ts';

test('every row asked for is one the server sends', () => {
  for (const l of ['NBA', 'NFL'] as League[]) { const has = new Set(allowKeys(l)); for (const m of marketsFor(l)) for (const [, k] of allowRows(l, m.key)) for (const x of k) assert.ok(has.has(x), `${l} ${m.key} ${x}`); }
});
test('a combo is split into its parts, then its periods', () => {
  const r = allowRows('NBA', 'pra');
  assert.deepEqual(r[0], ['Full game', ['pra', 'pts', 'reb', 'ast']]);
  assert.deepEqual(r.at(-1), ['By period', ['q1.pra', 'h1.pra', 'h2.pra']]);
  assert.equal(allowRows('NFL', 'longRec')[0][1][0], 'recYds');
  assert.deepEqual(allowRows('NFL', 'kpts'), []);
});
test('rank 1 is tough, the last rank is soft, no rank says nothing', () => {
  assert.deepEqual([1, 10, 11, 20, 21, 30].map((r) => lean(r, 30)), [-1, -1, 0, 0, 1, 1]);
  assert.equal(lean(null, 30), null);
});
test('report times read as minutes, hours and days, then a date', () => {
  const now = Date.UTC(2026, 11, 23, 12), at = (min: number) => since(now - min * 60e3, now);
  assert.deepEqual([0.5, 1, 45, 60, 250, 1439, 1440, 4000].map(at), ['just now', '1 minute ago', '45 minutes ago', '1 hour ago', '4 hours ago', '23 hours ago', '1 day ago', '2 days ago']);
  assert.equal(at(-3), 'just now');
  assert.match(at(20 * 1440), /Dec/);
});
