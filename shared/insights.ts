import { bookMainLines } from './gameline.ts';
import { statValue, type League } from './markets.ts';
import { apartBy, windBand, type Hour, type Played } from './sky.ts';

export type InsightDir = 1 | -1 | 0;
export interface Insight {
  /** 1 = leans over / favors away / higher scoring, -1 = leans under / favors home / lower scoring, 0 = neutral context */
  dir: InsightDir;
  cat: string;
  text: string;
  /** Optional grouping for match view ('away' | 'home' | 'game') */
  who?: 'away' | 'home' | 'game';
}

export interface WxLike {
  roof?: 'open' | 'indoors' | 'closed' | 'undecided' | string | null;
  hours?: Hour[];
  other?: { temp: number; wind: number; rain: number | null } | null;
}
export interface PastWxRow { k: string; n: string; g: number; pts: number | null; over: number | null; py: number | null; fg: number | null }

const avg = (a: number[]): number | null => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const med = (a: number[]): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const r1 = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? '–' : Number.isInteger(n) && d === 0 ? String(n) : String(Math.round(n * 10 ** d) / 10 ** d));
const pct = (p: number | null | undefined) => (p == null || !Number.isFinite(p) ? '–' : `${Math.round(p * 100)}%`);
const dirOf = (v: number, eps = 0): InsightDir => (Math.abs(v) <= eps ? 0 : v > 0 ? 1 : -1);
const spText = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '–' : x === 0 ? 'PK' : `${x > 0 ? '+' : '−'}${Math.abs(x)}`);
const fmtDeg = (f: number, metric: boolean) => `${Math.round(metric ? ((f - 32) * 5) / 9 : f)}°${metric ? 'C' : 'F'}`.replace('-', '−');
const fmtSpd = (m: number, metric: boolean) => `${Math.round(metric ? m * 1.609 : m)} ${metric ? 'km/h' : 'mph'}`;
const fmtW = (t: number, l: number) => `${t}-${l}`;
const poss = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

function nextPlayed(w: WxLike | null | undefined): Played | null {
  if (!w) return null;
  if (w.roof === 'indoors' || w.roof === 'closed') return { open: false, temp: null, wind: null, wet: null };
  const H = w.hours ?? [];
  const a = H[0];
  if (!a) return null;
  const wet: 0 | 1 | 2 | null = H.some((y) => (y.rain ?? 0) >= 60) ? (/snow/.test(a.sky ?? '') ? 2 : 1) : H.every((y) => (y.rain ?? 100) < 30) ? 0 : null;
  return { open: true, temp: a.temp, wind: a.wind, wet };
}

/** Rich, data-backed factors that can move a single player's stat line. */
export function playerInsights({
  d, l, f, mk, base, line, prop, oppName, wx, wxLog, metric = false,
}: {
  d: any;
  l: League;
  f: any[];
  mk: string;
  base: string;
  line: number;
  prop?: any;
  oppName?: string | null;
  wx?: WxLike | null;
  wxLog?: Record<string, [number, number | null, number | null, 0 | 1 | 2 | null]> | null;
  metric?: boolean;
}): Insight[] {
  const out: Insight[] = [];
  const add = (dir: InsightDir, cat: string, text: string) => out.push({ dir, cat, text });
  const V = (a: any[]) => a.map((g) => statValue(l, g.s, mk)).filter((v): v is number => v != null);
  const sp = d.season;
  const cur = f.filter((g) => g.sn === sp);
  const allV = V(f);
  const v10 = allV.slice(-10);
  const v5 = allV.slice(-5);
  const curV = V(cur);
  const oppN = oppName ?? d.opp ?? '';

  // 1. Form & consistency
  if (v10.length >= 5) {
    const over = v10.filter((x) => x > line).length, under = v10.filter((x) => x < line).length;
    add(dirOf(over - under), 'Form', `Over ${line} in ${over} of the last ${v10.length}, with a median of ${r1(med(v10))}.`);
  }
  if (v5.length >= 4 && curV.length >= 8) {
    const m5 = avg(v5)!, ms = avg(curV)!;
    const diff = m5 - ms;
    if (Math.abs(diff) >= Math.max(0.7, Math.abs(ms) * 0.12)) {
      add(dirOf(diff), 'Form', `Trending ${diff > 0 ? 'up' : 'down'}: averaging ${r1(m5)} over the last ${v5.length} vs ${r1(ms)} for the season.`);
    }
  }
  const clGames = f.slice(-15).filter((g) => g.c?.[mk]?.[0] != null && statValue(l, g.s, mk) != null);
  if (clGames.length >= 5) {
    const beat = clGames.filter((g) => statValue(l, g.s, mk)! > g.c[mk][0]).length;
    const rate = beat / clGames.length;
    if (rate >= 0.65 || rate <= 0.35) {
      add(dirOf(rate - 0.5, 0.05), 'Form', `Cleared his real closing line in ${beat} of the last ${clGames.length} lined games (${pct(rate)}).`);
    }
  }
  if (v10.length >= 8) {
    const s = [...v10].sort((a, b) => a - b);
    const lo = s[0], hi = s.at(-1)!;
    const q1 = s[Math.floor(s.length * 0.25)], q3 = s[Math.floor(s.length * 0.75)];
    if (q1 > line) add(1, 'Form', `High floor: 75% of his last ${v10.length} games reached ${r1(q1)} or more (range ${r1(lo)}–${r1(hi)}).`);
    else if (q3 < line) add(-1, 'Form', `Tough ceiling: 75% of his last ${v10.length} games stayed at ${r1(q3)} or below (range ${r1(lo)}–${r1(hi)}).`);
  }

  // 2. Matchup & defense
  const dv = prop?.d ?? (d.dvp?.season?.[base] ? [d.dvp.season[base].r, d.dvp.season[base].d] : null);
  if (dv && dv[1] != null && d.opp) {
    add(dirOf(dv[1], 0.02), 'Matchup', `${oppN} allow ${Math.abs(dv[1] * 100).toFixed(0)}% ${dv[1] >= 0 ? 'more' : 'less'} here than ${d.dvp?.pos ?? 'this position'}s normally get (rank #${dv[0]}).`);
  }
  const oppRow = d.oppTeam;
  const totalTeams = l === 'NBA' ? 30 : 32;
  if (oppRow?.rank && d.opp) {
    if (l === 'NBA') {
      const dr = oppRow.rank.drtg, pr = oppRow.rank.pace;
      if (dr != null && (dr <= 8 || dr >= totalTeams - 7)) {
        add(dr <= 8 ? -1 : 1, 'Matchup', `${oppN} rank #${dr} in defensive rating (${r1(oppRow.v.drtg)} pts allowed per 100) — a ${dr <= 8 ? 'tough' : 'soft'} spot.`);
      }
      if (pr != null && (pr <= 8 || pr >= totalTeams - 7)) {
        add(pr <= 8 ? 1 : -1, 'Pace', `${oppN} play at the #${pr} pace in the league (${r1(oppRow.v.pace)}), ${pr <= 8 ? 'adding extra possessions and chances' : 'slowing the game down'}.`);
      }
    } else {
      const dk = /pass|cmp|rec|atd/i.test(base) ? ['opass', 'pass yards allowed'] : /rush/i.test(base) ? ['orush', 'rush yards allowed'] : ['oypg', 'total yards allowed'];
      const r = oppRow.rank[dk[0]];
      if (r != null && (r <= 8 || r >= totalTeams - 7)) {
        add(r <= 8 ? -1 : 1, 'Matchup', `${oppN} rank #${r} in ${dk[1]} (${r1(oppRow.v[dk[0]])}/game) — a ${r <= 8 ? 'tough' : 'favorable'} matchup.`);
      }
    }
  }
  if (d.opp && Array.isArray(d.similar) && d.similar.length) {
    const sim = d.similar
      .map((x: any) => ({ v: statValue(l, x.s, mk), cl: x.c?.[mk] ?? null }))
      .filter((x: any) => x.v != null && x.cl != null);
    if (sim.length >= 4) {
      const over = sim.filter((x: any) => x.v > x.cl).length;
      const diff = avg(sim.map((x: any) => x.v - x.cl))!;
      if (Math.abs(diff) >= 0.4 || over / sim.length >= 0.65 || over / sim.length <= 0.35) {
        add(dirOf(diff, 0.25), 'Matchup', `Similar players vs ${oppN} beat their line in ${over} of ${sim.length} games (${diff > 0 ? '+' : ''}${r1(diff)} vs line).`);
      }
    }
  }
  if (d.opp) {
    const h2h = V(f.filter((g) => g.opp === d.opp)).slice(-6);
    if (h2h.length >= 2) {
      const m = avg(h2h)!;
      add(dirOf(m - line, 0.25), 'Matchup', `Averages ${r1(m)} in ${h2h.length} recent games against ${oppN} (${h2h.filter((x) => x > line).length}/${h2h.length} over ${line}).`);
    }
  }

  // 3. Projection
  const pj = d.projs?.[mk];
  if (pj) {
    const gap = (pj.mean - line) / Math.max(1, line);
    add(dirOf(gap, 0.03), 'Projection', `Model projects ${pj.mean}${pj.min ? ` in ${pj.min} minutes` : ''}. Closing lines have been the more accurate of the two.`);
  }

  // 4. Role (minutes / usage / snaps / volume)
  if (l === 'NBA' && cur.length >= 8) {
    const m5 = avg(cur.slice(-5).map((g) => g.s.min).filter((v) => v != null));
    const ms = avg(cur.map((g) => g.s.min).filter((v) => v != null));
    if (m5 != null && ms != null && Math.abs(m5 - ms) >= 1.8) {
      add(dirOf(m5 - ms), 'Role', `Playing ${r1(m5)} minutes over the last five vs ${r1(ms)} on the season.`);
    }
    const u5 = avg(cur.slice(-5).map((g) => g.u).filter((v) => v != null));
    const us = avg(cur.map((g) => g.u).filter((v) => v != null));
    if (u5 != null && us != null && Math.abs(u5 - us) >= 1.8) {
      add(dirOf(u5 - us), 'Role', `Usage rate is ${r1(u5)}% over the last five vs ${r1(us)}% on the season.`);
    }
  }
  if (l === 'NFL' && cur.length >= 5) {
    const s3 = avg(cur.slice(-3).map((g) => g.s.snapPct).filter((v) => v != null));
    const ss = avg(cur.map((g) => g.s.snapPct).filter((v) => v != null));
    if (s3 != null && ss != null && Math.abs(s3 - ss) >= 5) {
      add(dirOf(s3 - ss), 'Role', `On the field for ${r1(s3)}% of snaps in the last three vs ${r1(ss)}% on the season.`);
    }
    const vk = /rec|atd/i.test(base) ? ['tgts', 'targets'] : /rush/i.test(base) ? ['rushAtt', 'carries'] : /pass|cmp|int/i.test(base) ? ['passAtt', 'pass attempts'] : null;
    if (vk) {
      const a3 = avg(cur.slice(-3).map((g) => g.s[vk[0]]).filter((v) => v != null));
      const as = avg(cur.map((g) => g.s[vk[0]]).filter((v) => v != null));
      if (a3 != null && as != null && Math.abs(a3 - as) >= (vk[0] === 'passAtt' ? 3 : 1.5)) {
        add(dirOf(a3 - as), 'Role', `Seeing ${r1(a3)} ${vk[1]} over the last three vs ${r1(as)} on the season.`);
      }
    }
  }

  // 5. Injuries & teammates
  if (d.player?.inj) {
    const st = String(d.player.inj.status ?? '');
    if (/question|doubt|day-to-day|prob/i.test(st)) {
      add(-1, 'Health', `Listed as ${st.toLowerCase()}${d.player.inj.part ? ` (${d.player.inj.part})` : ''} — watch active status and minutes/snap limits.`);
    }
  }
  (d.mates ?? []).forEach((m: any, i: number) => {
    if (!m.inj || !/out|reserve|doubt/i.test(m.inj.status)) return;
    const w = V(f.filter((g) => g.out?.includes(i) && g.sn === sp));
    const o = V(f.filter((g) => !g.out?.includes(i) && !g.na?.includes(i) && g.sn === sp));
    if (w.length >= 3 && o.length >= 3) {
      const mw = avg(w)!, mo = avg(o)!;
      add(dirOf(mw - mo, 0.2), 'Injuries', `${m.name} is ${/reserve/i.test(m.inj.status) ? 'on IR' : m.inj.status.toLowerCase()}. Without them: ${r1(mw)} (${w.length}g) vs ${r1(mo)} with them (${o.length}g).`);
    }
  });

  // 6. Schedule & venue splits
  if (l === 'NBA' && d.tonight?.rest === 0) {
    const b = V(f.filter((g) => g.rest === 0)), o = V(f.filter((g) => g.rest > 0));
    if (b.length >= 4 && o.length >= 4) {
      add(dirOf(avg(b)! - avg(o)!, 0.2), 'Schedule', `Second night of a back-to-back: averages ${r1(avg(b))} (${b.length}g) vs ${r1(avg(o))} with rest.`);
    } else {
      add(0, 'Schedule', `Playing on the second night of a back-to-back — fatigue can affect legs and minutes.`);
    }
  } else if (l === 'NBA' && (d.tonight?.rest ?? 0) >= 2) {
    add(0, 'Schedule', `Well rested with ${d.tonight.rest} days off before this game.`);
  }
  if (d.home != null && cur.length >= 8) {
    const hv = V(cur.filter((g) => g.h)), av = V(cur.filter((g) => !g.h));
    if (hv.length >= 3 && av.length >= 3) {
      const mh = avg(hv)!, ma = avg(av)!, gap = mh - ma;
      if (Math.abs(gap) >= Math.max(1.2, Math.abs((mh + ma) / 2) * 0.14)) {
        const my = d.home ? mh : ma, other = d.home ? ma : mh;
        add(dirOf(d.home ? gap : -gap), 'Splits', `Stronger ${d.home ? 'at home' : 'on the road'} this season? Averages ${r1(my)} ${d.home ? 'home' : 'away'} vs ${r1(other)} ${d.home ? 'away' : 'home'}.`.replace('Stronger at home this season? ', '').replace('Stronger on the road this season? ', ''));
      }
    }
  }

  // 7. Game script, blowout risk & market
  const cl = d.game?.odds?.close;
  if (cl) {
    const mySp = d.home ? cl.spread : cl.spread == null ? null : -cl.spread || 0;
    if (mySp != null && Math.abs(mySp) >= 9.5) {
      const fav = mySp < 0;
      const rushy = l === 'NFL' && /rush/i.test(base);
      add(rushy ? (fav ? 1 : -1) : -1, 'Game script', `Big spread (${d.player.team} ${spText(mySp)}): ${fav ? (rushy ? 'leading late usually boosts carries' : 'blowout risk can trim late minutes or pass volume') : (rushy ? 'trailing late can cut rushing volume' : 'blowout risk can alter late-game rotation')}.`);
    }
    if (cl.total != null) {
      if (l === 'NBA' && (cl.total >= 234 || cl.total <= 214)) {
        add(cl.total >= 234 ? 1 : -1, 'Market', `${cl.total >= 234 ? 'High' : 'Low'} game total (${cl.total}) — ${cl.total >= 234 ? 'more scoring chances expected' : 'slower, lower-scoring environment'}.`);
      } else if (l === 'NFL' && (cl.total >= 48 || cl.total <= 38.5)) {
        add(cl.total >= 48 ? 1 : -1, 'Market', `${cl.total >= 48 ? 'High' : 'Low'} game total (${cl.total}) — ${cl.total >= 48 ? 'books expect plenty of points' : 'books expect a grind-it-out game'}.`);
      }
    }
  }
  if (prop?.books?.length) {
    const moved = prop.books.find((x: any) => x.l0 != null && x.l !== x.l0);
    if (moved) add(dirOf(moved.l - moved.l0), 'Market', `${moved.b} opened this at ${moved.l0} and moved it to ${moved.l}.`);
    const ls = prop.books.map((x: any) => x.l).filter((x: any) => x != null) as number[];
    if (ls.length >= 2) {
      const lo = Math.min(...ls), hi = Math.max(...ls);
      if (hi - lo >= (l === 'NFL' && /yds/i.test(base) ? 3 : 1)) {
        add(0, 'Market', `Books disagree on the line, ranging from ${lo} to ${hi} across ${prop.books.length} providers.`);
      }
    }
  }

  // 8. Weather & environment (NFL)
  if (l === 'NFL') {
    const H = wx?.hours ?? [];
    const shut = wx?.roof === 'indoors' || wx?.roof === 'closed';
    const passKick = /pass|cmp|rec|long|kpts|fgm|xpm/i.test(base);
    const rush = /rush/i.test(base);
    if (shut) {
      add(passKick ? 1 : 0, 'Weather', `${wx!.roof === 'indoors' ? 'Indoors' : 'Roof closed'} — calm, climate-controlled conditions with no wind or rain impact.`);
    } else if (H.length) {
      const maxWind = Math.max(...H.map((h) => h.wind ?? 0));
      const maxGust = Math.max(...H.map((h) => h.gust ?? 0));
      const maxRain = Math.max(...H.map((h) => h.rain ?? 0));
      const a = H[0];
      const wet = H.find((h) => ['rain', 'storm', 'snow', 'ice'].includes(h.sky ?? ''));
      if (maxWind >= 12 || maxGust >= 22) {
        const d1: InsightDir = passKick ? -1 : rush ? 1 : 0;
        add(d1, 'Weather', `Wind up to ${fmtSpd(maxWind, metric)}${maxGust > maxWind + 4 ? ` (gusts ${fmtSpd(maxGust, metric)})` : ''} forecast — ${passKick ? 'makes deep throws and kicks tougher' : rush ? 'windy games lean more on the run' : 'can alter play-calling'}.`);
      }
      if (wet && maxRain >= 30) {
        const d1: InsightDir = passKick ? -1 : rush ? 1 : 0;
        add(d1, 'Weather', `${wet.text ?? 'Precipitation'} forecast (up to ${maxRain}% chance) — ${passKick ? 'wet ball and slick turf hurt passing efficiency' : rush ? 'teams often lean heavier on the run' : 'may slow the offense'}.`);
      }
      if (a?.feels != null && a.feels <= 32) {
        add(passKick ? -1 : 0, 'Weather', `Freezing conditions: feels like ${fmtDeg(a.feels, metric)} at kickoff.`);
      } else if (a?.temp != null && a.temp >= 85) {
        add(0, 'Weather', `Hot kickoff (${fmtDeg(a.temp, metric)}) — heat and fatigue can matter late.`);
      } else if (maxWind < 12 && maxRain < 30 && a?.temp != null) {
        add(0, 'Weather', `Calm forecast: ${fmtDeg(a.temp, metric)}, wind ${fmtSpd(maxWind, metric)} at kickoff.`);
      }
      if (wx?.other && a?.temp != null && a?.wind != null && (Math.abs(wx.other.temp - a.temp) > 5 || Math.abs(wx.other.wind - a.wind) > 6)) {
        add(0, 'Weather', `Second weather model differs slightly: ${fmtDeg(wx.other.temp, metric)}, wind ${fmtSpd(wx.other.wind, metric)} at kickoff.`);
      }
    } else if (d.game?.wx?.wind != null && d.game.wx.wind >= 12) {
      add(passKick ? -1 : rush ? 1 : 0, 'Weather', `Wind of ${fmtSpd(d.game.wx.wind, metric)} forecast${d.game.wx.temp != null ? `, ${fmtDeg(d.game.wx.temp, metric)}` : ''} — ${passKick ? 'hurts passing and kicking' : rush ? 'may boost rushing share' : 'worth monitoring'}.`);
    }
    const nx = nextPlayed(wx);
    if (nx && wxLog) {
      const same = f
        .map((x) => { const w = wxLog[x.g], v = statValue(l, x.s, mk); return w && v != null && x.st !== 1 ? { v, p: { open: !!w[0], temp: w[1], wind: w[2], wet: w[3] } as Played } : null; })
        .filter((x): x is { v: number; p: Played } => x != null)
        .filter((x) => { const dist = apartBy(nx, x.p); return dist != null && dist <= 1; });
      if (same.length >= 2 && allV.length >= 4) {
        const ms = avg(same.map((x) => x.v))!, ma = avg(allV)!;
        add(dirOf(ms - ma, 0.25), 'Weather', `In ${same.length} past games with similar ${shut ? 'indoor' : 'weather'} conditions, averages ${r1(ms)} vs ${r1(ma)} overall (${same.filter((x) => x.v > line).length}/${same.length} over ${line}).`);
      }
    }
  }

  return out;
}

/** Rich, data-backed team and environment insights for a matchup (game page). */
export function matchInsights({
  d, l, awayName, homeName, wx, pastWx, metric = false,
}: {
  d: any;
  l: League;
  awayName: string;
  homeName: string;
  wx?: WxLike | null;
  pastWx?: PastWxRow[] | null;
  metric?: boolean;
}): Insight[] {
  const out: Insight[] = [];
  const add = (who: 'away' | 'home' | 'game', dir: InsightDir, cat: string, text: string) => out.push({ who, dir, cat, text });
  const g = d.game, n = l === 'NBA' ? 30 : 32;
  const c = g.odds?.close, op = g.odds?.open;

  // 1. Model vs Market (Game)
  if (d.proj && c) {
    if (c.spread != null && d.proj.spread != null) {
      const gap = c.spread - d.proj.spread; // positive means model likes home more than market does
      if (Math.abs(gap) >= 1.5) {
        add('game', gap > 0 ? -1 : 1, 'Projection', `Model projects ${homeName} ${spText(d.proj.spread)} vs market ${spText(c.spread)} — ${gap > 0 ? homeName : awayName} looks ${r1(Math.abs(gap))} pts stronger than the line.`);
      } else {
        add('game', 0, 'Projection', `Model (${homeName} ${spText(d.proj.spread)}) aligns closely with the market (${spText(c.spread)}).`);
      }
    }
    if (c.total != null && d.proj.total != null) {
      const tgap = d.proj.total - c.total;
      if (Math.abs(tgap) >= 2.5) {
        add('game', tgap > 0 ? 1 : -1, 'Projection', `Projected total is ${d.proj.total} vs market ${c.total} (${tgap > 0 ? '+' : '−'}${r1(Math.abs(tgap))} pts toward the ${tgap > 0 ? 'over' : 'under'}).`);
      }
    }
  }

  // 2. Line movement & multi-book disagreement (Game)
  if (op && c) {
    if (op.spread != null && c.spread != null && Math.abs(c.spread - op.spread) >= 1) {
      const towardHome = c.spread < op.spread;
      add('game', towardHome ? -1 : 1, 'Market', `Spread moved from ${homeName} ${spText(op.spread)} to ${spText(c.spread)} — money leaning ${towardHome ? homeName : awayName}.`);
    }
    if (op.total != null && c.total != null && Math.abs(c.total - op.total) >= 1.5) {
      const up = c.total > op.total;
      add('game', up ? 1 : -1, 'Market', `Total moved ${up ? 'up' : 'down'} from ${op.total} to ${c.total} (${up ? '+' : '−'}${r1(Math.abs(c.total - op.total))}).`);
    }
  }
  const spBooks = bookMainLines(c, g.odds?.book ?? null, d.lad ?? [], 'margin');
  if (spBooks.length >= 2) {
    const ls = spBooks.map((x) => -x.l || 0);
    if (Math.max(...ls) - Math.min(...ls) >= 0.5) {
      add('game', 0, 'Market', `Books split on the spread: ${homeName} ranges from ${spText(Math.min(...ls))} to ${spText(Math.max(...ls))} across ${spBooks.length} providers.`);
    }
  }
  const totBooks = bookMainLines(c, g.odds?.book ?? null, d.lad ?? [], 'total');
  if (totBooks.length >= 2) {
    const ls = totBooks.map((x) => x.l);
    if (Math.max(...ls) - Math.min(...ls) >= 0.5) {
      add('game', 0, 'Market', `Total differs across books: ${Math.min(...ls)} to ${Math.max(...ls)} across ${totBooks.length} providers.`);
    }
  }

  // 3. Weather & Venue (NFL)
  if (l === 'NFL') {
    const H = wx?.hours ?? [];
    const shut = wx?.roof === 'indoors' || wx?.roof === 'closed';
    if (shut) {
      add('game', 0, 'Weather', `${wx!.roof === 'indoors' ? 'Indoors' : 'Roof closed'} — clean, wind-free track favors normal passing and kicking.`);
    } else if (H.length) {
      const maxWind = Math.max(...H.map((h) => h.wind ?? 0));
      const maxGust = Math.max(...H.map((h) => h.gust ?? 0));
      const maxRain = Math.max(...H.map((h) => h.rain ?? 0));
      const a = H[0];
      const wet = H.find((h) => ['rain', 'storm', 'snow', 'ice'].includes(h.sky ?? ''));
      if (maxWind >= 12 || maxGust >= 22) {
        add('game', -1, 'Weather', `Wind up to ${fmtSpd(maxWind, metric)}${maxGust > maxWind + 4 ? ` (gusts ${fmtSpd(maxGust, metric)})` : ''} forecast — tougher for deep passing and field goals, typically leans under.`);
      }
      if (wet && maxRain >= 30) {
        add('game', -1, 'Weather', `${wet.text ?? 'Precipitation'} likely (up to ${maxRain}%) — slippery turf and wet balls raise turnover risk and favor the run.`);
      }
      if (a?.feels != null && a.feels <= 32) {
        add('game', -1, 'Weather', `Freezing kickoff: feels like ${fmtDeg(a.feels, metric)} — historically slows kicking and passing games.`);
      } else if (a?.temp != null && a.temp >= 85) {
        add('game', 0, 'Weather', `Hot kickoff (${fmtDeg(a.temp, metric)}) — watch late-game conditioning and pass-rush rotation.`);
      } else if (maxWind < 12 && maxRain < 30 && a?.temp != null) {
        add('game', 0, 'Weather', `Clean outdoor forecast: ${fmtDeg(a.temp, metric)}, wind ${fmtSpd(maxWind, metric)} at kickoff.`);
      }
      if (pastWx?.length && a) {
        const wb = windBand(a.wind);
        const match = pastWx.find((x) => x.k === (wb === 'w2' ? 'w2' : (a.temp ?? 99) <= 32 ? 'c' : maxRain >= 60 ? 'wet' : ''));
        if (match && match.g >= 5) {
          add('game', (match.over ?? 0.5) < 0.48 ? -1 : 0, 'Weather', `Historical note: ${match.n.toLowerCase()} games on file (${match.g}g) average ${r1(match.pts)} pts and hit the over ${pct(match.over)}.`);
        }
      }
    } else if (g.wx?.wind != null && g.wx.wind >= 12) {
      add('game', -1, 'Weather', `Wind of ${fmtSpd(g.wx.wind, metric)} forecast — typically hurts passing totals and kicking accuracy.`);
    }
  }

  // 4. Pace & scoring tempo
  const A = d.away?.row, Hm = d.home?.row;
  if (A?.rank && Hm?.rank && l === 'NBA' && A.rank.pace != null && Hm.rank.pace != null) {
    const pAvg = (A.v.pace + Hm.v.pace) / 2;
    if (A.rank.pace <= 10 && Hm.rank.pace <= 10) add('game', 1, 'Pace', `Both teams play fast (${awayName} #${A.rank.pace}, ${homeName} #${Hm.rank.pace} pace) — combined ~${r1(pAvg)} possessions.`);
    else if (A.rank.pace >= n - 9 && Hm.rank.pace >= n - 9) add('game', -1, 'Pace', `Both teams play slow (${awayName} #${A.rank.pace}, ${homeName} #${Hm.rank.pace} pace) — fewer possessions.`);
  }

  // 5. Head-to-head
  if (Array.isArray(d.h2h) && d.h2h.length >= 2) {
    const hw = d.h2h.filter((x: any) => (x.home === g.home ? x.hs > x.as : x.as > x.hs)).length;
    const aw = d.h2h.length - hw;
    const avgPts = avg(d.h2h.map((x: any) => (x.hs ?? 0) + (x.as ?? 0)));
    const ouO = d.h2h.filter((x: any) => x.ou === 'O').length, ouN = d.h2h.filter((x: any) => x.ou === 'O' || x.ou === 'U').length;
    add('game', hw === aw ? 0 : hw > aw ? -1 : 1, 'History', `Recent head-to-head (${d.h2h.length}g): ${homeName} ${hw}, ${awayName} ${aw}. Averaging ${r1(avgPts)} combined pts${ouN >= 2 ? ` (${ouO}/${ouN} overs)` : ''}.`);
  }

  // 6. Offense vs Defense mismatches (per team)
  const checks: [string, string, string, string][] = l === 'NBA'
    ? [['ortg', 'drtg', 'scoring efficiency', 'defense'], ['efg', 'oefg', 'shooting (eFG%)', 'shooting defense'], ['tpp', 'otpp', '3-point shooting', '3-point defense'], ['paint', 'opaint', 'paint scoring', 'paint defense'], ['reb', 'oreba', 'rebounding', 'rebounding']]
    : [['epa', 'oepa', 'offensive EPA', 'defensive EPA'], ['pass', 'opass', 'passing offense', 'pass defense'], ['rush', 'orush', 'rushing offense', 'rush defense'], ['to', 'tk', 'ball security', 'takeaways']];

  const evalEdge = (who: 'away' | 'home', offRow: any, defRow: any, offName: string, defName: string) => {
    if (!offRow?.rank || !defRow?.rank) return;
    let added = 0;
    for (const [ok, dk, oLabel, dLabel] of checks) {
      const or = offRow.rank[ok], dr = defRow.rank[dk];
      if (or == null || dr == null) continue;
      if (or <= 9 && dr >= n - 9 && added < 2) {
        added++;
        add(who, who === 'away' ? 1 : -1, 'Edge', `Strong mismatch: ${offName} #${or} in ${oLabel} faces ${poss(defName)} #${dr} ${dLabel}.`);
      } else if (or >= n - 9 && dr <= 9 && added < 2) {
        added++;
        add(who, who === 'away' ? -1 : 1, 'Tough spot', `${poss(defName)} #${dr} ${dLabel} should test ${poss(offName)} #${or} ${oLabel}.`);
      }
    }
  };
  evalEdge('away', A, Hm, awayName, homeName);
  evalEdge('home', Hm, A, homeName, awayName);

  // 7. Per-team form, ATS, O/U & injuries
  const teamSide = (who: 'away' | 'home', name: string, sideData: any) => {
    const form: any[] = sideData?.form ?? [];
    if (form.length >= 4) {
      const w = form.filter((x) => x.pf > x.pa).length, losses = form.filter((x) => x.pf < x.pa).length;
      const atsW = form.filter((x) => x.ats === 'W').length, atsL = form.filter((x) => x.ats === 'L').length;
      const ouO = form.filter((x) => x.ou === 'O').length, ouU = form.filter((x) => x.ou === 'U').length;
      const margin = avg(form.map((x) => x.pf - x.pa))!;
      const parts = [`${fmtW(w, losses)} in the last ${form.length} (${margin >= 0 ? '+' : '−'}${r1(Math.abs(margin))} avg margin)`];
      if (atsW + atsL >= 4) parts.push(`${fmtW(atsW, atsL)} ATS`);
      if (ouO + ouU >= 4) parts.push(`${ouO}-${ouU} O/U`);
      add(who, w === losses ? 0 : (w > losses ? (who === 'away' ? 1 : -1) : (who === 'away' ? -1 : 1)), 'Form', `${name}: ${parts.join(' · ')}.`);
      const l5 = form.slice(0, 5);
      const l5w = l5.filter((x) => x.pf > x.pa).length;
      if (l5.length === 5 && (l5w >= 4 || l5w <= 1)) {
        add(who, l5w >= 4 ? (who === 'away' ? 1 : -1) : (who === 'away' ? -1 : 1), 'Streak', `${name} ${l5w >= 4 ? `won ${l5w}` : `lost ${5 - l5w}`} of their last 5.`);
      }
      if (atsW + atsL >= 5 && (atsW / (atsW + atsL) >= 0.7 || atsW / (atsW + atsL) <= 0.3)) {
        add(who, 0, 'ATS', `${name} ${atsW > atsL ? `covered ${atsW} of ${atsW + atsL}` : `failed to cover ${atsL} of ${atsW + atsL}`} recent spreads.`);
      }
      if (ouO + ouU >= 5 && (ouO / (ouO + ouU) >= 0.7 || ouO / (ouO + ouU) <= 0.3)) {
        add(who, ouO > ouU ? 1 : -1, 'Totals', `${name} games went ${ouO > ouU ? `over ${ouO} of ${ouO + ouU}` : `under ${ouU} of ${ouO + ouU}`} recently.`);
      }
    }
    const inj: any[] = sideData?.inj ?? [];
    const outList = inj.filter((p) => /out|reserve|doubt/i.test(p.inj?.status ?? ''));
    const qList = inj.filter((p) => /question/i.test(p.inj?.status ?? ''));
    if (outList.length) {
      const names = outList.slice(0, 3).map((p) => p.name).join(', ') + (outList.length > 3 ? ` +${outList.length - 3} more` : '');
      add(who, who === 'away' ? -1 : 1, 'Injuries', `${name} missing ${outList.length} (${names}).`);
    }
    if (qList.length) {
      const names = qList.slice(0, 2).map((p) => p.name).join(', ') + (qList.length > 2 ? ` +${qList.length - 2} more` : '');
      add(who, 0, 'Injuries', `${name} has ${qList.length} questionable (${names}).`);
    }
  };
  teamSide('away', awayName, d.away);
  teamSide('home', homeName, d.home);

  return out;
}
