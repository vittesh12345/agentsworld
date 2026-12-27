import { bName, BUILDINGS, DAY, GROWN, ITEMS, TECHS } from './constants';
import { advance } from './ages';
import { believe, emit, note, remember, say } from './memory';
import { isAdult, living, stance } from './people';
import { chance, clamp, dist, pick, rand } from './rng';
import { convene, remove } from './society';
import { T, reachable, runtime, terrainAt } from './terrain';
import type { Agenda, Agent, BuildingKind, ItemId, LawKind, TechId, Whisper, World, Zone } from './types';
import { add, commons } from './worldx';

/**
 * The player is a Voice. Nothing here gives an order: each agent hears an omen and, by temperament and belief,
 * heeds it, ignores it, misreads it, or resents it. Mind decisions then see it only as something they believe they heard.
 */
export type Influence =
  | { kind: 'priority'; focus: Agenda['focus'] } | { kind: 'explore'; x: number; y: number } | { kind: 'law'; law: LawKind; text?: string } | { kind: 'support'; agent: number }
  | { kind: 'project'; building: BuildingKind } | { kind: 'gift'; item: ItemId; n: number } | { kind: 'water'; agent?: number } | { kind: 'heal'; agent?: number } | /** let the years run until this age */ { kind: 'age'; to: number } | { kind: 'kill'; agent: number } | { kind: 'idea'; tech: TechId } | { kind: 'zone'; zone: Zone['kind']; x: number; y: number; r: number } | { kind: 'clear_zone'; id: number };

const LAWS: Record<LawKind, string> = { share_food: 'A share of every gathering goes to the common store.', no_theft: 'No one takes what another has gathered.', no_violence: 'No one raises a hand against another of us.', work_duty: 'Everyone who can work does a share of the common work.', tax: 'Each household gives a tenth to the common store.', protect_wilds: 'We leave enough beasts and trees to come back next year.', welcome_strangers: 'Those who come out of the east may sit at our fire.', custom: '' };
export function influence(w: World, i: Influence): string {
  if (i.kind === 'clear_zone') { w.zones = w.zones.filter(z => z.id !== i.id); return 'The mark on the land faded.'; }
  if (i.kind === 'age') return advance(w, i.to);
  if (i.kind === 'heal') {
    const all = i.agent != null ? [w.agents[i.agent]].filter(Boolean) : living(w); if (!all.length) return 'That person is gone.'; const hurt = all.filter(a => a.health < 99.5 || a.ill > 0); if (!hurt.length) return i.agent != null ? `${all[0].name} is already well.` : 'Everyone is already well.';
    for (const a of hurt) { a.health = 100; a.ill = 0; delete a.lastHarm; remember(w, a, { text: 'My wounds closed and my sickness left me, all at once. I do not know why.', kind: 'omen', emotion: 0.8, importance: 7 }); believe(w, a, 'the_voice', null, 'Something out there wishes us well.', 0.8, 0.4); note(w, a, 'Was healed by something unseen', 'omen', true); }
    const who = hurt.length === 1 ? hurt[0].name : `${hurt.length} people`; emit(w, 'voice', `${who} ${hurt.length === 1 ? 'was' : 'were'} healed by something unseen.`, hurt.map(a => a.id), hurt.length === 1 ? hurt[0] : w.center, 6); return `${who} ${hurt.length === 1 ? 'is' : 'are'} well again.`;
  }
  if (i.kind === 'kill') {
    const a = w.agents[i.agent]; if (!a) return 'That person is gone.'; if (a.age < GROWN) return 'Only grown people can be killed.'; const near = living(w).filter(b => b.id !== a.id && b.age > 6 && b.act !== 'sleep' && dist(a.x, a.y, b.x, b.y) < 12); remove(w, a, 'something unseen');
    for (const b of near) { remember(w, b, { text: `${a.name} fell down dead in front of me. Nothing touched them.`, kind: 'omen', about: [a.id], emotion: -0.9, importance: 9 }); believe(w, b, 'the_voice', null, 'Something out there takes lives.', -0.8, 0.5); b.needs.safety = clamp(b.needs.safety - 30); } return `${a.name} is dead.${near.length ? ` ${near.length} ${near.length === 1 ? 'person' : 'people'} saw it happen.` : ''}`;
  }
  let text = '', x = w.center.x, y = w.center.y; const v: Partial<Whisper> = {};
  switch (i.kind) {
    case 'priority': text = { food: 'Fill your stores. Hunger is coming.', shelter: 'Build. The sky will not be kind.', growth: 'Let there be children.', wealth: 'Make, trade, and prosper.', defense: 'Watch the dark. Something watches you.', learning: 'Look closer. There is more to know.', faith: 'Remember who gave you fire.', none: 'Rest.' }[i.focus]; v.focus = i.focus; break;
    case 'explore': text = 'Go and see what is there.'; x = clamp(i.x, 1, w.w - 2); y = clamp(i.y, 1, w.h - 2); v.x = x; v.y = y; break;
    case 'law': text = i.text?.slice(0, 140) || LAWS[i.law]; v.law = i.law; if (w.assembly) return 'They are already gathered about something else.'; if (!convene(w, null, `law:${i.law}`, text)) return 'No one came.'; if (w.assembly) (w.assembly as { whisper?: boolean }).whisper = true; break;
    case 'support': { const a = w.agents[i.agent]; if (!a) return 'That person is gone.'; text = `Look to ${a.name}.`; v.agent = a.id; x = a.x; y = a.y; break; }
    case 'project': text = `Raise a ${bName(i.building, w.age)}. All of you.`; v.building = i.building; break;
    case 'gift': { const n = clamp(Math.floor(i.n), 1, 40); add(commons(w, w.center)?.stock ?? w.caveStock, i.item, n); text = `Take these ${ITEMS[i.item].name}.`; break; }
    case 'water': {
      const a = i.agent != null ? w.agents[i.agent] : null; if (i.agent != null && !a) return 'That person is gone.'; const at = dry(w, a ?? w.center); if (!at) return 'There was no open ground to leave it on.'; x = at.x; y = at.y; text = 'Here is water. Drink.';
      w.pools = [...(w.pools ?? []).filter(p => p.until > w.tick), { id: w.nextId++, x, y, left: a ? 4 : 20, until: w.tick + DAY * 2 }].slice(-8); if (a) v.agent = a.id;
      for (const q of a ? [a] : living(w)) if (q.needs.water < 45 && q.act !== 'sleep' && !q.pondering && q.convo == null && q.assembly == null && q.plan && !['drink', 'flee'].includes(q.plan.kind) && dist(q.x, q.y, x, y) < 15) { q.plan = null; q.nextThink = w.tick; q.thinkReason = 'water appeared close by, and I am thirsty'; } break;
    }
    case 'idea': text = `Dream of this: someone ${TECHS[i.tech].insight}.`; v.tech = i.tech; break;
    case 'zone': { x = clamp(i.x, 1, w.w - 2); y = clamp(i.y, 1, w.h - 2); w.zones.push({ id: w.nextId++, kind: i.zone, x, y, r: clamp(i.r, 2, 16), t: w.tick }); if (w.zones.length > 12) w.zones.shift(); text = { farm: 'This ground will feed you.', homes: 'Sleep here.', sacred: 'This ground is holy.', keepout: 'Do not walk here.' }[i.zone]; break; }
  }
  const wh: Whisper = { id: w.nextId++, t: w.tick, until: w.tick + DAY * 4, kind: i.kind, text, x, y, heard: {}, ...v }; const dreamers = i.kind === 'idea' ? living(w).filter(a => a.age > 9).sort(() => rand(w) - 0.5).slice(0, 3) : i.kind === 'water' && i.agent != null ? [w.agents[i.agent]] : living(w).filter(a => a.age > 7); let heeded = 0;
  for (const a of dreamers) { const open = 0.32 + a.traits.piety * 0.42 + stance(a, 'the_voice') * 0.35 - (a.traits.temper * 0.15 + (1 - a.traits.loyalty) * 0.12); const r = rand(w); const m = i.kind === 'gift' || i.kind === 'water' ? (r < 0.75 ? 'heeded' : 'misread') : r < open ? 'heeded' : r < open + 0.3 ? 'ignored' : r < open + 0.3 + (1 - a.traits.intelligence) * 0.3 ? 'misread' : a.traits.temper > 0.55 || a.traits.piety < 0.25 ? 'resented' : 'ignored'; wh.heard[a.id] = m; if (m === 'heeded') heeded++; if (m === 'ignored') continue; hear(w, a, wh, m, i); }
  if (i.kind === 'water' && i.agent != null) { const a = w.agents[i.agent]; w.whispers.push(wh); if (w.whispers.length > 24) w.whispers.shift(); emit(w, 'voice', `Water welled up beside ${a.name}.`, [a.id], { x, y }, 5); return `Water now lies beside ${a.name}.${a.needs.water >= 82 ? ' They are not thirsty yet.' : ''}`; }
  w.whispers.push(wh); if (w.whispers.length > 24) w.whispers.shift(); emit(w, 'voice', `A Voice was heard: “${text}” ${heeded} of ${dreamers.length} took it to heart.`, [], { x, y }, 5); return `${heeded} of ${dreamers.length} people took it to heart.`;
}
/** Open ground a step or two from here, off buildings and out of the river. */
function dry(w: World, p: { x: number; y: number }) { const b = runtime(w).built; for (let r = 1; r < 7; r += 0.5) for (let k = 0; k < 12; k++) { const x = Math.floor(p.x + Math.cos(k * 0.5236) * r) + 0.5, y = Math.floor(p.y + Math.sin(k * 0.5236) * r) + 0.5; if (reachable(w, x, y) && terrainAt(w, x, y) > T.SHALLOW && terrainAt(w, x, y) !== T.CAVE && !b.has(Math.floor(y) * w.w + Math.floor(x))) return { x, y }; } return null; }
function hear(w: World, a: Agent, v: Whisper, m: 'heeded' | 'misread' | 'resented', i: Influence) {
  const wrong = pick(w, ['It was a warning about the river.', 'It wants something from me.', 'It spoke of someone I knew.', 'It meant winter.']); remember(w, a, { text: m === 'misread' ? `I heard a voice on the wind. I think it said: ${wrong}` : `I heard a voice on the wind: “${v.text}”${m === 'resented' ? ' I will not be told what to do.' : ''}`, kind: 'omen', emotion: m === 'resented' ? -0.4 : 0.35, importance: 6 });
  believe(w, a, 'the_voice', null, m === 'resented' ? 'Something out there wants to rule us.' : m === 'misread' ? 'Something speaks, but it is hard to understand.' : 'Something out there wishes us well.', m === 'resented' ? -0.6 : m === 'misread' ? 0.1 : i.kind === 'gift' || i.kind === 'water' ? 0.8 : 0.5, 0.4); if (chance(w, 0.3) && a.act !== 'sleep') say(w, a, pick(w, m === 'resented' ? ['Did you hear that? I don’t like it.', 'Leave us be!'] : ['Did you hear that?', 'What was that?', 'Hush. Listen.']), 'say');
  if (m !== 'heeded') return; if (i.kind === 'explore' && chance(w, 0.2 + a.traits.curiosity * 0.5) && isAdult(a) && reachable(w, v.x!, v.y!)) a.agenda.push({ kind: 'explore', text: 'see the place the Voice spoke of', t: w.tick, tries: 0, why: 'a voice told me to' }); if (i.kind === 'idea' && !a.knows[i.tech]) { a.ideas[i.tech] = (a.ideas[i.tech] ?? 0) + 7; note(w, a, 'Had a strange dream', 'omen', true); } if (i.kind === 'support' && a.id !== i.agent && w.agents[i.agent]) { const r = a.rel[i.agent]; if (r) r.respect = clamp(r.respect + 9, -100, 100); } if (i.kind === 'project' && isAdult(a)) a.agenda.push({ kind: `found:${i.building}`, text: `raise a ${bName(i.building, w.age)}, as the Voice asked`, t: w.tick, tries: 0, why: 'a voice asked for it' });
}
