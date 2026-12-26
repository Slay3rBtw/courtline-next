import { ArrowRight, BookOpen, Bug, ImagePlus, Lightbulb, LifeBuoy, MessageSquare, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { version } from '../package.json';
import { ago, help, refreshSite, send, site, usePath } from './lib.ts';
import { A, Seg } from './ui.tsx';

export const KINDS = { bug: ['Report a bug', Bug, 'What went wrong, and what did you expect?'], idea: ['Suggest a change', Lightbulb, 'What should be added or work differently?'], help: ['Get help', LifeBuoy, 'What are you trying to do?'], other: ['Something else', MessageSquare, 'What is on your mind?'] } as const;
export type Kind = keyof typeof KINDS;
export const STATE: Record<string, string> = { new: 'New', progress: 'In progress', done: 'Done' };
export interface Ticket { id: number; kind: Kind; page: string; status: string; created: number; updated: number; unread: number; shot: number; msgs: { admin: number; msg: string; ts: number }[] }
/** Shrinks a picture in the browser, so a full-screen capture stays small enough to send. */
async function shrink(f: File): Promise<string> {
  const b = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
}
export const Talk = ({ m, you }: { m: Ticket['msgs']; you: 'admin' | 'sender' }) => <div className="talk">{m.map((x, i) => <div key={i} className={!!x.admin === (you === 'admin') ? 'me' : ''}><p>{x.msg}</p><small>{x.admin ? 'CourtLine PRO' : you === 'admin' ? 'Them' : 'You'}, {ago(x.ts)}</small></div>)}</div>;

/** Opens from every page. People can write without an account; their replies then show in the same browser. */
export function Help() {
  const { open } = help.use(), path = usePath(), S = site.use(), [tab, setTab] = useState<'new' | 'mine'>('new'), [kind, setKind] = useState<Kind>('bug'), [msg, setMsg] = useState(''), [shot, setShot] = useState<string | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [list, setList] = useState<Ticket[] | null>(null);
  const load = () => fetch('/api/help').then((r) => r.json()).then(setList, () => setErr('Your messages could not load')), close = () => help.set({ open: false });
  useEffect(() => { if (!open) return; setErr(''); setSent(false); setTab(site.get().replies ? 'mine' : 'new'); load(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [open]);
  useEffect(() => { if (open && tab === 'mine' && S.replies) send('help/read').then(() => { load(); refreshSite(); }); }, [open, tab, S.replies]);
  if (!open) return null;
  const add = async (f?: File | null) => { if (!f) return; try { setShot(await shrink(f)); setErr(''); } catch { setErr('That file is not a picture this browser can read'); } };
  const post = async (e: React.FormEvent) => { e.preventDefault(); if (busy) return; setBusy(true); setErr(''); const x = await send('help', { kind, msg, page: path, ver: version, shot }); setBusy(false); if (x.error) { setErr(x.error); return; } setMsg(''); setShot(null); setSent(true); load(); };
  return <><div className="scrim" onClick={close} /><div className="dr helpd" role="dialog" aria-modal="true" aria-label="Help and feedback"><div className="row sp pad"><h2>Help and feedback</h2><button className="ic" aria-label="Close" onClick={close}><X size={20} /></button></div>
    <div style={{ padding: '0 18px 14px' }}><Seg full label="Help" v={tab} on={(t) => { setTab(t); setSent(false); setErr(''); }} o={[['new', 'New message'], ['mine', `Your messages${list?.length ? ` (${list.length})` : ''}`]]} /></div>
    <div className="helpb">{tab === 'new' && !sent && <A to="/guide" className="hw-link" onClick={close}><BookOpen size={20} /><span><b>How to use</b><small>A picture guide to every page. The answer may be there.</small></span><ArrowRight size={16} /></A>}{tab === 'new' ? sent ? <div className="empty"><h3>Sent. Thank you</h3><p>The reply will show here under Your messages.</p><div className="row" style={{ justifyContent: 'center', marginTop: 16 }}><button className="btn" onClick={() => setSent(false)}>Write another</button><button className="btn p" onClick={close}>Close</button></div></div>
      : <form className="auth" onSubmit={post} onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); add(f); } }}>
        <div className="kinds" role="group" aria-label="What is it about">{(Object.keys(KINDS) as Kind[]).map((k) => { const [n, I] = KINDS[k]; return <button type="button" key={k} aria-pressed={k === kind} onClick={() => setKind(k)}><I size={18} />{n}</button>; })}</div>
        <label className="fin">{KINDS[kind][2]}<textarea name="msg" required minLength={3} maxLength={4000} rows={7} value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
        {shot ? <div className="shot"><img src={shot} alt="The picture you added" /><button type="button" className="ic" aria-label="Remove the picture" onClick={() => setShot(null)}><X size={16} /></button></div> : <label className="btn addp"><ImagePlus size={17} />Add a screenshot, or paste one<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }} /></label>}
        {err && <p className="bad sm" role="alert">{err}.</p>}<button className="btn p" disabled={busy} style={{ height: 46, fontSize: 15 }}><Send size={16} />{busy ? 'Sending' : 'Send'}</button>
        <p className="xs dim">This page's address, your browser type and the site version go along with it.</p></form>
      : <>{err && <p className="bad sm" role="alert">{err}.</p>}{list && !list.length ? <div className="empty"><h3>Nothing yet</h3><p>Messages you send, and the replies, show up here.</p></div> : list?.map((t) => <Mine key={t.id} t={t} done={load} />)}</>}</div></div></>;
}
function Mine({ t, done }: { t: Ticket; done: () => void }) {
  const [v, set] = useState(''), [err, setErr] = useState('');
  return <article className="tick"><div className="row sp"><b>{KINDS[t.kind][0]}</b><span className={`tst ${t.status}`}>{STATE[t.status]}</span></div><Talk m={t.msgs} you="sender" />
    <form className="row" onSubmit={async (e) => { e.preventDefault(); const x = await send(`help/${t.id}/reply`, { msg: v }); if (x.error) setErr(x.error); else { set(''); setErr(''); done(); } }}><input className="in gr" aria-label="Add to this message" placeholder="Add to this" value={v} onChange={(e) => set(e.target.value)} /><button className="btn" disabled={!v.trim()}>Send</button></form>{err && <p className="bad xs" role="alert">{err}.</p>}</article>;
}
/** The message the admin has put up for everyone. Closing it hides that one message in this browser. */
export function Notice() {
  const { notice: n } = site.use(), [hid, setHid] = useState(() => { try { return Number(localStorage.getItem('cl.notice')); } catch { return 0; } }); if (!n || n.id === hid) return null;
  return <div className={`notice ${n.tone}`} role="status"><span>{n.t}</span><button className="ic" aria-label="Hide this message" onClick={() => { setHid(n.id); try { localStorage.setItem('cl.notice', String(n.id)); } catch { /* blocked */ } }}><X size={16} /></button></div>;
}
