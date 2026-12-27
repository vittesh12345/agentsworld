import { AGES, BUILDINGS, TECH_AGE, TECH_IDS, TECHS } from './constants';
import { ageOf } from './gear';
import { emit, note, remember } from './memory';
import { SRC } from './options';
import { adults, canDiscover, living, see } from './people';
import { dist } from './rng';
import { chance } from './rng';
import { eraOf, finishBuilding } from './society';
import { reachable, reindex, reindexBuildings, runtime, T, terrainAt } from './terrain';
import type { Agent, Building, BuildingKind, ItemId, TechId, World } from './types';
import { centerOf, clearSite, door, findSite, haste, nearestNode } from './world';

/** The age a people has reached: every key craft of it, and of all before it, has been found by someone. */
export function ageReached(w: World) { let n = 0; while (n + 1 < AGES.length && AGES[n + 1].keys.every(k => w.discovered[k])) n++; return n; }
/** Ages only move forward. Forgetting is not a thing whole peoples do quickly. */
export function checkAge(w: World) { const n = ageReached(w); if (n > ageOf(w)) enter(w, n); }
function enter(w: World, n: number) { w.age = n; emit(w, 'era', `A new age begins: ${AGES[n].name}, with ${AGES[n].blurb}.`, [], w.center, 10); }

/** The crafts still missing before the next age can begin, with everything they rest on. */
export function missing(w: World): TechId[] { const out = new Set<TechId>(), need = (t: TechId) => { if (w.discovered[t] || out.has(t)) return; out.add(t); TECHS[t].requires.forEach(need); }; AGES[ageOf(w) + 1]?.keys.forEach(need); return [...out]; }
/** Someone always looks at the world a little differently. Each day a few people start to wonder about what comes next. */
function wonder(w: World) { for (const t of missing(w)) { const can = adults(w).filter(a => canDiscover(a, t)); if (!can.length) continue; const a = can.sort((x, y) => (y.ideas[t] ?? 0) + y.traits.curiosity + y.traits.creativity - (x.ideas[t] ?? 0) - x.traits.curiosity - x.traits.creativity)[0]; a.ideas[t] = Math.min(24, (a.ideas[t] ?? 0) + 3 * haste(w)); for (const k in TECHS[t].uses) { const kind = SRC[k as ItemId]; if (!kind || nearestNode(w, a, kind)) continue; const n = Object.values(w.nodes).filter(x => x.kind === kind && x.amount >= 1).sort((p, q) => dist(p.x, p.y, a.x, a.y) - dist(q.x, q.y, a.x, a.y))[0]; if (n) see(a, n.x, n.y); } } }

/** New ideas also travel by themselves, and faster once there are books and then screens. */
export function spread(w: World) {
  wonder(w); const g = ageOf(w), p = Math.min(0.9, [0.02, 0.05, 0.08, 0.16, 0.25, 0.4, 0.5, 0.6][g] * haste(w));
  for (const a of living(w)) if (a.age >= 8) for (const t of TECH_IDS) if (w.discovered[t] && a.knows[t] == null && TECHS[t].requires.every(r => a.knows[r] != null) && chance(w, p)) { a.knows[t] = w.tick; note(w, a, `Picked up ${TECHS[t].name}`, 'learning'); }
}

function raise(w: World, by: Agent, kind: BuildingKind, pub: boolean): Building | null {
  const at = findSite(w, by, kind); if (!at) return null; const d = BUILDINGS[kind]; const b: Building = { id: w.nextId++, kind, x: at.x, y: at.y, w: d.w, h: d.h, progress: 1, delivered: { ...d.cost }, done: false, owner: pub ? null : by.id, household: pub ? null : by.household, public: pub, stock: {}, fuel: 0, started: w.tick, finished: 0, builders: {}, wear: 0 };
  w.buildings[b.id] = b; clearSite(w, b); reindex(w); reindexBuildings(w); finishBuilding(w, b, true); for (const q of [...living(w), ...Object.values(w.animals)]) if (q.x > b.x - 0.3 && q.x < b.x + b.w + 0.3 && q.y > b.y - 0.3 && q.y < b.y + b.h + 0.3) Object.assign(q, door(b)); return b;
}
/** Lays paving from a doorstep towards the middle of the settlement, around whatever is in the way. */
function road(w: World, b: Building) { const built = runtime(w).built; let x = Math.floor(b.x + b.w / 2), y = b.y + b.h; const X = Math.floor(w.center.x), Y = Math.floor(w.center.y) + 1; for (let i = 0; i < 50 && (x !== X || y !== Y); i++) { const k = y * w.w + x; if (reachable(w, x + 0.5, y + 0.5) && !built.has(k) && terrainAt(w, x, y) > T.SHALLOW && terrainAt(w, x, y) !== T.CAVE) { w.roads[k] = 1; for (const i in w.nodes) if (Math.floor(w.nodes[i].x) === x && Math.floor(w.nodes[i].y) === y) delete w.nodes[i]; } if (y !== Y && (Math.abs(y - Y) >= Math.abs(x - X) || x === X)) y += Math.sign(Y - y); else x += Math.sign(X - x); } }

/**
 * The player lets the years run. Everyone wakes up knowing what those generations would have worked out, homes stand
 * for those who had none, and the great works of each age passed are there. People keep their minds, ties and memories.
 */
export function advance(w: World, to: number): string {
  const from = ageOf(w), n = Math.min(AGES.length - 1, Math.floor(to)); if (!(n > from)) return from >= AGES.length - 1 ? 'There is no later age than this one.' : `They already live in ${AGES[from].name}. Time only runs forward.`; const ad = adults(w); if (!ad.length) return 'There is no one left to live through it.';
  for (const t of TECH_IDS) if (TECH_AGE[t] <= n) { w.discovered[t] ??= { by: -1, name: 'many hands, over many years', t: w.tick }; for (const a of living(w)) if (a.age >= 8) a.knows[t] ??= w.tick; }
  const mason = w.agents[w.leader ?? -1] ?? ad[0], fresh: Building[] = []; let homes = 0;
  for (const k in w.households) { const h = w.households[k], o = h.members.map(i => w.agents[i]).filter(a => a && a.age >= 14)[0]; if (h.home != null || !o || homes >= 12) continue; const b = raise(w, o, 'house', false); if (b) { homes++; fresh.push(b); } }
  for (let i = Math.max(1, from + 1); i <= n; i++) for (const k of AGES[i].works) if (!Object.values(w.buildings).some(b => b.kind === k)) { const b = raise(w, mason, k, true); if (b) fresh.push(b); }
  for (const b of Object.values(w.buildings)) if (b.done && b.kind !== 'field' && b.kind !== 'pen' && b.kind !== 'campfire') road(w, b);
  reindex(w); w.center = centerOf(w); w.era = eraOf(w); enter(w, n); for (const a of living(w)) if (a.age >= 6) { remember(w, a, { text: `The years ran past us like water. We live in ${AGES[n].name} now.`, kind: 'omen', emotion: 0.3, importance: 9 }); note(w, a, `Woke in ${AGES[n].name}`, 'era', true); a.path = []; if (a.age >= 14 && !a.inv.spear) a.inv.spear = 1; }
  return `The years ran forward. They live in ${AGES[n].name} now${fresh.length ? `, with ${fresh.length} new ${fresh.length === 1 ? 'building' : 'buildings'}` : ''}.`;
}
