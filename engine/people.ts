import { ADULT, HUES, TECHS, YEAR } from './constants';
import { chance, clamp, gauss, int, pick, rand, range } from './rng';
import { sectorOf } from './terrain';
import type { Agent, Appearance, Goal, GoalKind, Household, Id, Relationship, Skill, TechId, Trait, Traits, World } from './types';
import { NEEDS, SKILLS, TRAITS } from './types';

const F = ['Asha', 'Bera', 'Cala', 'Denu', 'Eila', 'Fenna', 'Gisa', 'Hana', 'Ilka', 'Juna', 'Kessa', 'Lumi', 'Mara', 'Nima', 'Orla', 'Pia', 'Runa', 'Sefa', 'Tova', 'Una', 'Vesna', 'Wren', 'Yara', 'Zeli', 'Anouk', 'Brisa', 'Edda', 'Freya', 'Isra', 'Maelis', 'Noor', 'Oona', 'Petra', 'Rhea', 'Saga', 'Tirza'];
const M = ['Arun', 'Brok', 'Cade', 'Doro', 'Egan', 'Finn', 'Goro', 'Hale', 'Ivar', 'Jorn', 'Kato', 'Lom', 'Moss', 'Neko', 'Odo', 'Pell', 'Rook', 'Sten', 'Tarn', 'Ulf', 'Varo', 'Wulf', 'Yan', 'Zev', 'Bram', 'Corin', 'Dag', 'Emre', 'Halvar', 'Joss', 'Kier', 'Leif', 'Oren', 'Ravi', 'Soren', 'Tomas'];
const SKIN = ['#f0c9a4', '#e0ac7e', '#c98d5e', '#a86f45', '#825232', '#5f3a24'];
const HAIR = ['#1f1713', '#3a2417', '#5c3820', '#8a5529', '#b5803c', '#7d2f1a', '#4a4440'];
const TUNIC = ['#8b6a47', '#73563a', '#9c7a52', '#6b5a48', '#a5834f', '#7c4f37', '#8f7d5e', '#5f4a38'];

export function freshName(w: World, sex: 'f' | 'm'): string {
  const used = new Set([...Object.values(w.agents).map(a => a.name), ...w.tombs.map(t => t.name)]);
  const pool = (sex === 'f' ? F : M).filter(n => !used.has(n)); if (pool.length) return pick(w, pool);
  const base = pick(w, sex === 'f' ? F : M); let i = 2; while (used.has(`${base} ${roman(i)}`)) i++; return `${base} ${roman(i)}`;
}
const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);

export function temperamentOf(t: Traits): string {
  const all: [number, string][] = [
    [t.temper, 'hot-tempered'], [1 - t.temper, 'even-tempered'], [t.courage, 'fearless'], [1 - t.courage, 'cautious'], [t.curiosity, 'restlessly curious'], [t.empathy, 'tender-hearted'],
    [1 - t.empathy, 'cold'], [t.ambition, 'driven'], [1 - t.ambition, 'content'], [t.sociability, 'talkative'], [1 - t.sociability, 'solitary'], [1 - t.honesty, 'sly'], [t.honesty, 'plain-spoken'],
    [t.diligence, 'tireless'], [1 - t.diligence, 'idle'], [t.piety, 'awed by the sky'], [t.greed, 'grasping'], [t.creativity, 'inventive'], [t.loyalty, 'steadfast'], [1 - t.loyalty, 'independent'], [t.intelligence, 'quick-witted'],
  ];
  return all.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]).join(', ');
}
function backstory(w: World, a: Agent): string {
  const t = a.traits; const top = [...TRAITS].sort((x, y) => Math.abs(t[y] - 0.5) - Math.abs(t[x] - 0.5))[0];
  const hi: Record<Trait, string> = {
    courage: 'once drove a bear off with a burning branch’s length of plain nerve', curiosity: 'has never been able to leave a stone unturned', creativity: 'makes things out of whatever is lying about', intelligence: 'remembers every path ever walked',
    empathy: 'sits up with the sick when no one asks', ambition: 'has always believed the people should be led better', sociability: 'knows everyone’s business and shares it freely', honesty: 'has never learned to soften the truth',
    temper: 'has a scar from a quarrel nobody will explain', diligence: 'is up before the light', piety: 'speaks to the thunder', greed: 'keeps a hidden pile and counts it', loyalty: 'has buried two friends and forgets neither' };
  const lo: Record<Trait, string> = {
    courage: 'lost a brother to wolves and has watched the dark ever since', curiosity: 'likes things to stay as they are', creativity: 'does things the way they have always been done', intelligence: 'learns slowly, and only by doing',
    empathy: 'was raised hungry and does not pity easily', ambition: 'wants little but quiet and a full belly', sociability: 'can go days without a word', honesty: 'learned young that a good story is worth more than a true one',
    temper: 'has never been heard to shout', diligence: 'can always find a reason to rest', piety: 'thinks the sky is only sky', greed: 'gives things away and forgets who has them', loyalty: 'has walked with three bands before this one' };
  return t[top] >= 0.5 ? hi[top] : lo[top];
}
const mix = (w: World, p?: Agent, q?: Agent, t?: Trait) => p && q && t ? clamp((chance(w, 0.5) ? p : q).traits[t] * 0.7 + 0.15 + gauss(w) * 0.25, 0.02, 0.98) : clamp(0.5 + gauss(w) * 0.62, 0.03, 0.97);

export function makeAgent(w: World, o: { age: number; sex?: 'f' | 'm'; mother?: Agent; father?: Agent; x: number; y: number }): Agent {
  const sex = o.sex ?? (chance(w, 0.5) ? 'f' : 'm'), id = w.nextId++;
  const traits = Object.fromEntries(TRAITS.map(t => [t, mix(w, o.mother, o.father, t)])) as Traits;
  const ap: Appearance = {
    skin: o.mother ? pick(w, [o.mother.appearance.skin, o.father?.appearance.skin ?? o.mother.appearance.skin]) : pick(w, SKIN),
    hair: o.mother ? pick(w, [o.mother.appearance.hair, o.father?.appearance.hair ?? o.mother.appearance.hair]) : pick(w, HAIR),
    hairStyle: int(w, 0, 4), beard: sex === 'm' && chance(w, 0.55), build: range(w, 0.86, 1.16), height: range(w, 0.9, 1.1), tunic: pick(w, TUNIC), trim: pick(w, HUES), paint: int(w, 0, 5),
  };
  const skills = Object.fromEntries(SKILLS.map(s => [s, o.age < ADULT ? 1 : clamp(8 + gauss(w) * 16 + Math.min(20, (o.age - ADULT) * 0.5), 1, 60)])) as Record<Skill, number>;
  if (o.age >= ADULT) skills[pick(w, SKILLS)] += 18;
  const a: Agent = {
    id, name: freshName(w, sex), sex, age: o.age, born: w.tick - Math.round(o.age * YEAR), appearance: ap, traits, temperament: temperamentOf(traits), backstory: '', chronotype: gauss(w) * 1.6,
    needs: Object.fromEntries(NEEDS.map(n => [n, range(w, 55, 85)])) as Agent['needs'], health: 100, ill: 0, pregnant: null,
    x: o.x, y: o.y, facing: 1, path: [], pathI: 0, stuck: 0, inv: {}, skills, knows: {}, ideas: {}, known: {}, rel: {}, memories: [], beliefs: [], promises: [], goals: [], exp: {},
    plan: null, agenda: [], nextThink: w.tick + int(w, 5, 90), thinkReason: 'waking to a new day', pondering: false, ponderKey: 0, mind: null, emotion: 'calm', confidence: 0.5, act: 'idle', carrying: null, bubble: null, convo: null, assembly: null,
    thought: '', decisions: [], timeline: [], labour: {}, job: o.age < ADULT ? 'child' : 'no trade yet', jobSince: w.tick, household: null, home: null, clan: null,
    parents: [o.mother?.id, o.father?.id].filter((x): x is number => x != null), children: [], partner: null, supports: null, faith: null, usesMoney: false, contract: null,
    crimes: 0, shunned: 0, mourning: 0, lastReflect: w.tick, alive: true, shortTerm: [],
  };
  a.backstory = o.mother ? `born to ${o.mother.name}${o.father ? ` and ${o.father.name}` : ''}` : backstory(w, a);
  w.agents[id] = a; see(a, o.x, o.y); initBeliefs(w, a); if (o.age >= ADULT) seedGoals(w, a);
  return a;
}
export function see(a: Agent, x: number, y: number) {
  a.known[sectorOf(x, y)] = 1;
  for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) if (x + dx > 0 && y + dy > 0 && x + dx < 127 && y + dy < 95) a.known[sectorOf(x + dx, y + dy)] = 1;
}
function initBeliefs(w: World, a: Agent) {
  const t = a.traits, b = (topic: Agent['beliefs'][0]['topic'], stance: number, hi: string, lo: string) => { const s = clamp(stance + gauss(w) * 0.35, -1, 1); a.beliefs.push({ topic, subject: null, text: s >= 0 ? hi : lo, stance: s, confidence: range(w, 0.25, 0.6), t: w.tick }); };
  b('leaders', t.loyalty - t.ambition * 0.7, 'A band without a leader is a band that starves.', 'No one should tell another how to live.');
  b('faith', t.piety * 2 - 1, 'Something in the sky is watching us.', 'Thunder is only noise.');
  b('work', t.diligence * 2 - 1, 'A person is what their hands have made.', 'Work is what you do so that you may rest.');
  b('family', t.empathy + t.loyalty - 1, 'Blood comes first.', 'Kin can fail you like anyone.');
  b('wealth', t.greed * 2 - 1, 'What I gather is mine.', 'A full pile beside a hungry friend is a shame.');
  b('danger', 1 - t.courage * 2, 'The world is waiting to kill us.', 'Fear kills more than wolves do.');
  b('sharing', t.empathy * 1.6 - t.greed * 0.9 - 0.2, 'We eat together or we die apart.', 'Those who do not work should not eat.');
  b('strangers', t.curiosity + t.empathy - 1, 'A stranger may be a friend not yet met.', 'Strangers bring trouble.');
  b('violence', t.temper - t.empathy, 'Some things are only settled with fists.', 'Whoever strikes first is wrong.');
  b('the_voice', t.piety * 0.9 + gauss(w) * 0.6 - 0.35, 'The Voice on the wind means us well.', 'I do not trust the Voice on the wind.');
}
export const stance = (a: Agent, topic: Agent['beliefs'][0]['topic']) => { const b = a.beliefs.find(x => x.topic === topic && x.subject === null); return b ? b.stance * (0.4 + b.confidence * 0.6) : 0; };

const GOAL_TEXT: Record<GoalKind, string> = {
  home: 'have a home of my own', partner: 'find someone to share my life with', children: 'raise children who will outlive me', lead: 'have people follow me', mastery: 'become the best at what I do', discover: 'understand something no one has understood',
  wealth: 'own more than I need', faith: 'learn what the sky wants of us', explore: 'see what lies past the edge of what we know', community: 'see everyone fed and safe', friend: 'have a true friend', revenge: 'make them answer for what they did', protect: 'keep my family safe', leave: 'find somewhere I belong', freedom: 'answer to nobody',
};
export function addGoal(w: World, a: Agent, kind: GoalKind, priority: number, extra: Partial<Goal> = {}): Goal | null {
  const old = a.goals.find(g => g.kind === kind && g.status === 'active' && g.target === extra.target); if (old) { old.priority = Math.max(old.priority, priority); if (extra.text) old.text = extra.text; return null; }
  const g: Goal = { id: w.nextId++, kind, text: extra.text ?? GOAL_TEXT[kind], priority: clamp(priority, 0, 1), progress: 0, t: w.tick, status: 'active', ...extra };
  a.goals.push(g); const act = a.goals.filter(x => x.status === 'active'); if (act.length > 5) act.sort((x, y) => x.priority - y.priority)[0].status = 'dropped';
  if (a.goals.length > 24) a.goals.splice(0, a.goals.length - 24); return g;
}
export function seedGoals(w: World, a: Agent) {
  const t = a.traits; const c: [GoalKind, number][] = [['home', 0.45], ['partner', a.partner ? 0 : 0.25 + t.sociability * 0.45], ['children', 0.1 + t.empathy * 0.3], ['lead', t.ambition * 0.95 - 0.15], ['mastery', t.diligence * 0.8], ['discover', (t.curiosity + t.creativity) * 0.45], ['wealth', t.greed * 0.8], ['faith', t.piety * 0.7], ['explore', t.curiosity * 0.7], ['community', t.empathy * 0.75], ['friend', t.sociability * 0.5], ['freedom', (1 - t.loyalty) * 0.5]];
  c.map(x => [x[0], x[1] + gauss(w) * 0.2] as [GoalKind, number]).sort((x, y) => y[1] - x[1]).slice(0, 3).forEach(([k, p]) => addGoal(w, a, k, clamp(p, 0.15, 1), k === 'mastery' ? { skill: bestSkill(a), text: `be known for ${bestSkill(a)}` } : {}));
}
export const bestSkill = (a: Agent): Skill => [...SKILLS].sort((x, y) => a.skills[y] - a.skills[x])[0];

export function rel(a: Agent, b: Id): Relationship {
  return a.rel[b] ??= { affection: 0, trust: 0, respect: 0, fear: 0, romance: 0, resentment: 0, familiarity: 0, lastTalk: -99999 };
}
export function shift(a: Agent, b: Id, d: Partial<Record<'affection' | 'trust' | 'respect' | 'fear' | 'romance' | 'resentment' | 'familiarity', number>>) {
  if (a.id === b) return; const r = rel(a, b);
  for (const k in d) { const key = k as keyof typeof d, v = d[key]!, cur = r[key], lo = key === 'affection' || key === 'trust' || key === 'respect' ? -100 : 0; const room = v > 0 ? 1 - Math.max(0, cur) / 125 : 1 + Math.min(0, cur) / 125; r[key] = clamp(cur + v * room, lo, 100); }
}
/** A single number for "how do I feel about them", used by the fallback mind and for influence. */
export const regard = (a: Agent, b: Id) => { const r = a.rel[b]; return r ? (r.affection * 0.45 + r.trust * 0.35 + r.respect * 0.25 - r.resentment * 0.55 + (r.bond ? 22 : 0) + r.romance * 0.2) / 100 : 0; };
export const compat = (a: Agent, b: Agent) => { const p = a.traits, q = b.traits; return 1 - (Math.abs(p.honesty - q.honesty) + Math.abs(p.sociability - q.sociability) * 0.6 + Math.abs(p.diligence - q.diligence) * 0.7 + Math.abs(p.empathy - q.empathy) * 0.8 + q.temper * 0.5 + Math.abs(p.piety - q.piety) * 0.4) / 2.2; };
export const isAdult = (a: Agent) => a.age >= ADULT;
export const living = (w: World) => Object.values(w.agents);
export const adults = (w: World) => Object.values(w.agents).filter(isAdult);
export const nameOf = (w: World, id: Id | null | undefined) => id == null ? 'someone' : w.agents[id]?.name ?? w.tombs.find(t => t.id === id)?.name ?? 'someone';
export const kin = (a: Agent, b: Id) => a.partner === b || a.children.includes(b) || a.parents.includes(b) || a.rel[b]?.bond === 'sibling';
export const canDiscover = (a: Agent, t: TechId) => !a.knows[t] && TECHS[t].requires.every(r => a.knows[r]);

export function makeHousehold(w: World, members: Agent[], name?: string): Household {
  const id = w.nextId++; const h: Household = { id, name: name ?? `${members[0].name}’s hearth`, members: [], home: null, agenda: { focus: 'none', text: '', by: {}, t: w.tick }, color: HUES[Object.keys(w.households).length % HUES.length] };
  w.households[id] = h; for (const m of members) joinHousehold(w, m, h); return h;
}
export function joinHousehold(w: World, a: Agent, h: Household) {
  const old = a.household != null ? w.households[a.household] : null; if (old && old.id !== h.id) { old.members = old.members.filter(m => m !== a.id); if (!old.members.length) { for (const k in w.buildings) if (w.buildings[k].household === old.id) w.buildings[k].household = h.id; if (old.home && !h.home) h.home = old.home; delete w.households[old.id]; } }
  if (!h.members.includes(a.id)) h.members.push(a.id); a.household = h.id; a.home = h.home;
}
/** Close the social world: siblings, parents and partners begin with real ties. */
export function bondFamily(a: Agent, b: Agent, kind: 'partner' | 'parent' | 'sibling') {
  const base = { affection: 45, trust: 45, respect: 12, familiarity: 70 }; shift(a, b.id, base); shift(b, a.id, base);
  if (kind === 'partner') { a.partner = b.id; b.partner = a.id; rel(a, b.id).bond = 'partner'; rel(b, a.id).bond = 'partner'; shift(a, b.id, { romance: 60 }); shift(b, a.id, { romance: 60 }); }
  else if (kind === 'parent') { rel(a, b.id).bond = 'child'; rel(b, a.id).bond = 'parent'; if (!a.children.includes(b.id)) a.children.push(b.id); if (!b.parents.includes(a.id)) b.parents.push(a.id); }
  else { rel(a, b.id).bond = 'sibling'; rel(b, a.id).bond = 'sibling'; }
}
export const rnd = rand;
