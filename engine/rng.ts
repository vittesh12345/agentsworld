import type { World } from './types';
/** Seeded randomness lives in the world state so that saves replay identically. */
export function rand(w: World): number {
  w.rng = (w.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const chance = (w: World, p: number) => rand(w) < p;
export const range = (w: World, a: number, b: number) => a + rand(w) * (b - a);
export const int = (w: World, a: number, b: number) => Math.floor(range(w, a, b + 1));
export const pick = <T,>(w: World, xs: readonly T[]): T => xs[Math.floor(rand(w) * xs.length)];
export const gauss = (w: World) => { let s = 0; for (let i = 0; i < 4; i++) s += rand(w); return (s - 2) / 2; };
export const clamp = (v: number, a = 0, b = 100) => (v < a ? a : v > b ? b : v);
export function softmax<T>(w: World, xs: { item: T; score: number }[], temp: number): number {
  let max = -Infinity; for (const x of xs) if (x.score > max) max = x.score;
  let sum = 0; const e = xs.map(x => { const v = Math.exp((x.score - max) / temp); sum += v; return v; });
  let r = rand(w) * sum; for (let i = 0; i < e.length; i++) { r -= e[i]; if (r <= 0) return i; }
  return e.length - 1;
}
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
