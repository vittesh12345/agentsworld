/**
 * Runs an ordinary world with nobody steering it, and waits for this to happen by itself:
 * two people talk, one gives their word, both remember it, their feelings change, a plan is made, and the plan is carried out later.
 *   npm run demo            (or: npm run demo -- --seed 7)
 */
import { pathToFileURL } from 'node:url';
import { DAY } from '../engine/constants';
import type { ThinkRequest } from '../engine/mind';
import { rel } from '../engine/people';
import { Sim } from '../engine/sim';
import type { AgendaItem, DecisionRecord, Memory, Relationship } from '../engine/types';
import { createWorld } from '../engine/world';
import { fallbackThink } from '../server/minds/fallbackMind';

export interface Story {
  asker: string; helper: string; t0: number; t1: number; words: { who: string; text: string }[]; /** what the asker feels about the helper, before the talk and after the promise is kept */ before: Relationship; after: Relationship;
  promise: string; helperMemory: Memory; askerMemory: Memory; plan: AgendaItem; acted: DecisionRecord; stillRemembers: Memory; keptMemory: Memory | undefined;
}
/** Watches a world for up to `days`. Reads state only; it never touches a decision. */
export function findStory(seed: number, days = 24): Story | null {
  const sim = new Sim(createWorld(seed, 14)), w = sim.w, queue: ThinkRequest[] = []; sim.onThink = r => queue.push(r);
  const talks = new Map<number, { words: Story['words']; before: Relationship; a: number; b: number }>(), open = new Map<number, Partial<Story> & { b: number; a: number; site?: number }>();
  while (w.tick < days * DAY) {
    sim.tick(); for (const r of queue.splice(0)) if (sim.pending.has(r.key)) sim.apply(r.key, fallbackThink(w, r), { source: 'fallback' });
    for (const c of Object.values(w.convos)) if (c.topic === 'ask_help') { const old = talks.get(c.id); talks.set(c.id, { a: c.a, b: c.b, words: c.lines.map(l => ({ who: w.agents[l.by]?.name ?? '?', text: l.text })), before: old?.before ?? { ...rel(w.agents[c.a], c.b) } }); }
    for (const b of Object.values(w.agents)) for (const p of b.promises) if (p.what === 'help_build') {
      const a = w.agents[p.to]; if (!a) continue;
      if (p.status === 'open' && !open.has(p.id)) {
        const talk = [...talks.values()].reverse().find(t => t.a === a.id && t.b === b.id), plan = b.agenda.find(g => g.target === p.target); const mine = b.memories.filter(m => m.about.includes(a.id)).at(-1), theirs = a.memories.filter(m => m.about.includes(b.id)).at(-1);
        if (talk && plan && mine && theirs) open.set(p.id, { a: a.id, b: b.id, site: p.target, asker: a.name, helper: b.name, t0: w.tick, words: talk.words, before: talk.before, promise: p.text, plan: { ...plan }, helperMemory: { ...mine }, askerMemory: { ...theirs } });
      }
      const s = open.get(p.id); if (p.status === 'kept' && s && !s.t1) {
        const acted = [...b.decisions].reverse().find(d => d.kind === 'build' && d.t > s.t0!), still = b.memories.find(m => m.id === s.helperMemory!.id);
        if (acted && still && w.tick - s.t0! > 60) return { ...s, t1: w.tick, after: { ...rel(a, b.id) }, acted: { ...acted }, stillRemembers: { ...still }, keptMemory: a.memories.filter(m => m.about.includes(b.id) && m.t > s.t0!).at(-1) } as Story; open.delete(p.id);
      }
    }
  } return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--seed'), seeds = i > 0 ? [+process.argv[i + 1]] : [7, 21, 99, 5, 12, 33]; const at = (t: number) => `day ${Math.floor(t / DAY) + 1}, ${String(Math.floor(((t % DAY) / DAY) * 24)).padStart(2, '0')}:00`; const sg = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(1);
  for (const seed of seeds) { const s = findStory(seed); if (!s) { console.log(`Valley ${seed}: no such promise was kept in 24 days. Trying another.`); continue; }
    console.log(`\nValley ${seed}. Every decision here was made by FallbackMind, which is not a language model.\n\n1. They talk (${at(s.t0)})`); for (const l of s.words) console.log(`     ${l.who}: "${l.text}"`);
    console.log(`\n2. Each remembers it in their own way\n     ${s.helper}: ${s.helperMemory.text}\n     ${s.asker}: ${s.askerMemory.text}`); console.log(`\n3. ${s.helper} makes a plan\n     ${s.plan.text}${s.plan.why ? ` (${s.plan.why})` : ''}`);
    console.log(`\n4. Later, ${s.helper} acts on it (${at(s.acted.t)})\n     Private thought: ${s.acted.thought}\n     Did: ${s.acted.intention}\n     Promise kept, ${at(s.t1)}.`); console.log(`\n5. What there is between them has changed\n     ${s.asker} remembers: ${s.keptMemory?.text ?? '(nothing)'}\n     ${s.asker}'s feelings about ${s.helper} since that talk: affection ${sg(s.after.affection - s.before.affection)}, trust ${sg(s.after.trust - s.before.trust)}, respect ${sg(s.after.respect - s.before.respect)}\n`); process.exit(0); }
  console.log('No kept promise in any of these valleys.'); process.exit(1);
}
