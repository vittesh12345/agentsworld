import { MAP_H, MAP_W } from './constants';
import { T, idx, runtime, walk } from './terrain';
import type { World } from './types';

const N = MAP_W * MAP_H;
const g = new Float32Array(N), from = new Int32Array(N), stamp = new Int32Array(N), closed = new Int32Array(N);
let run = 0;
const COST = [99, 3.4, 1.15, 1, 1.05, 1.3, 1.5, 99, 1];

export function tileCost(w: World, i: number, r = runtime(w)) {
  let c = COST[r.terrain.type[i]]; if (w.roads[i]) c = 0.62; else if ((w.wear[i] ?? 0) > 6) c *= 0.85;
  const b = r.built.get(i); if (b) { const k = w.buildings[b]?.kind; c += k === 'field' || k === 'campfire' ? 0.6 : k === 'pen' ? 3 : 4; }
  return c;
}
/** A* over tiles. Returns tile indices, or null when there is no way through. */
export function findPath(w: World, sx: number, sy: number, tx: number, ty: number): number[] | null {
  const r = runtime(w), start = idx(sx, sy), goal = idx(tx, ty);
  if (start === goal) return [];
  if (goal < 0 || goal >= N || !walk(r.terrain.type[goal]) || r.reach[start] !== r.reach[goal]) return null;
  run++; const heap: number[] = [], hf: number[] = [];
  const push = (i: number, f: number) => { let k = heap.length; heap.push(i); hf.push(f); while (k) { const p = (k - 1) >> 1; if (hf[p] <= f) break; heap[k] = heap[p]; hf[k] = hf[p]; k = p; } heap[k] = i; hf[k] = f; };
  const pop = () => { const top = heap[0], li = heap.pop()!, lf = hf.pop()!; const n = heap.length; if (n) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; heap[k] = heap[c]; hf[k] = hf[c]; k = c; } heap[k] = li; hf[k] = lf; } return top; };
  const gx = goal % MAP_W, gy = (goal / MAP_W) | 0; const h = (i: number) => { const dx = Math.abs(i % MAP_W - gx), dy = Math.abs(((i / MAP_W) | 0) - gy); return (Math.max(dx, dy) + 0.41 * Math.min(dx, dy)) * 0.75; };
  g[start] = 0; stamp[start] = run; from[start] = -1; push(start, h(start)); let seen = 0;
  while (heap.length && seen++ < 9000) {
    const i = pop(); if (closed[i] === run) continue; closed[i] = run;
    if (i === goal) { const out: number[] = []; let k = i; while (k !== start) { out.push(k); k = from[k]; } return out.reverse(); }
    const x = i % MAP_W, y = (i / MAP_W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= MAP_W || Y >= MAP_H) continue;
      const j = Y * MAP_W + X; if (closed[j] === run || !walk(r.terrain.type[j])) continue;
      if (dx && dy && (!walk(r.terrain.type[y * MAP_W + X]) || !walk(r.terrain.type[Y * MAP_W + x]))) continue;
      const c = g[i] + tileCost(w, j, r) * (dx && dy ? 1.414 : 1);
      if (stamp[j] !== run || c < g[j]) { g[j] = c; stamp[j] = run; from[j] = i; push(j, c + h(j)); }
    }
  }
  return null;
}
export { T };
