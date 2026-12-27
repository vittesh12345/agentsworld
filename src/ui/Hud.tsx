import { useEffect, useRef, useState } from 'react';
import { ANIMALS } from '../../engine/constants';
import type { AnimalKind } from '../../engine/types';
import { FORAGE, MINE, NOUN, nearBeast, nearNode, nearPerson, use } from '../aim';
import { control } from '../control';
import { game, useGame } from '../game';

const PIC: Record<string, string> = {
  hunt: 'M3 17L15 5M15 5l-4 .5M15 5l-.5 4M4 5c3 0 6 1 8 3M12 8c2 2 3 5 3 8', chop: 'M5 17L12 6M10 4c3-1 6 1 6 5-3 0-5-1-7-3z', gather: 'M3 9h14l-2 8H5zM6 9a4 4 0 0 1 8 0', mine: 'M3 16l3-7 5-3 5 5 1 5zM6 9l4 2 1 5M10 11l6 0', fish: 'M3 10c3-4 8-4 11 0-3 4-8 4-11 0zM14 10l3-3v6zM6.500 9.500v.1', drink: 'M10 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z', eat: 'M10 6c-4-2-7 1-6 5s4 7 6 5c2 2 5-1 6-5s-2-7-6-5zM10 6c0-2 1-3 3-3', sleep: 'M14 12A6.500 6.500 0 1 1 8.500 4 5.200 5.200 0 0 0 14 12zM13 4h3l-3 4h3', talk: 'M3 4h14v9H9l-4 4v-4H3z', lead: 'M3 15V6l4 4 3-6 3 6 4-4v9z', stop: 'M5 5h10v10H5z',
};
interface Move { id: string; name: string; sub: string; no?: string; go?: () => void }
const steps = (d: number) => d < 2.5 ? 'here' : `${Math.round(d)} steps`;
/** The quick actions, and what each would act on at this moment. */
export function moves(): Move[] {
  const m = game.me; if (!m) return []; const full = m.load > 0.97 ? 'Your hands are full. Put something down in the You panel.' : undefined; const has = (id: string) => m.choices.find(c => c.id === id || c.id.startsWith(id)); const act = (id: string) => () => game.play({ do: 'act', id });
  const node = (id: string, name: string, kinds: typeof MINE, none: string): Move => { const n = nearNode(kinds); return { id, name, sub: n ? `${NOUN[n.kind]}, ${steps(n.d)}` : 'none near', no: full ?? (n ? undefined : none), go: n ? () => use({ kind: 'node', id: n.id }) : undefined }; };
  const b = nearBeast(), who = nearPerson(), eat = has('eat_own') ?? has('eat_at_home') ?? has('eat_common'), out: Move[] = [];
  out.push({ id: 'hunt', name: 'Hunt', sub: b ? `${ANIMALS[b.kind as AnimalKind].name}, ${steps(b.d)}` : 'none near', no: b ? undefined : 'There is no game left in the valley right now.', go: b ? () => use({ kind: 'animal', id: b.id }) : undefined }, node('chop', 'Chop', ['tree'], 'No trees near.'), node('gather', 'Gather', FORAGE, 'Nothing to pick near here.'), node('mine', 'Dig', MINE, 'No stone, flint or clay near here.')); if (has('gather_fish')) out.push(node('fish', 'Fish', ['fishing'], 'No fishing spot near.'));
  out.push({ id: 'eat', name: 'Eat', sub: eat ? eat.id.startsWith('eat_own') ? 'from your bag' : eat.id === 'eat_at_home' ? 'at home' : 'shared food' : m.needs.food > 79 ? 'not hungry' : 'no food', no: eat ? undefined : m.needs.food > 79 ? 'You are not hungry.' : 'There is no food to eat. Gather or hunt some.', go: eat && act(eat.id) });
  const wet = has('drink'); out.push({ id: 'drink', name: 'Drink', sub: wet ? 'nearest water' : m.needs.water >= 82 ? 'not thirsty' : 'no water', no: wet ? undefined : m.needs.water >= 82 ? 'You are not thirsty.' : 'There is no water you can reach.', go: wet && act('drink') });
  out.push({ id: 'talk', name: 'Talk', sub: who ? game.name(who.id) : 'no one near', no: who ? undefined : 'No one is near enough to talk to.', go: who ? () => game.openYou(who.id) : undefined }); const bed = m.choices.find(c => c.id === 'sleep'); out.push({ id: 'sleep', name: 'Sleep', sub: bed ? 'until rested' : 'not tired', no: bed ? undefined : 'You are not tired yet.', go: bed && act('sleep') });
  if (!m.leads) { const ask = m.choices.find(c => c.id === 'ask_to_lead'); out.push({ id: 'lead', name: 'Lead', sub: `${m.followers.length} of ${m.needed} follow you`, no: ask ? undefined : m.gather || 'You asked them not long ago. Win a few people over, then ask again.', go: ask && act('ask_to_lead') }); } return out;
}
export function press(i: number) { const v = moves()[i]; if (!v) return false; go(v); return true; }
const go = (v: Move) => { if (v.no || !v.go) game.notice(v.no ?? 'You cannot do that now.', true); else if (game.settings.paused) game.notice('The world is paused. Press play first.'); else v.go(); };
const Pic = ({ n }: { n: string }) => <svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PIC[n]} /></svg>;

export function Moves() {
  const g = useGame(), [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 400); return () => clearInterval(t); }, []); const m = g.me; if (!m || m.auto || g.replay || m.ask) return null; if (m.busy) return <p className="pace">You are talking. Wait for their answer.</p>;
  return <div className="moves" role="toolbar" aria-label="Quick actions">{moves().map((v, i) => <button key={v.id} type="button" className={v.no ? 'no' : ''} title={v.no ?? `${v.name}: ${v.sub}`} onClick={() => go(v)}><kbd>{(i + 1) % 10}</kbd><Pic n={v.id} /><b>{v.name}</b><small>{v.sub}</small></button>)}{!m.idle && !control.moving && <button type="button" className="halt" title="Stop what you are doing" onClick={() => g.play({ do: 'halt' })}><Pic n="stop" /><b>Stop</b><small>{m.doing}</small></button>}</div>;
}
export function Views() { const g = useGame(); if (!g.me) return null; const now = g.follow?.kind === 'agent' && g.follow.id === g.me.id ? g.eyes : null; return <div className="views" role="group" aria-label="How you see (V)">{([['map', 'Map', 'See the valley from above'], ['behind', 'Behind', 'Walk just behind yourself'], ['own', 'Eyes', 'Look through your own eyes']] as const).map(([k, n, t]) => <button key={k} type="button" title={`${t} (V)`} aria-pressed={now === k} onClick={() => g.look(k)}>{n}</button>)}</div>; }

/** A thumb stick, for screens without keys. */
export function Stick() {
  const g = useGame(), ref = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ x: number; y: number } | null>(null); useEffect(() => () => { control.stick = { x: 0, y: 0 }; }, []); if (!g.me || g.me.auto || g.replay || g.me.ask) return null;
  const move = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / (R * 0.72), y = (e.clientY - b.top - R) / (R * 0.72); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } control.stick = l < 0.18 ? { x: 0, y: 0 } : { x, y: -y }; setAt({ x: x * R * 0.6, y: y * R * 0.6 }); }; const end = () => { control.stick = { x: 0, y: 0 }; setAt(null); };
  return <div ref={ref} className="stick" role="application" aria-label="Walk: drag in the direction you want to go" onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); if (g.follow?.kind !== 'agent' || g.follow.id !== g.me!.id) g.look(g.eyes); move(e); }} onPointerMove={e => { if (at) move(e); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}><i style={at ? { transform: `translate(${at.x}px,${at.y}px)` } : undefined} /></div>;
}
