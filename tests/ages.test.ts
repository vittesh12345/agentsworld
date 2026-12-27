import { describe, expect, it } from 'vitest';
import { advance, ageReached, missing, spread } from '../engine/ages';
import { AGES, bName, BUILDINGS, DAY, TECH_AGE, TECH_IDS, TECHS } from '../engine/constants';
import { followersNeeded, weapon, workPace } from '../engine/gear';
import { buildOptions, HUNCH, SRC } from '../engine/options';
import { adults, living } from '../engine/people';
import { pack, unpack } from '../engine/save';
import { Sim } from '../engine/sim';
import { discover } from '../engine/society';
import { reachable } from '../engine/terrain';
import type { ItemId, World } from '../engine/types';
import { capacity, createWorld, nearestNode, weightOf } from '../engine/world';
import { fallbackThink } from '../server/minds/fallbackMind';
import { buildPrompt } from '../server/minds/prompt';
import { playDo, playView } from '../server/play';

function world(seed = 11, people = 14) { const sim = new Sim(createWorld(seed, people)), w = sim.w, q: Parameters<Sim['onThink']>[0][] = []; sim.onThink = r => q.push(r); const go = (n: number, stop = () => false) => { for (let i = 0; i < n && !stop(); i++) { sim.tick(); for (const r of q.splice(0)) if (sim.pending.has(r.key) && !sim.held(r)) sim.apply(r.key, fallbackThink(w, r), { source: 'fallback' }); } }; return { sim, w, go, q }; }
const inWall = (w: World) => [...living(w)].filter(a => !reachable(w, a.x, a.y));

describe('ages', () => {
  it('form one path, where nothing needs a craft from a later age', () => {
    for (const t of TECH_IDS) { expect(HUNCH[t]).toBeTruthy(); for (const r of TECHS[t].requires) expect(TECH_AGE[r], `${t} needs ${r}`).toBeLessThanOrEqual(TECH_AGE[t]); } AGES.forEach((a, i) => { for (const k of a.works) expect(TECH_AGE[BUILDINGS[k].needs!], k).toBeLessThanOrEqual(i); }); expect(bName('house', 0)).toBe(BUILDINGS.house.name); expect(bName('house', 4)).toBe('family house');
  });
  it('begin by themselves once their crafts are found, and never go back', () => {
    const { sim, w, go } = world(); expect(w.age).toBe(0); const a = adults(w)[0]; for (const t of TECH_IDS) if (TECH_AGE[t] <= 1) discover(w, a, t, 'found'); go(60); expect(w.age).toBe(1); expect(w.events.some(e => e.kind === 'era' && /Metal Age/.test(e.text))).toBe(true); expect(sim.influence({ kind: 'age', to: 1 })).toMatch(/only runs forward/); expect(w.age).toBe(1);
  });
  it('get closer every day, because someone always wonders about the next craft and finds what it needs', () => {
    const { w } = world(7); const keys = missing(w); expect(keys).toContain('toolsmithing'); expect(keys).toContain('pottery'); for (const a of adults(w)) { a.knows.fire = { t: 0, how: 'found' } as never; a.known = {}; } w.discovered.fire = { t: 0, by: 1 } as never; for (let i = 0; i < 3; i++) spread(w);
    const thinker = adults(w).find(a => (a.ideas.pottery ?? 0) > 5)!; expect(thinker).toBeTruthy(); expect(nearestNode(w, thinker, 'clay')).toBeTruthy(); const o = buildOptions(w, thinker).find(x => x.tags?.includes('tech:pottery'))!; expect(o.label).toContain('turning this over'); advance(w, 7); expect(missing(w)).toEqual([]);
    for (const t of TECH_IDS) for (const k in TECHS[t].uses) expect(SRC[k as ItemId] ?? (k === 'hide' || undefined), `${t} needs ${k}, which nobody can go and fetch`).toBeTruthy();
  });
  it('can be jumped to, one at a time, all the way to the far future', () => {
    const { sim, w, go } = world(); go(200); const before = living(w).map(a => a.id), feel = JSON.stringify(adults(w)[0].rel);
    for (let i = 1; i < AGES.length; i++) { expect(sim.influence({ kind: 'age', to: i })).toContain(AGES[i].name); expect(w.age).toBe(i); expect(ageReached(w)).toBe(i); expect(inWall(w)).toEqual([]); go(120); }
    expect(before.every(id => w.agents[id] || w.tombs.some(t => t.id === id))).toBe(true); expect(feel.length).toBeGreaterThan(2); for (const k of AGES.flatMap(a => a.works)) expect(Object.values(w.buildings).some(b => b.kind === k && b.done), k).toBe(true); expect(adults(w).every(a => a.home != null)).toBe(true); expect(sim.influence({ kind: 'age', to: 7 })).toMatch(/no later age/); go(DAY); expect(sim.faults).toEqual([]); expect(living(w).length).toBeGreaterThan(8);
  }, 60_000);
  it('can be skipped in one leap, survive saving, and change work, weapons and speech', () => {
    const { sim, w, q } = world(23); const slow = workPace(w), a = adults(w)[0]; a.inv.spear = 1; expect(weapon(w, a).name).toBe('spear'); const spoke = () => { q.length = 0; sim.onThink = r => q.push(r); for (let i = 0; i < 900 && !q.some(r => r.type === 'act'); i++) sim.tick(); return buildPrompt(w, q.find(r => r.type === 'act')!, false).system; }; const old = spoke(); expect(old).toContain('very beginning of history');
    advance(w, 4); expect(w.age).toBe(4); expect(workPace(w)).toBeGreaterThan(slow * 1.7); expect(weapon(w, a)).toMatchObject({ name: 'rifle', armed: true }); const now = buildPrompt(w, q.find(r => r.type === 'act')!, false).system; expect(now).toContain('1990s'); expect(now).not.toContain('No modern words'); const back = unpack(JSON.parse(JSON.stringify(pack(w, 'x', 0, 1)))); expect(back.age).toBe(4); const newer = new Sim(back); for (let i = 0; i < 50; i++) newer.tick(); expect(newer.faults).toEqual([]);
  });
});

describe('the hunt', () => {
  for (const [armed, least] of [[true, 0.85], [false, 0.6]] as const) it(`usually succeeds for a player ${armed ? 'with a spear' : 'with bare hands'}`, () => {
    let won = 0, n = 0; for (const seed of [3, 11, 23, 42, 57, 71, 88, 99]) for (const kind of ['rabbit', 'deer']) { const { sim, w, go } = world(seed); go(60); const me = adults(w).find(a => a.convo == null)!; playDo(sim, { do: 'take', id: me.id }); if (armed) me.inv.spear = 1; else { delete me.inv.spear; delete me.inv.metaltools; } me.health = 100; me.needs.rest = me.needs.food = me.needs.water = 90; me.plan = null; me.path = []; const b = Object.values(w.animals).filter(x => x.kind === kind && x.owner == null && x.young <= 0 && reachable(w, x.x, x.y)).sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0]; if (!b) continue; let s: [number, number] | null = null; for (let r = 5; r < 9 && !s; r++) for (let d = 0; d < 6.2 && !s; d += 0.5) if (reachable(w, b.x + Math.cos(d) * r, b.y + Math.sin(d) * r)) s = [b.x + Math.cos(d) * r, b.y + Math.sin(d) * r]; if (!s) continue; [me.x, me.y] = s; sim.halt(); if (playDo(sim, { do: 'use', kind: 'animal', id: b.id })) continue; n++; go(700, () => !w.animals[b.id] || !me.plan); if (!w.animals[b.id]) won++; }
    expect(n).toBeGreaterThan(8); expect(won / n, `${won} of ${n}`).toBeGreaterThanOrEqual(least);
  }, 60_000);
});

describe('a hunt from far off', () => {
  it('walks to where the animals are and still brings one down', () => {
    const { sim, w, go } = world(42); go(60); const me = adults(w).find(a => a.convo == null)!; playDo(sim, { do: 'take', id: me.id }); sim.halt(); me.inv.spear = 1; me.health = 100; const far = Object.values(w.animals).filter(b => b.kind === 'deer' && b.young <= 0 && reachable(w, b.x, b.y)).map(b => ({ b, d: Math.hypot(b.x - me.x, b.y - me.y) })).filter(x => x.d > 40).sort((p, q) => p.d - q.d)[0].b; expect(playDo(sim, { do: 'use', kind: 'animal', id: far.id })?.bad).toBeFalsy(); go(1800, () => { me.needs.rest = me.needs.food = me.needs.water = 90; return !w.animals[far.id] || !me.plan; }); expect(w.animals[far.id]).toBeUndefined();
  });
});

describe('a loaded pack', () => {
  it('never keeps a hungry person from eating: stones go down first', () => {
    const { sim, w, go } = world(23); go(60); const a = adults(w).find(x => x.convo == null)!; playDo(sim, { do: 'take', id: a.id }); sim.halt(); w.caveStock.berries = 40; a.inv = {}; a.inv.stone = capacity(a) / weightOf({ stone: 1 }); a.needs.food = 20; const stones = a.inv.stone; expect(playDo(sim, { do: 'act', id: 'eat_common_food' })?.bad).toBeFalsy(); go(500, () => a.needs.food > 40); expect(a.needs.food).toBeGreaterThan(40); expect(a.inv.stone ?? 0).toBeLessThan(stones);
  });
});

describe('leading', () => {
  it('takes a fifth of the grown people, and calling everyone together can win them', () => {
    expect(followersNeeded(14)).toBe(3); expect(followersNeeded(5)).toBe(2); let led = 0; const seeds = [3, 11, 23, 42, 57, 71];
    for (const seed of seeds) { const { sim, w, go } = world(seed); go(60); const me = adults(w)[0]; for (const b of adults(w)) if (b.id !== me.id) { const r = (b.rel[me.id] ??= { ...Object.values(b.rel)[0] }); r.respect = 25; r.affection = 20; r.trust = 15; r.resentment = 0; } playDo(sim, { do: 'take', id: me.id }); let asked = false; for (let i = 0; i < 40 && !asked; i++) { go(30); if (me.convo != null) continue; if (me.plan) sim.halt(); me.needs.water = me.needs.food = me.needs.rest = 90; const v = playView(sim, () => '').me; const o = v?.choices.find(c => c.id === 'ask_to_lead'); if (o) asked = !playDo(sim, { do: 'act', id: o.id })?.bad; } expect(asked, `seed ${seed}`).toBe(true); for (let i = 0; i < 12 && w.leader !== me.id; i++) { go(150); const k = playView(sim, () => '').me?.ask; if (k) playDo(sim, { do: 'answer', key: k.key, id: k.kind === 'vote' ? 'yes' : k.options[0].id }); } if (w.leader === me.id) led++; }
    expect(led).toBeGreaterThanOrEqual(4);
  }, 60_000);
});
