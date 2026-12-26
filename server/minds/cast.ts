import { isAdult } from '../../engine/people';
import type { Agent, Id, World } from '../../engine/types';

/**
 * Who thinks with which model, local or Claude. With several to choose from, the sharpest people get the strongest one and the slowest get the weakest.
 * People are ranked against each other, so it shifts as they learn, grow up, age and die.
 */
export interface ModelInfo { name: string; params: number; size: number; version: number }
export function readModel(m: { name: string; size?: number; details?: { parameter_size?: string; family?: string } }): ModelInfo {
  const p = /([\d.]+)\s*([BMK])/i.exec(m.details?.parameter_size ?? '') ?? /[:\-_]([\d.]+)([bm])\b/i.exec(m.name); const params = p ? +p[1] * ({ b: 1, m: 1e-3, k: 1e-6 }[p[2].toLowerCase() as 'b']) : (m.size ?? 0) / 6.5e8;
  return { name: m.name, params: params || 0.1, size: m.size ?? 0, version: +(/^[^\d:]*(\d+(?:\.\d+)?)/.exec(m.name.split('/').pop()!)?.[1] ?? 0) };
}
/** Bigger counts most. Between models of about the same size, the newer version wins. */
export const strength = (m: ModelInfo) => Math.log2(m.params) + Math.min(m.version, 12) * 0.35;
/** Up to three models, weakest first. One alone may fill 60% of memory. Several are kept loaded side by side, so together they get about a third: the rest belongs to the person's other programs. */
export function ladder(models: ModelInfo[], memory: number): { rungs: string[]; tooBig: string[] } {
  const fit = models.filter(m => m.size < memory * 0.6), sorted = [...fit].sort((a, b) => strength(a) - strength(b)); const pick = () => sorted.length > 3 ? [sorted[0], sorted[sorted.length >> 1], sorted[sorted.length - 1]] : [...sorted]; let rungs = pick(); while (rungs.length > 1 && rungs.reduce((s, m) => s + m.size, 0) > memory * 0.35) { sorted.pop(); rungs = pick(); }
  return { rungs: rungs.map(m => m.name), tooBig: models.filter(m => !sorted.includes(m)).map(m => m.name) };
}
/** Born wits count most, then what they have learned. Age slowly takes some of it back. */
export const sharpness = (a: Agent) => a.traits.intelligence * 0.75 + Math.min(1, Object.keys(a.knows).length / 10) * 0.25 - Math.max(0, a.age - 60) * 0.01;
export function cast<T>(w: World, rungs: T[]): Map<Id, T> {
  const out = new Map<Id, T>(); if (!rungs.length) return out; const adults = Object.values(w.agents).filter(isAdult).sort((a, b) => sharpness(a) - sharpness(b) || a.id - b.id); adults.forEach((a, i) => out.set(a.id, rungs[Math.floor((i / adults.length) * rungs.length)])); return out;
}
