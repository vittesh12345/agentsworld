import { ANIMALS } from '../engine/constants';
import { T } from '../engine/terrain';
import { MAP_W, MAP_H } from '../engine/constants';
import type { Id, NodeKind } from '../engine/types';
import { control } from './control';
import { game } from './game';

export interface Aim { kind: 'node' | 'animal' | 'agent' | 'water'; id: Id; x: number; y: number; d: number; text: string }
const DO: Record<NodeKind, string> = { tree: 'Chop this tree', berry: 'Pick berries', root: 'Dig roots', wildgrain: 'Gather grain', herb: 'Pick herbs', reed: 'Cut reeds', rock: 'Break stone', flint: 'Take flint', clay: 'Dig clay', ore: 'Break green stone', shell: 'Collect shells', fishing: 'Fish here' };
export const NOUN: Record<NodeKind, string> = { tree: 'tree', berry: 'berries', root: 'roots', wildgrain: 'grain', herb: 'herbs', reed: 'reeds', rock: 'stone', flint: 'flint', clay: 'clay', ore: 'green stone', shell: 'shells', fishing: 'fish' };
export const FORAGE: NodeKind[] = ['berry', 'root', 'wildgrain'], MINE: NodeKind[] = ['rock', 'flint', 'clay', 'ore'];
const can = (k: NodeKind) => k === 'fishing' ? !!game.me?.choices.some(c => c.id === 'gather_fish') : k === 'ore' ? !!game.me?.choices.some(c => c.id === 'gather_ore') : true;
export const me = () => { const f = game.me && game.agentFrame(game.me.id); return control.pos ?? (f ? { x: f.x, y: f.y } : null); };
export function nearNode(kinds: NodeKind[], far = 34) { const p = me(); let best = null as { id: Id; kind: NodeKind; x: number; y: number; d: number } | null; if (p) for (const n of game.nodes.values()) if (n.amount >= 0.8 && kinds.includes(n.kind) && can(n.kind)) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < far && (!best || d < best.d)) best = { id: n.id, kind: n.kind, x: n.x, y: n.y, d }; } return best; }
/** The nearest beast, leaving out risky ones when a safer one is about. Wolves and bears are never picked for you; click one if you mean it. */
export function nearBeast(far = 130) { const p = me(); let best = null as { id: Id; kind: string; x: number; y: number; d: number } | null, bs = 1e9; if (p) for (const b of game.frame?.animals ?? []) if (b.o == null && b.k !== 'wolf' && b.k !== 'bear') { const d = Math.hypot(b.x - p.x, b.y - p.y); const s = d + ANIMALS[b.k].danger * 60; if (d < far && s < bs) { bs = s; best = { id: b.i, kind: b.k, x: b.x, y: b.y, d }; } } return best; }
export function nearPerson(far = 30) { const p = me(); let best = null as { id: Id; x: number; y: number; d: number } | null; if (p) for (const a of game.frame?.agents ?? []) if (a.i !== game.me?.id && a.a !== 'sleep' && (game.people.get(a.i)?.age ?? 0) >= 8) { const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < far && (!best || d < best.d)) best = { id: a.i, x: a.x, y: a.y, d }; } return best; }
/** The one thing the E key would act on: close, and for choice in front of you. */
export function aim(dx: number, dy: number): Aim | null {
  const p = me(), m = game.me; if (!p || !m || m.auto || m.busy || m.ask) return null; let best: Aim | null = null, bs = 1e9; const put = (kind: Aim['kind'], id: Id, x: number, y: number, far: number, text: string, bias = 0) => { const d = Math.hypot(x - p.x, y - p.y); if (d > far) return; const front = d > 0.3 ? ((x - p.x) * dx + (y - p.y) * dy) / d : 1, s = d * (1.7 - front * 0.7) + bias; if (s < bs) { bs = s; best = { kind, id, x, y, d, text }; } };
  for (const n of game.nodes.values()) if (n.amount >= 0.8 && Math.abs(n.x - p.x) < 3 && Math.abs(n.y - p.y) < 3 && can(n.kind)) put('node', n.id, n.x, n.y, 2.6, DO[n.kind]);
  for (const b of game.frame?.animals ?? []) if (b.o == null) put('animal', b.i, b.x, b.y, 9, `Hunt the ${ANIMALS[b.k].name}`, -0.6);
  for (const a of game.frame?.agents ?? []) if (a.i !== m.id && a.a !== 'sleep') put('agent', a.i, a.x, a.y, 2.6, `Talk to ${game.name(a.i)}`, -0.2);
  if (m.needs.water < 82) { const ty = game.terrain!.type; for (let y = Math.max(0, Math.floor(p.y) - 1); y <= Math.min(MAP_H - 1, Math.floor(p.y) + 1); y++) for (let x = Math.max(0, Math.floor(p.x) - 1); x <= Math.min(MAP_W - 1, Math.floor(p.x) + 1); x++) { const k = ty[y * MAP_W + x]; if (k === T.SHALLOW || k === T.DEEP) put('water', 0, x + 0.5, y + 0.5, 2, 'Drink', 0.5); } } return best;
}
export function use(a: { kind: Aim['kind']; id: Id }) { if (a.kind === 'agent') game.openYou(a.id); else if (a.kind === 'water') game.play({ do: 'act', id: 'drink' }); else game.play({ do: 'use', kind: a.kind, id: a.id }); }
