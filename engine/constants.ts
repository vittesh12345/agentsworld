import type { AnimalKind, BuildingKind, Inventory, ItemId, NodeKind, Skill, TechId } from './types';

export const SAVE_VERSION = 1;
export const TICKS_PER_SECOND = 10;     // at 1× speed
export const DAY = 900;                 // ticks per day (90 s at 1×)
export const HOUR = DAY / 24;
export const SEASON_DAYS = 2;
export const YEAR = DAY * SEASON_DAYS * 4;
export const ADULT = 14;
/** Love, children and killing are only for people this old. */
export const GROWN = 18;

export const MAP_W = 128;
export const MAP_H = 96;
export const SECTOR = 8;
export const SECTORS_X = Math.ceil(MAP_W / SECTOR);
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;

export interface ItemDef { name: string; food?: number; weight: number; value: number; spoil?: number }
export const ITEMS: Record<ItemId, ItemDef> = {
  berries: { name: 'berries', food: 10, weight: 0.4, value: 1, spoil: 0.12 },
  roots: { name: 'roots', food: 13, weight: 0.6, value: 1.3, spoil: 0.04 },
  grain: { name: 'grain', food: 9, weight: 0.4, value: 1.4, spoil: 0.01 },
  meat: { name: 'raw meat', food: 17, weight: 1, value: 2.4, spoil: 0.16 },
  fish: { name: 'fish', food: 16, weight: 0.8, value: 2, spoil: 0.18 },
  milk: { name: 'milk', food: 20, weight: 0.7, value: 2, spoil: 0.2 },
  meal: { name: 'cooked food', food: 34, weight: 0.8, value: 3.4, spoil: 0.05 },
  wood: { name: 'wood', weight: 1.2, value: 1.2 },
  stone: { name: 'stone', weight: 1.6, value: 1.2 },
  flint: { name: 'flint', weight: 0.8, value: 2 },
  fiber: { name: 'reeds', weight: 0.4, value: 1 },
  clay: { name: 'clay', weight: 1.4, value: 1.4 },
  ore: { name: 'copper ore', weight: 2, value: 4 },
  hide: { name: 'hides', weight: 1, value: 3 },
  herbs: { name: 'healing herbs', weight: 0.2, value: 3 },
  shell: { name: 'shells', weight: 0.05, value: 1 },
  axe: { name: 'stone axe', weight: 1.6, value: 8 },
  spear: { name: 'spear', weight: 1.4, value: 8 },
  pot: { name: 'clay pot', weight: 1.5, value: 7 },
  clothes: { name: 'warm clothes', weight: 1, value: 10 },
  metal: { name: 'copper', weight: 1.6, value: 14 },
  metaltools: { name: 'copper tools', weight: 1.6, value: 30 },
};
export const FOODS: ItemId[] = ['meal', 'milk', 'fish', 'meat', 'roots', 'berries', 'grain'];

export interface TechDef {
  name: string; requires: TechId[]; hard: number;
  /** labour kinds whose practice makes the insight more likely */
  inspiredBy: Record<string, number>;
  uses?: Inventory; insight: string; blurb: string;
}
export const TECHS: Record<TechId, TechDef> = {
  knapping: { name: 'stone tools', requires: [], hard: 1, inspiredBy: { flint: 4, stone: 2, hunt: 1 }, uses: { flint: 1 }, insight: 'struck two stones and saw one edge come away sharp', blurb: 'axes that cut wood faster' },
  fire: { name: 'fire', requires: [], hard: 1.2, inspiredBy: { flint: 3, wood: 2, experiment: 1 }, uses: { wood: 1 }, insight: 'caught a spark in dry grass and fed it until it lived', blurb: 'warmth, light, and safety at night' },
  shelter: { name: 'huts', requires: [], hard: 1.1, inspiredBy: { wood: 3, fiber: 2, build: 2 }, uses: { wood: 1 }, insight: 'leaned branches together and sat dry beneath them in the rain', blurb: 'a home that is not the cave' },
  fishing: { name: 'fishing', requires: [], hard: 1, inspiredBy: { drink: 0.5, fiber: 2, forage: 0.5 }, insight: 'saw how the fish wait in the slack water', blurb: 'food from the river' },
  cooking: { name: 'cooking', requires: ['fire'], hard: 0.8, inspiredBy: { hunt: 2, forage: 1, fish: 2 }, insight: 'dropped meat in the embers and found it better for it', blurb: 'food that fills twice as well' },
  spears: { name: 'spears', requires: ['knapping'], hard: 0.9, inspiredBy: { hunt: 4, wood: 1 }, uses: { flint: 1, wood: 1 }, insight: 'bound a sharp stone to a long stick', blurb: 'safer, better hunting' },
  hidework: { name: 'hide clothing', requires: ['knapping'], hard: 1, inspiredBy: { hunt: 3, craft: 2 }, uses: { hide: 1 }, insight: 'scraped a hide soft and sewed it with sinew', blurb: 'warmth in winter' },
  herbalism: { name: 'healing herbs', requires: [], hard: 1.3, inspiredBy: { herbs: 4, forage: 1, heal: 3 }, insight: 'chewed a bitter leaf and felt the fever loosen', blurb: 'cures for the sick' },
  basketry: { name: 'basket weaving', requires: [], hard: 1, inspiredBy: { fiber: 4, forage: 1 }, uses: { fiber: 2 }, insight: 'wove reeds until they held water, nearly', blurb: 'carry more at once' },
  storage: { name: 'food stores', requires: ['shelter'], hard: 1, inspiredBy: { store: 3, build: 2, forage: 0.5 }, insight: 'found that food kept dry and raised off the ground does not rot', blurb: 'storehouses' },
  farming: { name: 'farming', requires: [], hard: 2, inspiredBy: { grain: 4, forage: 0.7, experiment: 1 }, uses: { grain: 2 }, insight: 'saw new shoots where last season’s grain was spilled', blurb: 'planting instead of searching' },
  taming: { name: 'taming animals', requires: [], hard: 2, inspiredBy: { hunt: 2, watch: 2, forage: 0.3 }, insight: 'held out grain and a goat took it from the hand', blurb: 'animals that stay' },
  husbandry: { name: 'herding', requires: ['taming', 'shelter'], hard: 1.2, inspiredBy: { herd: 4 }, insight: 'noticed that penned animals bear young without fear', blurb: 'pens, milk, and breeding' },
  pottery: { name: 'pottery', requires: ['fire'], hard: 1.3, inspiredBy: { clay: 4, cook: 2, craft: 1 }, uses: { clay: 1 }, insight: 'raked the fire and found the clay beneath gone hard as stone', blurb: 'pots that keep food' },
  carpentry: { name: 'timber houses', requires: ['shelter', 'knapping'], hard: 1.5, inspiredBy: { build: 4, wood: 2 }, uses: { wood: 3 }, insight: 'notched two logs so that they locked', blurb: 'real houses and workshops' },
  weaving: { name: 'weaving cloth', requires: ['basketry'], hard: 1.5, inspiredBy: { fiber: 3, craft: 3 }, uses: { fiber: 3 }, insight: 'twisted fibre into thread and crossed it over itself', blurb: 'cloth and finer clothes' },
  roads: { name: 'laid roads', requires: ['knapping'], hard: 1.6, inspiredBy: { stone: 3, build: 2, trade: 1 }, uses: { stone: 1 }, insight: 'set flat stones where everyone’s feet had made mud', blurb: 'quicker walking' },
  masonry: { name: 'stone building', requires: ['carpentry'], hard: 2, inspiredBy: { stone: 4, build: 4 }, uses: { stone: 3 }, insight: 'stacked cut stone so that its own weight held it', blurb: 'halls and stone houses' },
  wells: { name: 'wells', requires: ['masonry'], hard: 1.3, inspiredBy: { stone: 2, build: 2, drink: 0.5 }, uses: { stone: 2 }, insight: 'dug until the ground wept', blurb: 'water at the doorstep' },
  plough: { name: 'the plough', requires: ['husbandry', 'farming', 'carpentry'], hard: 1.8, inspiredBy: { farm: 4, herd: 3 }, uses: { wood: 3 }, insight: 'let the ox drag the digging stick', blurb: 'bigger harvests' },
  irrigation: { name: 'irrigation', requires: ['farming'], hard: 2, inspiredBy: { farm: 4 }, insight: 'cut a channel and watched the river come to the seeds', blurb: 'crops that survive drought' },
  smelting: { name: 'smelting copper', requires: ['pottery'], hard: 2.2, inspiredBy: { ore: 4, craft: 2, cook: 1 }, uses: { ore: 1, wood: 2 }, insight: 'saw green stone weep bright metal in a hot kiln', blurb: 'copper' },
  toolsmithing: { name: 'copper tools', requires: ['smelting'], hard: 1.5, inspiredBy: { craft: 4, ore: 2 }, uses: { metal: 1 }, insight: 'hammered the metal while it glowed and it kept its edge', blurb: 'the finest tools' },
  writing: { name: 'writing', requires: ['pottery'], hard: 2.6, inspiredBy: { trade: 4, teach: 3, store: 1 }, uses: { clay: 1 }, insight: 'pressed marks in clay so that a debt could not be forgotten', blurb: 'records that outlive memory' },
};
export const TECH_IDS = Object.keys(TECHS) as TechId[];

export interface BuildingDef { name: string; w: number; h: number; cost: Inventory; work: number; needs: TechId | null; sleeps?: number; shelter?: number; public?: boolean; blurb: string }
export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  campfire: { name: 'fire pit', w: 1, h: 1, cost: { wood: 3, stone: 2 }, work: 40, needs: 'fire', public: true, blurb: 'warmth and a place to gather' },
  hut: { name: 'hut', w: 2, h: 2, cost: { wood: 9, fiber: 3 }, work: 170, needs: 'shelter', sleeps: 4, shelter: 68, blurb: 'a small home' },
  house: { name: 'timber house', w: 3, h: 2, cost: { wood: 20, stone: 5, fiber: 4 }, work: 380, needs: 'carpentry', sleeps: 7, shelter: 88, blurb: 'a proper home' },
  stonehouse: { name: 'stone house', w: 3, h: 3, cost: { wood: 14, stone: 24, clay: 4 }, work: 620, needs: 'masonry', sleeps: 9, shelter: 100, blurb: 'a home of standing' },
  storehouse: { name: 'storehouse', w: 3, h: 2, cost: { wood: 14, fiber: 3 }, work: 260, needs: 'storage', public: true, blurb: 'keeps the common food from rotting' },
  field: { name: 'field', w: 3, h: 3, cost: {}, work: 110, needs: 'farming', blurb: 'a planted plot' },
  pen: { name: 'animal pen', w: 4, h: 3, cost: { wood: 11 }, work: 170, needs: 'husbandry', blurb: 'holds a herd' },
  workshop: { name: 'workshop', w: 3, h: 2, cost: { wood: 14, stone: 6 }, work: 320, needs: 'carpentry', blurb: 'better and faster crafting' },
  smithy: { name: 'smithy', w: 3, h: 2, cost: { wood: 10, stone: 14, clay: 4 }, work: 420, needs: 'smelting', blurb: 'works copper' },
  market: { name: 'market', w: 4, h: 3, cost: { wood: 14, stone: 6 }, work: 360, needs: 'carpentry', public: true, blurb: 'a place to trade' },
  shrine: { name: 'shrine', w: 2, h: 2, cost: { stone: 12, wood: 3 }, work: 260, needs: null, public: true, blurb: 'a holy place' },
  hall: { name: 'council hall', w: 4, h: 3, cost: { wood: 24, stone: 16 }, work: 640, needs: 'carpentry', public: true, blurb: 'where the people decide' },
  school: { name: 'school', w: 3, h: 2, cost: { wood: 18, stone: 6 }, work: 400, needs: 'carpentry', public: true, blurb: 'where the young learn' },
  well: { name: 'well', w: 1, h: 1, cost: { stone: 10 }, work: 200, needs: 'wells', public: true, blurb: 'water at hand' },
};

export interface RecipeDef { out: ItemId; n: number; from: Inventory; ticks: number; needs: TechId; at?: 'fire' | 'workshop' | 'smithy' }
export const RECIPES: RecipeDef[] = [
  { out: 'axe', n: 1, from: { flint: 1, wood: 1 }, ticks: 45, needs: 'knapping' },
  { out: 'spear', n: 1, from: { flint: 1, wood: 1 }, ticks: 45, needs: 'spears' },
  { out: 'clothes', n: 1, from: { hide: 2 }, ticks: 60, needs: 'hidework' },
  { out: 'clothes', n: 1, from: { fiber: 5 }, ticks: 60, needs: 'weaving' },
  { out: 'pot', n: 1, from: { clay: 2 }, ticks: 50, needs: 'pottery', at: 'fire' },
  { out: 'metal', n: 1, from: { ore: 2, wood: 2 }, ticks: 80, needs: 'smelting', at: 'fire' },
  { out: 'metaltools', n: 1, from: { metal: 1, wood: 1 }, ticks: 80, needs: 'toolsmithing', at: 'smithy' },
];

export const NODE_YIELD: Record<NodeKind, { item: ItemId; labour: string; skill: Skill; ticks: number; per: number; regrowDays: number; verb: string }> = {
  tree: { item: 'wood', labour: 'wood', skill: 'building', ticks: 14, per: 1.5, regrowDays: 10, verb: 'cutting wood' },
  berry: { item: 'berries', labour: 'forage', skill: 'foraging', ticks: 10, per: 2.3, regrowDays: 1.6, verb: 'picking berries' },
  root: { item: 'roots', labour: 'forage', skill: 'foraging', ticks: 12, per: 1.8, regrowDays: 2.2, verb: 'digging roots' },
  wildgrain: { item: 'grain', labour: 'grain', skill: 'foraging', ticks: 10, per: 2.1, regrowDays: 3, verb: 'gathering wild grain' },
  herb: { item: 'herbs', labour: 'herbs', skill: 'healing', ticks: 14, per: 1, regrowDays: 3, verb: 'picking herbs' },
  reed: { item: 'fiber', labour: 'fiber', skill: 'crafting', ticks: 10, per: 1.5, regrowDays: 2, verb: 'cutting reeds' },
  rock: { item: 'stone', labour: 'stone', skill: 'building', ticks: 16, per: 1.2, regrowDays: 40, verb: 'breaking stone' },
  flint: { item: 'flint', labour: 'flint', skill: 'crafting', ticks: 16, per: 1, regrowDays: 30, verb: 'looking for flint' },
  clay: { item: 'clay', labour: 'clay', skill: 'crafting', ticks: 14, per: 1.2, regrowDays: 12, verb: 'digging clay' },
  ore: { item: 'ore', labour: 'ore', skill: 'crafting', ticks: 24, per: 1, regrowDays: 60, verb: 'breaking green ore' },
  shell: { item: 'shell', labour: 'shell', skill: 'foraging', ticks: 9, per: 2, regrowDays: 3, verb: 'collecting shells' },
  fishing: { item: 'fish', labour: 'fish', skill: 'fishing', ticks: 24, per: 1.5, regrowDays: 1, verb: 'fishing' },
};

export const ANIMALS: Record<AnimalKind, { name: string; hp: number; speed: number; meat: number; hide: number; danger: number; tame: number; herd: number; wary: number; breedDays: number; max: number }> = {
  rabbit: { name: 'rabbit', hp: 1, speed: 0.3, meat: 2, hide: 0, danger: 0, tame: 0, herd: 3, wary: 4, breedDays: 3, max: 16 },
  deer: { name: 'deer', hp: 3, speed: 0.33, meat: 6, hide: 2, danger: 0.02, tame: 0, herd: 5, wary: 6, breedDays: 6, max: 18 },
  boar: { name: 'boar', hp: 4, speed: 0.22, meat: 6, hide: 1, danger: 0.18, tame: 0.25, herd: 3, wary: 3, breedDays: 7, max: 9 },
  goat: { name: 'goat', hp: 2, speed: 0.24, meat: 4, hide: 1, danger: 0.02, tame: 0.75, herd: 5, wary: 3.5, breedDays: 6, max: 14 },
  aurochs: { name: 'aurochs', hp: 7, speed: 0.2, meat: 12, hide: 4, danger: 0.3, tame: 0.35, herd: 4, wary: 3, breedDays: 9, max: 10 },
  wolf: { name: 'wolf', hp: 4, speed: 0.3, meat: 2, hide: 1, danger: 0.5, tame: 0.2, herd: 3, wary: 2, breedDays: 10, max: 6 },
  bear: { name: 'bear', hp: 10, speed: 0.22, meat: 10, hide: 4, danger: 0.7, tame: 0, herd: 1, wary: 1, breedDays: 30, max: 2 },
};

export const JOBS: Record<string, string> = {
  forage: 'forager', wood: 'woodcutter', stone: 'stonecutter', hunt: 'hunter', fish: 'fisher', grain: 'gleaner', fiber: 'reed cutter', flint: 'flint seeker', herbs: 'herb gatherer',
  clay: 'clay digger', ore: 'miner', craft: 'toolmaker', cook: 'cook', build: 'builder', farm: 'farmer', herd: 'herder', heal: 'healer', teach: 'teacher', trade: 'merchant',
  preach: 'priest', guard: 'warrior', explore: 'scout', experiment: 'inventor', lead: 'leader', shell: 'shell gatherer', steal: 'thief', smith: 'smith',
};
export const HUES = ['#c8553d', '#2f8f83', '#d49a2a', '#5b6fb5', '#a8476f', '#5f8f3a', '#8a5a9c', '#c47a2c', '#3c7fa6', '#9c4a3a', '#6b7a2f', '#b0637f'];
