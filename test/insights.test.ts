import assert from 'node:assert/strict';
import test from 'node:test';
import { matchInsights, playerInsights } from '../shared/insights.ts';

test('playerInsights covers form, matchup, role, injuries, market, and NFL weather', () => {
  const logs = Array.from({ length: 12 }, (_, i) => ({
    g: `NFL:G${i}`,
    sn: 2026,
    h: i % 2 === 0,
    opp: i < 2 ? 'DAL' : 'NYG',
    rest: 7,
    out: i < 4 ? [0] : [],
    na: [],
    s: { passYds: i >= 7 ? 280 : 210, snapPct: i >= 9 ? 98 : 80, passAtt: i >= 9 ? 39 : 30 },
    c: { passYds: [225.5] },
  }));
  const d = {
    season: 2026,
    opp: 'DAL',
    home: true,
    player: { team: 'PHI', inj: { status: 'Questionable', part: 'ankle' } },
    dvp: { pos: 'QB', season: { passYds: { r: 28, d: 0.14 } } },
    oppTeam: { v: { opass: 265 }, rank: { opass: 29 } },
    projs: { passYds: { mean: 262 } },
    mates: [{ name: 'A.J. Brown', inj: { status: 'Out' } }],
    similar: [
      { s: { passYds: 290 }, c: { passYds: 240 } },
      { s: { passYds: 270 }, c: { passYds: 235 } },
      { s: { passYds: 265 }, c: { passYds: 230 } },
      { s: { passYds: 255 }, c: { passYds: 225 } },
    ],
    game: { odds: { close: { spread: -10.5, total: 50.5 } } },
  };
  const wx = {
    roof: 'open' as const,
    hours: [
      { t: 1, temp: 28, feels: 20, hum: 70, rain: 70, amt: 0.2, wind: 19, gust: 30, dir: 270, day: false, sky: 'rain' as const, text: 'Rain' },
    ],
    other: { temp: 40, wind: 8, rain: 10 },
  };
  const wxLog: Record<string, [number, number | null, number | null, 0 | 1 | 2 | null]> = {
    'NFL:G0': [1, 30, 18, 1],
    'NFL:G1': [1, 29, 20, 1],
    'NFL:G2': [1, 70, 5, 0],
  };
  const out = playerInsights({
    d,
    l: 'NFL',
    f: logs,
    mk: 'passYds',
    base: 'passYds',
    line: 235.5,
    prop: { books: [{ b: 'DraftKings', l: 235.5, l0: 229.5 }, { b: 'Unibet', l: 240.5 }] },
    oppName: 'Cowboys',
    wx,
    wxLog,
  });
  const cats = new Set(out.map((x) => x.cat));
  for (const c of ['Form', 'Matchup', 'Projection', 'Role', 'Health', 'Injuries', 'Game script', 'Market', 'Weather']) {
    assert.ok(cats.has(c), `expected category ${c} in ${[...cats].join(', ')}`);
  }
  const wxTexts = out.filter((x) => x.cat === 'Weather').map((x) => x.text).join(' | ');
  assert.match(wxTexts, /Wind up to 19 mph/i);
  assert.match(wxTexts, /Rain forecast/i);
  assert.match(wxTexts, /Freezing/i);
  assert.match(wxTexts, /similar weather/i);
  assert.match(wxTexts, /Second weather model/i);
});

test('playerInsights recognizes indoor NFL stadiums and NBA pace/back-to-back', () => {
  const indoor = playerInsights({
    d: { season: 2026, opp: 'DET', home: false, player: { team: 'GB' }, projs: {}, mates: [] },
    l: 'NFL',
    f: [],
    mk: 'passYds',
    base: 'passYds',
    line: 250.5,
    oppName: 'Lions',
    wx: { roof: 'indoors', hours: [] },
  });
  assert.equal(indoor.length, 1);
  assert.equal(indoor[0].cat, 'Weather');
  assert.equal(indoor[0].dir, 1);
  assert.match(indoor[0].text, /Indoors/);

  const nba = playerInsights({
    d: {
      season: 2027,
      opp: 'IND',
      home: true,
      tonight: { rest: 0 },
      player: { team: 'BOS' },
      oppTeam: { v: { drtg: 119.2, pace: 103.5 }, rank: { drtg: 27, pace: 2 } },
      projs: {},
      mates: [],
    },
    l: 'NBA',
    f: [],
    mk: 'pts',
    base: 'pts',
    line: 24.5,
    oppName: 'Pacers',
  });
  assert.ok(nba.some((x) => x.cat === 'Pace' && x.dir === 1));
  assert.ok(nba.some((x) => x.cat === 'Matchup' && x.dir === 1));
  assert.ok(nba.some((x) => x.cat === 'Schedule'));
});

test('matchInsights builds game, weather, edge, and per-team insights', () => {
  const form = (w: number, ats: string, ou: string) =>
    Array.from({ length: 6 }, (_, i) => ({ pf: i < w ? 27 : 14, pa: i < w ? 17 : 28, ats: i < 5 ? ats : 'L', ou: i < 5 ? ou : 'U' }));
  const d = {
    game: {
      home: 'PHI',
      away: 'HOU',
      odds: {
        book: 'DraftKings',
        open: { spread: -3, total: 44.5 },
        close: { spread: -7, total: 41.5 },
      },
    },
    lad: [{ b: 'Unibet', j: { margin: [[-6.5, -110, -110]], total: [[42, -110, -110]] } }],
    proj: { spread: -4.5, total: 45 },
    h2h: [
      { home: 'PHI', hs: 24, as: 17, ou: 'U' },
      { home: 'HOU', hs: 14, as: 20, ou: 'U' },
    ],
    away: {
      row: { v: {}, rank: { epa: 5, pass: 6, rush: 18, to: 10, oepa: 25, opass: 24, orush: 15, tk: 20 } },
      form: form(5, 'W', 'O'),
      inj: [{ name: 'Nico Collins', inj: { status: 'Out' } }],
    },
    home: {
      row: { v: {}, rank: { epa: 22, pass: 25, rush: 8, to: 14, oepa: 27, opass: 26, orush: 12, tk: 12 } },
      form: form(1, 'L', 'O'),
      inj: [{ name: 'Lane Johnson', inj: { status: 'Questionable' } }],
    },
  };
  const out = matchInsights({
    d,
    l: 'NFL',
    awayName: 'Texans',
    homeName: 'Eagles',
    wx: { roof: 'open', hours: [{ t: 1, temp: 38, feels: 30, hum: 80, rain: 65, amt: 0.1, wind: 17, gust: 26, dir: 200, day: false, sky: 'rain', text: 'Light rain' }] },
    pastWx: [{ k: 'w2', n: 'Wind 15 mph or more', g: 24, pts: 38.2, over: 0.41, py: 198, fg: 0.78 }],
  });
  assert.ok(out.some((x) => x.who === 'game' && x.cat === 'Projection'));
  assert.ok(out.some((x) => x.who === 'game' && x.cat === 'Market'));
  assert.ok(out.some((x) => x.who === 'game' && x.cat === 'Weather' && /Historical note/.test(x.text)));
  assert.ok(out.some((x) => x.who === 'game' && x.cat === 'History'));
  assert.ok(out.some((x) => x.who === 'away' && x.cat === 'Edge'));
  assert.ok(out.some((x) => x.who === 'away' && x.cat === 'Form'));
  assert.ok(out.some((x) => x.who === 'away' && x.cat === 'Injuries'));
  assert.ok(out.some((x) => x.who === 'home' && x.cat === 'Injuries'));
});
