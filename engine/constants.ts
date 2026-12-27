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
  toolsmithing: { name: 'copper tools', requires: ['smelting'], hard: 1.5, inspiredBy: { craft: 4, ore: 2 }, uses: { ore: 1, wood: 1 }, insight: 'hammered the metal while it glowed and it kept its edge', blurb: 'the finest tools' },
  writing: { name: 'writing', requires: ['pottery'], hard: 2.6, inspiredBy: { trade: 4, teach: 3, store: 1 }, uses: { clay: 1 }, insight: 'pressed marks in clay so that a debt could not be forgotten', blurb: 'records that outlive memory' },
  ironworking: { name: 'ironworking', requires: ['toolsmithing'], hard: 1.6, inspiredBy: { ore: 3, smith: 4, craft: 2, wood: 1 }, uses: { ore: 1, wood: 2 }, insight: 'blew the fire hotter than ever before and drew iron from the red stone', blurb: 'bows, ploughshares and steel edges' },
  milling: { name: 'windmills', requires: ['farming', 'carpentry'], hard: 1.6, inspiredBy: { farm: 3, grain: 3, build: 2 }, uses: { wood: 2 }, insight: 'hung sails on a wheel and let the wind grind the grain', blurb: 'flour without sore arms' },
  castles: { name: 'castle building', requires: ['masonry'], hard: 1.7, inspiredBy: { stone: 4, build: 3, guard: 2 }, uses: { stone: 3 }, insight: 'raised a wall so high that no one could climb it', blurb: 'towers and strong walls' },
  printing: { name: 'printing', requires: ['writing', 'milling'], hard: 1.7, inspiredBy: { teach: 3, craft: 3, trade: 2 }, uses: { wood: 1 }, insight: 'inked carved letters and pressed the same page a hundred times', blurb: 'books, and ideas that travel' },
  steam: { name: 'steam engines', requires: ['ironworking'], hard: 1.9, inspiredBy: { ore: 2, smith: 3, cook: 2, craft: 2 }, uses: { ore: 1, wood: 2 }, insight: 'saw steam lift a heavy lid, and made it turn a wheel', blurb: 'factories and machines' },
  medicine: { name: 'medicine', requires: ['herbalism', 'printing'], hard: 1.8, inspiredBy: { heal: 4, herbs: 3 }, uses: { herbs: 1 }, insight: 'found what makes people sick, too small to see', blurb: 'far less sickness' },
  electricity: { name: 'electricity', requires: ['steam'], hard: 1.9, inspiredBy: { experiment: 3, craft: 3, smith: 2 }, uses: { ore: 1 }, insight: 'spun a magnet in a coil and lit a room', blurb: 'light at night' },
  engines: { name: 'motor cars', requires: ['steam'], hard: 1.8, inspiredBy: { craft: 3, smith: 3, explore: 2 }, uses: { ore: 1 }, insight: 'put a small engine on four wheels and drove it down the road', blurb: 'cars and tractors' },
  computing: { name: 'computers', requires: ['electricity', 'printing'], hard: 2, inspiredBy: { experiment: 3, teach: 3, trade: 1 }, uses: { ore: 1 }, insight: 'taught a machine to follow a list of instructions', blurb: 'games, sums and letters on a screen' },
  internet: { name: 'the internet', requires: ['computing'], hard: 1.9, inspiredBy: { teach: 3, trade: 3, experiment: 2 }, uses: { ore: 1 }, insight: 'joined the machines together so that anyone could ask anyone anything', blurb: 'phones, and news in an instant' },
  solar: { name: 'solar power', requires: ['electricity'], hard: 1.8, inspiredBy: { farm: 1, craft: 3, build: 2 }, uses: { stone: 1 }, insight: 'laid dark glass on a roof and drew power from the sun', blurb: 'clean power on every roof' },
  robotics: { name: 'robots', requires: ['internet', 'engines'], hard: 2, inspiredBy: { craft: 3, experiment: 3, build: 2 }, uses: { ore: 2 }, insight: 'built a helper that learned the work by watching', blurb: 'helpers for heavy work' },
  fusion: { name: 'fusion power', requires: ['solar'], hard: 2.1, inspiredBy: { experiment: 4, smith: 2 }, uses: { ore: 2 }, insight: 'held a tiny star inside a ring and it kept burning', blurb: 'power without end' },
  antigravity: { name: 'hover drives', requires: ['fusion'], hard: 2.2, inspiredBy: { experiment: 4, explore: 2 }, uses: { ore: 2 }, insight: 'switched on a plate and watched it hang in the air', blurb: 'cars that float' },
  starflight: { name: 'starflight', requires: ['fusion', 'robotics'], hard: 2.3, inspiredBy: { explore: 4, experiment: 3 }, uses: { ore: 2 }, insight: 'left the sky behind and came home to tell of it', blurb: 'ships to other worlds' },
};
/** The ages a people can live through. Each begins once all its key crafts have been found. */
export interface AgeDef { name: string; short: string; blurb: string; keys: TechId[]; /** great works of the age */ works: BuildingKind[]; /** how much faster work goes */ pace: number; /** how much faster people travel */ legs: number; /** how often people fall sick or die of age, against the stone age */ frail: number; /** how people of the age talk */ talk: string }
export const AGES: AgeDef[] = [
  { name: 'the Stone Age', short: 'Stone Age', blurb: 'fire, flint and the cave', keys: [], works: [], pace: 1, legs: 1, frail: 1, talk: 'as someone who has never seen a town, a machine or a book. No modern words' },
  { name: 'the Metal Age', short: 'Metal Age', blurb: 'copper tools and the first writing', keys: ['smelting', 'toolsmithing'], works: ['smithy'], pace: 1.1, legs: 1, frail: 1, talk: 'as a villager of the first copper age, who has never seen a machine or a printed book. No modern words' },
  { name: 'the Medieval Age', short: 'Medieval Age', blurb: 'castles, windmills and iron', keys: ['ironworking', 'milling', 'castles'], works: ['windmill', 'castle'], pace: 1.25, legs: 1.05, frail: 0.9, talk: 'as a plain-spoken villager of the Middle Ages would. You know castles, mills, iron and lords, and nothing later' },
  { name: 'the Age of Steam', short: 'Age of Steam', blurb: 'factories, printed books and engines', keys: ['printing', 'steam'], works: ['factory'], pace: 1.5, legs: 1.1, frail: 0.65, talk: 'as someone of the 1800s would. You know steam, factories, newspapers and trains, and nothing later' },
  { name: 'the 1990s', short: '1990s', blurb: 'cars, electric light and home computers', keys: ['electricity', 'engines', 'computing'], works: ['arcade'], pace: 1.8, legs: 1.25, frail: 0.4, talk: 'as someone in the 1990s would. You know cars, television, cassettes and home computers, but not smartphones' },
  { name: 'the present day', short: 'Present day', blurb: 'phones, the internet and solar roofs', keys: ['internet', 'solar'], works: ['tower'], pace: 2, legs: 1.3, frail: 0.3, talk: 'as someone living today would. You know phones, the internet and solar power' },
  { name: 'the Near Future', short: 'Near Future', blurb: 'robot helpers and fusion power', keys: ['robotics', 'fusion'], works: ['fusionplant'], pace: 2.4, legs: 1.4, frail: 0.15, talk: 'as someone fifty years after today would. Robots and fusion power are ordinary to you' },
  { name: 'the Far Future', short: 'Far Future', blurb: 'floating cars and ships to the stars', keys: ['antigravity', 'starflight'], works: ['spaceport'], pace: 3, legs: 1.5, frail: 0.06, talk: 'as someone centuries after today would. Starships and floating cars are ordinary to you' },
];
/** The age each craft belongs to. */
export const TECH_AGE = Object.fromEntries((Object.keys(TECHS) as TechId[]).map(t => [t, t === 'writing' ? 1 : t === 'medicine' ? 3 : Math.max(0, AGES.findIndex(a => a.keys.includes(t)))])) as Record<TechId, number>;
/** The same thing goes by a different name in a later age. */
const LATER: Record<string, [number, string][]> = {
  spear: [[2, 'bow'], [3, 'rifle'], [6, 'stun beam']], axe: [[2, 'iron axe'], [3, 'steel axe'], [4, 'chainsaw'], [6, 'laser cutter']], metaltools: [[2, 'iron tools'], [3, 'steel tools'], [4, 'power tools'], [6, 'smart tools']], clothes: [[7, 'smart suit']],
  hut: [[2, 'cottage'], [4, 'small house'], [6, 'living pod']], house: [[2, 'half-timbered house'], [3, 'brick house'], [4, 'family house'], [5, 'modern house'], [6, 'smart home']], stonehouse: [[2, 'manor'], [3, 'town house'], [4, 'villa'], [5, 'glass villa'], [6, 'dome home']], storehouse: [[2, 'barn'], [3, 'warehouse'], [4, 'supermarket']], smithy: [[3, 'metal works'], [6, 'printer hall']], workshop: [[4, 'garage'], [6, 'maker lab']], hall: [[4, 'town hall'], [7, 'council dome']],
};
const nameIn = (k: string, plain: string, age = 0) => { let n = plain; for (const [g, s] of LATER[k] ?? []) if (age >= g) n = s; return n; };
export const bName = (k: BuildingKind, age?: number) => nameIn(k, BUILDINGS[k].name, age);
export const iName = (k: ItemId, age?: number) => nameIn(k, ITEMS[k].name, age);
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
  windmill: { name: 'windmill', w: 2, h: 2, cost: { wood: 16, stone: 8 }, work: 380, needs: 'milling', public: true, blurb: 'work goes faster for everyone' },
  castle: { name: 'castle', w: 4, h: 3, cost: { stone: 34, wood: 10 }, work: 760, needs: 'castles', public: true, blurb: 'everyone feels safer near it' },
  factory: { name: 'factory', w: 4, h: 3, cost: { stone: 24, wood: 12, clay: 6 }, work: 720, needs: 'steam', public: true, blurb: 'work goes faster for everyone' },
  arcade: { name: 'arcade', w: 3, h: 2, cost: { stone: 14, wood: 12 }, work: 480, needs: 'computing', public: true, blurb: 'company and games, so fewer people are lonely' },
  tower: { name: 'glass tower', w: 3, h: 3, cost: { stone: 34, clay: 8 }, work: 820, needs: 'internet', public: true, blurb: 'new ideas come more easily' },
  fusionplant: { name: 'fusion plant', w: 4, h: 3, cost: { stone: 30, clay: 10 }, work: 820, needs: 'fusion', public: true, blurb: 'work goes faster for everyone' },
  spaceport: { name: 'spaceport', w: 4, h: 3, cost: { stone: 36, wood: 10 }, work: 900, needs: 'starflight', public: true, blurb: 'people arrive from far away' },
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
