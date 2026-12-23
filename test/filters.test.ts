import assert from 'node:assert/strict';
import { test } from 'node:test';
import './browser.ts';
import { setBoot, type Team } from '../src/lib.ts';
import { GRADES, inside, matcher, parse, thirds, write } from '../src/filters.tsx';
import { letter } from '../src/ui.tsx';
import { active, GQ, passes, type Extra } from '../src/gamefilters.tsx';
import { FOE } from '../shared/foe.ts';

setBoot({ ready: true, players: [], seasons: { NBA: [2027], NFL: [2026] }, season: { NBA: 2027, NFL: 2026 }, teams: ([['LAL', 'West', 'Pacific'], ['DEN', 'West', 'Northwest'], ['BOS', 'East', 'Atlantic']]).map(([abbr, conf, div]) => ({ league: 'NBA', abbr, conf, div }) as Team) });
const day = 864e5, now = Date.now();
const game = (o: any = {}) => ({ g: 'g1', t: now - 5 * day, sn: 2027, st: 2, h: 1, tm: 'LAL', opp: 'DEN', pf: 120, pa: 100, sp: -4, tot: 230, rest: 1, nx: 0, u: 30, c: { pts: [25.5, -110, -110] }, out: [], na: [], s: { min: 34, pts: 30, fgm: 10, fga: 20, st: 1, z: [2, 4, 1, 3, 2, 5, 0, 1, 1, 2, 3, 5] }, ...o });
const ranks = { 2027: { DEN: { def: 12, pace: 5, dvp: { pts: 25 } } } };
const row = FOE.NBA.map((_, i) => i + 1), x: Extra = { foe: { mk: ['pts', 'reb'], r: { 2027: { 0: { DEN: row }, 5: { DEN: row.map((v) => 31 - v) } }, 2026: { 0: { DEN: row } } }, p: { 2027: { 0: { PG: { DEN: [25, 0] } } } } }, base: 'pts', mk: 'pts', pos: 'PG', season: 2027, line: 24.5, prev: new Map([['g1', 28]]) };
const ok = (q: Record<string, string>, g = game()) => passes(g, { ...GQ, ...q }, 'NBA', 'pts', ranks, x);

test('game filters: splits', () => {
  for (const q of [{ loc: 'h' }, { sp: 'f' }, { rest: '1' }, { rest: 'n' }, { res: 'w' }, { res: 'b' }, { st: 'r' }, { ro: 's' }, { cf: 'c' }, { af: 'o' }, { sn: '2027' }, { opp: 'DEN' }] as Record<string, string>[]) assert.equal(ok(q), true, JSON.stringify(q));
  for (const q of [{ loc: 'a' }, { sp: 'u' }, { rest: '0' }, { rest: 'd2' }, { res: 'c' }, { res: 'nb' }, { st: 'p' }, { ro: 'b' }, { cf: 'd' }, { af: 'u' }, { sn: '2026' }, { opp: 'BOS' }] as Record<string, string>[]) assert.equal(ok(q), false, JSON.stringify(q));
});
test('game filters: number ranges include both ends', () => {
  assert.equal(ok({ f: 'min:34~34' }), true); assert.equal(ok({ f: 'min:35~' }), false); assert.equal(ok({ f: 'fgp:50~50!usg:~30' }), true);
  assert.equal(ok({ f: 'mar:20~20!gt:220~220!cs:-4~-4!ci:117~117!cl:25.5~25.5!ago:~6' }), true); assert.equal(ok({ f: 'mar:~19' }), false);
});
test('game filters: opponent ranks', () => {
  assert.equal(ok({ f: 'r.def:1~1' }), true); assert.equal(ok({ f: 'r.def:1~1', rw: '5' }), false); assert.equal(ok({ f: 'r.def:30~30', rw: '5' }), true);
  assert.equal(ok({ f: 'r.def:1~1', rw: '5' }, game({ sn: 2026 })), true, 'past seasons keep the full-season rank'); assert.equal(ok({ f: 'r.pos:21~30' }), true); assert.equal(ok({ f: 'r.pos:1~10' }), false);
});
test('game filters: a missing number never passes', () => { const g = game({ sp: null, tot: null, c: {}, s: { min: 34 } }); for (const f of ['cs:-20~20', 'ct:~300', 'cl:~99', 'pts:0~', 'fgp:0~', 'r.def:1~30']) assert.equal(ok({ f }, f.startsWith('r.') ? game({ opp: 'BOS' }) : g), false, f); });
test('game filters: teammates out and in', () => { assert.equal(ok({ wo: '0' }, game({ out: [0] })), true); assert.equal(ok({ wo: '0' }), false); assert.equal(ok({ wo: '-1' }), true); assert.equal(ok({ wo: '-1' }, game({ na: [0] })), false); assert.equal(active({ ...GQ, wo: '0,-2', f: 'min:30~', loc: 'h' }), 4); });

const c = (o: any = {}, so: 0 | 1 = 0): any => ({ side: so ? 'under' : 'over', so, l: 'NBA', g: { odds: { open: { total: 220 }, close: { total: 224, spread: -3 } } }, p: { team: 'LAL', zs: [10, 10, 10, 10, 10, 50], mt: 2, st: 1 }, t: { rk: row }, r: { line: 20, opp: 'DEN', home: true, vals: [22, 25, 21, 30, 24, 26], l5: [5, 0, 5], sz: [5, 5, 10], ls: [3, 1, 4], mkt: 0.55, books: [], over: { a: -110 }, under: { a: -110 }, ...o } });
test('props table filters', () => {
  const t = (s: string, x2 = c()) => matcher(s, 'NBA')(x2);
  assert.equal(t('ls:75~75'), true); assert.equal(t('hot:50~50'), true); assert.equal(t('fair:55~55'), true); assert.equal(t('fair:55~55', c({}, 1)), false); assert.equal(t('worst:0~'), true); assert.equal(t('worst:0~', c({}, 1)), false);
  assert.equal(t('z5:50~!str:s!tmv:up!cf:c'), true); assert.equal(t('cf:d'), false); assert.equal(t('r.def:~1'), true); assert.equal(t('r.pace:3~'), false); assert.equal(t('l30:0~'), false, 'no sample, no match');
});
test('saved links from older versions keep working', () => { assert.deepEqual([...parse('td:1~10!pace:~5!nope:1', 'NBA')], [['r.def', '1~10'], ['r.pace', '~5']]); assert.equal(write(new Map([['l5', '~'], ['l10', '70~']])), 'l10:70~'); });
test('several choices on one filter add up, and filters still narrow each other', () => {
  const t = (s: string, s0: number, so: 0 | 1 = 0) => { const x = c({}, so); x.r.gr = { s: s0, fit: null }; return matcher(s, 'NBA')(x); };
  const g = (n: string) => GRADES.find((x) => x[1] === n)![0];
  assert.equal(t(`gr:${g('A+')},${g('A')}`, 95), true); assert.equal(t(`gr:${g('A+')},${g('A')}`, 81), true); assert.equal(t(`gr:${g('A+')},${g('A')}`, 80), false); assert.equal(t(`gr:${g('A+')},${g('C')}`, 40), true); assert.equal(t(`gr:${g('A+')}`, 5, 1), true, 'an under wants the opposite');
  assert.equal(t(`gr:${g('A')}!cf:d`, 85), false); assert.equal(t('cf:d,c', 50), true); assert.equal(inside(0, '~0'), true); assert.equal(inside(3, '~0,2~'), true); assert.equal(inside(1, '~0,2~'), false);
});
test('every score has exactly one letter, the same as its badge', () => { for (let s = 0; s <= 100; s++) assert.deepEqual(GRADES.filter((x) => inside(s, x[0])).map((x) => x[1]), [letter(s)]); });
test('thirds never overlap and cover everything', () => { const a = Array.from({ length: 40 }, (_, i) => 10 + (i % 20)), q = thirds(a, 1, String)!; for (const x of a) assert.equal(q.o.filter((o) => inside(x, o[0])).length, 1); });
