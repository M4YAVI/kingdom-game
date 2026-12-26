import type { KingdomId } from './earthKingdoms';
import type { FarmEstateSnapshot } from '../farm/farmTypes';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'clear' | 'rain' | 'storm' | 'snow';
export type EraId = 'medieval' | 'gunpowder' | 'imperial';

export type TechId =
  | 'steelForging'
  | 'heavyPloughs'
  | 'stoneMasonry'
  | 'blackPowder'
  | 'navalEngineering'
  | 'guildBanking'
  | 'conscription'
  | 'fieldMedicine'
  | 'imperialRail';

export interface TechSpec {
  id: TechId;
  era: EraId;
  name: string;
  gold: number;
  metal: number;
  wood: number;
  stone: number;
  effect: string;
}

export const TECHS: readonly TechSpec[] = [
  { id: 'steelForging', era: 'medieval', name: 'Crucible Steel', gold: 650, metal: 45, wood: 0, stone: 0, effect: '+18% troop combat strength & armor' },
  { id: 'heavyPloughs', era: 'medieval', name: 'Heavy Iron Ploughs', gold: 550, metal: 25, wood: 40, stone: 0, effect: '+35% farming, planting & harvest yields' },
  { id: 'stoneMasonry', era: 'medieval', name: 'Star Fort Masonry', gold: 600, metal: 15, wood: 20, stone: 75, effect: '+35% fortress gate HP & garrison defence' },
  { id: 'blackPowder', era: 'gunpowder', name: 'Black Powder & Cannons', gold: 1_200, metal: 90, wood: 50, stone: 0, effect: '+25% ranged & siege firepower, unlocks Gunpowder Era' },
  { id: 'navalEngineering', era: 'gunpowder', name: 'Oceanic Shipyards', gold: 1_100, metal: 60, wood: 140, stone: 0, effect: '+40% Fishing & Sea Trade gold, stronger warships' },
  { id: 'guildBanking', era: 'gunpowder', name: 'Royal Guild Banking', gold: 1_050, metal: 30, wood: 0, stone: 60, effect: '+40% Business & Market revenue' },
  { id: 'conscription', era: 'imperial', name: 'Mass Conscription', gold: 2_200, metal: 120, wood: 80, stone: 0, effect: '+50% army capacity & manpower (toward 5 Lakh+)' },
  { id: 'fieldMedicine', era: 'imperial', name: 'Imperial Medicine', gold: 1_900, metal: 60, wood: 40, stone: 60, effect: 'Halts plague spread & cuts unrest growth by 50%' },
  { id: 'imperialRail', era: 'imperial', name: 'Imperial Supply Lines', gold: 2_600, metal: 180, wood: 120, stone: 120, effect: 'Halves march food cost & +25% all resource yields' },
];

export type BusinessId = 'bakery' | 'blacksmith' | 'smokehouse' | 'caravanHouse' | 'ranch';

export interface BusinessSpec {
  id: BusinessId;
  name: string;
  gold: number;
  wood: number;
  stone: number;
  metal: number;
  effect: string;
  goldPerMin: number;
  foodPerMin?: number;
  metalPerMin?: number;
  fishPerMin?: number;
}

export const BUSINESSES: readonly BusinessSpec[] = [
  { id: 'bakery', name: 'Royal Bakery & Tavern', gold: 320, wood: 35, stone: 15, metal: 0, effect: '+48 gold/min, +18 cooked food/min, calms unrest', goldPerMin: 48, foodPerMin: 18 },
  { id: 'blacksmith', name: 'Master Blacksmith Shop', gold: 420, wood: 30, stone: 25, metal: 15, effect: '+56 gold/min, +12 forged metal/min', goldPerMin: 56, metalPerMin: 12 },
  { id: 'smokehouse', name: 'Coastal Smokehouse', gold: 360, wood: 45, stone: 10, metal: 0, effect: '+44 gold/min, +22 smoked fish/min', goldPerMin: 44, fishPerMin: 22 },
  { id: 'caravanHouse', name: 'Grand Caravan Guild', gold: 580, wood: 60, stone: 20, metal: 15, effect: '+95 gold/min from overland trade wagons', goldPerMin: 95 },
  { id: 'ranch', name: 'Livestock Ranch & Tannery', gold: 390, wood: 50, stone: 10, metal: 0, effect: '+52 gold/min, +20 meat & food/min', goldPerMin: 52, foodPerMin: 20 },
];

export interface General {
  id: string;
  name: string;
  trait: 'Tactician' | 'Quartermaster' | 'Siege Master' | 'Iron Fist';
  loyalty: number; // 0..100
  bonus: string;
  assignedFortId: string | null;
}

export interface FleetState {
  galleys: number;
  frigates: number;
  carracks: number;
  blockading: KingdomId | null;
}

export interface SpyState {
  spies: number;
  intelRevealed: Partial<Record<KingdomId, boolean>>;
  sabotagedForts: Record<string, number>;
}

export interface DynastyState {
  kingName: string;
  heirName: string;
  legitimacy: number; // 0..100
  generals: General[];
}

export interface CitizenWorkState {
  feasts: number;
  seedsPlanted: number;
  businesses: Record<BusinessId, number>;
  totalSalesGold: number;
  jobsCompleted: number;
}

export interface EmpireExtrasSnap {
  season: Season;
  weather: WeatherKind;
  year: number;
  era: EraId;
  unlockedTechs: TechId[];
  fleet: FleetState;
  spies: SpyState;
  dynasty: DynastyState;
  work: CitizenWorkState;
  farmEstate: FarmEstateSnapshot | null;
}

export const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_SECONDS = 90;

export function createInitialDynasty(): DynastyState {
  return {
    kingName: 'High King Aldric I',
    heirName: 'Prince Roland',
    legitimacy: 88,
    generals: [
      { id: 'gen-1', name: 'Marshal Gareth', trait: 'Tactician', loyalty: 84, bonus: '+10% field army combat might', assignedFortId: null },
      { id: 'gen-2', name: 'Lady Beatrice', trait: 'Quartermaster', loyalty: 90, bonus: '+15% food & trade income', assignedFortId: null },
    ],
  };
}

export function createInitialWork(): CitizenWorkState {
  return {
    feasts: 4,
    seedsPlanted: 0,
    businesses: { bakery: 0, blacksmith: 0, smokehouse: 0, caravanHouse: 0, ranch: 0 },
    totalSalesGold: 0,
    jobsCompleted: 0,
  };
}

export function createInitialFleet(): FleetState {
  return { galleys: 1, frigates: 0, carracks: 1, blockading: null };
}

export function createInitialSpies(): SpyState {
  return { spies: 1, intelRevealed: {}, sabotagedForts: {} };
}

export function computeEra(unlocked: ReadonlySet<TechId>): EraId {
  if (unlocked.has('conscription') || unlocked.has('fieldMedicine') || unlocked.has('imperialRail')) return 'imperial';
  if (unlocked.has('blackPowder') || unlocked.has('navalEngineering') || unlocked.has('guildBanking')) return 'gunpowder';
  return 'medieval';
}

export function pickWeatherForSeason(season: Season, rnd: () => number): WeatherKind {
  const r = rnd();
  if (season === 'winter') return r < 0.65 ? 'snow' : 'clear';
  if (season === 'spring') return r < 0.35 ? 'rain' : r < 0.48 ? 'storm' : 'clear';
  if (season === 'autumn') return r < 0.3 ? 'rain' : r < 0.45 ? 'storm' : 'clear';
  return r < 0.16 ? 'storm' : 'clear';
}

const GENERAL_POOL: Array<{ name: string; trait: General['trait']; bonus: string }> = [
  { name: 'Lord Cedric', trait: 'Siege Master', bonus: '+25% gate & siege damage' },
  { name: 'Commander Elena', trait: 'Tactician', bonus: '+10% field army combat might' },
  { name: 'Warden Magnus', trait: 'Iron Fist', bonus: 'Halves unrest & rebellion risk' },
  { name: 'Steward Arjun', trait: 'Quartermaster', bonus: '+15% food & business income' },
  { name: 'Duke Vance', trait: 'Siege Master', bonus: '+25% gate & siege damage' },
  { name: 'General Mei', trait: 'Tactician', bonus: '+10% field army combat might' },
];

export function nextGeneralCandidate(existingCount: number): General {
  const tpl = GENERAL_POOL[existingCount % GENERAL_POOL.length];
  return {
    id: `gen-${existingCount + 1}`,
    name: tpl.name,
    trait: tpl.trait,
    loyalty: 72,
    bonus: tpl.bonus,
    assignedFortId: null,
  };
}
