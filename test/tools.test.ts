import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { parsePrice } from '../shared/odds.ts';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { runTest } = await import('../server/tools.ts');
const row = (y: number, o: number, u: number, f = {}, t = 0) => ({ t, mk: 'pts', line: 10.5, y, o, u, f });

test('the tester adds up wins, prices and pushes', () => { const r = runTest([row(12, 100, -120), row(9, 100, -120), { ...row(10, 100, -120), line: 10 }], 'over', {}, []); assert.equal(r.n, 2); assert.equal(r.push, 1); assert.equal(r.w, 1); assert.equal(r.units, 0); assert.equal(r.need, 0.5); });
test('rules read the same from the side being bet', () => { const a = [row(9, -110, -110, { l10: 20, avg: -30 }), row(9, -110, -110, { l10: 80, avg: 30 })]; assert.equal(runTest(a, 'under', { l10: [80, null] }, []).n, 1); assert.equal(runTest(a, 'under', { avg: [20, null] }, []).n, 1); assert.equal(runTest(a, 'over', { l10: [80, null], avg: [20, null] }, []).n, 1); assert.equal(runTest(a, 'over', { l10: [90, null] }, []).n, 0); });
test('a prop with a missing number never passes a rule about it', () => { assert.equal(runTest([row(12, 100, 100, { h2h: null })], 'over', { h2h: [0, 100] }, []).n, 0); });
test('markets narrow the test', () => { assert.equal(runTest([row(12, 100, 100)], 'over', {}, ['reb']).n, 0); });
test('prices can be typed either way', () => { assert.equal(parsePrice('-110'), -110); assert.equal(parsePrice('+150'), 150); assert.equal(parsePrice('1.91'), -110); assert.equal(parsePrice('2.5'), 150); assert.equal(parsePrice('abc'), null); assert.equal(parsePrice(''), null); });
