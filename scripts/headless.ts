/** Runs the world with no browser and no model: `npm run sim -- --days 60 --seed 7 --people 14 --learning 3` */
import { DAY } from '../engine/constants.ts';
import { Sim } from '../engine/sim.ts';
import { createWorld, dayOf } from '../engine/world.ts';
import { living } from '../engine/people.ts';
import { fallbackThink } from '../server/minds/fallbackMind.ts';

const arg = (k: string, d: number) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const days = arg('days', 40), seed = arg('seed', 7), verbose = process.argv.includes('--events');
const sim = new Sim(createWorld(seed, arg('people', 14))); const w = sim.w; w.learning = arg('learning', 1); const queue: Parameters<typeof sim.onThink>[0][] = []; sim.onThink = r => queue.push(r); let bad = 0; const kinds: Record<string, number> = {}; const fails: Record<string, number> = {}; const deaths: Record<string, number> = {};
const t0 = Date.now(); let seen = 0;
for (let i = 0; i < days * DAY; i++) {
  sim.tick(); for (const q of queue.splice(0)) { if (!sim.pending.has(q.key)) continue; const r = fallbackThink(w, q); const e = sim.apply(q.key, r, { source: 'fallback' }); if (e) { bad++; console.log('INVALID', q.type, e); } else if (q.type === 'act') kinds[r.choice.replace(/_[a-z]+$/, '')] = (kinds[r.choice.replace(/_[a-z]+$/, '')] ?? 0) + 1; }
  for (const e of w.events) if (e.id > seen) { seen = e.id; if (e.kind === 'death') { const c = e.text.split('cause was ')[1]; deaths[c] = (deaths[c] ?? 0) + 1; } if (verbose && e.weight >= 6) console.log(`d${dayOf(e.t)}`.padEnd(5), e.kind.padEnd(12), e.text); }
  for (const a of living(w)) if (a.lastFail && w.tick % 50 === 0) fails[a.lastFail] = (fails[a.lastFail] ?? 0) + 1;
}
const s = w.stats.filter((_, i) => i % Math.max(1, Math.floor(w.stats.length / 12)) === 0); console.table(s.map(x => ({ day: dayOf(x.t), ...x, t: undefined })));
console.log('era', w.era, '| leader', w.leader != null ? w.agents[w.leader].name : '—', '| laws', w.laws.map(l => `${l.kind}:${l.passed ? 'yes' : 'no'}`).join(' '), '| institutions', Object.values(w.institutions).map(i => i.name).join(', '), '| clans', Object.values(w.clans).map(c => `${c.name}(${c.members.length})`).join(', '));
console.log('techs', Object.entries(w.discovered).map(([k, v]) => `${k}@${dayOf(v!.t)}`).join(' ')); console.log('buildings', Object.values(w.buildings).reduce((m, b) => { const k = b.kind + (b.done ? '' : '?'); m[k] = (m[k] ?? 0) + 1; return m; }, {} as Record<string, number>)); console.log('jobs', living(w).map(a => `${a.name}:${a.job}`).join(' '));
console.log('events', w.counters); console.log('deaths', deaths); console.log('top choices', Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => `${k} ${v}`).join(', ')); console.log('fails', Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 12)); console.log('faults', sim.faults.length, sim.faults.slice(-5), 'invalid', bad, 'decisions', sim.decisions, `${((Date.now() - t0) / days).toFixed(0)}ms/day`);
