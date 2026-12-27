/** Every type here is plain JSON: the whole world can be saved with JSON.stringify. */

export type Id = number;

export const TRAITS = [
  'courage', 'curiosity', 'creativity', 'intelligence', 'empathy', 'ambition',
  'sociability', 'honesty', 'temper', 'diligence', 'piety', 'greed', 'loyalty',
] as const;
export type Trait = (typeof TRAITS)[number];
export type Traits = Record<Trait, number>;

export const NEEDS = [
  'food', 'water', 'rest', 'warmth', 'safety', 'shelter', 'social', 'status', 'purpose', 'belonging',
] as const;
/** Needs are stored as *satisfaction*: 100 = fully met, 0 = desperate. */
export type Need = (typeof NEEDS)[number];
export type Needs = Record<Need, number>;

export const SKILLS = [
  'foraging', 'hunting', 'fishing', 'crafting', 'building', 'farming',
  'herding', 'cooking', 'healing', 'speaking', 'teaching', 'fighting', 'trading',
] as const;
export type Skill = (typeof SKILLS)[number];

export type ItemId =
  | 'berries' | 'roots' | 'grain' | 'meat' | 'fish' | 'milk' | 'meal'
  | 'wood' | 'stone' | 'flint' | 'fiber' | 'clay' | 'ore' | 'hide' | 'herbs' | 'shell'
  | 'axe' | 'spear' | 'pot' | 'clothes' | 'metal' | 'metaltools';
export type Inventory = Partial<Record<ItemId, number>>;

export type TechId =
  | 'fire' | 'cooking' | 'knapping' | 'spears' | 'fishing' | 'shelter' | 'hidework' | 'herbalism'
  | 'basketry' | 'farming' | 'taming' | 'husbandry' | 'pottery' | 'carpentry' | 'storage'
  | 'weaving' | 'roads' | 'masonry' | 'wells' | 'plough' | 'irrigation' | 'smelting' | 'toolsmithing' | 'writing'
  | 'ironworking' | 'milling' | 'castles' | 'printing' | 'steam' | 'medicine' | 'electricity' | 'engines' | 'computing' | 'internet' | 'solar' | 'robotics' | 'fusion' | 'antigravity' | 'starflight';

/** Social inventions. They exist only once an agent proposes one and others go along. */
export type InstitutionKind = 'council' | 'currency' | 'market' | 'faith' | 'school' | 'guild' | 'watch' | 'festival';
export type LawKind = 'share_food' | 'no_theft' | 'no_violence' | 'work_duty' | 'tax' | 'protect_wilds' | 'welcome_strangers' | 'custom';

export type BuildingKind =
  | 'campfire' | 'hut' | 'house' | 'stonehouse' | 'storehouse' | 'field' | 'pen' | 'workshop'
  | 'smithy' | 'market' | 'shrine' | 'hall' | 'school' | 'well'
  | 'windmill' | 'castle' | 'factory' | 'arcade' | 'tower' | 'fusionplant' | 'spaceport';

export type AnimalKind = 'rabbit' | 'deer' | 'boar' | 'goat' | 'aurochs' | 'wolf' | 'bear';
export type NodeKind = 'tree' | 'berry' | 'root' | 'wildgrain' | 'herb' | 'reed' | 'rock' | 'flint' | 'clay' | 'ore' | 'shell' | 'fishing';

export interface Appearance {
  skin: string; hair: string; hairStyle: number; beard: boolean; build: number; height: number;
  tunic: string; trim: string; paint: number;
}

export interface Relationship {
  affection: number; trust: number; respect: number; fear: number; romance: number; resentment: number; // -100..100 / 0..100
  familiarity: number; lastTalk: number;
  bond?: 'parent' | 'child' | 'sibling' | 'partner';
}

export type MemoryKind = 'event' | 'talk' | 'work' | 'gift' | 'harm' | 'discovery' | 'loss' | 'joy' | 'promise' | 'crime' | 'reflection' | 'rumor' | 'politics' | 'omen';
export interface Memory {
  id: Id; t: number; text: string; kind: MemoryKind; about: Id[];
  emotion: number;      // -1..1
  importance: number;   // 0..10
  strength: number;     // 0..1, fades
  source: 'lived' | 'heard' | 'thought';
  credibility: number;  // 0..1
  recalled: number;
}

export type BeliefTopic = 'leaders' | 'faith' | 'work' | 'family' | 'wealth' | 'danger' | 'sharing' | 'strangers' | 'violence' | 'the_voice' | 'person';
export interface Belief { topic: BeliefTopic; subject: Id | null; text: string; stance: number; confidence: number; t: number }

export interface Promise_ { id: Id; to: Id; from: Id; what: 'help_build' | 'repay_food' | 'support' | 'marry' | 'wage' | 'peace'; text: string; due: number; amount?: number; item?: ItemId; target?: Id; status: 'open' | 'kept' | 'broken' | 'released' }

export type GoalKind = 'home' | 'partner' | 'children' | 'lead' | 'mastery' | 'discover' | 'wealth' | 'faith' | 'explore' | 'community' | 'friend' | 'revenge' | 'protect' | 'leave' | 'freedom';
export interface Goal { id: Id; kind: GoalKind; text: string; target?: Id; skill?: Skill; tech?: TechId; priority: number; progress: number; t: number; status: 'active' | 'done' | 'dropped' }

export type Topic =
  | 'chat' | 'gossip' | 'teach' | 'learn' | 'ask_food' | 'give' | 'trade' | 'hire' | 'ask_help' | 'court' | 'union'
  | 'apologise' | 'confront' | 'threaten' | 'seek_support' | 'oppose_leader' | 'recruit_clan' | 'preach' | 'pitch' | 'warn' | 'share_map' | 'comfort' | 'forgive' | 'task';

export type Act =
  | 'gather' | 'hunt' | 'fish' | 'build' | 'deliver' | 'craft' | 'cook' | 'plant' | 'tend' | 'harvest' | 'tame' | 'milk' | 'slaughter'
  | 'eat' | 'drink' | 'sleep' | 'rest' | 'warm' | 'store' | 'take' | 'steal' | 'experiment' | 'scout' | 'pray' | 'play' | 'heal' | 'mourn'
  | 'guard' | 'talk' | 'attack' | 'pave' | 'found' | 'conceive' | 'judge' | 'study' | 'depart' | 'assemble' | 'dance' | 'levy' | 'share_out';

export interface Step {
  t: 'goto' | 'chase' | 'work';
  x?: number; y?: number; r?: number;
  agent?: Id; animal?: Id;
  act?: Act; ticks?: number; reps?: number;
  node?: Id; building?: Id; item?: ItemId; n?: number; tech?: TechId; topic?: Topic; kind?: string; text?: string; home?: Id; other?: Id;
  elapsed?: number; tries?: number;
}

export interface Plan {
  optionId: string; kind: string; intention: string; steps: Step[]; at: number; started: number;
  source: MindSource; target?: Id; opening?: string; sincere?: boolean; before: { needs: Needs; wealth: number }; notes: string[]; outcome?: string;
}

/** Who produced a decision. `fallback` is a local scoring system, not a language model, and is always labelled so. `you` is the player, living as one of the people. */
export type MindSource = 'claude' | 'local' | 'fallback' | 'you';
/** Something the agent has decided to do later. It survives interruptions, sleep and saves. */
export interface AgendaItem { kind: string; target?: Id; text: string; t: number; tries: number; why?: string; notBefore?: number; source?: MindSource; model?: string }

export interface DecisionRecord {
  t: number; source: MindSource; reason: string; thought: string; intention: string; kind: string;
  options: { label: string; score: number; why: string; chosen: boolean }[];
  plan: string[]; said?: string; sincere?: boolean; outcome?: string; model?: string;
  confidence: number; emotion: string; changes: string[]; ms?: number; retried?: boolean; note?: string; private?: boolean;
}
export interface TimelineEntry { t: number; text: string; kind: string; big?: boolean }

export interface Agent {
  id: Id; name: string; sex: 'f' | 'm'; age: number; born: number; appearance: Appearance;
  traits: Traits; temperament: string; backstory: string; chronotype: number;
  needs: Needs; health: number; ill: number; pregnant: { by: Id; due: number } | null;
  x: number; y: number; facing: 1 | -1; path: number[]; pathI: number; stuck: number;
  inv: Inventory; skills: Record<Skill, number>; knows: Partial<Record<TechId, number>>; ideas: Partial<Record<TechId, number>>;
  known: Record<number, 1>;
  rel: Record<Id, Relationship>; memories: Memory[]; beliefs: Belief[]; promises: Promise_[]; goals: Goal[];
  exp: Record<string, { n: number; v: number }>;
  plan: Plan | null; agenda: AgendaItem[]; nextThink: number; thinkReason: string; pondering: boolean; ponderKey: number;
  mind: { source: MindSource; model?: string } | null; emotion: string; confidence: number;
  act: Act | 'walk' | 'idle'; carrying: ItemId | null; bubble: { text: string; until: number; kind: 'say' | 'think' | 'shout' } | null;
  convo: Id | null; assembly: Id | null;
  thought: string; decisions: DecisionRecord[]; timeline: TimelineEntry[]; labour: Record<string, number>; job: string; jobSince: number;
  household: Id | null; home: Id | null; clan: Id | null; parents: Id[]; children: Id[]; partner: Id | null;
  supports: Id | null; faith: Id | null; usesMoney: boolean; contract: { employer: Id; building: Id; pay: number; item: ItemId; until: number; done: number } | null;
  crimes: number; shunned: number; mourning: number; lastReflect: number; alive: boolean;
  shortTerm: string[]; lastHarm?: string; lastFail?: string;
}

export interface Tomb { id: Id; name: string; sex: 'f' | 'm'; age: number; t: number; cause: string; x: number; y: number; timeline: TimelineEntry[]; parents: Id[]; children: Id[]; gone?: boolean }

export interface ResourceNode { id: Id; kind: NodeKind; x: number; y: number; amount: number; max: number; v: number; regrowAt: number }

export interface Animal {
  id: Id; kind: AnimalKind; x: number; y: number; hx: number; hy: number; tx: number; ty: number; hp: number; facing: 1 | -1;
  mood: 'graze' | 'walk' | 'flee' | 'stalk' | 'rest'; until: number; female: boolean; young: number;
  owner: Id | null; pen: Id | null; trust: number; hunted: number; /** how winded it is from running, in ticks */ wind?: number; lastMilk: number; prey: Id | null;
}

export interface Crop { stage: 'cleared' | 'growing' | 'ripe' | 'failed'; growth: number; health: number; tended: number; planted: number }
export interface Building {
  id: Id; kind: BuildingKind; x: number; y: number; w: number; h: number; progress: number; delivered: Inventory; done: boolean;
  owner: Id | null; household: Id | null; public: boolean; name?: string; stock: Inventory; crop?: Crop; fuel: number; started: number; finished: number; builders: Record<Id, number>; wear: number; institution?: Id;
}

export interface Household { id: Id; name: string; members: Id[]; home: Id | null; agenda: Agenda; color: string }
export interface Clan { id: Id; name: string; founder: Id; members: Id[]; color: string; creed: string; founded: number; agenda: Agenda }
export interface Agenda { focus: 'food' | 'shelter' | 'growth' | 'wealth' | 'defense' | 'learning' | 'faith' | 'none'; text: string; by: Record<string, number>; t: number }

export interface Institution { id: Id; kind: InstitutionKind; name: string; founder: Id; head: Id | null; members: Id[]; founded: number; charter: string; building: Id | null; strength: number }
export interface Law { id: Id; kind: LawKind; text: string; proposer: Id | 'voice'; t: number; yes: Id[]; no: Id[]; passed: boolean; active: boolean; broken: number }

export interface ConvoLine { by: Id; text: string; t: number; source?: MindSource }
export interface Convo {
  id: Id; a: Id; b: Id; topic: Topic; lines: ConvoLine[]; turn: number; nextAt: number; x: number; y: number; started: number;
  args: { item?: ItemId; n?: number; tech?: TechId; give?: ItemId; giveN?: number; about?: Id; memory?: Id; building?: Id; idea?: string; lie?: boolean; text?: string; pay?: number; job?: string };
  stance: Stance | null; waiting: boolean; waitKey: number; opening?: string; sincereA: boolean; sincereB: boolean; phase?: 'reply' | 'close' | 'reply2' | 'end'; source?: MindSource; model?: string;
}
export type Stance = 'accept' | 'refuse' | 'counter' | 'evade' | 'hostile';

export interface Assembly {
  id: Id; caller: Id | 'voice'; x: number; y: number; phase: 'gather' | 'debate' | 'vote' | 'done'; until: number; attendees: Id[]; spoke: Id[];
  law?: Law; idea?: { kind: InstitutionKind; name: string; text: string; founder: Id }; accused?: { id: Id; crime: string }; /** someone asks to be followed */ lead?: { id: Id; text: string }; next: number; title: string; festival?: boolean; whisper?: boolean; yes?: Id[]; no?: Id[]; asked?: Id[]; heard?: Id[];
}

export type EventKind =
  | 'birth' | 'death' | 'discovery' | 'argument' | 'trade' | 'crime' | 'union' | 'politics' | 'invention' | 'construction'
  | 'migration' | 'disaster' | 'faith' | 'animal' | 'harvest' | 'friendship' | 'fight' | 'law' | 'voice' | 'learning' | 'era';
export interface WorldEvent { id: Id; t: number; kind: EventKind; text: string; agents: Id[]; x: number; y: number; weight: number; clip?: boolean }

/** Water the Voice left on the ground: so many drinks, until it dries up. */
export interface Pool { id: Id; x: number; y: number; left: number; until: number }
export interface Zone { id: Id; kind: 'farm' | 'homes' | 'sacred' | 'keepout'; x: number; y: number; r: number; t: number }
/** What the player has done. Agents perceive it as an omen or a whisper, never as a command. */
export interface Whisper { id: Id; t: number; until: number; kind: 'priority' | 'explore' | 'law' | 'support' | 'project' | 'gift' | 'water' | 'idea' | 'zone'; text: string; focus?: Agenda['focus']; agent?: Id; building?: BuildingKind; tech?: TechId; x?: number; y?: number; law?: LawKind; heard: Record<Id, 'heeded' | 'ignored' | 'misread' | 'resented'> }

export interface Stat { t: number; pop: number; food: number; mood: number; homes: number; techs: number; wealthGap: number; trades: number }

export interface World {
  v: number; seed: number; tick: number; rng: number; nextId: number; w: number; h: number;
  cave: { x: number; y: number }; center: { x: number; y: number };
  nodes: Record<Id, ResourceNode>; animals: Record<Id, Animal>; agents: Record<Id, Agent>; tombs: Tomb[]; buildings: Record<Id, Building>;
  households: Record<Id, Household>; clans: Record<Id, Clan>; institutions: Record<Id, Institution>; laws: Law[];
  convos: Record<Id, Convo>; assembly: Assembly | null; zones: Zone[]; whispers: Whisper[]; pools?: Pool[]; /** how many times faster than usual people learn, discover and build */ learning?: number;
  events: WorldEvent[]; stats: Stat[]; wear: Record<number, number>; roads: Record<number, 1>;
  leader: Id | null; leaderSince: number; leaderTitle: string; polity: Agenda; caveStock: Inventory; treasury: number;
  era: string; /** which of AGES they live in */ age?: number; settlement: string; discovered: Partial<Record<TechId, { by: Id; name: string; t: number }>>;
  prices: Partial<Record<ItemId, { v: number; n: number; t: number }>>; tradeCount: number; weather: { kind: 'clear' | 'rain' | 'snow' | 'storm' | 'drought'; until: number };
  popCap: number; counters: Record<string, number>;
  /** The one person the player lives as. On autopilot, or while no page is open, that person thinks for themself again. */
  player?: { id: Id; auto: boolean; away: boolean; wish: string; /** tick of the last thing the player did */ last: number; /** tick when danger last interrupted them */ alarm: number };
}
