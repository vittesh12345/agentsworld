import { ADULT, BUILDINGS, DAY, FOODS, HOUR, ITEMS, MAP_H, MAP_W, SAVE_VERSION, SEASON_DAYS, SECTOR, SECTORS_X } from './constants';
import { bondFamily, isAdult, makeAgent, makeHousehold, see, shift } from './people';
import { chance, dist, int, range } from './rng';
import { T, buildingAt, idx, inMap, makeTerrain, populateNature, reachable, runtime, terrainAt } from './terrain';
import type { Agent, Building, BuildingKind, Inventory, ItemId, NodeKind, ResourceNode, World } from './types';

export function createWorld(seed = Math.floor(Math.random() * 1e9), people = 14): World {
  const t = makeTerrain(seed);
  const w: World = {
    v: SAVE_VERSION, seed, tick: Math.round(HOUR * 6.5), rng: seed | 0, nextId: 1, w: MAP_W, h: MAP_H, cave: t.cave, center: { x: t.cave.x + 0.5, y: t.cave.y + 4 },
    nodes: {}, animals: {}, agents: {}, tombs: [], buildings: {}, households: {}, clans: {}, institutions: {}, laws: [], convos: {}, assembly: null, zones: [], whispers: [], events: [], stats: [], wear: {}, roads: {},
    leader: null, leaderSince: 0, leaderTitle: 'leader', polity: { focus: 'none', text: '', by: {}, t: 0 }, caveStock: { berries: 14, roots: 8, wood: 4 }, treasury: 0, era: 'Cave band', age: 0, settlement: 'the cave', discovered: {}, prices: {}, tradeCount: 0,
    weather: { kind: 'clear', until: DAY }, popCap: 60, counters: {},
  };
  populateNature(w);
  const spot = () => ({ x: w.cave.x + 0.5 + range(w, -2.4, 2.4), y: w.cave.y + range(w, 1.4, 4.4) });
  const make = (age: number, sex?: 'f' | 'm') => { let p = spot(); for (let i = 0; i < 20 && !reachable(w, p.x, p.y); i++) p = spot(); return makeAgent(w, { age, sex, ...p }); };
  const out: Agent[] = [];
  // two couples (one with children, one with an old parent), then people who only have the band
  const m1 = make(int(w, 26, 34), 'f'), f1 = make(int(w, 27, 37), 'm'); bondFamily(m1, f1, 'partner'); out.push(m1, f1);
  for (let i = 0; i < 2 && people > 8; i++) { const k = makeAgent(w, { age: int(w, 5, 11), mother: m1, father: f1, ...spot() }); bondFamily(m1, k, 'parent'); bondFamily(f1, k, 'parent'); out.push(k); }
  if (out.length === 4) bondFamily(out[2], out[3], 'sibling');
  const m2 = make(int(w, 19, 25), 'f'), f2 = make(int(w, 20, 28), 'm'); bondFamily(m2, f2, 'partner'); out.push(m2, f2);
  const elder = make(int(w, 52, 61)); bondFamily(elder, m2, 'parent'); out.push(elder);
  while (out.length < people) out.push(make(int(w, 15, 44), out.length % 2 ? 'f' : 'm'));
  for (const a of out) if (!reachable(w, a.x, a.y)) { a.x = w.cave.x + 0.5; a.y = w.cave.y + 1.5; }
  for (const a of out) for (const b of out) if (a !== b) shift(a, b.id, { familiarity: range(w, 15, 40), affection: range(w, -8, 18), trust: range(w, -5, 16), respect: range(w, -4, 12) + (b.age > 45 ? 8 : 0) });
  for (const a of out) for (let dx = -10; dx <= 10; dx += 5) for (let dy = 0; dy <= 14; dy += 5) if (reachable(w, w.cave.x + dx, w.cave.y + dy)) see(a, w.cave.x + dx, w.cave.y + dy);
  makeHousehold(w, out.slice(0, people > 8 ? 4 : 2)); makeHousehold(w, [m2, f2, elder]);
  for (const a of out) if (a.household == null) makeHousehold(w, [a]);
  return w;
}

export const hourOf = (t: number) => ((t % DAY) / DAY) * 24;
export const dayOf = (t: number) => Math.floor(t / DAY) + 1;
export const seasonOf = (t: number) => Math.floor(t / (DAY * SEASON_DAYS)) % 4;
export const yearOf = (t: number) => Math.floor(t / (DAY * SEASON_DAYS * 4)) + 1;
export const darkness = (t: number) => { const h = hourOf(t); return h < 4.5 || h > 21 ? 1 : h < 7 ? 1 - (h - 4.5) / 2.5 : h > 18.5 ? (h - 18.5) / 2.5 : 0; };
export const isNight = (t: number) => darkness(t) > 0.55;

/** How much faster than usual this world learns. */
export const haste = (w: World) => w.learning ?? 1;
export const count = (inv: Inventory, i: ItemId) => inv[i] ?? 0;
export const add = (inv: Inventory, i: ItemId, n: number) => { const v = (inv[i] ?? 0) + n; if (v > 1e-6) inv[i] = Math.round(v * 100) / 100; else delete inv[i]; };
export const has = (inv: Inventory, need: Inventory) => Object.entries(need).every(([k, n]) => (inv[k as ItemId] ?? 0) >= n!);
export const foodIn = (inv: Inventory) => FOODS.reduce((s, f) => s + (inv[f] ?? 0) * ITEMS[f].food!, 0);
export const weightOf = (inv: Inventory) => Object.entries(inv).reduce((s, [k, n]) => s + ITEMS[k as ItemId].weight * n!, 0);
export const capacity = (a: Agent) => (isAdult(a) ? 17 : 7) * a.appearance.build + (a.knows.basketry ? 9 : 0);
export const worth = (inv: Inventory) => Object.entries(inv).reduce((s, [k, n]) => s + ITEMS[k as ItemId].value * n!, 0);
export const bestFood = (inv: Inventory): ItemId | null => FOODS.find(f => (inv[f] ?? 0) >= 1) ?? null;
export function wealth(w: World, a: Agent) { let v = worth(a.inv); const h = a.household != null ? w.households[a.household] : null; if (h) { const n = Math.max(1, h.members.length); for (const k in w.buildings) { const b = w.buildings[k]; if (b.household === h.id && !b.public && b.done) v += (worth(b.stock) + worth(BUILDINGS[b.kind].cost) * 0.6 + 8) / n; } for (const k in w.animals) if (w.animals[k].owner === h.id) v += 14 / n; } return v; }

export function nearestNode(w: World, a: Agent, kind: NodeKind, min = 1): ResourceNode | null {
  const r = runtime(w); let best: ResourceNode | null = null, bd = 1e9; const sx = Math.floor(a.x / SECTOR), sy = Math.floor(a.y / SECTOR);
  for (const s in a.known) { const S = +s, dx = Math.max(0, Math.abs((S % SECTORS_X) - sx) - 1) * SECTOR, dy = Math.max(0, Math.abs(Math.floor(S / SECTORS_X) - sy) - 1) * SECTOR; if (Math.max(dx, dy) > bd) continue;
    const l = r.nodesBySector.get(S); if (!l) continue; for (const id of l) { const n = w.nodes[id]; if (!n || n.kind !== kind || n.amount < min) continue; const d = dist(a.x, a.y, n.x, n.y) + n.v * 0.9; if (d < bd) { bd = d; best = n; } } }
  return best;
}
const shoreCache = new Map<number, Int32Array>();
export function nearestWater(w: World, a: { x: number; y: number }): { x: number; y: number; d: number; pool?: number } | null {
  let best: { x: number; y: number; d: number; pool?: number } | null = null; for (const p of w.pools ?? []) if (p.left > 0 && p.until > w.tick) { const d = dist(a.x, a.y, p.x, p.y) * 0.8; if (!best || d < best.d) best = { x: p.x, y: p.y, d, pool: p.id }; }
  for (const k in w.buildings) { const b = w.buildings[k]; if (b.kind === 'well' && b.done) { const d = dist(a.x, a.y, b.x, b.y) * 0.8; if (!best || d < best.d) best = { x: b.x + 0.5, y: b.y + 1.4, d }; } }
  let shore = shoreCache.get(w.seed);
  if (!shore) { const r = runtime(w), o: number[] = []; for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) { const i = y * MAP_W + x, t = r.terrain.type[i]; if (!r.reach[i] || t <= T.SHALLOW) continue; if ([i - 1, i + 1, i - MAP_W, i + MAP_W].some(j => r.terrain.type[j] <= T.SHALLOW)) o.push(i); } shore = Int32Array.from(o); shoreCache.set(w.seed, shore); }
  for (const i of shore) { const x = (i % MAP_W) + 0.5, y = Math.floor(i / MAP_W) + 0.5, d = dist(a.x, a.y, x, y); if (!best || d < best.d) best = { x, y, d }; } return best;
}
export function nearestBuilding(w: World, p: { x: number; y: number }, f: (b: Building) => boolean): Building | null { let best: Building | null = null, bd = 1e9; for (const k in w.buildings) { const b = w.buildings[k]; if (!f(b)) continue; const d = dist(p.x, p.y, b.x + b.w / 2, b.y + b.h / 2); if (d < bd) { bd = d; best = b; } } return best; }
export const mid = (b: Building) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const door = (b: Building) => ({ x: b.x + b.w / 2, y: b.y + b.h + 0.35 });
export const fires = (w: World) => Object.values(w.buildings).filter(b => b.kind === 'campfire' && b.done && b.fuel > 0);

/** Finds a sensible free place: near what the builder cares about, on suitable ground, not on top of others. */
export function findSite(w: World, a: Agent, kind: BuildingKind): { x: number; y: number } | null {
  const d = BUILDINGS[kind], r = runtime(w); const own = a.household != null ? w.households[a.household]?.home : null; const home = own ? w.buildings[own] : null;
  const zone = w.zones.find(z => (kind === 'field' && z.kind === 'farm') || ((kind === 'hut' || kind === 'house' || kind === 'stonehouse') && z.kind === 'homes') || (kind === 'shrine' && z.kind === 'sacred'));
  const heeds = zone && (a.beliefs.find(b => b.topic === 'the_voice' && b.subject === null)?.stance ?? 0) > -0.25;
  const cx = heeds ? zone.x : (kind === 'field' || kind === 'pen') && home ? home.x : w.center.x, cy = heeds ? zone.y : (kind === 'field' || kind === 'pen') && home ? home.y : w.center.y;
  let best: { x: number; y: number } | null = null, bs = -1e9; const R = kind === 'field' || kind === 'pen' ? 17 : d.w * d.h > 6 ? 19 : 13;
  for (let i = 0; i < 260; i++) {
    const x = Math.round(cx + range(w, -R, R)), y = Math.round(cy + range(w, -R, R)); let ok = true, fert = 0;
    for (let yy = -1; yy <= d.h && ok; yy++) for (let xx = -1; xx <= d.w; xx++) { const X = x + xx, Y = y + yy; if (!inMap(X, Y) || !reachable(w, X, Y)) { ok = false; break; } const t = terrainAt(w, X, Y); const inside = xx >= 0 && yy >= 0 && xx < d.w && yy < d.h; if (r.built.has(idx(X, Y))) { ok = false; break; } if (inside && (t <= T.SAND || t === T.CAVE || (kind === 'field' && t === T.ROCK))) { ok = false; break; } if (t === T.FERTILE) fert++; }
    if (!ok || dist(x + d.w / 2, y + d.h / 2, w.cave.x, w.cave.y + 1) < 4.2) continue; if (w.zones.some(z => z.kind === 'keepout' && dist(x, y, z.x, z.y) < z.r)) continue;
    let s = -dist(x, y, cx, cy) * (kind === 'campfire' ? 1.6 : 0.55); if (kind === 'field') s += fert * 1.1 + (terrainAt(w, x + 1, y + 1) === T.FOREST ? -4 : 0);
    if (kind === 'hut' || kind === 'house' || kind === 'stonehouse') for (const k in w.buildings) { const b = w.buildings[k]; if (b.owner == null || b.owner === a.id) continue; const e = dist(x, y, b.x, b.y); if (e < 12) { const rr = a.rel[b.owner]; if (rr) s += ((rr.affection - rr.resentment) / 100) * (12 - e) * 0.5; } }
    s += range(w, 0, 1.5); if (s > bs) { bs = s; best = { x, y }; }
  }
  return best;
}
export function clearSite(w: World, b: Building) { for (const k in w.nodes) { const n = w.nodes[k]; if (n.x >= b.x - 0.4 && n.y >= b.y - 0.4 && n.x < b.x + b.w + 0.4 && n.y < b.y + b.h + 0.4) delete w.nodes[k]; } }
export function centerOf(w: World) { const bs = Object.values(w.buildings).filter(b => b.kind !== 'field' && b.kind !== 'pen'); if (bs.length < 2) return { x: w.cave.x + 0.5, y: w.cave.y + 5 }; const x = bs.reduce((s, b) => s + b.x + b.w / 2, 0) / bs.length, y = bs.reduce((s, b) => s + b.y + b.h / 2, 0) / bs.length; if (reachable(w, x, y)) return { x, y }; const n = bs.sort((p, q) => dist(p.x, p.y, x, y) - dist(q.x, q.y, x, y))[0]; return door(n); }
export const caveRoom = (w: World) => { const n = Object.values(w.agents).filter(a => a.home == null).length; return Math.max(14, 46 - Math.max(0, n - 10) * 2.5); };
export { ADULT, buildingAt, chance };
