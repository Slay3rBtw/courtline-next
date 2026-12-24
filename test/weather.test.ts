import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { compass, fromWmo, windBand } from '../shared/sky.ts';
process.env.DB_FILE = `${mkdtempSync(`${tmpdir()}/cl-`)}/t.db`;
const { feelsLike, hourly, metarSky, nwsSky, offset, roofOf, sunUp } = await import('../server/weather.ts');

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
