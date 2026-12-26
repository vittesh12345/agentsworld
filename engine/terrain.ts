import { ANIMALS, MAP_H, MAP_W, SECTOR, SECTORS_X } from './constants';
import { chance, dist, int, range } from './rng';
import type { AnimalKind, NodeKind, World } from './types';

export const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, FERTILE: 4, FOREST: 5, ROCK: 6, MOUNTAIN: 7, CAVE: 8 } as const;
export interface Terrain { type: Uint8Array; elev: Float32Array; moist: Float32Array }

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number, s: number, o = 4) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { v += a * noise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2; } return v / (1 - a * 2 + 1e-9) * (1 - Math.pow(0.5, o)) ; };

/** Terrain is a pure function of the seed, so saves never store it. */
export function makeTerrain(seed: number): Terrain & { cave: { x: number; y: number }; river: number[] } {
  const W = MAP_W, H = MAP_H, type = new Uint8Array(W * H), elev = new Float32Array(W * H), moist = new Float32Array(W * H);
  const lake = { x: W * (0.68 + hash(1, 2, seed) * 0.14), y: H * (0.2 + hash(3, 4, seed) * 0.12), r: 9 + hash(5, 6, seed) * 4 };
  const river: number[] = [];
  // the river leaves the western mountains and wanders to the south-east edge
  const ry = (x: number) => H * 0.47 + Math.sin(x * 0.055 + seed % 7) * 8 + (fbm(x * 0.05, 3.3, seed + 5) - 0.5) * 30 + (x / W) * H * 0.2;
  for (let x = 0; x < W; x++) river.push(ry(x));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, n = fbm(x * 0.045, y * 0.045, seed);
    const west = Math.max(0, 1 - x / (W * 0.3)), north = Math.max(0, 1 - y / (H * 0.3));
    elev[i] = n * 0.75 + west * 0.5 * (y < river[x] ? 1 : 0.55) + north * 0.34 * (x < W * 0.55 ? 1 : 0.3);
    const dr = Math.abs(y - river[x]), dl = Math.hypot(x - lake.x, (y - lake.y) * 1.25) + (fbm(x * 0.12, y * 0.12, seed + 40) - 0.5) * 6;
    moist[i] = fbm(x * 0.05 + 50, y * 0.05, seed + 9) * 0.8 + Math.max(0, 1 - dr / 14) * 0.35 + Math.max(0, 1 - dl / (lake.r + 9)) * 0.25;
    const w2 = 1.35 + noise(x * 0.09, 7, seed + 3) * 1.1;
    let t: number = T.GRASS;
    if (dl < lake.r - 1.6) t = T.DEEP; else if (dl < lake.r) t = T.SHALLOW; else if (dl < lake.r + 1.2) t = T.SAND;
    else if (elev[i] > 0.86) t = T.MOUNTAIN; else if (dr < w2) t = T.SHALLOW; else if (dr < w2 + 0.8) t = T.SAND;
    else if (elev[i] > 0.76) t = T.ROCK; else if (moist[i] > 0.62 && dr < 13 && n < 0.56) t = T.FERTILE;
    else if (fbm(x * 0.075 + 9, y * 0.075, seed + 77) > 0.53) t = T.FOREST;
    type[i] = t;
  }
  for (let x = 0; x < W; x++) { const y = Math.round(river[x]); if (type[y * W + x] === T.MOUNTAIN) for (let k = -1; k <= 1; k++) type[(y + k) * W + x] = T.SHALLOW; }
  // the cave: a mountain edge that opens to the south, near the river
  let best = { x: 20, y: 30 }, bs = -1e9;
  for (let y = 6; y < H - 12; y++) for (let x = 12; x < W * 0.5; x++) {
    if (type[y * W + x] !== T.MOUNTAIN || type[(y - 2) * W + x] !== T.MOUNTAIN) continue;
    let open = 0; for (let k = 1; k <= 4; k++) for (let j = -2; j <= 2; j++) { const q = type[(y + k) * W + x + j]; if (q >= T.SAND && q <= T.ROCK) open++; }
    if (open < 19) continue;
    const d = Math.abs(river[x] - y); const s = open - Math.abs(d - 10) * 0.9 + x * 0.08; if (d > 5 && s > bs) { bs = s; best = { x, y }; }
  }
  if (bs === -1e9) { // no natural cliff: raise one
    best = { x: 26, y: Math.max(8, Math.round(river[26] - 10)) };
    for (let j = -4; j <= 4; j++) for (let k = -3; k <= 0; k++) type[(best.y + k) * W + best.x + j] = T.MOUNTAIN;
  }
  for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) type[(best.y + k) * W + best.x + j] = T.CAVE;
  for (let j = -2; j <= 2; j++) for (let k = 2; k <= 3; k++) { const i = (best.y + k) * W + best.x + j; if (type[i] === T.MOUNTAIN) type[i] = T.ROCK; }
  return { type, elev, moist, cave: best, river };
}

export interface Runtime {
  terrain: ReturnType<typeof makeTerrain>; reach: Uint8Array;
  nodesBySector: Map<number, number[]>; nodeCount: number; built: Map<number, number>; builtVersion: number;
}
const cache = new WeakMap<World, Runtime>();
const terrainCache = new Map<number, ReturnType<typeof makeTerrain>>();
export const idx = (x: number, y: number) => Math.floor(y) * MAP_W + Math.floor(x);
export const sectorOf = (x: number, y: number) => Math.floor(y / SECTOR) * SECTORS_X + Math.floor(x / SECTOR);
export const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

export function runtime(w: World): Runtime {
  let r = cache.get(w); if (r) return r;
  let terrain = terrainCache.get(w.seed);
  if (!terrain) { terrain = makeTerrain(w.seed); terrainCache.set(w.seed, terrain); if (terrainCache.size > 6) terrainCache.delete(terrainCache.keys().next().value!); }
  const reach = new Uint8Array(MAP_W * MAP_H), q = [idx(terrain.cave.x, terrain.cave.y + 1)]; reach[q[0]] = 1;
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % MAP_W, y = (i / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (!inMap(X, Y)) continue; const j = Y * MAP_W + X; if (!reach[j] && walk(terrain.type[j])) { reach[j] = 1; q.push(j); } } }
  r = { terrain, reach, nodesBySector: new Map(), nodeCount: 0, built: new Map(), builtVersion: 0 };
  cache.set(w, r); reindex(w); reindexBuildings(w); return r;
}
export const walk = (t: number) => t !== T.DEEP && t !== T.MOUNTAIN;
export function reindex(w: World) {
  const r = cache.get(w); if (!r) return; r.nodesBySector.clear(); r.nodeCount = 0;
  for (const k in w.nodes) { const n = w.nodes[k], s = sectorOf(n.x, n.y); let a = r.nodesBySector.get(s); if (!a) r.nodesBySector.set(s, a = []); a.push(n.id); r.nodeCount++; }
}
export function reindexBuildings(w: World) {
  const r = cache.get(w); if (!r) return; r.built.clear(); r.builtVersion++;
  for (const k in w.buildings) { const b = w.buildings[k]; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) r.built.set((b.y + y) * MAP_W + b.x + x, b.id); }
}
export const terrainAt = (w: World, x: number, y: number) => inMap(x, y) ? runtime(w).terrain.type[idx(x, y)] : T.MOUNTAIN;
export const reachable = (w: World, x: number, y: number) => inMap(x, y) && runtime(w).reach[idx(x, y)] === 1;
export const buildingAt = (w: World, x: number, y: number) => { const id = runtime(w).built.get(idx(x, y)); return id ? w.buildings[id] : undefined; };

export function populateNature(w: World) {
  const r = runtime(w), { type, moist, river } = r.terrain;
  const add = (kind: NodeKind, x: number, y: number, max: number) => { const id = w.nextId++; w.nodes[id] = { id, kind, x: x + range(w, 0.25, 0.75), y: y + range(w, 0.3, 0.8), amount: max, max, v: int(w, 0, 3), regrowAt: 0 }; };
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    const i = y * MAP_W + x, t = type[i]; if (!r.reach[i]) continue;
    const nearCave = dist(x, y, w.cave.x, w.cave.y + 2) < 3.4;
    const water = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([a, b]) => type[(y + b) * MAP_W + x + a] <= T.SHALLOW);
    if (nearCave) continue;
    if (t === T.FOREST) { if (chance(w, 0.42)) add('tree', x, y, int(w, 5, 9)); else if (chance(w, 0.07)) add('berry', x, y, int(w, 8, 14)); else if (chance(w, 0.045)) add('herb', x, y, 4); else if (chance(w, 0.05)) add('root', x, y, 7); }
    else if (t === T.GRASS) { if (chance(w, 0.035)) add('tree', x, y, int(w, 4, 8)); else if (chance(w, 0.024)) add('berry', x, y, int(w, 8, 14)); else if (chance(w, 0.02)) add('root', x, y, 7); else if (chance(w, 0.03 * moist[i] * 2)) add('wildgrain', x, y, 9); else if (chance(w, 0.004)) add('rock', x, y, 14); }
    else if (t === T.FERTILE) { if (chance(w, 0.06)) add('wildgrain', x, y, 9); else if (chance(w, 0.03)) add('berry', x, y, 10); else if (chance(w, 0.02)) add('tree', x, y, 6); }
    else if (t === T.ROCK) { if (chance(w, 0.16)) add('rock', x, y, int(w, 12, 24)); else if (chance(w, 0.055)) add('flint', x, y, 8); else if (chance(w, 0.03)) add('ore', x, y, 12); }
    else if (t === T.SAND) { if (chance(w, 0.13)) add('reed', x, y, 8); else if (chance(w, 0.05)) add('clay', x, y, 12); else if (chance(w, 0.06)) add('shell', x, y, 8); else if (water && chance(w, 0.09)) add('fishing', x, y, 7); else if (chance(w, 0.02)) add('flint', x, y, 5); }
  }
  // the first camp must be survivable: make sure basics exist within reach of the cave
  const near = (kind: NodeKind, want: number, rad: number, max: number) => {
    let have = 0; for (const k in w.nodes) { const n = w.nodes[k]; if (n.kind === kind && dist(n.x, n.y, w.cave.x, w.cave.y) < rad) have++; }
    for (let tries = 0; have < want && tries < 600; tries++) { const x = Math.round(w.cave.x + range(w, -rad, rad)), y = Math.round(w.cave.y + range(w, -2, rad)); const t = terrainAt(w, x, y);
      if (!reachable(w, x, y) || t === T.CAVE || t === T.SHALLOW || dist(x, y, w.cave.x, w.cave.y + 2) < 4) continue; if (kind === 'fishing') continue; add(kind, x, y, max); have++; }
  };
  near('berry', 11, 17, 12); near('root', 6, 17, 7); near('tree', 14, 14, 7); near('rock', 4, 14, 16); near('flint', 3, 16, 8); near('reed', 5, 18, 8); near('wildgrain', 5, 19, 9); near('herb', 3, 18, 4); near('clay', 2, 20, 10);
  let fish = 0; for (const k in w.nodes) if (w.nodes[k].kind === 'fishing' && dist(w.nodes[k].x, w.nodes[k].y, w.cave.x, w.cave.y) < 26) fish++;
  for (let x = Math.max(2, w.cave.x - 20); x < w.cave.x + 24 && fish < 4; x += 7) { const y = Math.round(river[x]) - 3; for (let k = 0; k < 4; k++) if (terrainAt(w, x, y + k) === T.SAND && reachable(w, x, y + k)) { add('fishing', x, y + k, 7); fish++; break; } }
  reindex(w);
  const herd = (kind: AnimalKind, count: number, min: number) => { for (let c = 0; c < count; c++) for (let t = 0; t < 80; t++) { const x = int(w, 6, MAP_W - 6), y = int(w, 6, MAP_H - 6), q = terrainAt(w, x, y); if (!reachable(w, x, y) || q < T.GRASS || q > T.ROCK || dist(x, y, w.cave.x, w.cave.y) < min) continue; for (let k = 0; k < ANIMALS[kind].herd; k++) spawnAnimal(w, kind, x + range(w, -2, 2), y + range(w, -2, 2)); break; } };
  herd('rabbit', 5, 6); herd('deer', 3, 12); herd('boar', 2, 14); herd('goat', 2, 12); herd('aurochs', 2, 18); herd('wolf', 1, 34); herd('bear', 1, 36);
}
export function spawnAnimal(w: World, kind: AnimalKind, x: number, y: number) {
  if (!reachable(w, x, y)) { x = Math.floor(x) + 0.5; y = Math.floor(y) + 0.5; if (!reachable(w, x, y)) return; }
  const id = w.nextId++; w.animals[id] = { id, kind, x, y, hx: x, hy: y, tx: x, ty: y, hp: ANIMALS[kind].hp, facing: 1, mood: 'graze', until: 0, female: chance(w, 0.55), young: 0, owner: null, pen: null, trust: 0, hunted: 0, lastMilk: 0, prey: null };
  return w.animals[id];
}
