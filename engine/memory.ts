import { DAY } from './constants';
import { clamp } from './rng';
import type { Agent, Belief, BeliefTopic, EventKind, Id, Memory, MemoryKind, World } from './types';

export const MEMORY_CAP = 140;
type M = Partial<Omit<Memory, 'id' | 't'>> & { text: string };

/** Each agent owns its memory array. Nothing here is ever shared; telling someone creates a *new* memory in them. */
export function remember(w: World, a: Agent, m: M): Memory {
  const about = m.about ?? []; const same = a.memories.length > 3 ? a.memories.slice(-6).find(x => x.text === m.text && w.tick - x.t < DAY * 0.6) : undefined;
  if (same) { same.importance = clamp(same.importance + 0.3, 0, 10); same.strength = Math.min(1, same.strength + 0.15); same.t = w.tick; return same; }
  const e: Memory = { id: w.nextId++, t: w.tick, text: m.text, kind: m.kind ?? ('event' as MemoryKind), about, emotion: clamp(m.emotion ?? 0, -1, 1), importance: clamp(m.importance ?? 3, 0, 10), strength: 1, source: m.source ?? 'lived', credibility: m.credibility ?? 1, recalled: 0 };
  a.memories.push(e); if (a.memories.length > MEMORY_CAP) prune(a); return e;
}
function prune(a: Agent) { a.memories.sort((x, y) => x.t - y.t); let wi = 0, wv = Infinity; for (let i = 0; i < a.memories.length - 12; i++) { const m = a.memories[i], v = m.strength * (m.importance + 1); if (v < wv) { wv = v; wi = i; } } a.memories.splice(wi, 1); }

/** Retrieval = recency + importance + relevance, the way a person is reminded of things. Recalling refreshes a memory. */
export function recall(w: World, a: Agent, q: { about?: Id[]; kinds?: MemoryKind[]; n?: number; words?: string[]; quiet?: boolean }): Memory[] {
  const score = (m: Memory) => {
    let s = Math.exp(-(w.tick - m.t) / (DAY * 4)) * 1.2 + (m.importance / 10) * 1.4 * m.strength + Math.abs(m.emotion) * 0.4;
    if (q.about?.some(i => m.about.includes(i))) s += 1.8; if (q.kinds?.includes(m.kind)) s += 0.8;
    if (q.words) for (const x of q.words) if (m.text.toLowerCase().includes(x)) s += 0.5; return s * (0.4 + 0.6 * m.credibility);
  };
  const out = a.memories.map(m => ({ m, s: score(m) })).sort((x, y) => y.s - x.s).slice(0, q.n ?? 6).map(x => x.m);
  if (!q.quiet) for (const m of out) { m.recalled++; m.strength = Math.min(1, m.strength + 0.04); } return out;
}
/** Once a day memories fade. Grief and wonder last; Tuesday’s firewood does not. Hearsay blurs. */
export function fade(a: Agent) {
  for (const m of a.memories) { const hold = 0.55 + m.importance * 0.055 + Math.abs(m.emotion) * 0.1; m.strength *= Math.min(0.995, hold + 0.05); if (Math.abs(m.emotion) > 0.2) m.emotion *= 0.985; if (m.source === 'heard') m.credibility *= 0.99; }
  a.memories = a.memories.filter(m => m.strength > 0.045 || m.importance >= 8);
}
export function believe(w: World, a: Agent, topic: BeliefTopic, subject: Id | null, text: string, stance: number, confidence: number): Belief {
  const old = a.beliefs.find(b => b.topic === topic && b.subject === subject);
  if (old) { const k = clamp(confidence * (1 - old.confidence * 0.55), 0.05, 0.9); old.stance = clamp(old.stance * (1 - k) + stance * k, -1, 1); if (k > 0.22 || Math.sign(stance) !== Math.sign(old.stance)) old.text = text; old.confidence = clamp(old.confidence + (Math.sign(stance) === Math.sign(old.stance) ? 0.08 : -0.12), 0.1, 0.95); old.t = w.tick; return old; }
  const b: Belief = { topic, subject, text, stance: clamp(stance, -1, 1), confidence: clamp(confidence, 0.05, 0.95), t: w.tick }; a.beliefs.push(b);
  const personal = a.beliefs.filter(x => x.subject !== null); if (personal.length > 24) { const drop = personal.sort((x, y) => x.t - y.t)[0]; a.beliefs.splice(a.beliefs.indexOf(drop), 1); } return b;
}
export function note(w: World, a: Agent, text: string, kind: string, big = false) {
  a.timeline.push({ t: w.tick, text, kind, big }); if (a.timeline.length > 160) { const i = a.timeline.findIndex(e => !e.big); a.timeline.splice(i < 0 ? 0 : i, 1); }
}
export function emit(w: World, kind: EventKind, text: string, agents: Id[], at: { x: number; y: number }, weight: number) {
  w.events.push({ id: w.nextId++, t: w.tick, kind, text, agents, x: at.x, y: at.y, weight }); if (w.events.length > 600) { const i = w.events.findIndex(e => e.weight < 5); w.events.splice(i < 0 ? 0 : i, 1); }
  w.counters[kind] = (w.counters[kind] ?? 0) + 1;
}
export const shortTerm = (a: Agent, s: string) => { a.shortTerm.push(s); if (a.shortTerm.length > 8) a.shortTerm.shift(); };
export function say(w: World, a: Agent, text: string, kind: 'say' | 'think' | 'shout' = 'say', hold = 34) { a.bubble = { text, until: w.tick + hold + Math.min(60, text.length * 0.55), kind }; }
