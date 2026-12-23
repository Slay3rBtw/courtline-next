import type { Bet } from '../shared/grade.ts';
import { bets } from './lib.ts';

/** Downloads every tracked bet as a file. */
export function saveBets() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(bets.get(), null, 1)], { type: 'application/json' })); a.download = `courtline-bets-${new Date().toLocaleDateString('en-CA')}.json`; a.click(); URL.revokeObjectURL(a.href); }
/** Adds the bets in a backup to the ones here. False when the file is not one of ours. */
export async function loadBets(f: File) {
  try { const x = JSON.parse(await f.text()); if (!Array.isArray(x) || !x.every((b) => b?.id && Array.isArray(b.legs) && b.legs.length && typeof b.stake === 'number')) return false; bets.set((c) => [...x.filter((b: Bet) => !c.some((y) => y.id === b.id)), ...c]); return true; } catch { return false; }
}
