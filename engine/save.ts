import { SAVE_VERSION } from './constants';
import type { World } from './types';
export interface SaveFile { app: 'first-society'; v: number; name: string; savedAt: number; day: number; pop: number; era: string; world: World }
export function pack(w: World, name: string, savedAt: number, day: number): SaveFile { return { app: 'first-society', v: SAVE_VERSION, name, savedAt, day, pop: Object.keys(w.agents).length, era: w.era, world: w }; }
/** Refuses anything that is not a world we can run. */
export function unpack(j: unknown): World {
  const s = j as SaveFile; if (!s || s.app !== 'first-society' || !s.world) throw new Error('This file is not a First Society save.'); if (s.v !== SAVE_VERSION) throw new Error(`This save is from version ${s.v}; this build reads version ${SAVE_VERSION}.`); const w = s.world; for (const k of ['agents', 'nodes', 'animals', 'buildings', 'households', 'clans', 'institutions', 'convos', 'laws', 'events', 'tombs', 'stats'] as const) if (!w[k] || typeof w[k] !== 'object') throw new Error(`This save is damaged: "${k}" is missing.`); if (!Number.isFinite(w.tick) || !Number.isFinite(w.seed)) throw new Error('This save is damaged: the clock is missing.'); return w;
}
