import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './styles.css';
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { usePath } from './lib.ts';

class Guard extends Component<{ children: ReactNode; path: string }, { e: Error | null; path: string }> {
  state = { e: null as Error | null, path: this.props.path };
  static getDerivedStateFromError(e: Error) { return { e }; }
  static getDerivedStateFromProps(p: { path: string }, s: { e: Error | null; path: string }) { return p.path !== s.path ? { e: null, path: p.path } : null; }
  render() { return this.state.e ? <main><div className="card empty"><h3>Something broke on this page</h3><p>{this.state.e.message}</p><p style={{ marginTop: 14 }}><button className="btn" onClick={() => location.reload()}>Reload</button></p></div></main> : this.props.children; }
}
const Root = () => <Guard path={usePath()}><App /></Guard>;
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
