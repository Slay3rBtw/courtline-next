import type { League } from '../shared/markets.ts';
import { backfillNba, backfillProps, log, seasons, syncInjuries, syncLines, syncNfl, syncRosters, syncTeams } from '../server/ingest.ts';
const t = Date.now(), step = process.argv[2];
if (!step || step === 'base') { await syncTeams(); }
if (!step || step === 'nfl') await syncNfl();
if (!step || step === 'nba') for (const s of seasons('NBA')) await backfillNba(s);
if (!step || step === 'base2') for (const l of ['NBA', 'NFL'] as League[]) { await syncRosters(l); await syncInjuries(l); }
if (!step || step === 'props') for (const l of ['NBA', 'NFL'] as League[]) for (const s of seasons(l).slice(0, 2)) await backfillProps(l, s);
if (!step || step === 'lines') for (const l of ['NBA', 'NFL'] as League[]) log(l, 'line changes', await syncLines(l));
log(`${step ?? 'all'} done in ${Math.round((Date.now() - t) / 1000)}s`);
process.exit(0);
