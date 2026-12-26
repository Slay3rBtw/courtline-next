/** How to use: a guide to the whole site with real pictures and short videos. The words live in ../guidetext.ts. */
import { ArrowRight, BookOpen, ChartNoAxesColumn, ChevronDown, CircleHelp, Compass, Crosshair, KeyRound, Landmark, LayoutGrid, LifeBuoy, ListChecks, Maximize2, Palette, Pause, Play, Radio, Receipt, Search, Shield, Swords, TableProperties, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { League } from '../../shared/markets.ts';
import { CHAPTERS, FAQ, PAGES, STEPS, WORDS, type Block, type Chapter, type Item } from '../guidetext.ts';
import { CLIPS, PICS } from '../guidemedia.ts';
import { help, PREVIEW, useMe } from '../lib.ts';
import { A, Badge, Empty, Grade, HitTd, Inj, RankChip } from '../ui.tsx';
import { Mark } from './live.tsx';

const ICON: Record<string, typeof Search> = { around: Compass, account: KeyRound, props: TableProperties, player: ChartNoAxesColumn, defense: Shield, zones: Crosshair, match: Swords, live: Radio, places: Landmark, slip: Receipt, bets: ListChecks, pages: LayoutGrid, words: Palette, faq: CircleHelp };
const file = (f: string) => `${import.meta.env.BASE_URL}tour/${f}`;
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const path = (l: League, p: string) => (p.startsWith('/') ? p : `/${l.toLowerCase()}${p ? `/${p}` : ''}`);
const anchor = (c: string, i?: number, k?: number) => `use-${c}${i == null ? '' : `-${i}`}${k == null ? '' : `-${k}`}`;
/** Scrolls to a part of the guide and lights it up for a moment. */
function jump(id: string, flash = false) {
  const e = document.getElementById(id); if (!e) return;
  e.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: flash ? 'center' : 'start' });
  if (flash) { e.classList.remove('hw-hit'); void e.offsetWidth; e.classList.add('hw-hit'); }
}

/* ---------- videos ---------- */
/** A silent clip that plays while it is on screen. The captions follow the video, and tapping one goes to that moment. */
function Clip({ id, t, text, done, gone }: { id: string; t?: string; text?: string; done?: () => void; gone?: () => void }) {
  const C = CLIPS[id], v = useRef<HTMLVideoElement>(null), wants = useRef(!still()), [at, setAt] = useState(0), [on, setOn] = useState(false), [bad, setBad] = useState(false), [none, setNone] = useState(false);
  useEffect(() => {
    const e = v.current; if (!e || bad) return;
    const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { if (wants.current) e.play().catch(() => {}); } else e.pause(); }, { threshold: 0.45 });
    o.observe(e); return () => o.disconnect();
  }, [id, bad]);
  /* The time is read on every frame so the bars run smoothly. */
  useEffect(() => { if (!on) return; let f = 0; const step = () => { if (v.current) setAt(v.current.currentTime); f = requestAnimationFrame(step); }; f = requestAnimationFrame(step); return () => cancelAnimationFrame(f); }, [on]);
  const now = C.steps.reduce((a, s, i) => (at + 0.05 >= s[0] ? i : a), 0), end = (i: number) => C.steps[i + 1]?.[0] ?? C.len, fill = (i: number) => Math.max(0, Math.min(1, (at - (i ? C.steps[i][0] : 0)) / (end(i) - (i ? C.steps[i][0] : 0))));
  const flip = () => { const e = v.current; if (!e) return; if (e.paused) { wants.current = true; e.play().catch(() => {}); } else { wants.current = false; e.pause(); } };
  const seek = (i: number) => { const e = v.current; if (!e) return; e.currentTime = C.steps[i][0] + 0.05; setAt(C.steps[i][0]); wants.current = true; e.play().catch(() => {}); };
  return <div className="hw-clip">
    {!none && <div className="hw-screen">
      {bad ? <Shot id={`v-${id}`} alt={t ?? 'A picture of the site'} onGone={() => { setNone(true); gone?.(); }} /> : <><video ref={v} key={id} src={file(`v-${id}.mp4`)} poster={file(`v-${id}.webp`)} muted playsInline preload="none" loop={!done} width={1440} height={900} aria-label={`${t ?? 'Video'}. ${C.steps.map((s) => s[1]).join('. ')}`} onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); done?.(); }} onError={() => setBad(true)} onClick={flip} />
        <button className="hw-pp" onClick={flip} aria-label={on ? 'Pause' : 'Play'}>{on ? <Pause size={18} /> : <Play size={18} />}</button></>}
    </div>}
    {!t ? <div className="hw-now"><div>{C.steps.map((s, i) => <button key={i} aria-label={s[1]} title={s[1]} onClick={() => seek(i)} disabled={bad}><i><u style={{ transform: `scaleX(${bad ? 0 : fill(i)})` }} /></i></button>)}</div>{!bad && <p>{C.steps[now][1]}</p>}</div>
      : <div className="hw-cap"><div className="hw-ct"><h3>{t}</h3>{text && <p>{text}</p>}</div><ol>{C.steps.map((s, i) => <li key={i} className={i === now && !bad ? 'on' : ''}><button onClick={() => seek(i)} disabled={bad}>{s[1]}<i><u style={{ transform: `scaleX(${bad ? 0 : fill(i)})` }} /></i></button></li>)}</ol></div>}
  </div>;
}
const REEL: [string, string][] = [['props', 'Filter props'], ['line', 'Move the line'], ['injury', 'Without a teammate'], ['zones', 'Shot zones'], ['live', 'Follow a game'], ['slip', 'Build a slip'], ['bets', 'My bets']];
/** All the clips in a row, each starting when the one before it ends. */
function Reel({ gone }: { gone: () => void }) {
  const [i, set] = useState(0), secs = Math.round(REEL.reduce((a, r) => a + CLIPS[r[0]].len, 0) / 10) * 10;
  return <section className="hw-reel" aria-label={`Video tour, about ${secs} seconds`}><Clip key={i} id={REEL[i][0]} done={() => set((i + 1) % REEL.length)} gone={gone} />
    <div className="hw-tabs" role="tablist" aria-label="Videos">{REEL.map(([k, n], j) => <button key={k} role="tab" aria-selected={i === j} onClick={() => set(j)}>{n}</button>)}</div></section>;
}

/* ---------- pictures ---------- */
/** A picture that steps aside if its file is missing, so the words around it still read well. */
function Shot({ id, alt, w, h, onGone, className }: { id: string; alt: string; w?: number; h?: number; onGone?: () => void; className?: string }) {
  const [gone, set] = useState(false);
  return gone ? null : <img src={file(`${id}.webp`)} alt={alt} width={w} height={h} loading="lazy" decoding="async" className={className} onError={() => { set(true); onGone?.(); }} />;
}
const Pins = ({ p, on, set }: { p: [number, number][]; on: number | null; set: (i: number | null) => void }) => <>{p.map(([x, y], i) => <span key={i} className={`hw-pin${on === i ? ' on' : ''}`} style={{ left: `${x}%`, top: `${y}%` }} onPointerEnter={() => set(i)} onPointerLeave={() => set(null)} aria-hidden>{i + 1}</span>)}</>;
function Picture({ c, i, b }: { c: string; i: number; b: Extract<Block, { pic: string }> }) {
  const P = PICS[b.pic], [on, set] = useState<number | null>(null), [big, setBig] = useState(false), [gone, setGone] = useState(false), L = b.pins ?? [];
  return <figure className={`hw-fig${b.tall ? ' tall' : P.w > P.h * 5 ? ' flat' : ''}${gone ? ' gone' : ''}`} id={anchor(c, i)}>
    {!gone && <div className="hw-shot" onClick={() => setBig(true)}><div className="hw-in"><Shot id={b.pic} alt={b.alt} w={P.w} h={P.h} onGone={() => setGone(true)} />{L.length > 0 && <Pins p={P.pins} on={on} set={set} />}</div><button className="hw-max" aria-label={`Enlarge: ${b.alt}`}><Maximize2 size={15} /></button></div>}
    {(L.length > 0 || b.cap) && <figcaption>{b.cap && <p>{b.cap}</p>}{L.length > 0 && <ol className="hw-leg" style={{ '--c': L.length % 3 && L.length !== 5 ? 4 : L.length === 12 ? 4 : L.length === 5 ? 5 : 3 } as CSSProperties}>{L.map(([n, s], k) => <li key={n} id={anchor(c, i, k)} className={on === k ? 'on' : ''} onPointerEnter={() => set(k)} onPointerLeave={() => set(null)}><b>{n}</b><span>{s}</span></li>)}</ol>}</figcaption>}
    {big && <Zoom b={b} close={() => setBig(false)} />}
  </figure>;
}
function Zoom({ b, close }: { b: Extract<Block, { pic: string }>; close: () => void }) {
  const P = PICS[b.pic], [on, set] = useState<number | null>(null), x = useRef<HTMLButtonElement>(null);
  useEffect(() => { const was = document.activeElement as HTMLElement | null, f = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; x.current?.focus(); addEventListener('keydown', f); document.documentElement.style.overflow = 'hidden'; return () => { removeEventListener('keydown', f); document.documentElement.style.overflow = ''; was?.focus?.(); }; }, []);
  return <div className="hw-zoom" role="dialog" aria-modal="true" aria-label={b.alt} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}>
    <div className={`hw-zb${b.tall ? ' tall' : ''}`}><div className="hw-shot" style={{ aspectRatio: `${P.w}/${P.h}` }}><Shot id={b.pic} alt={b.alt} w={P.w} h={P.h} /><Pins p={P.pins.slice(0, b.pins?.length ?? 0)} on={on} set={set} /></div></div>
    {b.pins && <p className="hw-say">{on == null ? 'Point at a number, or tap it, to see what it is.' : <><b>{b.pins[on][0]}.</b> {b.pins[on][1]}</>}</p>}
    <button ref={x} className="ic hw-x" aria-label="Close" onClick={close}><X size={22} /></button></div>;
}

/* ---------- parts drawn with the site's own pieces ---------- */
const Phones = () => <section className="hw-ph card"><div><h3>On a phone</h3><p>Everything works on a phone too. The five buttons at the bottom cover the pages you use most, and the menu at the top right has the rest.</p><ul><li><b>Cards instead of a table.</b> Each prop gets its own card, with prices you can tap.</li><li><b>Swipe the rows.</b> Stats, tabs and quick filters slide sideways.</li><li><b>Your slip is always there.</b> The number at the bottom right is how many bets are on it.</li></ul></div>{[['m1', 'Props on a phone'], ['m2', 'A player page on a phone'], ['m3', 'A live game on a phone']].map(([k, a]) => <Shot key={k} id={k} alt={a} w={640} h={1280} />)}</section>;
const g = (s: number) => ({ s, pos: null, team: null, pace: null, fit: null });
function Looks() {
  const T = ({ t, s, children }: { t: string; s: string; children: ReactNode }) => <div className="card hw-look"><div className="hw-demo">{children}</div><h3>{t}</h3><p>{s}</p></div>;
  return <div className="hw-looks">
    <T t="Hit rates" s="The greener the box, the more often it landed. Red means it usually missed. Fewer than three games stay gray."><table><tbody><tr>{[9, 7, 5, 3, 1].map((x) => <HitTd key={x} h={[x, 10 - x, 10]} side="over" n />)}</tr></tbody></table></T>
    <T t="Matchup grades" s="From A+ for the friendliest opponent to F for the toughest. It looks at the opponent only, never the price.">{[93, 70, 50, 30, 15, 5].map((x) => <Grade key={x} g={g(x)} />)}</T>
    <T t="Badges and ranks" s="Green helps the side you picked, yellow is average and red hurts it. Rank 1 allows the least.">{([[1, 27], [0, 15], [-1, 3]] as const).map(([x, r]) => <span key={x} className="row" style={{ gap: 7 }}><Badge x={x} s={24} /><RankChip r={r} /></span>)}</T>
    <T t="Injury tags" s="Q is questionable, D is doubtful, OUT will not play and IR is on injured reserve. Hover for the injury and return date.">{['Questionable', 'Doubtful', 'Out', 'Injured Reserve'].map((x) => <Inj key={x} i={{ status: x } as any} l="NFL" />)}</T>
    <T t="Moving lines" s="The arrow points the way the line moved, and the small number is where it opened."><span className="hw-mv"><b>25.5</b><i className="good">▲ 24.5</i></span><span className="hw-mv"><b>6.5</b><i className="bad">▼ 7.5</i></span></T>
    <T t="Your bets" s="A green mark means it hit and a red one means it missed. An arrow means it is already safe while the game goes on."><span className="row" style={{ gap: 8 }}><Mark s="win" /><b className="good">Hit</b></span><span className="row" style={{ gap: 8 }}><Mark s="loss" /><b className="bad">Missed</b></span><span className="row" style={{ gap: 8 }}><Mark s="hit" /><b className="good">Over</b></span></T>
  </div>;
}
const Words = () => <div className="stack">{WORDS.map(([n, a], i) => <section key={n} className="card hw-words"><h3>{n}</h3><dl>{a.map(([w, s], k) => <div key={w} id={anchor('words', i + 1, k)}><dt>{w}</dt><dd>{s}</dd></div>)}</dl></section>)}</div>;
const Pages = ({ l }: { l: League }) => <>{PAGES.map((p) => <section key={p.g} className="hw-grp"><h3>{p.g}</h3><div className="hw-cards">{p.a.map((x) => <A key={x.pic} to={path(x.only ?? l, x.p)} className="card" id={anchor('pages', 0, PAGES.flatMap((y) => y.a).indexOf(x))}><Shot id={`t-${x.pic}`} alt="" w={640} h={360} /><span><b>{x.n}{x.only && <i>{x.only}</i>}<ArrowRight size={15} /></b><small>{x.s}</small></span></A>)}</div></section>)}</>;
const Faq = () => <section className="card hw-faq">{FAQ.map(([q, a], i) => <details key={q} id={anchor('faq', 0, i)}><summary>{q}<ChevronDown size={17} /></summary><p>{a}</p></details>)}{!PREVIEW && <div className="hw-ask"><span><b>Still stuck?</b> Tell us what you are trying to do.</span><button className="btn p" onClick={() => help.set({ open: true })}><LifeBuoy size={16} />Ask for help</button></div>}</section>;

/* ---------- search ---------- */
interface Hit { c: Chapter; n: string; s: string; to: string }
const ALL: Hit[] = CHAPTERS.flatMap((c) => [{ c, n: c.n, s: c.s, to: anchor(c.id) }, ...c.b.flatMap((b, i): Hit[] => {
  const of = (a: Item[], at = i) => a.map(([n, s], k) => ({ c, n, s, to: anchor(c.id, at, k) }));
  if ('pic' in b) return [...of(b.pins ?? []), ...(b.cap && !b.pins ? [{ c, n: b.alt, s: b.cap, to: anchor(c.id, i) }] : [])];
  if ('clip' in b) return [{ c, n: b.t, s: b.text, to: anchor(c.id, i) }];
  if ('list' in b) return of(b.list);
  if ('tip' in b) return [{ c, n: 'Good to know', s: b.tip, to: anchor(c.id, i) }];
  return b.own === 'pages' ? of(PAGES.flatMap((p) => p.a.map((x): Item => [x.n, x.s])), 0) : b.own === 'faq' ? of(FAQ, 0) : b.own === 'words' ? WORDS.flatMap(([, a], j) => of(a, j + 1)) : [];
})]);
const plain = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/−/g, '-');
/** "injury" also finds "injuries", and "bets" finds "bet". */
const stem = (x: string) => (x.length > 3 ? x.replace(/(ies|y|s)$/, '') : x);
function find(q: string): Hit[] {
  const w = plain(q).split(/\s+/).filter(Boolean).map(stem); if (!w.length) return [];
  const score = (h: Hit) => { const n = plain(h.n), s = plain(`${h.s} ${h.c.n}`); let t = 0; for (const x of w) { if (n.startsWith(x)) t += 6; else if (n.includes(x)) t += 4; else if (s.includes(x)) t += 1; else return 0; } return t; };
  return ALL.map((h) => [score(h), h] as const).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]);
}
function Bold({ t, q }: { t: string; q: string }) {
  const w = q.trim().split(/\s+/).filter((x) => x.length > 1).map((x) => stem(x.toLowerCase()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!w.length) return <>{t}</>;
  return <>{t.split(new RegExp(`(${w.join('|')})`, 'i')).map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}</>;
}

/* ---------- the page ---------- */
export function Guide({ l }: { l: League }) {
  const me = useMe(), [q, setQ] = useState(''), [bare, setBare] = useState(false), [at, setAt] = useState(CHAPTERS[0].id), hits = useMemo(() => find(q), [q]), rail = useRef<HTMLElement>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let f = 0; const look = () => { f = 0; let c = CHAPTERS[0].id; for (const x of CHAPTERS) { const e = document.getElementById(anchor(x.id)); if (e && e.getBoundingClientRect().top < innerHeight * 0.32) c = x.id; } setAt(c); }, s = () => { f ||= requestAnimationFrame(look); };
    look(); addEventListener('scroll', s, { passive: true }); return () => { removeEventListener('scroll', s); cancelAnimationFrame(f); };
  }, []);
  /* On a phone the contents list is a sideways row, so keep the current chapter in view. */
  useEffect(() => { const r = rail.current, e = r?.querySelector<HTMLElement>('[aria-current]'); if (r && e && r.scrollWidth > r.clientWidth) r.scrollTo({ left: e.offsetLeft - 60, behavior: still() ? 'auto' : 'smooth' }); }, [at]);
  const open = (to: string) => { setQ(''); requestAnimationFrame(() => requestAnimationFrame(() => { const e = document.getElementById(to); if (e instanceof HTMLDetailsElement) e.open = true; jump(to, true); })); };
  const block = (c: Chapter, b: Block, i: number) => 'pic' in b ? <Picture c={c.id} i={i} b={b} /> : 'clip' in b ? <div id={anchor(c.id, i)}><Clip id={b.clip} t={b.t} text={b.text} /></div>
    : 'list' in b ? <section className="card hw-list"><h3>{b.t}</h3><ul>{b.list.map(([n, s], k) => <li key={n} id={anchor(c.id, i, k)}><b>{n}</b><span>{s}</span></li>)}</ul></section>
      : 'tip' in b ? <p className="note hw-tip" id={anchor(c.id, i)}><b className="ink">Good to know.</b> {b.tip}</p>
        : b.own === 'phones' ? <Phones /> : b.own === 'looks' ? <Looks /> : b.own === 'words' ? <Words /> : b.own === 'pages' ? <Pages l={l} /> : <Faq />;
  return <div className="hw">
    <header className={`hw-hero${bare && !q.trim() ? ' bare' : ''}`}><div><h1>How to use CourtLine PRO</h1><p>A picture guide to every page, from finding your first prop to tracking how your bets did. Read it through, or search for the one thing you need.</p>
      <label className="hw-find"><Search size={19} /><input ref={box} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the guide" aria-label="Search the guide" type="search" autoComplete="off" />{q && <button className="ic" aria-label="Clear the search" onClick={() => { setQ(''); box.current?.focus(); }}><X size={17} /></button>}</label>
      <div className="hw-try"><span>Try</span>{['parlay', 'injury', 'closing line', 'free views'].map((x) => <button key={x} onClick={() => { setQ(x); box.current?.focus(); }}>{x}</button>)}</div></div>
      {(!bare || q.trim()) && <div className={`hw-stage${q.trim() ? ' seek' : ''}`}>{!bare && <Reel gone={() => setBare(true)} />}{q.trim() && <section className="hw-res" aria-live="polite"><h2>{hits.length ? `${hits.length === 40 ? 'Top 40' : hits.length} ${hits.length === 1 ? 'answer' : 'answers'} for “${q.trim()}”` : `Nothing about “${q.trim()}”`}</h2>{hits.length ? <div className="card">{hits.map((h, i) => { const I = ICON[h.c.id]; return <button key={i} onClick={() => open(h.to)}><I size={18} /><span><b><Bold t={h.n} q={q} /></b><small><Bold t={h.s} q={q} /></small></span><i>{h.c.n}</i></button>; })}</div> : <div className="card"><Empty t="Try a shorter word"><p>Or ask us with Help and feedback, and we will answer you there.</p></Empty></div>}</section>}</div>}</header>
    <section className="hw-start" aria-label="Start in five steps"><h2>Start in five steps</h2><ol>{STEPS.map((s) => <li key={s.n}><button onClick={() => jump(anchor(s.to))}><b>{s.n}</b><span>{s.s}</span></button></li>)}</ol></section>
        <div className="hw-body"><nav className="hw-nav" ref={rail} aria-label="Chapters">{CHAPTERS.map((c) => { const I = ICON[c.id]; return <button key={c.id} aria-current={c.id === at ? 'true' : undefined} onClick={() => jump(anchor(c.id))}><I size={17} />{c.n}</button>; })}</nav>
          <div className="hw-main">{CHAPTERS.map((c) => { const I = ICON[c.id]; return <section key={c.id} id={anchor(c.id)} className="hw-sec" aria-labelledby={`${anchor(c.id)}-h`}><div className="hw-h"><I size={26} /><div><h2 id={`${anchor(c.id)}-h`}>{c.n}</h2><p>{c.s}</p></div>{c.open && <div className="row wrap">{c.open.filter((o) => !(me.user && /^\/(signup|login)$/.test(o[1]))).map(([n, p]) => <A key={n} to={path(l, p)} className="btn">{n}<ArrowRight size={15} /></A>)}</div>}</div>{c.b.map((b, i) => <Fragment key={i}>{block(c, b, i)}</Fragment>)}</section>; })}
            <section className="hw-end"><BookOpen size={30} /><div><h2>That is the whole site</h2><p>The best way to learn it is to open tonight’s props and move a line.</p></div><A to={path(l, 'props')} className="btn p xl">Open the props board<ArrowRight size={18} /></A></section></div></div>
  </div>;
}
