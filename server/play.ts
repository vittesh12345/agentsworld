import { ADULT, ANIMALS, DAY, GROWN, ITEMS, NODE_YIELD } from '../engine/constants';
import { followersNeeded, weapon } from '../engine/gear';
import type { MindReply, ThinkRequest } from '../engine/mind';
import { buildOptions, gatherSteps, type Option } from '../engine/options';
import { adults, nameOf } from '../engine/people';
import type { PlayAsk, PlayChoice, PlayMsg, PlayView } from '../engine/protocol';
import type { Sim } from '../engine/sim';
import { joinAs } from '../engine/society';
import type { Agent, Id, ItemId, World } from '../engine/types';
import { capacity, count, hourOf, isNight, weightOf } from '../engine/world';
import { reachable } from '../engine/terrain';
import { answer, closing, opening, voteLine } from './minds/voice';
import { feeling } from './minds/prompt';

/**
 * The player's own seat among the people. Everything here goes through the same options, checks and conversations as any
 * other mind: the page sends an id, never an effect.
 */
const clean = (s: string | undefined, n: number) => (s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n);
const group = (o: Option): PlayChoice['group'] => {
  if (o.topic) return 'talk'; if (o.tags.includes('danger')) return 'danger'; if (o.tags.includes('crime')) return 'dark'; if (o.kind === 'experiment') return 'ideas';
  if (/^(convene|claim|rule|clan|faith|assemble)$/.test(o.kind)) return 'lead'; if (/^(build|found:|pave)/.test(o.kind)) return 'build'; if (/^(eat|eat_store|drink|sleep|rest|warm|stoke|heal)$/.test(o.kind)) return 'body';
  if (/^(gather:|hunt|craft:|cook|plant|tend|harvest|tame|herd|slaughter|store|share)/.test(o.kind)) return 'work'; return 'other';
};
const base = (o: Option, speech: string | null, sincere: boolean): MindReply => ({ reasoning: sincere ? `I chose this: ${o.label}.` : `I chose this, and I do not mean what I say: ${o.label}.`, considered: [], choice: o.id, intention: o.label[0].toLowerCase() + o.label.slice(1), speech, sincere, plan: [o.label], then: [], beliefs: [], goals: [], relations: [], memories: [], confidence: 0.8, emotion: 'resolute' });

function asked(w: World, a: Agent, q: ThinkRequest): PlayAsk {
  const c = q.convo != null ? w.convos[q.convo] : null, m = w.assembly, left = Math.max(0, 300 - (w.tick - q.at)) / 300; const options = q.options.map(o => ({ id: o.id, label: o.label }));
  if (c) { const o = w.agents[c.a === a.id ? c.b : c.a]; return { key: q.key, kind: q.type === 'close' ? 'close' : 'reply', who: o?.id ?? null, title: q.type === 'close' ? `${o?.name} answered you` : `${o?.name} is talking to you`, lines: c.lines.slice(-6).map(l => ({ mine: l.by === a.id, text: l.text })), options, left }; }
  return { key: q.key, kind: 'vote', who: null, title: `Everyone is deciding: ${m?.title ?? 'something'}`, lines: m ? [{ mine: m.caller === a.id, text: m.accused ? m.accused.crime : m.law?.text ?? m.idea?.text ?? m.title }] : [], options, left };
}
export function playView(sim: Sim, doing: (w: World, a: Agent) => string): PlayView {
  const w = sim.w, p = w.player, a = p && w.agents[p.id]; if (!p || !a) return { op: 'play', me: null }; const manual = sim.manual(a.id), q = manual ? [...sim.pending.values()].find(x => x.agent === a.id && sim.held(x)) : undefined; const n = a.needs, all = adults(w), mine = all.filter(b => b.supports === a.id && b.id !== a.id);
  const low: string[] = ([['water', 'very thirsty'], ['food', 'very hungry'], ['warmth', 'freezing'], ['rest', 'exhausted']] as const).filter(([k]) => n[k] < 20).map(([, s]) => s); if (a.health < 35) low.unshift('badly hurt'); if (a.ill) low.unshift('sick');
  const last = [...a.decisions].reverse().find(d => d.outcome && d.kind && !/^(reply|close|vote)/.test(d.kind)); const h = hourOf(w.tick), soon = (w.counters.lastAssembly ?? -1e9) + DAY * 0.8 - w.tick;
  const gather = w.assembly ? 'A gathering is going on now.' : isNight(w.tick) || h <= 7 || h >= 17 ? 'People only gather by day. Call them between 7:00 and 17:00.' : all.length < 5 ? 'There are too few grown people for a gathering.' : soon > 0 ? `They met not long ago. Call them again in about ${Math.max(1, Math.ceil(soon / (DAY / 24)))} hours.` : '';
  return { op: 'play', me: { id: a.id, name: a.name, auto: p.auto, wish: p.wish, grown: a.age >= GROWN, doing: doing(w, a), busy: a.convo != null, idle: manual && !a.plan && a.convo == null && !a.pondering, needs: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round(v)])) as Agent['needs'], health: Math.round(a.health), inv: Object.fromEntries(Object.entries(a.inv).map(([k, v]) => [k, Math.round(v!)])), load: Math.min(1, weightOf(a.inv) / capacity(a)), alarm: low, last: last ? { text: last.intention, how: last.outcome! } : null,
    promises: a.promises.filter(x => x.status === 'open').map(x => `You promised ${nameOf(w, x.to)} to ${x.text}`), follows: a.supports, followers: mine.map(b => b.id), needed: followersNeeded(all.length), leads: w.leader === a.id, gather,
    ask: q ? asked(w, a, q) : null, ties: Object.fromEntries(Object.values(w.agents).filter(b => b.id !== a.id).map(b => [b.id, feeling(a, b.id)])),
    choices: manual && !q && a.convo == null ? buildOptions(w, a, true).filter(o => o.id !== 'wait').map(o => ({ id: o.id, label: o.label, group: group(o), hint: o.hint, who: o.topic || /^(attack|kill|heal|conceive)$/.test(o.kind) ? o.target : undefined, talk: !!o.topic, risky: o.risk > 0.15 || undefined })) : [] } };
}

/** The very tree, stone or animal the player pointed at. */
function useThing(w: World, a: Agent, kind: 'node' | 'animal', id: Id): Option | string {
  const o = (label: string, k: string, steps: Option['steps'], risk = 0): Option => ({ id: `use_${kind}`, kind: k, label, target: kind === 'animal' ? id : undefined, steps, fx: {}, risk, moral: 0, hours: 1, tags: [], weight: 3 });
  if (kind === 'animal') { const b = w.animals[id]; if (!b) return 'It got away.'; const d = ANIMALS[b.kind]; if (b.owner != null) return `That ${d.name} belongs to someone.`; return o(`Hunt the ${d.name}`, 'hunt', [...(Math.hypot(b.x - a.x, b.y - a.y) > 26 ? [{ t: 'goto', x: b.x, y: b.y, r: 12 } as const] : []), { t: 'chase', animal: id, r: weapon(w, a).reach * 0.62 }, { t: 'work', act: 'hunt', animal: id, ticks: 9, reps: 24 }], d.danger); }
  const n = w.nodes[id]; if (!n || n.amount < 0.8) return 'There is nothing left there.'; if (n.kind === 'fishing' && !a.knows.fishing) return 'You do not know how to fish yet. Try the idea under Try something new.'; if (n.kind === 'ore' && !a.knows.pottery) return 'You do not know what that green stone is good for yet.'; const item = NODE_YIELD[n.kind].item; if (capacity(a) - weightOf(a.inv) < ITEMS[item].weight * 0.5) return 'Your hands are full. Eat, share or put something down first.';
  const steps = gatherSteps(w, a, n.kind, n.amount, n); if (!steps) return 'You cannot get there.'; if (n.kind === 'tree') steps[1].reps = 12; const nice: Partial<Record<typeof n.kind, string>> = { tree: 'Cut down the tree', berry: 'Pick the berries', root: 'Dig up the roots', wildgrain: 'Gather the wild grain', herb: 'Pick the herbs', reed: 'Cut the reeds', rock: 'Break some stone', flint: 'Look for flint', clay: 'Dig clay', ore: 'Break off the green stone', shell: 'Collect shells', fishing: 'Fish' }; return o(nice[n.kind]!, `gather:${n.kind}`, steps);
}

/** Returns something to tell the player, if anything needs telling. */
export function playDo(sim: Sim, m: PlayMsg): { text: string; bad?: boolean } | null {
  const w = sim.w, no = (text: string | null) => text ? { text, bad: true } : null; const a = w.player ? w.agents[w.player.id] : undefined;
  if (m.do === 'take') return no(sim.play(m.id)) ?? { text: `You are ${w.agents[m.id].name} now.` };
  if (m.do === 'join') { const b = joinAs(w, m.name, m.sex); if (typeof b === 'string') return no(b); return no(sim.play(b.id)) ?? { text: `${b.name} walks in from the east. That is you.` }; }
  if (!w.player || !a) return no('You are not playing anyone.');
  switch (m.do) {
    case 'stop': sim.leave(); return { text: `${a.name} thinks for themself again.` };
    case 'auto': sim.autopilot(m.v); return { text: m.v ? `${a.name} is on autopilot.` : `You are choosing for ${a.name} again.` };
    case 'wish': w.player.wish = clean(m.text, 200); return { text: w.player.wish ? 'Autopilot will keep that in mind.' : 'Autopilot has no special aim now.' };
    case 'move': return null; // steered by the world host, which keeps real time
    case 'use': { const o = useThing(w, a, m.kind, m.id); return no(typeof o === 'string' ? o : sim.command(o, base(o, null, true))); }
    case 'drop': { const i = m.item as ItemId; if (!Object.hasOwn(ITEMS, i) || !(count(a.inv, i) > 0)) return no('You are not carrying that.'); delete a.inv[i]; return { text: `You put down the ${ITEMS[i].name}.` }; }
    case 'halt': return no(sim.halt());
    case 'follow': if (m.id != null && (!w.agents[m.id] || w.agents[m.id].age < ADULT)) return no('That person cannot lead.'); a.supports = m.id; return null;
    case 'walk': { const x = Math.min(w.w - 1.5, Math.max(1.5, m.x)), y = Math.min(w.h - 1.5, Math.max(1.5, m.y)); if (!reachable(w, x, y)) return no('You cannot walk there.'); const o: Option = { id: 'walk', kind: 'walk', label: 'Walk there', steps: [{ t: 'goto', x, y, r: 0.6 }], fx: {}, risk: 0, moral: 0, hours: 1, tags: [], weight: 1 }; return no(sim.command(o, base(o, null, true))); }
    case 'act': { const o = buildOptions(w, a, true).find(q => q.id === m.id); if (!o) return no('That is no longer possible.'); const b = o.topic && o.target != null ? w.agents[o.target] : null; const words = clean(m.words, 220) || (b ? opening(w, a, b, o.topic!, o.args ?? {}) : ''); return no(sim.command(o, base(o, words || null, m.sincere !== false))); }
    case 'answer': { const q = sim.pending.get(m.key); if (!q || q.agent !== a.id || !sim.held(q)) return no('The moment has passed.'); const o = q.options.find(x => x.id === m.id); if (!o) return no('That is not one of the answers.'); const c = q.convo != null ? w.convos[q.convo] : null; let words = clean(m.words, 220);
      if (!words && c) { const b = w.agents[c.a === a.id ? c.b : c.a]; if (b) words = q.type === 'reply' ? answer(w, a, b, c, o.id as 'accept') : closing(w, a, b, c.stance, o.id); } if (!words && q.type === 'vote' && o.id !== 'abstain') words = voteLine(w, a, o.id === 'yes'); w.player.last = w.tick; return no(sim.apply(m.key, base(o, words || null, m.sincere !== false), { source: 'you' })); }
  }
}
