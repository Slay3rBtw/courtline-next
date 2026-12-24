import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { apartBy, compass, fromWmo, KINDS, type Played, windBand } from '../shared/sky.ts';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { atKick, feelsLike, hourly, metarSky, nwsSky, offset, rawReport, roofOf, sunUp } = await import('../server/weather.ts');

test('a forecast that covers several hours is spread over each of them', () => {
  const m = hourly({ values: [{ validTime: '2026-12-25T01:00:00+00:00/PT3H', value: 10 }, { validTime: '2026-12-25T04:00:00+00:00/P1DT1H', value: 7 }] }), t = Date.UTC(2026, 11, 25, 1), H = 3600e3;
  assert.equal(m.size, 28); assert.equal(m.get(t + 2 * H).v, 10); assert.equal(m.get(t + 3 * H).v, 7); assert.equal(m.get(t).n, 3, 'the length stays, so a rain total can be shared out');
});
test('rain shows before cloud, a chance says so, and a slight chance leaves the sky', () => {
  const w = (coverage: string | null, weather: string, intensity: string | null = null) => [{ coverage, weather, intensity }];
  assert.deepEqual(nwsSky(w('definite', 'rain', 'light'), 100, false), { sky: 'rain', text: 'Light rain' }); assert.deepEqual(nwsSky(w('chance', 'snow_showers', 'light'), 80, true), { sky: 'snow', text: 'Chance of light snow showers' });
  assert.deepEqual(nwsSky(w('slight_chance', 'rain', 'light'), 5, true), { sky: 'clear', text: 'Sunny' }); assert.deepEqual(nwsSky([{ weather: null }], 50, true), { sky: 'part', text: 'Partly cloudy' }); assert.equal(nwsSky(null, null, true), null);
});
test('the clock at the stadium is exact at any second of the minute', () => {
  for (const s of [0, 29, 31, 59]) { assert.equal(offset('America/New_York', Date.UTC(2026, 11, 25, 1, 15, s)), -5 * 3600); assert.equal(offset('America/Los_Angeles', Date.UTC(2026, 8, 10, 0, 20, s, 700)), -7 * 3600); assert.equal(offset('Asia/Kolkata', Date.UTC(2026, 0, 1, 0, 0, s)), 5.5 * 3600); }
});
test('day and night follow the sun', () => { const P = [39.9, -75.17] as const; assert.equal(sunUp(Date.UTC(2026, 11, 25, 17), ...P), true); assert.equal(sunUp(Date.UTC(2026, 11, 25, 1), ...P), false); assert.equal(sunUp(Date.UTC(2026, 11, 24, 21, 25), ...P), true, 'a quarter of an hour before sunset in Philadelphia'); assert.equal(sunUp(Date.UTC(2026, 11, 24, 21, 55), ...P), false); });
test('a roof counts only when it is known to be shut', () => { const r = (roof: string | null, venue = 'X') => roofOf({ j: { roof, venue } } as any); assert.equal(r('dome'), 'indoors'); assert.equal(r('closed'), 'closed'); assert.equal(r('open'), 'open'); assert.equal(r('outdoors'), 'open'); assert.equal(r(null), 'undecided'); });
test('wind directions, wind groups and weather codes', () => { assert.equal(compass(350), 'N'); assert.equal(compass(225), 'SW'); assert.equal(compass(null), ''); assert.equal(windBand(9), 'w0'); assert.equal(windBand(10), 'w1'); assert.equal(windBand(15), 'w2'); assert.equal(fromWmo(0, false).text, 'Clear'); assert.equal(fromWmo(12345, true).sky, null); });
test('airport reports are read by their codes', () => {
  assert.deepEqual(metarSky('+RA BR', 'OVC', false), { sky: 'rain', text: 'Heavy rain' }); assert.deepEqual(metarSky('-SN', 'OVC', false), { sky: 'snow', text: 'Light snow' }); assert.deepEqual(metarSky('-TSRA', 'BKN', true), { sky: 'storm', text: 'Thunderstorms' });
  assert.deepEqual(metarSky('VCTS', 'CLR', true), { sky: 'clear', text: 'Sunny' }); assert.deepEqual(metarSky(undefined, 'BKN', false), { sky: 'cloud', text: 'Mostly cloudy' }); assert.equal(metarSky(null, null, true), null);
});
test('feels like follows the official wind chill and heat index tables', () => { assert.equal(Math.round(feelsLike(30, 20, 50)), 17); assert.equal(Math.round(feelsLike(0, 15, 50)), -19); assert.equal(Math.round(feelsLike(90, 5, 70)), 106); assert.equal(feelsLike(65, 20, 50), 65); assert.equal(feelsLike(40, 2, 50), 40); });
test('a finished game takes the airport report nearest to kickoff, and one sprinkle is not a wet game', () => {
  const K = Date.UTC(2026, 11, 20, 18), at = (m: number, wx = '', o = {}) => ({ t: K + m * 60e3, temp: 40, wind: 10, gust: null, wx, in: 0, ...o });
  assert.deepEqual(atKick([at(-66, '', { temp: 30 }), at(-6, '', { temp: 41.4, wind: 12.6, gust: 20 }), at(54, '-RA')], K), { t: 41, w: 13, g: 20, wet: 0 }); assert.equal(atKick([at(-6), at(54, '-RA'), at(114, 'RA BR')], K)!.wet, 1); assert.equal(atKick([at(-6), at(54, '+RA', { in: 0.1 })], K)!.wet, 1);
  assert.equal(atKick([at(-6, '-SN'), at(54, '-SN'), at(114, '-RA')], K)!.wet, 2); assert.equal(atKick([at(-6), at(260, 'RA'), at(320, 'RA')], K)!.wet, 0, 'rain after the game does not count'); assert.equal(atKick([at(-90)], K), null); assert.equal(atKick([at(0, '', { temp: null })], K), null);
});
test('games are sorted by weather, and a roof takes wind and cold out of it', () => {
  const g = (o: Partial<Played>): Played => ({ open: true, temp: 50, wind: 10, wet: 0, ...o }), of = (w: Played) => KINDS.filter((k) => k.is(w)).map((k) => k.k).join(' ');
  assert.equal(of(g({})), 'out w1 t2 dry'); assert.equal(of(g({ temp: 32, wind: 15, wet: 2 })), 'out w2 t0 wet'); assert.equal(of(g({ temp: null, wind: null, wet: null })), 'out'); assert.equal(of(g({ open: false, wind: 20, temp: 20, wet: 1 })), 'in');
  assert.equal(apartBy(g({}), g({ wind: 15 })), 1); assert.equal(apartBy(g({}), g({ temp: 74 })), 2); assert.equal(apartBy(g({}), g({ open: false })), null); assert.equal(apartBy(g({ open: false }), g({ open: false })), 0); assert.equal(apartBy(g({}), g({ temp: null })), null); assert.equal(apartBy(g({}), g({ wet: 1 })), 0.5);
});
test('the text of a report is enough when the fields are empty', () => {
  assert.deepEqual(rawReport('KPHL 240808Z 16013G26KT 4SM +RA BR SCT011 BKN017 OVC034 17/16 A2985 RMK AO2 PK WND 14026/0805 P0006'), { wx: '+RA BR', cover: 'OVC', gust: 26 });
  assert.deepEqual(rawReport('KDEN 240753Z 00000KT 10SM CLR M08/M12 A3010 RMK AO2 SNE22'), { wx: '', cover: 'CLR', gust: null }); assert.equal(rawReport(''), null);
});
