import { describe, expect, it } from 'vitest';
import { DAY } from '../engine/constants';
import { pack, unpack } from '../engine/save';
import { Sim } from '../engine/sim';
import { findStory } from '../scripts/demo';
import { fallbackThink } from '../server/minds/fallbackMind';
import { run } from './helpers';

describe('people', () => {
  it('remember a talk, feel differently because of it, make a plan, and act on it later', () => {
    const s = [7, 21, 5].map(x => findStory(x, 12)).find(Boolean)!; expect(s, 'no kept promise in three valleys').toBeTruthy();
    expect(s.words.length).toBeGreaterThanOrEqual(2); expect(new Set(s.words.map(w => w.who))).toEqual(new Set([s.asker, s.helper]));
    expect(s.helperMemory.text).toContain(`I promised ${s.asker}`); expect(s.askerMemory.text).toContain(`${s.helper} promised to help me`); expect(s.helperMemory.text).not.toBe(s.askerMemory.text);
    expect(s.after.trust).toBeGreaterThan(s.before.trust); expect(s.after.affection).toBeGreaterThan(s.before.affection);
    expect(s.plan.text).toContain(s.asker); expect(s.acted.t).toBeGreaterThan(s.t0); expect(s.acted.intention).toContain(s.asker); expect(s.keptMemory?.text).toContain('kept their promise');
  }, 60_000);
  it('live for weeks without getting stuck, starving beside food, or breaking the rules of the world', () => {
    let worst = 0; const still = new Map<number, { x: number; y: number; act: string; t: number }>(); const beside: string[] = [];
    const sim = run(21, 20 * DAY, 14, s => { if (s.w.tick % 25) return; for (const a of Object.values(s.w.agents)) { const p = still.get(a.id); if (!p || p.x !== a.x || p.y !== a.y || p.act !== a.act || a.act === 'sleep' || a.convo != null) still.set(a.id, { x: a.x, y: a.y, act: a.act, t: s.w.tick }); else worst = Math.max(worst, s.w.tick - p.t); } });
    for (const t of sim.w.tombs) if (/hunger/.test(t.cause)) beside.push(t.name); expect(beside).toEqual([]); expect(worst).toBeLessThan(DAY); expect(sim.faults).toEqual([]);
    for (const a of Object.values(sim.w.agents)) { for (const [k, n] of Object.entries(a.inv)) expect(n, `${a.name} has ${n} ${k}`).toBeGreaterThanOrEqual(0); expect(Number.isFinite(a.x + a.y + a.health)).toBe(true); }
    expect(Object.keys(sim.w.discovered).length).toBeGreaterThan(3); expect(Object.values(sim.w.buildings).some(b => b.done)).toBe(true); expect(sim.w.laws.length + Object.keys(sim.w.institutions).length + Object.keys(sim.w.clans).length + (sim.w.leader != null ? 1 : 0)).toBeGreaterThan(0);
  }, 60_000);
  it('go on exactly as before after saving and loading', () => {
    const a = run(5, 4 * DAY); const copy = unpack(JSON.parse(JSON.stringify(pack(a.w, 'x', 0, 4)))); expect(copy).toEqual(JSON.parse(JSON.stringify(a.w))); const b = new Sim(copy), t0 = copy.tick; b.onThink = r => queue.push(r); const queue: any[] = []; for (let i = 0; i < DAY; i++) { b.tick(); for (const r of queue.splice(0)) if (b.pending.has(r.key)) b.apply(r.key, fallbackThink(b.w, r), { source: 'fallback' }); } expect(b.w.tick).toBe(t0 + DAY); expect(b.faults).toEqual([]); expect(Object.keys(b.w.agents).length).toBeGreaterThan(9);
    expect(() => unpack({ hello: 1 })).toThrow(); expect(() => unpack({ ...pack(a.w, 'x', 0, 4), v: 999 })).toThrow();
  }, 60_000);
  it('drink water the Voice leaves beside them, until it is gone', () => {
    const sim = run(7, DAY / 2), w = sim.w, q: any[] = []; sim.onThink = r => q.push(r); const a = Object.values(w.agents).find(x => x.age >= 14 && x.act !== 'sleep' && x.convo == null && x.assembly == null)!; a.needs.water = 20;
    expect(sim.influence({ kind: 'water', agent: a.id })).toBe(`Water now lies beside ${a.name}.`); const p = w.pools![0]; expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeLessThan(7.5); expect(p.left).toBe(4);
    for (let i = 0; i < 300 && a.needs.water < 90; i++) { sim.tick(); for (const r of q.splice(0)) if (sim.pending.has(r.key)) sim.apply(r.key, fallbackThink(w, r), { source: 'fallback' }); }
    expect(a.needs.water).toBeGreaterThan(90); expect(w.pools![0].left).toBeLessThan(4); expect(unpack(JSON.parse(JSON.stringify(pack(w, 'x', 0, 1)))).pools).toEqual(w.pools);
    expect(sim.influence({ kind: 'water' })).toMatch(/took it to heart/); expect(w.pools!.at(-1)!.left).toBe(20); expect(sim.influence({ kind: 'water', agent: 999999 })).toBe('That person is gone.'); expect(sim.faults).toEqual([]);
  }, 60_000);
});
