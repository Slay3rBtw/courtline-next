/** Your own spread, total or team total for one game: the real prices for it, and how often it would have held up. */
import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { laddersFor, mainFor, readLine, record, usualLine, type GameLadders, type LineKind } from '../../shared/gameline.ts';
import type { Leg } from '../../shared/grade.ts';
import type { League } from '../../shared/markets.ts';
import { fairOdds, fairOver, nearest, realPrices } from '../../shared/quote.ts';
import { toDecimal } from '../../shared/odds.ts';
import { legKey, odds, pct, putLeg, slip, spread, team, toggleLeg, ui } from '../lib.ts';
import { PriceIn } from '../slip.tsx';
import { Book, Seg, tint } from '../ui.tsx';

export function OwnLine({ d, l }: { d: any; l: League }) {
  const g = d.game, H = team(l, g.home), V = team(l, g.away), [kind, setKind] = useState<LineKind>('spread'), [who, setWho] = useState<'away' | 'home'>('away'), [ou, setOu] = useState<'over' | 'under'>('over'), [at, setAt] = useState<Record<string, number>>({}), [mine, setMine] = useState<number | null>(null), S = slip.use(), rail = useRef<HTMLDivElement>(null);
  const k: keyof GameLadders = kind === 'spread' ? 'margin' : kind === 'total' ? 'total' : who, c = g.odds?.close ?? g.odds?.open, books = mainFor(c, g.odds?.book ?? null, k), ladders = laddersFor(d.lad ?? [], k);
  // The most even line is the natural place to start when no main line is known.
  const even = ladders[0]?.r.filter((r) => r[1] != null && r[2] != null).sort((a, b) => Math.abs(toDecimal(a[1])! - toDecimal(a[2] ?? null)!) - Math.abs(toDecimal(b[1])! - toDecimal(b[2] ?? null)!))[0]?.[0];
  const rung = at[k] ?? books[0]?.l ?? even ?? usualLine(l, k), over = kind === 'spread' ? who === 'home' : ou === 'over', side = over ? 'over' : 'under';
  // A spread is shown from the chosen team's side; inside it is the home side's margin.
  const flip = kind === 'spread' && who === 'home' ? -1 : 1, shown = rung * flip || 0, text = (n: number) => (kind === 'spread' ? (n === 0 ? 'PK' : `${n > 0 ? '+' : '−'}${Math.abs(n)}`) : String(n));
  const [draft, setDraft] = useState(() => text(shown));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setDraft(text(shown)); }, [k, who, shown]);
  const set = (n: number, syncDraft = true) => { setAt((x) => ({ ...x, [k]: n * flip || 0 })); if (syncDraft) setDraft(text(n)); };
  const step = (n: number) => { const cur = readLine(draft, kind === 'spread') ?? shown, x = readLine(String(Math.round((cur + n) * 100) / 100), kind === 'spread'); if (x != null) set(x); };
  const live = g.state === 'in', real = realPrices(side, rung, books, ladders), best = real[0] ?? null, near = best ? [] : nearest(side, rung, books, ladders), f = fairOver(rung, books, ladders), fair = fairOdds(f == null ? null : over ? f : 1 - f), price = mine ?? best?.a ?? null;
  const T = who === 'home' ? H : V, O = who === 'home' ? V : H, name = kind === 'spread' ? `${g[who]} ${spread(shown)}` : `${kind === 'teamTotal' ? `${T.nick} ` : ''}${ou === 'over' ? 'Over' : 'Under'} ${shown}`;
  const makeLeg = (ln: number): Leg => {
    const nm = kind === 'spread' ? `${g[who]} ${spread(ln)}` : `${kind === 'teamTotal' ? `${T.nick} ` : ''}${ou === 'over' ? 'Over' : 'Under'} ${ln}`;
    return { g: g.id, league: l, start: g.start, kind, side: kind === 'spread' ? who : ou, team: kind === 'teamTotal' ? who : undefined, line: ln, odds: price, book: mine != null ? null : best?.b ?? null, label: `${g.away} at ${g.home}`, sub: nm };
  };
  const leg = makeLeg(shown), existing = S.find((x) => legKey(x) === legKey(leg));
  const sameExact = !!existing && existing.odds === leg.odds && existing.book === leg.book;
  const onAction = () => {
    const typed = readLine(draft, kind === 'spread') ?? shown;
    if (typed !== shown) set(typed);
    const next = makeLeg(typed);
    const prev = S.find((x) => legKey(x) === legKey(next));
    if (prev && prev.odds === next.odds && prev.book === next.book) { toggleLeg(next); return; }
    putLeg(next);
    if (innerWidth > 1500) ui.set({ open: true });
  };
  // Real results: each team's own games this season, read the way the line reads them.
  const me = d.past[who] as number[][], op = d.past[who === 'home' ? 'away' : 'home'] as number[][], diff = (x: number[]) => x[0] - x[1], sum = (x: number[]) => x[0] + x[1];
  const R: [string, number[], number, boolean][] = kind === 'spread' ? [[`${T.nick} at ${text(shown)}`, me.map(diff), -shown, true], [`Teams facing ${O.nick} at ${text(shown)}`, op.map((x) => -diff(x)), -shown, true]] : kind === 'total' ? [[`${V.nick} games`, d.past.away.map(sum), rung, over], [`${H.nick} games`, d.past.home.map(sum), rung, over]] : [[`${T.nick} scored`, me.map((x) => x[0]), rung, over], [`${O.nick} allowed`, op.map((x) => x[1]), rung, over]];
  const lines = [...new Set([...books.map((x) => x.l), ...ladders.flatMap((x) => x.r.map((r) => r[0]))])].map((x) => ({ x, p: realPrices(side, x, books, ladders)[0] })).filter((x) => x.p).sort((a, b) => (a.x - b.x) * flip);
  useEffect(() => { const e = rail.current, t = e?.querySelector<HTMLElement>('[aria-pressed=true]') ?? null; if (e && t) e.scrollTo({ left: t.offsetLeft - e.clientWidth / 2 + t.offsetWidth / 2, behavior: 'smooth' }); }, [k, rung, side, lines.length]);
  const cell = (v: number[], line: number, up: boolean) => { const r = record(v, line, up), n = r.w + r.l; return n ? <span className="heat noflip" style={tint(n < 5 ? 0 : (r.w / n - 0.5) * 2)}>{pct(r.w / n)} <small>{r.w}/{n}</small></span> : <span className="dim">–</span>; };
  return <section className="card own"><div className="t"><h2>Your own line</h2>{live && <span className="tag live">Live</span>}</div><div className="pad" style={{ paddingTop: 0 }}>
    <Seg full label="Kind of line" v={kind} on={(x) => { setKind(x); setMine(null); }} o={[['spread', 'Spread'], ['total', 'Total'], ['teamTotal', 'Team total']]} />
    {kind !== 'total' && <Seg full label="Team" v={who} on={(x) => { setWho(x); setMine(null); }} o={[['away', V.nick], ['home', H.nick]]} />}
    {kind !== 'spread' && <Seg full label="Side" v={ou} on={(x) => { setOu(x); setMine(null); }} o={[['over', 'Over'], ['under', 'Under']]} />}
    <div className="ownr"><div className="stp"><button aria-label="Lower the line" onClick={() => step(-0.5)}><Minus size={14} /></button><input aria-label="Your line" inputMode="text" autoComplete="off" value={draft} onFocus={(e) => { focused.current = true; e.target.select(); }} onChange={(e) => { const v = e.target.value; setDraft(v); const n = readLine(v, kind === 'spread'); if (n != null) set(n, false); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(e.key === 'ArrowUp' ? 0.5 : -0.5); } }} onBlur={(e) => { focused.current = false; const n = readLine(e.target.value, kind === 'spread'); if (n == null) setDraft(text(shown)); else set(n, true); }} /><button aria-label="Raise the line" onClick={() => step(0.5)}><Plus size={14} /></button></div>
      <PriceIn v={mine} on={setMine} w={88} ph={best ? odds(best.a) : 'Your price'} />
      <button className={`btn${sameExact ? '' : ' p'}`} aria-pressed={sameExact} onClick={onAction}>{sameExact ? 'Added' : existing ? 'Update' : 'Add'}</button></div>
    <div className="sm mut" aria-live="polite">{live ? <>Live game — enter any line and price (or add now and set the price in your slip).{best ? <> Pre-game was {odds(best.a)} <Book b={best.b} />.</> : ''}</> : real.length ? <div className="row wrap" style={{ gap: 6 }}><span>{real.length > 1 ? `All ${real.length} books:` : name}</span>{real.map((x, i) => <button key={x.b} type="button" className={`pr pr-sm${i === 0 && real.length > 1 ? ' bestb' : ''}`} title={`Use ${x.b} ${odds(x.a)}`} onClick={() => setMine(x.a)}><span>{odds(x.a)}</span><Book b={x.b} iconOnly s={14} /></button>)}</div> : lines.length ? <>No book we follow offers {name}. Type the price you got (or add now and edit in your slip).{near.length > 0 && <span className="row wrap" style={{ gap: 6, marginTop: 7 }}>Closest {near.map((x) => <button key={x.l} className="pr" onClick={() => { set(x.l * flip || 0); setMine(null); }}><span className="dim">{text(x.l * flip || 0)}</span><span>{odds(x.a)}</span><Book b={x.b} iconOnly s={14} /></button>)}</span>}</> : <>No book we follow has these up yet. Type the price you got (or add now and edit in your slip).</>}{fair != null && <div className="xs dim" style={{ marginTop: 6 }} title="Our estimate: the books' own prices with their margin taken out. It is not an offer.">Fair odds about <b className="ink">{odds(fair)}</b>.</div>}</div>
    {lines.length > 1 && <div className="ownl" ref={rail} role="group" aria-label="Lines with a price">{lines.map((x) => <button key={x.x} aria-pressed={x.x === rung} onClick={() => { set(x.x * flip || 0); setMine(null); }}><b>{text(x.x * flip || 0)}</b><span>{odds(x.p.a)}</span></button>)}</div>}</div>
    {R.some((x) => x[1].length > 0) && <table className="tight ownt"><thead><tr><th>Would have won</th><th>Last 10</th><th>Season</th></tr></thead><tbody>{R.map(([n, v, x, up]) => <tr key={n}><td>{n}</td><td>{cell(v.slice(0, 10), x, up)}</td><td>{cell(v, x, up)}</td></tr>)}</tbody></table>}
    <div className="src">Final scores this season, against any opponent. They do not know who plays tonight, and the price usually does.</div></section>;
}
