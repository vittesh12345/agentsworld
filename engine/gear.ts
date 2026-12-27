import { AGES } from './constants';
import type { Agent, World } from './types';
import { count } from './world';

export const ageOf = (w: Pick<World, 'age'>) => w.age ?? 0;
/** Is the player choosing for this person right now? */
const byHand = (w: World, a: Agent) => w.player?.id === a.id && !w.player.auto;
export interface Weapon { name: string; reach: number; hit: number; dmg: number; armed: boolean }
/** What someone hunts with. The same tool in the bag gets better as the ages pass. */
export function weapon(w: World, a: Agent): Weapon {
  const armed = count(a.inv, 'spear') > 0 || count(a.inv, 'metaltools') > 0, g = ageOf(w);
  const k = !armed ? { name: 'bare hands and stones', reach: 3.4, hit: 0.42, dmg: 1.3 } : g >= 6 ? { name: 'stun beam', reach: 10, hit: 0.85, dmg: 9 } : g >= 3 ? { name: 'rifle', reach: 9, hit: 0.76, dmg: 6 } : g >= 2 ? { name: 'bow', reach: 7, hit: 0.66, dmg: 4 } : { name: 'spear', reach: 5, hit: 0.54, dmg: 2.6 };
  return byHand(w, a) ? { ...k, armed, hit: k.hit + 0.22, dmg: k.dmg * 1.6 } : { ...k, armed };
}
const MILLS = new Set(['windmill', 'factory', 'fusionplant']);
/** How much more one pair of hands gets done, from the age and from the great works that are standing. */
export function workPace(w: World) { const kinds = new Set<string>(); for (const k in w.buildings) { const b = w.buildings[k]; if (b.done && MILLS.has(b.kind)) kinds.add(b.kind); } return AGES[ageOf(w)].pace * (1 + kinds.size * 0.15); }
export const standing = (w: World, kind: string) => Object.values(w.buildings).some(b => b.done && b.kind === kind);
/** How many must choose to follow someone before they lead. */
export const followersNeeded = (grown: number) => Math.max(2, Math.ceil(grown * 0.2));
