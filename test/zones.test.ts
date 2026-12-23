import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { db } = await import('../server/db.ts'), { byGame, loadAll } = await import('../server/store.ts'), { playerShots, zonesAllowed } = await import('../server/analytics.ts');

const put = (t: string, o: Record<string, unknown>) => db.prepare(`INSERT INTO ${t}(${Object.keys(o).join(',')}) VALUES(${Object.keys(o).map(() => '?').join(',')})`).run(...(Object.values(o) as any[]));
const stat = (z: number[], fga: number, x = {}) => JSON.stringify({ min: 30, pts: 10, fga, z, t: new Array(18).fill(0), ...x });
for (const [i, t] of ['LAL', 'BOS'].entries()) { put('teams', { league: 'NBA', abbr: t, eid: String(i), j: JSON.stringify({ city: t, nick: t, name: t, color: '#000', alt: '#fff', logo: '', conf: 'E', div: 'A' }) }); put('players', { id: `NBA:${i + 1}`, league: 'NBA', name: `P ${i}`, pos: i ? 'C' : 'PG', team: t, j: '{}' }); }
for (const [id, season] of [['NBA:a', 2027], ['NBA:b', 2025]] as const) {
  put('games', { id, league: 'NBA', season, stype: 2, start: Date.UTC(season - 1, 10, 5), home: 'LAL', away: 'BOS', state: 'post', hs: 100, aws: 90, stats: 2, j: '{}' });
  // Three shots from above the break, one of them a missed heave from 60 feet that the box score leaves out in the newer season.
  put('pg', { game: id, player: 'NBA:1', team: 'LAL', opp: 'BOS', home: 1, s: stat([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3], season === 2027 ? 3 : 4) });
  put('pg', { game: id, player: 'NBA:2', team: 'BOS', opp: 'LAL', home: 0, s: stat([4, 5, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0], 7) });
  put('shots', { game: id, player: 'NBA:1', d: JSON.stringify([[25, 1, 1, 2, 1, 1], [25, 26, 1, 3, 1, 8], [20, 27, 0, 3, 2, 8], [25, 60, 0, 3, 2, 8]]) });
}
loadAll();
test('a missed heave is left out from 2025-26 on, as in the box score', () => {
  const z = (g: string) => (byGame.get(g)!.find((x) => x.p === 'NBA:1')!.s as any).z.slice(10);
  assert.deepEqual(z('NBA:a'), [1, 2]); assert.deepEqual(z('NBA:b'), [1, 3]);
  assert.equal(playerShots('NBA:1', 2027).length, 3); assert.ok(playerShots('NBA:1', 2027).every((x) => x[1] < 40)); assert.equal(playerShots('NBA:1', 2025).length, 4);
});
test('zones allowed are counted for everyone or one position, and every one is ranked', () => {
  const all = zonesAllowed(2027, 'ALL'), pg = zonesAllowed(2027, 'PG'), lal = all.by.get('LAL')!, bos = all.by.get('BOS')!;
  assert.deepEqual([lal.n, lal.z[0], lal.z[1], lal.z[12], lal.z[13]], [1, 4, 5, 1, 2]); assert.equal(bos.z[11], 2); assert.equal(all.lg.z[1], 6);
  assert.equal(bos.rk.pts[0], 1); assert.equal(lal.rk.pts[0], 2); for (const o of [lal, bos]) for (const k of ['pts', 'fga', 'fgp', 'share'] as const) assert.ok(o.rk[k].length === 7 && o.rk[k].every((r) => r >= 1 && r <= 2));
  assert.equal(pg.by.get('LAL')!.z[1], 0); assert.equal(pg.by.get('BOS')!.z[1], 1);
});
