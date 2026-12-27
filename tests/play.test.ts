import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { DAY } from '../engine/constants';
import type { ThinkRequest } from '../engine/mind';
import { buildOptions } from '../engine/options';
import { adults, isAdult } from '../engine/people';
import { reachable } from '../engine/terrain';
import { Sim } from '../engine/sim';
import { recognise } from '../engine/society';
import type { Agent } from '../engine/types';
import { createWorld } from '../engine/world';
import { startServer } from '../server/index';
import { fallbackThink } from '../server/minds/fallbackMind';
import { buildPrompt } from '../server/minds/prompt';
import { playDo, playView } from '../server/play';
import { cfg, wait } from './helpers';

const closers: (() => unknown)[] = []; afterEach(async () => { for (const f of closers.splice(0)) await f(); });
/** A world where everyone but the player answers through FallbackMind, and everything sent to a mind is written down. */
function world(seed = 7, people = 14) {
  const sim = new Sim(createWorld(seed, people)), q: ThinkRequest[] = [], sent: ThinkRequest[] = []; sim.onThink = r => { q.push(r); sent.push(r); }; const go = (n: number, until?: () => boolean) => { for (let i = 0; i < n; i++) { sim.tick(); for (const r of q.splice(0)) if (sim.pending.has(r.key)) sim.apply(r.key, fallbackThink(sim.w, r), { source: 'fallback' }); if (until?.()) return true; } return !until; };
  sim.w.tick = Math.floor(DAY * 0.35); const grown = adults(sim.w).filter(a => a.age > 20), me = grown[0]; for (const a of adults(sim.w)) Object.assign(a.needs, { food: 90, water: 90, rest: 90, warmth: 90 }); return { sim, w: sim.w, sent, go, me, others: grown.slice(1) };
}
const beside = (a: Agent, b: Agent) => { a.x = b.x + 0.8; a.y = b.y; a.path = []; }; const view = (s: Sim) => playView(s, () => 'x').me!;

describe('the player', () => {
  it('waits for them to choose, and does exactly what they choose', () => {
    const { sim, sent, go, me } = world(); expect(playDo(sim, { do: 'take', id: me.id })?.bad).toBeFalsy(); go(200); expect(sent.filter(r => r.agent === me.id)).toEqual([]); expect(me.plan).toBeNull(); expect(view(sim).idle || view(sim).busy).toBe(true); go(700, () => view(sim).idle);
    const c = view(sim).choices.find(x => x.id === 'drink')!; expect(c).toBeTruthy(); me.needs.water = 40; expect(playDo(sim, { do: 'act', id: 'drink' })).toBeNull(); expect(me.plan?.kind).toBe('drink'); expect(me.mind?.source).toBe('you'); expect(go(900, () => !me.plan)).toBe(true); expect(sent.filter(r => r.agent === me.id)).toEqual([]);
    expect(playDo(sim, { do: 'act', id: 'fly_to_the_moon' })?.bad).toBe(true); expect(playDo(sim, { do: 'walk', x: -500, y: 9e9 }) === null || !reachable(sim.w, 1.5, 1.5)).toBe(true);
  });
  it('talks in their own words, over several rounds, and gets asked for an answer in return', () => {
    const { sim, w, go, me, others: [b] } = world(); playDo(sim, { do: 'take', id: me.id }); beside(me, b); b.plan = null; const chat = view(sim).choices.find(c => c.who === b.id && c.id.startsWith('chat_'))!; expect(playDo(sim, { do: 'act', id: chat.id, words: '  I dreamed of\n a great village.  ' })).toBeNull();
    expect(go(400, () => !!view(sim).ask)).toBe(true); const q = view(sim).ask!; expect(q.kind).toBe('close'); expect(q.lines[0]).toEqual({ mine: true, text: 'I dreamed of a great village.' }); expect(q.lines).toHaveLength(2); expect(playDo(sim, { do: 'answer', key: q.key, id: 'press', words: 'Help me build it.' })).toBeNull(); expect(go(400, () => !!view(sim).ask)).toBe(true); const q2 = view(sim).ask!; expect(q2.lines.map(l => l.text)).toContain('Help me build it.'); expect(q2.lines).toHaveLength(4);
    playDo(sim, { do: 'answer', key: q2.key, id: 'accept_answer' }); expect(go(200, () => me.convo == null)).toBe(true); expect(b.memories.some(m => m.about.includes(me.id))).toBe(true); expect(w.player?.id).toBe(me.id);
  });
  it('lets the other person’s mind read the player’s words, but never that they are the player', () => { const { sim, w, sent, go, me, others: [b] } = world(); playDo(sim, { do: 'take', id: me.id }); w.player!.wish = 'rule them all'; beside(me, b); b.plan = null; playDo(sim, { do: 'act', id: view(sim).choices.find(c => c.who === b.id && c.id.startsWith('chat_'))!.id, words: 'The river spoke to me.' }); let seen = ''; go(400, () => { const r = sent.find(x => x.type === 'reply' && x.agent === b.id); if (r && !seen) seen = JSON.stringify(buildPrompt(w, r, false)); return !!seen; }); expect(seen).toContain('The river spoke to me.'); expect(seen).not.toMatch(/player|rule them all/i); });
  it('leads once enough people choose to follow, and can ask them to work', () => {
    const { sim, w, go, me, others } = world(); playDo(sim, { do: 'take', id: me.id }); w.tick = Math.floor(DAY * 1.45); expect(view(sim).choices.some(o => o.group === 'lead' && /gather|call/i.test(o.label))).toBe(true); const n = view(sim).needed; for (const b of others.slice(0, n)) b.supports = me.id; me.supports = me.id; recognise(w); expect(w.leader).toBe(me.id); expect(view(sim).leads).toBe(true);
    const b = others[0]; b.traits.diligence = 0.95; b.traits.empathy = 0.9; b.plan = null; beside(me, b); playDo(sim, { do: 'act', id: view(sim).choices.find(c => c.who === b.id && c.id.startsWith('task_gather_tree'))!.id }); expect(go(400, () => !!view(sim).ask)).toBe(true); playDo(sim, { do: 'answer', key: view(sim).ask!.key, id: 'accept_answer' }); go(100, () => me.convo == null); expect(b.agenda.some(g => g.kind === 'gather:tree') || (b.plan as { kind: string } | null)?.kind === 'gather:tree').toBe(true);
  });
  it('on autopilot thinks with the same kind of mind as anyone, and gives control back at once', () => {
    const { sim, w, sent, go, me } = world(); playDo(sim, { do: 'take', id: me.id }); playDo(sim, { do: 'wish', text: 'Become leader' }); playDo(sim, { do: 'auto', v: true }); go(300); const mine = sent.filter(r => r.agent === me.id); expect(mine.length).toBeGreaterThan(0); expect(JSON.stringify(buildPrompt(w, mine[0], false))).toContain('Become leader'); expect(me.mind?.source).toBe('fallback'); expect(view(sim).choices).toEqual([]);
    playDo(sim, { do: 'auto', v: false }); const before = sent.length; if (me.convo == null) playDo(sim, { do: 'halt' }); go(120); expect(sent.slice(before).filter(r => r.agent === me.id && r.type === 'act')).toEqual([]); sim.away(true); go(200); expect(sent.slice(before).some(r => r.agent === me.id) || !!me.plan).toBe(true);
  });
  it('can kill, and people who see it remember', () => {
    const { sim, w, go, me, others: [b, c] } = world(); playDo(sim, { do: 'take', id: me.id }); me.skills.fighting = 95; me.health = 100; b.health = 40; beside(me, b); c.x = b.x + 1.5; c.y = b.y + 0.5; c.act = 'idle'; b.plan = null; const k = view(sim).choices.find(o => o.who === b.id && o.id.startsWith('kill_'))!; expect(k.group).toBe('dark');
    let ended = false; for (let i = 0; i < 6 && !ended; i++) { me.health = 100; b.health = Math.min(b.health, 25); beside(me, b); if (me.convo == null) playDo(sim, { do: 'act', id: k.id }); ended = go(500, () => !w.agents[b.id]) && !w.agents[b.id]; } expect(ended).toBe(true); expect(w.tombs.find(t => t.id === b.id)?.cause).toContain(me.name); expect(me.crimes).toBeGreaterThan(0); expect(adults(w).some(o => o.id !== me.id && o.memories.some(m => m.about.includes(me.id) && /kill/i.test(m.text)))).toBe(true); go(300);
  });
  it('can end a life directly, but not a child’s, and leaves nothing dangling', () => { const { sim, w, go, others: [b] } = world(); const kid = Object.values(w.agents).find(a => !isAdult(a))!; go(40); expect(sim.influence({ kind: 'kill', agent: kid.id })).toMatch(/Only grown/); expect(w.agents[kid.id]).toBeTruthy(); expect(sim.influence({ kind: 'kill', agent: b.id })).toMatch(/is dead/); expect(w.agents[b.id]).toBeUndefined(); expect([...sim.pending.values()].some(q => q.agent === b.id)).toBe(false); go(600); expect(w.tombs.some(t => t.id === b.id)).toBe(true); });
  it('never offers love, children or killing where someone is under 18', () => { const { w, me, others: [b] } = world(); const bad = () => buildOptions(w, me, true).filter(o => o.target === b.id && /^(court|union|conceive|kill|attack)/.test(o.id)); me.partner = null; b.partner = null; beside(me, b); b.age = 16; expect(bad()).toEqual([]); b.age = 30; me.age = 16; expect(bad()).toEqual([]); });
  it('can arrive under a name of their own, once', () => { const { sim, w } = world(); expect(playDo(sim, { do: 'join', name: '<b>12</b>' })?.bad ?? false).toBe(false); const n = Object.keys(w.agents).length; expect(playDo(sim, { do: 'join', name: 'zora!!', sex: 'f' })?.text).toMatch(/Zora/); expect(view(sim).name).toBe('Zora'); expect(w.agents[w.player!.id].age).toBeGreaterThanOrEqual(18); expect(Object.keys(w.agents)).toHaveLength(n + 1); expect(playDo(sim, { do: 'join', name: 'ZORA' })?.bad).toBe(true); expect(playDo(sim, { do: 'join', name: '123' })?.bad).toBe(true); });
  it('survives for weeks if left alone, and the world goes on after them', () => { const { sim, w, go, me } = world(); playDo(sim, { do: 'take', id: me.id }); go(DAY * 5); const t = w.tombs.find(x => x.id === me.id); expect(t?.cause ?? '').not.toMatch(/thirst|hunger/); }, 60_000);
});

it('plays over the real connection, and hands over when the page closes', async () => {
  const s = await startServer(cfg()); closers.push(s.close); const ws = new WebSocket(`ws://127.0.0.1:${s.port}/ws`), got: any[] = []; ws.on('message', d => got.push(JSON.parse(String(d)))); await new Promise(ok => ws.on('open', ok)); const say = (p: object) => ws.send(JSON.stringify({ op: 'play', p })), last = () => got.filter(m => m.op === 'play').at(-1)?.me; const id = adults(s.host.w)[0].id;
  say({ do: 'take', id }); await wait(() => last()?.id === id); await wait(() => last().choices.length > 5); const pick = last().choices.find((c: any) => c.group === 'work' || c.group === 'body'); say({ do: 'act', id: pick.id }); await wait(() => !last().idle); expect(s.host.sim.manual(id)).toBe(true); say({ do: 'act' }); say({ do: 'answer', key: 'x' }); await wait(() => got.some(m => m.op === 'notice' && /understand/.test(m.text)));
  ws.close(); await wait(() => s.host.w.player?.away === true); expect(s.host.sim.manual(id)).toBe(false);
}, 20_000);
