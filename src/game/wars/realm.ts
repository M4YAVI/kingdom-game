import {
  KINGDOM_ARMIES,
  KINGDOMS,
  KINGDOM_ORDER,
  formatTroops,
  type KingdomFort,
  type KingdomId,
} from './earthKingdoms';
import {
  createInitialRelations,
  fortDistance,
  isFriendlyStance,
  shouldAiBetray,
  syncKingdomStats,
  triggerRandomCrisis,
  type ChronicleEntry,
  type ChronicleKind,
  type DiplomacySnapshot,
  type KingdomRelation,
} from './diplomacy';
import {
  BUSINESSES,
  SEASON_ORDER,
  SEASON_SECONDS,
  TECHS,
  computeEra,
  createInitialDynasty,
  createInitialFleet,
  createInitialSpies,
  createInitialWork,
  nextGeneralCandidate,
  pickWeatherForSeason,
  type BusinessId,
  type CitizenWorkState,
  type DynastyState,
  type EmpireExtrasSnap,
  type FleetState,
  type Season,
  type SpyState,
  type TechId,
  type WeatherKind,
} from './empireSystems';
import { arcDegrees } from '../countries';
import type { UnitType } from './units';
import type { FarmEstateSnapshot, FarmSyncReward } from '../farm/farmTypes';

/**
 * Campaign rules: full medieval-to-imperial economy (farming, fishing, mining, smelting metal,
 * stone quarrying, trade), 1 Lakh+ strategic troop scale, smart AI Kings, diplomacy, alliances,
 * betrayals, rebellions, droughts, plagues, and zombie outbreaks.
 */

export type Good = 'food' | 'fish' | 'wood' | 'stone' | 'ore' | 'metal';
export type DefenseBuildingId = 'walls' | 'watchtower' | 'spikes' | 'oil' | 'ballista' | 'militiaHall';
export type EconomyBuildingId =
  | 'farm'
  | 'pasture'
  | 'fishery'
  | 'lumber'
  | 'mine'
  | 'smelter'
  | 'quarry'
  | 'market'
  | 'cottages'
  | 'granary'
  | 'apothecary';
export type BuildingId = EconomyBuildingId | DefenseBuildingId;

export const DEFENSE_BUILDING_IDS: readonly DefenseBuildingId[] = [
  'walls',
  'watchtower',
  'spikes',
  'oil',
  'ballista',
  'militiaHall',
];

export type Town = Record<BuildingId, number>;
export type Yields = Record<'gold' | 'men' | Good, number>;

export const GOODS: readonly Good[] = ['food', 'fish', 'wood', 'stone', 'ore', 'metal'];
export const MAX_BUILDING = 5;
export const TRADE_LOT = 50;
export const CROP_SECONDS = 95;

export interface BuildingSpec {
  id: BuildingId;
  category: 'economy' | 'defense';
  name: string;
  gold: number;
  wood: number;
  stone: number;
  metal: number;
  effect: string;
  perMin: Partial<Yields>;
}

export const BUILDINGS: readonly BuildingSpec[] = [
  { id: 'farm', category: 'economy', name: 'Wheat Farm', gold: 140, wood: 25, stone: 0, metal: 0, effect: '+28 food/min (hit by Drought)', perMin: { food: 28 } },
  { id: 'pasture', category: 'economy', name: 'Livestock Pasture', gold: 170, wood: 35, stone: 0, metal: 0, effect: '+16 food, +18 gold/min', perMin: { food: 16, gold: 18 } },
  { id: 'fishery', category: 'economy', name: 'Fishing Dock', gold: 190, wood: 45, stone: 10, metal: 0, effect: '+24 fish & food/min (Drought-proof!)', perMin: { fish: 24, food: 14 } },
  { id: 'lumber', category: 'economy', name: 'Lumber Mill', gold: 130, wood: 0, stone: 0, metal: 5, effect: '+24 wood/min', perMin: { wood: 24 } },
  { id: 'mine', category: 'economy', name: 'Deep Mine', gold: 230, wood: 40, stone: 15, metal: 0, effect: '+18 ore, +22 gold/min', perMin: { ore: 18, gold: 22 } },
  { id: 'smelter', category: 'economy', name: 'Forge & Smelter', gold: 290, wood: 35, stone: 30, metal: 0, effect: '+14 metal/min, +5% troop steel', perMin: { metal: 14 } },
  { id: 'quarry', category: 'economy', name: 'Stone Quarry', gold: 180, wood: 30, stone: 0, metal: 5, effect: '+20 stone/min for fortresses', perMin: { stone: 20 } },
  { id: 'market', category: 'economy', name: 'Grand Market', gold: 260, wood: 45, stone: 20, metal: 0, effect: '+55 gold/min, sharper trade prices', perMin: { gold: 55 } },
  { id: 'cottages', category: 'economy', name: 'Town & Barracks', gold: 220, wood: 55, stone: 25, metal: 0, effect: '+180 manpower/min, +3,500 army cap', perMin: { men: 180, gold: 20 } },
  { id: 'granary', category: 'economy', name: 'Royal Granary', gold: 240, wood: 40, stone: 35, metal: 0, effect: 'Cuts Drought food loss by 65%, +12 food/min', perMin: { food: 12 } },
  { id: 'apothecary', category: 'economy', name: 'Apothecary Guild', gold: 280, wood: 30, stone: 25, metal: 10, effect: 'Halts Plague & Zombie spread, calms unrest', perMin: { men: 45 } },
  { id: 'walls', category: 'defense', name: 'Bastion & Village Walls', gold: 260, wood: 45, stone: 60, metal: 15, effect: 'Builds 3D outer village palisade/stone walls, +35% gate HP & garrison defence', perMin: {} },
  { id: 'watchtower', category: 'defense', name: 'Archer Watchtowers', gold: 240, wood: 55, stone: 35, metal: 10, effect: 'Builds 3D watchtowers that automatically shoot arrows at invaders & village raiders', perMin: {} },
  { id: 'spikes', category: 'defense', name: 'Defensive Spikes & Stakes', gold: 160, wood: 65, stone: 10, metal: 15, effect: 'Places 3D sharpened stakes in front of gate & village that impale and slow attackers', perMin: {} },
  { id: 'oil', category: 'defense', name: 'Boiling Oil Cauldrons', gold: 280, wood: 25, stone: 30, metal: 30, effect: 'Mounts fiery oil cauldrons over the gate that scorch battering rams & gate breakers', perMin: {} },
  { id: 'ballista', category: 'defense', name: 'Bastion Ballistas & Cannons', gold: 380, wood: 60, stone: 40, metal: 40, effect: 'Mounts heavy 3D siege turrets on wall towers that snipe rams & enemy warlords', perMin: {} },
  { id: 'militiaHall', category: 'defense', name: 'Village Watch & Alarm Bell', gold: 210, wood: 40, stone: 20, metal: 15, effect: 'Arms village defenders against raiders, cuts village looting by 16%/lvl, +60 men/min', perMin: { men: 60 } },
];

export type WorldBattleKind = 'siege' | 'raid';
export type WorldBattlePhase = 'marching' | 'fighting' | 'looting';

export interface WorldBattle {
  id: string;
  attacker: KingdomId;
  defender: KingdomId;
  fromFortId: string;
  targetFortId: string;
  kind: WorldBattleKind;
  phase: WorldBattlePhase;
  /** 0..1 along the march route when marching, or 0..1 battle completion when fighting/looting */
  progress: number;
  marchDuration: number;
  attackerTroops: number;
  attackerMaxTroops: number;
  defenderTroops: number;
  defenderMaxTroops: number;
  wallIntegrity: number;
  lootStolen: number;
  eta: number;
  betrayal?: boolean;
  zombie?: boolean;
  /** True while the player is actively watching this battle in 3D spectator mode */
  spectating?: boolean;
}

export interface FortDefenseStats {
  rating: number;
  gateMaxHp: number;
  towerCount: number;
  villageProtection: number;
  wallStyle: 'none' | 'palisade' | 'stone' | 'citadel';
}

export interface Invasion {
  fortId: string;
  kingdom: KingdomId;
  eta: number;
  strength: number;
  kind: WorldBattleKind;
  battleId?: string;
  /** True when an ally stabbed us in the back */
  betrayal?: boolean;
  /** True when undead horde attacks */
  zombie?: boolean;
}

export const emptyTown = (): Town => ({
  farm: 0,
  pasture: 0,
  fishery: 0,
  lumber: 0,
  mine: 0,
  smelter: 0,
  quarry: 0,
  market: 0,
  cottages: 0,
  granary: 0,
  apothecary: 0,
  walls: 0,
  watchtower: 0,
  spikes: 0,
  oil: 0,
  ballista: 0,
  militiaHall: 0,
});

/** Rival settlements are already developed, so taking or sacking one is worth something. */
export function rivalTown(seed: number, capital: boolean): Town {
  const lvl = (k: number) => Math.min(MAX_BUILDING, ((seed * 7 + k * 5) % 3) + (capital ? 2 : 0));
  return {
    farm: Math.max(1, lvl(1)),
    pasture: lvl(2),
    fishery: (seed % 3 === 0 || capital) ? Math.max(1, lvl(9)) : 0,
    lumber: lvl(4),
    mine: Math.max(1, lvl(5)),
    smelter: capital ? 2 : seed % 2,
    quarry: capital ? 2 : seed % 3 === 0 ? 1 : 0,
    market: lvl(3),
    cottages: Math.max(1, lvl(6)),
    granary: capital ? 2 : seed % 4 === 0 ? 1 : 0,
    apothecary: capital ? 1 : 0,
    walls: capital ? 3 : 1 + (seed % 2),
    watchtower: capital ? 2 : seed % 3 === 0 ? 1 : 0,
    spikes: capital ? 2 : seed % 4 === 0 ? 1 : 0,
    oil: capital ? 2 : 0,
    ballista: capital ? 1 : 0,
    militiaHall: capital ? 2 : seed % 3 === 0 ? 1 : 0,
  };
}

export const townLevels = (t: Town) => Object.values(t).reduce((a, b) => a + b, 0);

export function buildCost(id: BuildingId, level: number): { gold: number; wood: number; stone: number; metal: number } {
  const b = BUILDINGS.find((e) => e.id === id)!;
  const k = (level + 1) ** 1.42;
  return {
    gold: Math.round((b.gold * k) / 10) * 10,
    wood: Math.round((b.wood * k) / 5) * 5,
    stone: Math.round((b.stone * k) / 5) * 5,
    metal: Math.round((b.metal * k) / 5) * 5,
  };
}

export const isOurs = (f: KingdomFort) => f.kingdom === 'valerion';
const degrees = (a: KingdomFort, b: KingdomFort) => arcDegrees(a.lon, a.lat, b.lon, b.lat);

const SAVE_KEY = 'terra-nova-realm-v2';
const START = {
  gold: 1_800,
  food: 420,
  fish: 160,
  wood: 280,
  stone: 180,
  ore: 120,
  metal: 90,
  men: 950,
};

interface SaveData {
  gold: number;
  food: number;
  fish: number;
  wood: number;
  stone: number;
  ore: number;
  metal: number;
  men: number;
  strategicTroops: number;
  army: UnitType[];
  veterancy: number;
  kills: number;
  time: number;
  fortId: string;
  forts: Array<Pick<KingdomFort, 'id' | 'kingdom' | 'town' | 'garrison' | 'population' | 'unrest' | 'crop' | 'crisis' | 'crisisTimer'> & { devastation?: number }>;
  relations?: Record<KingdomId, KingdomRelation>;
  farmEstate?: FarmEstateSnapshot | null;
}

const BASE_PRICES: Record<Good, number> = {
  food: 1.0,
  fish: 1.35,
  wood: 1.9,
  stone: 2.3,
  ore: 3.4,
  metal: 5.8,
};

export class Realm {
  gold = START.gold;
  food = START.food;
  fish = START.fish;
  wood = START.wood;
  stone = START.stone;
  ore = START.ore;
  metal = START.metal;
  /** Free manpower ready to be drafted into our standing army (scales into Lakhs!). */
  men = START.men;
  /** Player's strategic field army size (starts small at 850, grows to 1 Lakh+ / 5 Lakh+!). */
  strategicTroops = 850;
  price: Record<Good, number> = { ...BASE_PRICES };
  invasion: Invasion | null = null;
  /** Active AI vs AI wars, village raids, and enemy invasions marching/clashing across the globe. */
  worldBattles: WorldBattle[] = [];
  time = 0;

  relations: Record<KingdomId, KingdomRelation>;
  chronicle: ChronicleEntry[] = [];
  activeCrises = { drought: 0, plague: 0, zombie: 0 };

  // Grand Empire Systems: Seasons, Weather, Tech Tree, Navy, Spies, Dynasty, Personal Jobs & Businesses
  season: Season = 'spring';
  weather: WeatherKind = 'clear';
  year = 1420;
  unlockedTechs = new Set<TechId>();
  fleet: FleetState = createInitialFleet();
  spies: SpyState = createInitialSpies();
  dynasty: DynastyState = createInitialDynasty();
  work: CitizenWorkState = createInitialWork();
  farmEstate: FarmEstateSnapshot | null = null;

  private seasonT = 0;
  private weatherT = 35;
  private chronicleSeq = 1;
  private battleSeq = 1;
  private worldT = 16;
  private playerThreatT = 55;
  private crisisT = 65;
  private aiEconomyT = 8;
  private desertT = 0;
  private reach = { key: '', ids: new Set<string>() };

  constructor(readonly forts: KingdomFort[], private readonly rnd: () => number = Math.random) {
    this.relations = createInitialRelations(forts);
    this.activeCrises = syncKingdomStats(this.relations, forts);
    this.log('You begin with Fort Valerion and 850 soldiers. Rival kings are already marching across the globe — build walls, defend your village, and watch or conquer the world!', 'conquest');
    this.seedInitialWorldWars();
  }

  /** Seed 4 live AI-vs-AI wars on the globe at startup so the world immediately feels alive. */
  private seedInitialWorldWars() {
    for (let i = 0; i < 4; i++) {
      const b = this.spawnAiWorldBattle(false);
      if (b) {
        // Put two battles already clashing and two marching so the globe has instant action!
        if (i < 2) {
          b.phase = 'fighting';
          b.progress = 0.2 + this.rnd() * 0.25;
          b.eta = 45 + this.rnd() * 35;
        } else {
          b.progress = 0.25 + this.rnd() * 0.4;
          b.eta = Math.max(8, Math.round(b.marchDuration * (1 - b.progress)));
        }
      }
    }
  }

  log(text: string, kind: ChronicleKind) {
    this.chronicle.unshift({ id: this.chronicleSeq++, time: this.time, text, kind });
    if (this.chronicle.length > 24) this.chronicle.length = 24;
  }

  owned() {
    return this.forts.filter(isOurs);
  }

  /** Total troops under our crown: field army + all fort garrisons. */
  ourTotalTroops(): number {
    return Math.round(this.strategicTroops + this.owned().reduce((n, f) => n + f.garrison, 0));
  }

  /** No artificial 50-troop cap! Scales smoothly from ~2,500 (small kingdom) to 5,00,000+ (world empire). */
  armyCap(): number {
    const base = this.owned().reduce(
      (n, f) => n + (f.isCapital ? 9_000 : 2_400) + f.town.cottages * 3_500 + f.town.walls * 800,
      1_200,
    );
    return Math.round(base * (this.unlockedTechs.has('conscription') ? 1.5 : 1));
  }

  menCap(): number {
    const base = this.owned().reduce(
      (n, f) => n + (f.isCapital ? 12_000 : 3_200) + f.town.cottages * 4_500 + Math.round(f.population * 0.12),
      1_500,
    );
    return Math.round(base * (this.unlockedTechs.has('conscription') ? 1.5 : 1));
  }

  /** Combined combat strength multiplier from Smelters, Tech Tree & Tactician Generals. */
  steelBonus(): number {
    const smelters = this.owned().reduce((n, f) => n + f.town.smelter, 0);
    const tech = (this.unlockedTechs.has('steelForging') ? 0.18 : 0) + (this.unlockedTechs.has('blackPowder') ? 0.15 : 0);
    const tacticians = this.dynasty.generals.filter((g) => g.trait === 'Tactician' && g.loyalty >= 30).length * 0.1;
    return 1 + Math.min(0.45, smelters * 0.045) + tech + tacticians;
  }

  siegeBonus(): number {
    const masters = this.dynasty.generals.filter((g) => g.trait === 'Siege Master' && g.loyalty >= 30).length * 0.25;
    return 1 + masters + (this.unlockedTechs.has('blackPowder') ? 0.25 : 0);
  }

  gateBonus(): number {
    return this.unlockedTechs.has('stoneMasonry') ? 1.35 : 1;
  }

  yields(f: KingdomFort): Yields {
    const y: Yields = {
      gold: f.isCapital ? 85 : 32,
      men: f.isCapital ? 260 : 95,
      food: 16,
      fish: 4,
      wood: 6,
      stone: 4,
      ore: 2,
      metal: 0,
    };
    for (const b of BUILDINGS) {
      for (const [k, v] of Object.entries(b.perMin)) {
        y[k as keyof Yields] += v * f.town[b.id];
      }
    }
    // Drought devastates farms, but Fishing Docks & Granaries protect food supply!
    if (f.crisis === 'drought') {
      const granaryShield = Math.min(0.65, f.town.granary * 0.22);
      y.food *= 0.25 + granaryShield * 0.65;
    }
    // Plague slashes labor & manpower; Apothecary cushions it
    if (f.crisis === 'plague') {
      const med = Math.min(0.6, f.town.apothecary * 0.18);
      const factor = 0.35 + med;
      y.gold *= factor;
      y.men *= factor * 0.5;
      y.wood *= factor;
      y.ore *= factor;
    }
    // Zombie outbreak collapses all production
    if (f.crisis === 'zombie') {
      for (const k of Object.keys(y) as Array<keyof Yields>) y[k] *= 0.1;
    }
    const calm = (1 - f.unrest * 0.72) * (1 - (f.devastation ?? 0) * 0.55);
    for (const k of Object.keys(y) as Array<keyof Yields>) y[k] *= calm;
    return y;
  }

  income(vanguardSize: number): Yields {
    const winterMul = this.season === 'winter' ? 1.35 : 1;
    const sum: Yields = {
      gold: 0,
      men: 0,
      food: -(vanguardSize * 0.7 + this.strategicTroops * 0.008) * winterMul,
      fish: 0,
      wood: 0,
      stone: 0,
      ore: 0,
      metal: 0,
    };
    // Player-owned Businesses generate steady gold, food, fish & forged metal!
    const bizMul =
      (this.unlockedTechs.has('guildBanking') ? 1.4 : 1) *
      (this.season === 'autumn' ? 1.25 : 1) *
      (1 + this.dynasty.generals.filter((g) => g.trait === 'Quartermaster' && g.loyalty >= 30).length * 0.15);
    for (const b of BUSINESSES) {
      const lvl = this.work.businesses[b.id];
      if (!lvl) continue;
      sum.gold += b.goldPerMin * lvl * bizMul;
      if (b.foodPerMin) sum.food += b.foodPerMin * lvl;
      if (b.fishPerMin) sum.fish += b.fishPerMin * lvl;
      if (b.metalPerMin) sum.metal += b.metalPerMin * lvl;
    }
    // Live Farm Frenzy 3D Estate passive gold, food & ranching families!
    if (this.farmEstate) {
      sum.gold += this.farmEstate.revenuePerMin;
      sum.food += this.farmEstate.foodPerMin;
      sum.men += this.farmEstate.tier * 8 + this.farmEstate.villagerCount * 2;
    }
    // Trade Carracks & Naval Engineering generate overseas maritime trade gold & fish!
    const seaMul = this.unlockedTechs.has('navalEngineering') ? 1.4 : 1;
    sum.gold += this.fleet.carracks * 45 * seaMul;
    sum.fish += this.fleet.carracks * 14 * seaMul;
    // Trade pacts & alliances bring steady gold revenue!
    for (const id of KINGDOM_ORDER) {
      if (id === 'valerion') continue;
      const r = this.relations[id];
      if (r.fortCount <= 0) continue;
      if (r.stance === 'trade') sum.gold += 35;
      else if (r.stance === 'allied') sum.gold += 55;
      else if (r.stance === 'vassal') {
        sum.gold += 110;
        sum.men += 90;
      }
    }
    const seasonFood = this.season === 'winter' ? 0.65 : this.season === 'autumn' ? 1.25 : this.season === 'summer' ? 1.15 : 1.05;
    const ploughMul = this.unlockedTechs.has('heavyPloughs') ? 1.35 : 1;
    const railMul = this.unlockedTechs.has('imperialRail') ? 1.25 : 1;
    for (const f of this.owned()) {
      const y = this.yields(f);
      sum.gold += y.gold * railMul;
      sum.men += y.men * railMul;
      sum.food += y.food * seasonFood * ploughMul * railMul - f.garrison * 0.003 * winterMul;
      sum.fish += y.fish * seaMul * railMul;
      sum.wood += y.wood * railMul;
      sum.stone += y.stone * railMul;
      sum.ore += y.ore * railMul;
      sum.metal += y.metal * railMul;
    }
    return sum;
  }

  /** Forts our army can reach: the few nearest to any fort we already hold (plus any allied staging forts!). */
  reachable(): Set<string> {
    const key =
      this.forts.map((f) => (isOurs(f) ? '1' : isFriendlyStance(this.relations[f.kingdom].stance) ? '2' : '0')).join('');
    if (this.reach.key !== key) this.reach = { key, ids: this.findReachable() };
    return this.reach.ids;
  }

  private findReachable(): Set<string> {
    const out = new Set<string>();
    const ours = this.owned();
    const bases = [...ours, ...this.forts.filter((f) => !isOurs(f) && isFriendlyStance(this.relations[f.kingdom].stance))];
    for (const o of bases) {
      this.forts
        .filter((f) => f !== o)
        .sort((a, b) => degrees(o, a) - degrees(o, b))
        .slice(0, 6)
        .forEach((f) => {
          if (!isOurs(f)) out.add(f.id);
        });
    }
    if (out.size === 0) {
      let best: KingdomFort | null = null;
      let bestD = Infinity;
      for (const o of ours) {
        for (const f of this.forts) {
          if (!isOurs(f) && degrees(o, f) < bestD) {
            bestD = degrees(o, f);
            best = f;
          }
        }
      }
      if (best) out.add(best.id);
    }
    return out;
  }

  marchCost(f: KingdomFort, vanguardSize: number): number {
    const d = Math.min(...this.owned().filter((o) => o !== f).map((o) => degrees(o, f)), 60);
    const raw = Math.ceil(((vanguardSize + this.strategicTroops * 0.008) * d) / 26);
    const winter = this.season === 'winter' ? 1.35 : 1;
    const rail = this.unlockedTechs.has('imperialRail') ? 0.5 : 1;
    return Math.max(1, Math.round(raw * winter * rail));
  }

  /** Tactical reinforcement waves in 3D battle, scaled smoothly to the fort's real strategic garrison. */
  reserves(f: KingdomFort): number {
    const scaled = Math.round(6 + Math.sqrt(Math.max(100, f.garrison)) * 0.24 + (f.isCapital ? 8 : 0));
    return Math.min(48, scaled);
  }

  rivalMight(): number {
    return 1 + Math.min(0.45, (this.owned().length - 1) * 0.014);
  }

  loot(f: KingdomFort): number {
    return Math.round((500 + townLevels(f.town) * 140 + (f.isCapital ? 1_600 : 0) + f.garrison * 0.15) / 10) * 10;
  }

  // ---- Spending & Construction

  canBuild(f: KingdomFort, id: BuildingId): boolean {
    const lvl = f.town[id];
    if (!isOurs(f) || lvl >= MAX_BUILDING) return false;
    const c = buildCost(id, lvl);
    return this.gold >= c.gold && this.wood >= c.wood && this.stone >= c.stone && this.metal >= c.metal;
  }

  build(f: KingdomFort, id: BuildingId): boolean {
    if (!this.canBuild(f, id)) return false;
    const c = buildCost(id, f.town[id]);
    this.gold -= c.gold;
    this.wood -= c.wood;
    this.stone -= c.stone;
    this.metal -= c.metal;
    f.town[id]++;
    return true;
  }

  spread(f: KingdomFort) {
    return Math.max(0.06, 0.36 - f.town.market * 0.06);
  }

  quote(f: KingdomFort, good: Good, buying: boolean) {
    const p = this.price[good] * TRADE_LOT * (1 + (buying ? 1 : -1) * this.spread(f));
    return Math.max(1, Math.round(p));
  }

  trade(f: KingdomFort, good: Good, buying: boolean): boolean {
    if (!isOurs(f) || f.town.market < 1) return false;
    const cost = this.quote(f, good, buying);
    if (buying) {
      if (this.gold < cost) return false;
      this.gold -= cost;
      this[good] += TRADE_LOT;
      this.price[good] *= 1.05;
    } else {
      if (this[good] < TRADE_LOT) return false;
      this[good] -= TRADE_LOT;
      this.gold += cost;
      this.price[good] *= 0.95;
    }
    return true;
  }

  /** Draft 500 troops into a fort's garrison (or raise 1,000 for our field army!). */
  reinforceGarrison(f: KingdomFort): boolean {
    if (!isOurs(f) || this.gold < 240 || this.men < 250) return false;
    this.gold -= 240;
    this.men -= 250;
    f.garrison += 500;
    f.unrest = Math.max(0, f.unrest - 0.14);
    return true;
  }

  /** Mobilize a large levy regiment (+2,500 troops to our strategic army) using manpower, gold & metal! */
  raiseRegiment(): boolean {
    if (this.strategicTroops >= this.armyCap()) return false;
    if (this.gold < 450 || this.men < 500 || this.metal < 25) return false;
    this.gold -= 450;
    this.men -= 500;
    this.metal -= 25;
    this.strategicTroops = Math.min(this.armyCap(), this.strategicTroops + 2_500);
    return true;
  }

  /** Spend gold & food to calm unrest and prevent rebellion in a fort. */
  pacifyFort(f: KingdomFort): boolean {
    if (!isOurs(f) || f.unrest <= 0.02 || this.gold < 180 || this.food < 60) return false;
    this.gold -= 180;
    this.food -= 60;
    f.unrest = Math.max(0, f.unrest - 0.45);
    return true;
  }

  /** Dispatch physicians, fish rations, or fire-purge teams to cure Drought/Plague/Zombie crisis in our fort. */
  treatCrisis(f: KingdomFort): boolean {
    if (!isOurs(f) || f.crisis === 'none') return false;
    if (f.crisis === 'drought') {
      if (this.fish < 60 && this.gold < 260) return false;
      if (this.fish >= 60) this.fish -= 60;
      else this.gold -= 260;
      f.crisisTimer = Math.max(0, f.crisisTimer - 90);
      if (f.crisisTimer <= 5) {
        f.crisis = 'none';
        f.crisisTimer = 0;
        this.log(`Emergency fish & water convoys relieved the drought at ${f.name}!`, 'drought');
      }
      return true;
    }
    if (this.gold < 320 || this.metal < 20) return false;
    this.gold -= 320;
    this.metal -= 20;
    const was = f.crisis;
    f.crisis = 'none';
    f.crisisTimer = 0;
    this.log(
      was === 'zombie'
        ? `Purge squads cleansed the zombie outbreak at ${f.name}!`
        : `Apothecaries quarantined and cured the plague at ${f.name}!`,
      was,
    );
    return true;
  }

  // ---- Diplomacy Actions

  private relOf(id: KingdomId): KingdomRelation {
    return this.relations[id];
  }

  sendGift(id: KingdomId): string | null {
    if (id === 'valerion' || this.gold < 400) return null;
    const r = this.relOf(id);
    this.gold -= 400;
    r.relation = Math.min(100, r.relation + 22);
    if (r.stance === 'hostile' && r.relation > -10) r.stance = 'neutral';
    const msg = `Sent 400 gold tribute to ${KINGDOMS[id].rulerName} (${KINGDOMS[id].short}). Relations +22.`;
    this.log(msg, 'alliance');
    return msg;
  }

  signTradePact(id: KingdomId): string | null {
    if (id === 'valerion') return null;
    const r = this.relOf(id);
    if (r.stance === 'war' || r.relation < 0) return `${KINGDOMS[id].rulerName} refuses trade (relations too low).`;
    r.stance = 'trade';
    r.relation = Math.min(100, r.relation + 12);
    const msg = `Trade pact signed with ${KINGDOMS[id].name}! (+35 gold/min)`;
    this.log(msg, 'alliance');
    return msg;
  }

  proposeAlliance(id: KingdomId): string | null {
    if (id === 'valerion') return null;
    const r = this.relOf(id);
    if (r.stance === 'war') return `You are at war with ${KINGDOMS[id].name}!`;
    if (r.relation < 28) return `${KINGDOMS[id].rulerName} demands warmer relations (need 28+, have ${Math.round(r.relation)}).`;
    r.stance = 'allied';
    r.relation = Math.min(100, r.relation + 18);
    const msg = `ROYAL ALLIANCE FORGED WITH ${KINGDOMS[id].name}! (${formatTroops(r.totalTroops)} allied troops)`;
    this.log(msg, 'alliance');
    return msg;
  }

  demandVassal(id: KingdomId): string | null {
    if (id === 'valerion') return null;
    const r = this.relOf(id);
    const ourPower = this.ourTotalTroops();
    if (ourPower < r.totalTroops * 2.2) {
      r.relation = Math.max(-100, r.relation - 18);
      return `${KINGDOMS[id].rulerName} laughs at your demand! (Need 2.2× their ${formatTroops(r.totalTroops)} troops)`;
    }
    r.stance = 'vassal';
    r.relation = Math.max(r.relation, 45);
    const msg = `${KINGDOMS[id].name} SWORE FEALTY AS YOUR VASSAL!`;
    this.log(msg, 'conquest');
    return msg;
  }

  declareWar(id: KingdomId): string | null {
    if (id === 'valerion') return null;
    const r = this.relOf(id);
    const wasAlly = isFriendlyStance(r.stance);
    r.stance = 'war';
    r.relation = -90;
    if (wasAlly) {
      // Breaking an alliance hurts reputation across the globe
      for (const k of KINGDOM_ORDER) {
        if (k !== 'valerion' && k !== id) this.relations[k].relation = Math.max(-100, this.relations[k].relation - 14);
      }
    }
    const msg = `WAR DECLARED ON ${KINGDOMS[id].name}!`;
    this.log(msg, 'war');
    return msg;
  }

  /** Call an allied/vassal kingdom to send troops to bolster our field army! */
  callAllyAid(id: KingdomId): string | null {
    if (id === 'valerion') return null;
    const r = this.relOf(id);
    if (!isFriendlyStance(r.stance) || r.totalTroops < 2_000) return null;
    if (this.time < r.truceUntil) return `${KINGDOMS[id].short} needs time to muster more troops.`;
    r.truceUntil = this.time + 120;
    const sent = Math.min(4_500, Math.round(r.totalTroops * 0.12));
    this.strategicTroops = Math.min(this.armyCap(), this.strategicTroops + sent);
    const msg = `${KINGDOMS[id].name} dispatched ${formatTroops(sent)} allied troops to your banner!`;
    this.log(msg, 'alliance');
    return msg;
  }

  /** Returns an allied kingdom willing to send reinforcements during battle. */
  activeAlly(): KingdomId | null {
    for (const id of KINGDOM_ORDER) {
      if (id !== 'valerion' && isFriendlyStance(this.relations[id].stance) && this.relations[id].fortCount > 0) {
        return id;
      }
    }
    return null;
  }

  // ---- Time & Simulation

  /** Advance economy, seasons, weather, resources, crises, and starvation checks. */
  tick(dt: number, vanguardSize: number): boolean {
    this.time += dt;
    // Advance Four Seasons & Dynamic Weather
    this.seasonT += dt;
    if (this.seasonT >= SEASON_SECONDS) {
      this.seasonT = 0;
      const idx = (SEASON_ORDER.indexOf(this.season) + 1) % SEASON_ORDER.length;
      this.season = SEASON_ORDER[idx];
      if (this.season === 'spring') this.year++;
      this.weather = pickWeatherForSeason(this.season, this.rnd);
      this.log(`Season changed to ${this.season.toUpperCase()} (${this.year}) · Weather: ${this.weather.toUpperCase()}`, 'conquest');
    }
    this.weatherT -= dt;
    if (this.weatherT <= 0) {
      this.weatherT = 32 + this.rnd() * 30;
      this.weather = pickWeatherForSeason(this.season, this.rnd);
    }
    // Active naval blockade slowly bleeds enemy fort garrisons
    if (this.fleet.blockading && this.fleet.galleys + this.fleet.frigates > 0) {
      const power = this.fleet.galleys * 2 + this.fleet.frigates * 6;
      for (const f of this.forts) {
        if (f.kingdom === this.fleet.blockading) {
          f.garrison = Math.max(400, f.garrison - power * 0.18 * dt);
        }
      }
    }
    // General loyalty drift & potential military coup if neglected
    for (const g of this.dynasty.generals) {
      g.loyalty = Math.max(0, Math.min(100, g.loyalty - dt * 0.035));
    }
    const inc = this.income(vanguardSize);
    const m = dt / 60;
    this.gold = Math.max(0, this.gold + inc.gold * m);
    this.fish = Math.max(0, this.fish + inc.fish * m);
    // Fish automatically supplements food if grain runs dry!
    let nextFood = this.food + inc.food * m;
    if (nextFood < 0 && this.fish > 0) {
      const eatFish = Math.min(this.fish, -nextFood);
      this.fish -= eatFish;
      nextFood += eatFish;
    }
    this.food = Math.max(0, nextFood);
    this.wood = Math.max(0, this.wood + inc.wood * m);
    this.stone = Math.max(0, this.stone + inc.stone * m);
    this.ore = Math.max(0, this.ore + inc.ore * m);
    // Smelters also convert raw ore into extra metal automatically
    const smelters = this.owned().reduce((n, f) => n + f.town.smelter, 0);
    const refined = Math.min(this.ore, smelters * 8 * m);
    this.ore -= refined;
    this.metal = Math.max(0, this.metal + inc.metal * m + refined * 0.85);
    this.men = Math.max(0, Math.min(Math.max(this.men, this.menCap()), this.men + inc.men * m));

    for (const g of GOODS) {
      this.price[g] += (BASE_PRICES[g] - this.price[g]) * Math.min(1, dt / 90);
    }

    // Per-fort crisis, unrest, devastation, population & garrison updates
    const estateCalmBonus = this.farmEstate ? this.farmEstate.tier * 0.25 : 0;
    const estatePopPerSec = this.farmEstate ? (this.farmEstate.livestockCount * 0.12 + this.farmEstate.tier * 0.6) : 0;
    for (const f of this.forts) {
      const calmSpeed =
        1 +
        f.town.apothecary * 0.35 +
        f.town.walls * 0.15 +
        f.town.militiaHall * 0.25 +
        (isOurs(f) ? estateCalmBonus : 0);
      if ((f.devastation ?? 0) > 0) {
        f.devastation = Math.max(0, f.devastation - dt / 240);
      }
      if (f.crisis === 'none') {
        f.unrest = Math.max(0, f.unrest - (dt * calmSpeed) / 420);
        f.crop = Math.min(1, f.crop + dt / CROP_SECONDS);
        if (isOurs(f) && estatePopPerSec > 0 && (this.food > 0 || this.fish > 0)) {
          f.population = Math.min(250_000, f.population + estatePopPerSec * dt);
        }
      } else {
        f.crisisTimer -= dt;
        if (f.crisis === 'drought') {
          f.crop = Math.max(0.05, f.crop - dt / 160);
          f.unrest = Math.min(1, f.unrest + (dt * (1 - Math.min(0.65, f.town.granary * 0.2))) / 260);
        } else if (f.crisis === 'plague') {
          const med = Math.min(0.7, f.town.apothecary * 0.2);
          f.garrison = Math.max(200, f.garrison - f.garrison * 0.0022 * (1 - med) * dt);
          f.population = Math.max(1_000, f.population - f.population * 0.0018 * (1 - med) * dt);
          f.unrest = Math.min(1, f.unrest + (dt * (1 - med)) / 240);
        } else if (f.crisis === 'zombie') {
          // Zombies devour population & convert them into undead garrison!
          const turned = Math.min(f.population * 0.003 * dt, 35 * dt);
          f.population = Math.max(500, f.population - turned);
          f.garrison = Math.min(85_000, f.garrison + turned * 0.8);
          f.unrest = Math.min(1, f.unrest + dt / 140);
        }
        if (f.crisisTimer <= 0) {
          f.crisis = 'none';
          f.crisisTimer = 0;
        }
      }
      // Starving player empire raises unrest across owned forts
      if (isOurs(f) && this.food <= 0 && this.fish <= 0) {
        f.unrest = Math.min(1, f.unrest + dt / 180);
      }
      // Rival forts steadily recruit garrisons up to huge imperial numbers (1 Lakh+ empires!)
      if (!isOurs(f) && f.crisis === 'none') {
        const cap = f.isCapital ? 38_000 : 14_000;
        f.garrison = Math.min(cap, f.garrison + (f.isCapital ? 22 : 9) * dt);
      }
    }

    // Periodic smart AI economy & stats sync
    this.aiEconomyT -= dt;
    if (this.aiEconomyT <= 0) {
      this.aiEconomyT = 10;
      this.activeCrises = syncKingdomStats(this.relations, this.forts);
      this.relations.valerion.totalTroops = this.ourTotalTroops();
    }

    if (this.food > 0 || this.fish > 0) {
      this.desertT = 0;
      return false;
    }
    this.desertT += dt;
    if (this.desertT < 25) return false;
    this.desertT = 0;
    this.strategicTroops = Math.max(100, Math.round(this.strategicTroops * 0.94));
    return vanguardSize > 8;
  }

  /**
   * Smart AI Kings rule, form alliances, betray, suffer rebellions, wage wars,
   * and face droughts, plagues, and zombie outbreaks. Returns headline worth announcing.
   */
  stepWorld(dt: number): string | null {
    // 1. Systemic World Crises (Drought, Plague, Zombie Outbreak) & Contagion
    this.crisisT -= dt;
    if (this.crisisT <= 0) {
      this.crisisT = 55 + this.rnd() * 45;
      // Spread existing Plague or Zombie outbreaks to adjacent forts first!
      const infected = this.forts.filter((f) => f.crisis === 'plague' || f.crisis === 'zombie');
      if (infected.length > 0 && this.rnd() < 0.55) {
        const src = infected[Math.floor(this.rnd() * infected.length)];
        const neighbor = this.forts
          .filter((f) => f !== src && f.crisis === 'none' && fortDistance(src, f) < 22)
          .sort((a, b) => fortDistance(src, a) - fortDistance(src, b))[0];
        if (neighbor) {
          const resist = neighbor.town.apothecary * 0.22;
          if (this.rnd() > resist) {
            // Severe plague can mutate into a zombie outbreak!
            const nextCrisis: 'plague' | 'zombie' =
              src.crisis === 'zombie' || this.rnd() < 0.24 ? 'zombie' : 'plague';
            neighbor.crisis = nextCrisis;
            neighbor.crisisTimer = 130 + this.rnd() * 70;
            if (nextCrisis === 'zombie' && !isOurs(neighbor) && neighbor.garrison < 6_000) {
              neighbor.kingdom = 'ashenheim';
            }
            const msg =
              nextCrisis === 'zombie'
                ? `ZOMBIE HORDE SPREADS TO ${neighbor.name} (${KINGDOMS[neighbor.kingdom].short})!`
                : `PLAGUE SPREADS FROM ${src.name} TO ${neighbor.name}!`;
            this.log(msg, nextCrisis);
            return msg;
          }
        }
      }
      // Otherwise erupt a new regional crisis
      const ev = triggerRandomCrisis(this.forts, this.rnd);
      if (ev) {
        this.log(ev.headline, ev.crisis === 'none' ? 'drought' : ev.crisis);
        return ev.headline;
      }
    }

    // 2. Rebellions in high-unrest forts (player or AI!)
    for (const f of this.forts) {
      if (f.unrest >= 0.86 && this.rnd() < dt * 0.06) {
        f.unrest = 0.25;
        if (isOurs(f) && this.owned().length > 1) {
          const rebelTo = f.originalKingdom !== 'valerion' ? f.originalKingdom : 'frontier';
          f.kingdom = rebelTo;
          f.captureProgress = 0;
          f.garrison = Math.max(2_400, Math.round(f.garrison * 0.7));
          const msg = `REBELLION! ${f.name} HAS RISEN UP AND JOINED ${KINGDOMS[rebelTo].name}!`;
          this.log(msg, 'rebellion');
          return msg;
        }
        if (!isOurs(f) && f.kingdom !== f.originalKingdom) {
          f.kingdom = f.originalKingdom;
          f.garrison = Math.max(3_200, Math.round(f.garrison * 0.6));
          const msg = `REBELLION! ${f.name} BROKE FREE FOR ${KINGDOMS[f.originalKingdom].name}!`;
          this.log(msg, 'rebellion');
          return msg;
        }
      }
    }

    // 3. Tick all active live World Wars & Raids (AI vs AI and attacks on US!)
    const battleHeadline = this.stepWorldBattles(dt);
    if (battleHeadline) return battleHeadline;

    // 4. Periodically launch hostile raids/sieges against US so walls & defenses matter!
    this.playerThreatT -= dt;
    if (this.playerThreatT <= 0 && !this.invasion) {
      const hasPlayerAttack = this.worldBattles.some((b) => b.defender === 'valerion');
      if (!hasPlayerAttack && this.owned().length > 0 && this.time >= 48) {
        const threat = this.launchAttackOnPlayer();
        if (threat) {
          this.playerThreatT = 95 + this.rnd() * 65;
          return threat;
        }
      }
      this.playerThreatT = 35 + this.rnd() * 25;
    }

    // 5. Smart AI Kings: Diplomacy, Betrayals & New Global Wars
    this.worldT -= dt;
    if (this.worldT > 0) return null;
    this.worldT = 14 + this.rnd() * 14;

    // Check for dramatic AI Ally Betrayal!
    const ourCrises = this.owned().filter((f) => f.crisis !== 'none').length;
    const ourTroops = this.ourTotalTroops();
    for (const id of KINGDOM_ORDER) {
      if (id === 'valerion') continue;
      const r = this.relations[id];
      if (r.fortCount > 0 && shouldAiBetray(r, ourTroops, this.food, ourCrises, this.rnd)) {
        r.stance = 'war';
        r.relation = -95;
        r.betrayed = true;
        const target = this.owned().sort((a, b) => a.garrison - b.garrison)[0];
        const from = this.forts.filter((f) => f.kingdom === id).sort((a, b) => (target ? degrees(a, target) - degrees(b, target) : 0))[0];
        if (target && from && !this.invasion) {
          this.createWorldBattle(from, target, 'siege', true);
        }
        const msg = `BETRAYAL! ${KINGDOMS[id].rulerName} OF ${KINGDOMS[id].name} STABBED YOU IN THE BACK!`;
        this.log(msg, 'betrayal');
        return msg;
      }
    }

    // AI economy investment (AI kings also upgrade walls, towers & farms!)
    const rivals = this.forts.filter((f) => !isOurs(f));
    if (rivals.length && this.rnd() < 0.45) {
      const invest = rivals[Math.floor(this.rnd() * rivals.length)];
      const bIds: BuildingId[] = ['farm', 'fishery', 'mine', 'smelter', 'cottages', 'walls', 'watchtower', 'spikes', 'oil', 'militiaHall'];
      const pick = bIds[Math.floor(this.rnd() * bIds.length)];
      if (invest.town[pick] < MAX_BUILDING) invest.town[pick]++;
    }

    // Keep 4 to 6 live AI vs AI wars active on the globe at all times so the world feels alive!
    const activeAiWars = this.worldBattles.filter((b) => b.defender !== 'valerion').length;
    if (activeAiWars < 6) {
      const created = this.spawnAiWorldBattle(false);
      if (created) {
        const atk = KINGDOMS[created.attacker];
        const def = KINGDOMS[created.defender];
        const tgt = this.forts.find((f) => f.id === created.targetFortId);
        const action = created.kind === 'raid' ? 'LAUNCHES A VILLAGE RAID ON' : 'MARCHES TO BESIEGE';
        const msg = `${atk.short} ${action} ${tgt?.name ?? def.short} (${def.short})!`;
        this.log(msg, created.kind === 'raid' ? 'raid' : 'war');
        return msg;
      }
    }

    return null;
  }

  /** Utility-based AI war planner: picks a bold rival kingdom and launches a real visible war or village raid. */
  spawnAiWorldBattle(allowPlayerTarget: boolean): WorldBattle | null {
    const busyForts = new Set<string>();
    for (const b of this.worldBattles) {
      busyForts.add(b.fromFortId);
      busyForts.add(b.targetFortId);
    }

    const candidates = this.forts.filter((f) => !isOurs(f) && !busyForts.has(f.id) && f.garrison >= 1_200);
    if (!candidates.length) return null;

    // Sample up to 12 rival forts and score best strategic match by personality, strength & distance
    let best: { from: KingdomFort; target: KingdomFort; score: number; kind: WorldBattleKind } | null = null;
    for (let i = 0; i < 14; i++) {
      const from = candidates[Math.floor(this.rnd() * candidates.length)];
      const kd = KINGDOMS[from.kingdom];
      const personalityAggro =
        kd.personality === 'ruthless' ? 1.45
          : kd.personality === 'expansionist' ? 1.32
            : kd.personality === 'opportunist' ? 1.18
              : kd.personality === 'merchant' ? 0.85
                : 0.92;
      const nearby = this.forts
        .filter((t) =>
          t.kingdom !== from.kingdom
          && !busyForts.has(t.id)
          && (allowPlayerTarget || !isOurs(t))
        )
        .sort((a, b) => degrees(from, a) - degrees(from, b))
        .slice(0, 4);
      if (!nearby.length) continue;
      const target = nearby[Math.floor(this.rnd() * Math.min(2, nearby.length))];
      const dist = degrees(from, target);
      const strengthRatio = from.garrison / Math.max(800, this.defence(target));
      const droughtDesperation = from.crisis === 'drought' ? 0.5 : 0;
      const score = (strengthRatio * personalityAggro + droughtDesperation) - dist * 0.025 + this.rnd() * 0.4;
      // Drought-struck, opportunistic, or slightly weaker attackers prefer fast Village Raids; stronger hosts launch full Sieges!
      const kind: WorldBattleKind =
        from.crisis === 'drought' || (strengthRatio < 1.05 && this.rnd() < 0.65) || this.rnd() < 0.34
          ? 'raid'
          : 'siege';
      if (!best || score > best.score) {
        best = { from, target, score, kind };
      }
    }

    if (!best) return null;
    return this.createWorldBattle(best.from, best.target, best.kind, false);
  }

  /** Launch a visible hostile raid or siege against one of the player's forts! */
  launchAttackOnPlayer(preferredKind?: WorldBattleKind): string | null {
    const ours = this.owned();
    if (!ours.length) return null;
    const busy = new Set(this.worldBattles.map((b) => b.targetFortId));
    const vulnerable = ours.filter((f) => !busy.has(f.id));
    if (!vulnerable.length) return null;

    // Pick a hostile or non-allied neighboring fort nearest to our holdings
    let bestFrom: KingdomFort | null = null;
    let bestTarget: KingdomFort | null = null;
    let bestScore = -Infinity;

    for (const target of vulnerable) {
      const neighbors = this.forts
        .filter((f) => !isOurs(f) && !isFriendlyStance(this.relations[f.kingdom].stance) && f.garrison >= 900)
        .sort((a, b) => degrees(a, target) - degrees(b, target))
        .slice(0, 5);
      for (const from of neighbors) {
        const rel = this.relations[from.kingdom];
        const hostility = rel.stance === 'war' ? 2.4 : rel.stance === 'hostile' ? 1.5 : 0.9;
        const dist = degrees(from, target);
        const score = hostility - dist * 0.04 + this.rnd() * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestFrom = from;
          bestTarget = target;
        }
      }
    }

    if (!bestFrom || !bestTarget) return null;
    const rel = this.relations[bestFrom.kingdom];
    rel.stance = 'war';
    rel.relation = Math.min(rel.relation, -65);
    const kind: WorldBattleKind = preferredKind ?? (this.rnd() < 0.48 ? 'raid' : 'siege');
    const battle = this.createWorldBattle(bestFrom, bestTarget, kind, false);
    const atkName = KINGDOMS[bestFrom.kingdom].name;
    const msg =
      kind === 'raid'
        ? `RAID ALERT! ${atkName} (${formatTroops(battle.attackerTroops)}) RAIDERS MARCHING TO LOOT ${bestTarget.name}!`
        : `INVASION! ${atkName} (${formatTroops(battle.attackerTroops)}) MARCHES TO BESIEGE ${bestTarget.name}!`;
    this.log(msg, kind === 'raid' ? 'raid' : battle.zombie ? 'zombie' : 'war');
    return msg;
  }

  /** Create a live WorldBattle entry and sync player invasion tracker if Valerion is the target. */
  createWorldBattle(from: KingdomFort, target: KingdomFort, kind: WorldBattleKind, betrayal = false): WorldBattle {
    const dist = Math.max(4, degrees(from, target));
    const marchDuration = Math.round(
      Math.max(18, Math.min(58, (kind === 'raid' ? 14 : 20) + dist * (kind === 'raid' ? 0.55 : 0.85))),
    );
    const ratio = kind === 'raid' ? 0.34 : 0.58;
    const rawHost = Math.max(950, Math.round(from.garrison * ratio));
    // Keep early-game attacks on a single-fort player intense yet beatable with walls & army!
    const playerCap = isOurs(target) ? Math.max(1_600, Math.round(this.ourTotalTroops() * (kind === 'raid' ? 0.85 : 1.15))) : Infinity;
    const attackerTroops = Math.min(rawHost, playerCap);
    from.garrison = Math.max(600, Math.round(from.garrison - attackerTroops * 0.4));

    const defenderTroops = isOurs(target)
      ? Math.max(600, Math.round(target.garrison + this.strategicTroops * 0.35))
      : Math.max(800, Math.round(target.garrison));
    const zombie = from.crisis === 'zombie' || from.kingdom === 'ashenheim';

    const battle: WorldBattle = {
      id: `war-${this.battleSeq++}`,
      attacker: from.kingdom,
      defender: target.kingdom,
      fromFortId: from.id,
      targetFortId: target.id,
      kind,
      phase: 'marching',
      progress: 0,
      marchDuration,
      attackerTroops,
      attackerMaxTroops: attackerTroops,
      defenderTroops,
      defenderMaxTroops: defenderTroops,
      wallIntegrity: 100,
      lootStolen: 0,
      eta: marchDuration,
      betrayal,
      zombie,
    };
    this.worldBattles.push(battle);

    if (isOurs(target) && !this.invasion) {
      this.invasion = {
        fortId: target.id,
        kingdom: from.kingdom,
        eta: marchDuration,
        strength: attackerTroops,
        kind,
        battleId: battle.id,
        betrayal,
        zombie,
      };
    }
    return battle;
  }

  /** Advance all active world wars on the globe: marching -> fighting -> looting -> outcome! */
  private stepWorldBattles(dt: number): string | null {
    let headline: string | null = null;
    for (let i = this.worldBattles.length - 1; i >= 0; i--) {
      const b = this.worldBattles[i];
      const target = this.forts.find((f) => f.id === b.targetFortId);
      const from = this.forts.find((f) => f.id === b.fromFortId);
      if (!target || !from || target.kingdom === b.attacker) {
        this.worldBattles.splice(i, 1);
        continue;
      }
      // Keep defender synced if territory changed hands mid-march
      b.defender = target.kingdom;
      if (b.spectating) continue; // Driven by live 3D Spectator Battle!

      // Player-targeted marching armies are handed off to engine's invasion trigger when ETA hits 0
      if (isOurs(target)) {
        if (b.phase === 'marching') {
          b.eta = Math.max(0, b.eta - dt);
          b.progress = Math.min(1, 1 - b.eta / Math.max(1, b.marchDuration));
          if (this.invasion && this.invasion.battleId === b.id) {
            this.invasion.eta = b.eta;
          }
          if (b.eta <= 0) {
            b.phase = b.kind === 'raid' ? 'looting' : 'fighting';
            b.progress = 0;
            b.eta = 32;
          }
        } else {
          // If invasion wasn't resolved by player presence yet, keep ticking briefly until engine resolves it
          b.eta = Math.max(0, b.eta - dt);
          if (!this.invasion || this.invasion.battleId !== b.id) {
            this.worldBattles.splice(i, 1);
          }
        }
        continue;
      }

      if (b.phase === 'marching') {
        b.eta = Math.max(0, b.eta - dt);
        b.progress = Math.min(1, 1 - b.eta / Math.max(1, b.marchDuration));
        if (b.eta <= 0) {
          b.phase = 'fighting';
          b.progress = 0;
          b.eta = b.kind === 'raid' ? 38 : 55;
        }
        continue;
      }

      // Fighting or Looting phase between two AI kingdoms!
      const defStats = this.defenseStats(target);
      const wallFactor = 1 + (b.wallIntegrity / 100) * (target.town.walls * 0.24 + target.town.watchtower * 0.14 + target.town.oil * 0.1 + target.town.ballista * 0.12);
      const atkRate = Math.max(18, b.attackerTroops * 0.032) * (0.85 + this.rnd() * 0.3);
      const defRate = Math.max(18, b.defenderTroops * 0.034 * wallFactor) * (0.85 + this.rnd() * 0.3);

      // Wall integrity wears down under siege
      const wallWear = (b.kind === 'siege' ? 2.4 : 1.1) * (b.attackerTroops / Math.max(1_000, defStats.gateMaxHp * 2.5)) * dt;
      b.wallIntegrity = Math.max(0, b.wallIntegrity - wallWear);

      b.attackerTroops = Math.max(0, b.attackerTroops - defRate * dt);
      b.defenderTroops = Math.max(0, b.defenderTroops - atkRate * dt);
      target.garrison = Math.max(150, Math.round(b.defenderTroops));
      target.contested = Math.min(1, target.contested + dt * 0.2);

      if (b.kind === 'raid' && b.wallIntegrity < 70) {
        b.phase = 'looting';
        b.lootStolen += Math.round((25 + target.town.market * 14 + target.town.farm * 10) * dt);
        target.devastation = Math.min(1, (target.devastation ?? 0) + dt * 0.025);
      }

      b.eta = Math.max(0, b.eta - dt);
      const atkRatio = b.attackerTroops / Math.max(1, b.attackerMaxTroops);
      const defRatio = b.defenderTroops / Math.max(1, b.defenderMaxTroops);
      b.progress = Math.min(1, 1 - Math.min(atkRatio, defRatio));

      if (b.attackerTroops <= b.attackerMaxTroops * 0.14 || (b.kind === 'raid' && b.eta <= 0 && b.defenderTroops > b.attackerTroops)) {
        // Defender repelled the attack!
        from.garrison = Math.min(40_000, Math.round(from.garrison + b.attackerTroops * 0.6));
        target.contested = 0;
        const msg = `${KINGDOMS[target.kingdom].short} REPELLED ${KINGDOMS[b.attacker].short} AT ${target.name}!`;
        this.log(msg, 'conquest');
        headline = msg;
        this.worldBattles.splice(i, 1);
      } else if (b.defenderTroops <= b.defenderMaxTroops * 0.12 || (b.kind === 'raid' && b.eta <= 0)) {
        // Attacker won!
        this.finalizeAiBattleVictory(b, from, target);
        const msg =
          b.kind === 'raid'
            ? `${KINGDOMS[b.attacker].short} LOOTED ${target.name} (+${b.lootStolen}g PLUNDERED)!`
            : `${KINGDOMS[b.attacker].name} CONQUERED ${target.name} FROM ${KINGDOMS[b.defender].short}!`;
        this.log(msg, b.kind === 'raid' ? 'raid' : b.zombie ? 'zombie' : 'conquest');
        headline = msg;
        this.worldBattles.splice(i, 1);
      }
    }
    return headline;
  }

  private finalizeAiBattleVictory(b: WorldBattle, from: KingdomFort, target: KingdomFort) {
    target.contested = 0;
    if (b.kind === 'raid') {
      const loot = Math.max(b.lootStolen, Math.round(this.loot(target) * 0.45));
      this.relations[b.attacker].treasury += loot;
      target.devastation = Math.min(1, (target.devastation ?? 0) + 0.55);
      target.unrest = Math.min(1, target.unrest + 0.25);
      // Raiders damage a random village building
      const econ: EconomyBuildingId[] = ['farm', 'pasture', 'market', 'lumber', 'granary'];
      const hit = econ.find((id) => target.town[id] > 1);
      if (hit) target.town[hit]--;
      from.garrison = Math.min(40_000, Math.round(from.garrison + b.attackerTroops * 0.85));
      return;
    }
    target.kingdom = b.attacker;
    target.garrison = Math.max(1_400, Math.round(b.attackerTroops * 0.85));
    target.unrest = 0.52;
    target.devastation = Math.min(1, (target.devastation ?? 0) + 0.35);
    if (b.zombie) target.crisis = 'zombie';
  }

  /** Apply the real 3D outcome of a spectated AI vs AI battle back to the world globe! */
  resolveSpectatedBattle(
    battleId: string,
    attackerWon: boolean,
    attackerSurviveRatio: number,
    defenderSurviveRatio: number,
    lootStolen: number,
  ): string | null {
    const idx = this.worldBattles.findIndex((b) => b.id === battleId);
    if (idx < 0) return null;
    const b = this.worldBattles[idx];
    b.spectating = false;
    const from = this.forts.find((f) => f.id === b.fromFortId);
    const target = this.forts.find((f) => f.id === b.targetFortId);
    this.worldBattles.splice(idx, 1);
    if (!from || !target) return null;

    b.attackerTroops = Math.round(b.attackerMaxTroops * Math.max(0.08, attackerSurviveRatio));
    b.defenderTroops = Math.round(b.defenderMaxTroops * Math.max(0.08, defenderSurviveRatio));
    b.lootStolen = Math.max(b.lootStolen, Math.round(lootStolen));

    if (attackerWon) {
      this.finalizeAiBattleVictory(b, from, target);
      const msg =
        b.kind === 'raid'
          ? `${KINGDOMS[b.attacker].short} RAIDED & LOOTED ${target.name} (${b.lootStolen}g)!`
          : `${KINGDOMS[b.attacker].name} CAPTURED ${target.name} FROM ${KINGDOMS[b.defender].short}!`;
      this.log(msg, b.kind === 'raid' ? 'raid' : 'conquest');
      this.activeCrises = syncKingdomStats(this.relations, this.forts);
      return msg;
    }

    target.garrison = Math.max(400, b.defenderTroops);
    target.contested = 0;
    from.garrison = Math.min(40_000, Math.round(from.garrison + b.attackerTroops * 0.5));
    const msg = `${KINGDOMS[target.kingdom].name} DEFENDED ${target.name} AGAINST ${KINGDOMS[b.attacker].short}!`;
    this.log(msg, 'conquest');
    this.activeCrises = syncKingdomStats(this.relations, this.forts);
    return msg;
  }

  /** Defense rating, gate HP, tower count, and village protection % for a fort. */
  defenseStats(f: KingdomFort): FortDefenseStats {
    const t = f.town;
    const gateMul = (isOurs(f) ? this.gateBonus() : 1) * (1 + t.walls * 0.35);
    const gateMaxHp = Math.round((f.isCapital ? 1_300 : 900) * gateMul);
    const towerCount = t.watchtower > 0 ? Math.min(6, 1 + t.watchtower) : 0;
    const villageProtection = Math.min(92, t.walls * 10 + t.watchtower * 9 + t.spikes * 8 + t.militiaHall * 16 + t.oil * 4);
    const rating = Math.round(
      f.garrison * (1 + t.walls * 0.35 + t.watchtower * 0.16 + t.spikes * 0.1 + t.oil * 0.12 + t.ballista * 0.15 + t.militiaHall * 0.12)
      + t.walls * 500 + t.watchtower * 420 + t.spikes * 260 + t.oil * 380 + t.ballista * 540 + t.militiaHall * 320,
    );
    const wallStyle: FortDefenseStats['wallStyle'] =
      t.walls >= 4 ? 'citadel' : t.walls >= 2 ? 'stone' : t.walls >= 1 ? 'palisade' : 'none';
    return { rating, gateMaxHp, towerCount, villageProtection, wallStyle };
  }

  /** Repair devastation & rebuild looted village plots at an owned fort. */
  repairFort(f: KingdomFort): string | null {
    if (!isOurs(f)) return null;
    if ((f.devastation ?? 0) <= 0.02) return 'This village needs no repairs.';
    const goldCost = Math.max(90, Math.round(f.devastation * 280));
    const woodCost = Math.max(25, Math.round(f.devastation * 70));
    const stoneCost = Math.max(15, Math.round(f.devastation * 45));
    if (this.gold < goldCost || this.wood < woodCost || this.stone < stoneCost) {
      return `Need ${goldCost}g, ${woodCost} wood & ${stoneCost} stone to repair ${f.name}.`;
    }
    this.gold -= goldCost;
    this.wood -= woodCost;
    this.stone -= stoneCost;
    f.devastation = 0;
    f.unrest = Math.max(0, f.unrest - 0.18);
    const msg = `Rebuilt & repaired ${f.name}! Village production fully restored.`;
    this.log(msg, 'conquest');
    return msg;
  }

  /** Apply real-time village looting when enemy raiders burn/pillage one of our plots in 3D. */
  applyPlayerVillageLoot(f: KingdomFort, plotKind: EconomyBuildingId): { gold: number; food: number; wood: number; damaged: boolean } {
    const prot = 1 - Math.min(0.75, f.town.militiaHall * 0.15);
    const gold = Math.min(Math.floor(this.gold), Math.round((85 + f.town[plotKind] * 45) * prot));
    const food = Math.min(Math.floor(this.food), Math.round((35 + f.town.farm * 20) * prot));
    const wood = Math.min(Math.floor(this.wood), Math.round((25 + f.town.lumber * 15) * prot));
    this.gold = Math.max(0, this.gold - gold);
    this.food = Math.max(0, this.food - food);
    this.wood = Math.max(0, this.wood - wood);
    f.devastation = Math.min(1, (f.devastation ?? 0) + 0.28 * prot);
    f.unrest = Math.min(1, f.unrest + 0.12);
    let damaged = false;
    if (f.town[plotKind] > 1 && this.rnd() < 0.65 * prot) {
      f.town[plotKind]--;
      damaged = true;
    }
    this.log(`Raiders looted ${plotKind} at ${f.name}: -${gold}g, -${food} food, -${wood} wood!`, 'raid');
    return { gold, food, wood, damaged };
  }

  defence(f: KingdomFort): number {
    return this.defenseStats(f).rating;
  }

  /** The garrison fights without us. Returns true if it holds. */
  resolveInvasion(): boolean {
    const inv = this.invasion;
    this.invasion = null;
    if (inv?.battleId) {
      this.worldBattles = this.worldBattles.filter((b) => b.id !== inv.battleId);
    }
    const f = inv && this.forts.find((e) => e.id === inv.fortId);
    if (!inv || !f || !isOurs(f)) return true;
    const held = this.defence(f) * (0.82 + this.rnd() * 0.42) >= inv.strength;
    f.garrison = Math.floor(f.garrison * (held ? 0.74 : 0.2));
    if (!held) {
      if (inv.kind === 'raid') {
        // Raiders loot the village heavily and devastate it rather than taking the castle!
        const lostGold = Math.min(Math.floor(this.gold), 240 + Math.round(inv.strength * 0.14));
        const lostFood = Math.min(Math.floor(this.food), 95 + f.town.farm * 25);
        const lostWood = Math.min(Math.floor(this.wood), 75 + f.town.lumber * 20);
        this.gold -= lostGold;
        this.food -= lostFood;
        this.wood -= lostWood;
        f.devastation = Math.min(1, (f.devastation ?? 0) + 0.65);
        f.unrest = Math.min(1, f.unrest + 0.22);
        this.log(`${KINGDOMS[inv.kingdom].name} RAIDED ${f.name}! Lost ${lostGold}g, ${lostFood} food & ${lostWood} wood.`, 'raid');
      } else {
        f.kingdom = inv.kingdom;
        f.captureProgress = 0;
        f.garrison = Math.max(1_800, Math.round(inv.strength * 0.6));
        f.devastation = Math.min(1, (f.devastation ?? 0) + 0.45);
        if (inv.zombie) f.crisis = 'zombie';
        this.log(`${f.name} FELL TO ${KINGDOMS[inv.kingdom].name}!`, inv.zombie ? 'zombie' : 'war');
      }
    } else {
      this.log(`Walls & garrison at ${f.name} repelled ${KINGDOMS[inv.kingdom].name}!`, 'conquest');
    }
    return held;
  }

  /** Raise our banner. Sparing the town keeps it productive; sacking strips it for gold & resources. */
  settle(f: KingdomFort, sack: boolean): { gold: number; food: number; recruits: UnitType[] } {
    const full = this.loot(f);
    const gold = sack ? full : Math.round(full * 0.4);
    const food = 120 + f.town.farm * 55 + f.town.fishery * 40;
    this.gold += gold;
    this.food += food;
    this.metal += sack ? 45 : 20;
    this.stone += sack ? 55 : 25;
    if (sack) {
      for (const b of BUILDINGS) if (b.id !== 'walls') f.town[b.id] = Math.floor(f.town[b.id] / 2);
      f.unrest = 0.85;
    } else {
      f.unrest = Math.max(f.unrest, 0.22);
    }
    // Conquering a fort cleanses zombie outbreaks and grants huge manpower & troops!
    if (f.crisis === 'zombie') {
      f.crisis = 'none';
      f.crisisTimer = 0;
    }
    const gainedMen = sack ? 400 : f.isCapital ? 4_500 : 1_600;
    this.men = Math.min(this.menCap(), this.men + gainedMen);
    this.strategicTroops = Math.min(this.armyCap(), this.strategicTroops + (sack ? 500 : f.isCapital ? 3_500 : 1_400));
    f.garrison = sack ? 800 : 1_800;

    const army = KINGDOM_ARMIES[f.originalKingdom === 'valerion' ? 'valerion' : f.originalKingdom];
    const n = sack ? 2 : f.isCapital ? 7 : 4;
    const pool = [...army.line, ...army.ranged];
    this.log(`Valerion Crown captured ${f.name} (${sack ? 'Sacked' : 'Spared'})!`, 'conquest');
    return { gold, food, recruits: Array.from({ length: n }, (_, i) => pool[i % pool.length]) };
  }

  // ---- Hands-On Citizen Jobs, Planting, Farming, Animal Farming, Fishing, Cooking & Businesses

  doJob(job: 'plant' | 'harvest' | 'animals' | 'fish' | 'mine' | 'smelt' | 'cook', here: KingdomFort): string {
    const plough = this.unlockedTechs.has('heavyPloughs') ? 1.35 : 1;
    const sea = this.unlockedTechs.has('navalEngineering') ? 1.4 : 1;
    this.work.jobsCompleted++;
    switch (job) {
      case 'plant': {
        this.work.seedsPlanted++;
        here.crop = Math.min(1, here.crop + 0.35);
        this.food += Math.round(14 * plough);
        return `Planted wheat fields at ${here.name}! Crop growth +35%, +${Math.round(14 * plough)} food.`;
      }
      case 'harvest': {
        const gain = Math.round((28 + here.town.farm * 18) * plough * (here.crisis === 'drought' ? 0.35 : 1));
        this.food += gain;
        this.gold += 35;
        here.crop = Math.max(0.15, here.crop - 0.45);
        return `Harvested ripe grain: +${gain} Food & +35 Gold!`;
      }
      case 'animals': {
        const foodGain = 22 + here.town.pasture * 14;
        const goldGain = 45 + here.town.pasture * 18;
        this.food += foodGain;
        this.gold += goldGain;
        return `Tended cows, sheep & poultry: +${foodGain} Food (milk/meat) & +${goldGain} Gold!`;
      }
      case 'fish': {
        const fishGain = Math.round((24 + here.town.fishery * 16) * sea);
        const pearl = this.rnd() < 0.25 ? 65 : 0;
        this.fish += fishGain;
        this.gold += 25 + pearl;
        return pearl
          ? `Caught ${fishGain} Fresh Fish + found a rare Pearl (+${25 + pearl} Gold)!`
          : `Fished the waters: +${fishGain} Fish & +25 Gold!`;
      }
      case 'mine': {
        const oreGain = 16 + here.town.mine * 10;
        const stoneGain = 14 + here.town.quarry * 8;
        const goldGain = 40 + here.town.mine * 14;
        this.ore += oreGain;
        this.stone += stoneGain;
        this.gold += goldGain;
        return `Mined veins: +${oreGain} Ore, +${stoneGain} Stone & +${goldGain} Gold!`;
      }
      case 'smelt': {
        if (this.ore < 10) return 'Need at least 10 Ore to smelt Metal ingots!';
        const used = Math.min(this.ore, 20 + here.town.smelter * 8);
        const forged = Math.round(used * 0.9);
        this.ore -= used;
        this.metal += forged;
        this.gold += 30;
        return `Forged ${used} Ore into +${forged} Steel Metal & +30 Gold!`;
      }
      case 'cook': {
        if (this.food < 20 && this.fish < 15) return 'Need 20 Food or 15 Fish to cook a Royal Feast!';
        if (this.fish >= 15) this.fish -= 15;
        else this.food -= 20;
        this.work.feasts += 2;
        this.food += 45;
        here.unrest = Math.max(0, here.unrest - 0.08);
        return 'Cooked 2 Royal Feasts! (+45 Rations, unrest lowered, ready to sell for high gold)';
      }
    }
  }

  sellFeasts(): string | null {
    if (this.work.feasts <= 0) return null;
    const count = this.work.feasts;
    const priceEach = this.unlockedTechs.has('guildBanking') ? 135 : 95;
    const earned = count * priceEach;
    this.work.feasts = 0;
    this.gold += earned;
    this.work.totalSalesGold += earned;
    return `Sold ${count} Royal Feasts at market for +${earned} Gold!`;
  }

  upgradeBusiness(id: BusinessId): string | null {
    const spec = BUSINESSES.find((b) => b.id === id);
    if (!spec) return null;
    const lvl = this.work.businesses[id];
    if (lvl >= 5) return `${spec.name} is already max level.`;
    const mul = 1 + lvl * 0.7;
    const g = Math.round(spec.gold * mul);
    const w = Math.round(spec.wood * mul);
    const s = Math.round(spec.stone * mul);
    const m = Math.round(spec.metal * mul);
    if (this.gold < g || this.wood < w || this.stone < s || this.metal < m) {
      return `Need ${g}g${w ? `, ${w} wood` : ''}${s ? `, ${s} stone` : ''}${m ? `, ${m} metal` : ''}.`;
    }
    this.gold -= g;
    this.wood -= w;
    this.stone -= s;
    this.metal -= m;
    this.work.businesses[id]++;
    const msg = `${spec.name} upgraded to Level ${this.work.businesses[id]}!`;
    this.log(msg, 'conquest');
    return msg;
  }

  // ---- Tech Tree, Navy, Spies & Dynasty

  unlockTech(id: TechId): string | null {
    if (this.unlockedTechs.has(id)) return 'Already researched.';
    const t = TECHS.find((e) => e.id === id);
    if (!t) return null;
    if (this.gold < t.gold || this.metal < t.metal || this.wood < t.wood || this.stone < t.stone) {
      return `Need ${t.gold}g, ${t.metal} metal, ${t.wood} wood, ${t.stone} stone.`;
    }
    this.gold -= t.gold;
    this.metal -= t.metal;
    this.wood -= t.wood;
    this.stone -= t.stone;
    this.unlockedTechs.add(id);
    const msg = `RESEARCHED ${t.name.toUpperCase()} (${computeEra(this.unlockedTechs).toUpperCase()} ERA)!`;
    this.log(msg, 'conquest');
    return msg;
  }

  buildShip(kind: 'galley' | 'frigate' | 'carrack'): string {
    const costs = {
      galley: { gold: 320, wood: 80, metal: 15 },
      frigate: { gold: 780, wood: 140, metal: 65 },
      carrack: { gold: 480, wood: 110, metal: 20 },
    }[kind];
    if (this.gold < costs.gold || this.wood < costs.wood || this.metal < costs.metal) {
      return `Need ${costs.gold}g, ${costs.wood} wood, ${costs.metal} metal.`;
    }
    this.gold -= costs.gold;
    this.wood -= costs.wood;
    this.metal -= costs.metal;
    if (kind === 'galley') this.fleet.galleys++;
    else if (kind === 'frigate') this.fleet.frigates++;
    else this.fleet.carracks++;
    const msg = `Launched a new ${kind.toUpperCase()} into your Royal Fleet!`;
    this.log(msg, 'conquest');
    return msg;
  }

  bombardKingdom(target: KingdomId): string {
    const warships = this.fleet.galleys + this.fleet.frigates * 3;
    if (warships <= 0) return 'Build Galleys or War Frigates first!';
    if (this.gold < 200) return 'Naval bombardment costs 200 gold in powder & shot.';
    this.gold -= 200;
    this.fleet.blockading = target;
    const hit = this.forts.find((f) => f.kingdom === target);
    if (!hit) return 'No forts left to bombard.';
    const dmg = Math.min(Math.round(hit.garrison * 0.35), warships * 420);
    hit.garrison = Math.max(350, hit.garrison - dmg);
    const msg = `Royal Fleet bombarded ${hit.name} (${KINGDOMS[target].short}): -${formatTroops(dmg)} enemy troops!`;
    this.log(msg, 'war');
    return msg;
  }

  recruitSpy(): string {
    if (this.gold < 300) return 'Recruiting a spy costs 300 gold.';
    this.gold -= 300;
    this.spies.spies++;
    return `Recruited a Royal Spy (${this.spies.spies} active).`;
  }

  spyOperation(op: 'intel' | 'sabotage' | 'poison' | 'assassinate', target: KingdomId): string {
    if (target === 'valerion') return 'Cannot spy on yourself.';
    if (this.spies.spies < 1) return 'Recruit a Spy first (300 gold).';
    if (this.gold < 250) return 'Covert operation costs 250 gold.';
    this.gold -= 250;
    const k = KINGDOMS[target];
    if (op === 'intel') {
      this.spies.intelRevealed[target] = true;
      const risk = k.personality === 'opportunist' || k.personality === 'ruthless' ? 'HIGH BETRAYAL RISK' : 'STABLE';
      return `Spy Intel on ${k.name}: ${k.rulerName} (${k.personality.toUpperCase()}) · ${risk}.`;
    }
    if (op === 'sabotage') {
      this.spies.spies--;
      const fort = this.forts.find((f) => f.kingdom === target);
      if (fort) {
        this.spies.sabotagedForts[fort.id] = 0.55;
        fort.garrison = Math.max(400, Math.round(fort.garrison * 0.78));
        const msg = `Spies sabotaged ${fort.name}! Gate weakened & -22% garrison.`;
        this.log(msg, 'war');
        return msg;
      }
      return 'No fort to sabotage.';
    }
    if (op === 'poison') {
      this.spies.spies--;
      for (const f of this.forts) {
        if (f.kingdom === target) f.unrest = Math.min(1, f.unrest + 0.4);
      }
      const msg = `Spies poisoned granaries across ${k.name}! Unrest surged (+40%).`;
      this.log(msg, 'rebellion');
      return msg;
    }
    // Assassinate rival King!
    this.spies.spies--;
    if (this.rnd() < 0.62) {
      const targetForts = this.forts.filter((f) => f.kingdom === target);
      let flipped = 0;
      for (const f of targetForts.slice(0, 2)) {
        f.unrest = 0.92;
        if (f.originalKingdom !== target) {
          f.kingdom = f.originalKingdom;
          flipped++;
        }
      }
      const msg = `ASSASSINATION! ${k.rulerName} slain! Civil war erupts in ${k.name}${flipped ? ` (${flipped} forts broke away!)` : ''}!`;
      this.log(msg, 'rebellion');
      return msg;
    }
    this.relations[target].relation = Math.max(-100, this.relations[target].relation - 45);
    const msg = `Assassination against ${k.rulerName} failed! Relations plunged.`;
    this.log(msg, 'war');
    return msg;
  }

  appointGeneral(): string {
    if (this.dynasty.generals.length >= 4) return 'Maximum 4 Generals appointed.';
    if (this.gold < 450) return 'Appointing a General costs 450 gold.';
    this.gold -= 450;
    const gen = nextGeneralCandidate(this.dynasty.generals.length);
    this.dynasty.generals.push(gen);
    const msg = `Appointed ${gen.name} (${gen.trait}: ${gen.bonus})!`;
    this.log(msg, 'conquest');
    return msg;
  }

  rewardGeneral(id: string): string {
    const g = this.dynasty.generals.find((e) => e.id === id);
    if (!g) return 'General not found.';
    if (this.gold < 200) return 'Rewarding a General costs 200 gold.';
    this.gold -= 200;
    g.loyalty = Math.min(100, g.loyalty + 28);
    this.dynasty.legitimacy = Math.min(100, this.dynasty.legitimacy + 4);
    return `Rewarded ${g.name} with land & gold. Loyalty now ${Math.round(g.loyalty)}%.`;
  }

  snapshotExtras(): EmpireExtrasSnap {
    return {
      season: this.season,
      weather: this.weather,
      year: this.year,
      era: computeEra(this.unlockedTechs),
      unlockedTechs: [...this.unlockedTechs],
      fleet: { ...this.fleet },
      spies: {
        spies: this.spies.spies,
        intelRevealed: { ...this.spies.intelRevealed },
        sabotagedForts: { ...this.spies.sabotagedForts },
      },
      dynasty: {
        ...this.dynasty,
        generals: this.dynasty.generals.map((g) => ({ ...g })),
      },
      work: {
        ...this.work,
        businesses: { ...this.work.businesses },
      },
      farmEstate: this.farmEstate ? { ...this.farmEstate } : null,
    };
  }

  snapshotDiplomacy(): DiplomacySnapshot {
    return {
      relations: this.relations,
      chronicle: this.chronicle,
      activeCrises: this.activeCrises,
    };
  }

  // ---- Saving

  save(extra: Pick<SaveData, 'army' | 'veterancy' | 'kills' | 'fortId'>) {
    const { gold, food, fish, wood, stone, ore, metal, men, strategicTroops, time } = this;
    const data: SaveData = {
      gold,
      food,
      fish,
      wood,
      stone,
      ore,
      metal,
      men,
      strategicTroops,
      time,
      ...extra,
      forts: this.forts.map(({ id, kingdom, town, garrison, population, unrest, crop, crisis, crisisTimer, devastation }) => ({
        id,
        kingdom,
        town,
        garrison,
        population,
        unrest,
        crop,
        crisis,
        crisisTimer,
        devastation,
      })),
      relations: this.relations,
      farmEstate: this.farmEstate,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* storage unavailable */
    }
  }

  load(): Pick<SaveData, 'army' | 'veterancy' | 'kills' | 'fortId'> | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      if (!Array.isArray(d.forts) || !Array.isArray(d.army) || !d.forts.some((f) => f.kingdom === 'valerion')) return null;
      if (d.forts.every((f) => f.kingdom === 'valerion')) return null;
      for (const s of d.forts) {
        const f = this.forts.find((e) => e.id === s.id);
        if (!f || !(s.kingdom in KINGDOMS)) continue;
        Object.assign(f, s, {
          town: { ...emptyTown(), ...s.town },
          captureProgress: s.kingdom === 'valerion' ? 1 : 0,
          crisis: s.crisis ?? 'none',
          crisisTimer: s.crisisTimer ?? 0,
          devastation: s.devastation ?? 0,
        });
      }
      for (const k of ['gold', 'food', 'fish', 'wood', 'stone', 'ore', 'metal', 'men', 'strategicTroops', 'time'] as const) {
        if (Number.isFinite(d[k])) this[k] = d[k];
      }
      if (d.relations) {
        for (const id of KINGDOM_ORDER) {
          if (d.relations[id]) this.relations[id] = { ...this.relations[id], ...d.relations[id] };
        }
      }
      if (d.farmEstate && typeof d.farmEstate.tier === 'number') {
        this.farmEstate = { ...d.farmEstate };
      }
      this.activeCrises = syncKingdomStats(this.relations, this.forts);
      return { army: d.army, veterancy: d.veterancy ?? 0, kills: d.kills ?? 0, fortId: d.fortId };
    } catch {
      return null;
    }
  }

  /** Apply sales, kingdom food shipments, citizen benefits, barter resources & diplomatic trade gains from Farm Frenzy 3D! */
  applyFarmSync(reward: FarmSyncReward): string | null {
    if (reward.estateSync) {
      this.farmEstate = { ...reward.estateSync };
    }
    const hasResourceDelta =
      reward.goldDelta > 0 ||
      reward.foodDelta > 0 ||
      reward.fishDelta > 0 ||
      reward.woodDelta > 0 ||
      reward.stoneDelta > 0 ||
      reward.oreDelta > 0 ||
      reward.metalDelta > 0 ||
      Boolean(reward.unrestDelta) ||
      Boolean(reward.populationDelta) ||
      Boolean(reward.manpowerDelta) ||
      Boolean(reward.feastsDelta) ||
      Boolean(reward.legitimacyDelta) ||
      Boolean(reward.relationBoost);

    if (reward.goldDelta > 0) {
      this.gold += reward.goldDelta;
      this.work.totalSalesGold += reward.goldDelta;
    }
    if (reward.foodDelta > 0) this.food += reward.foodDelta;
    if (reward.fishDelta > 0) this.fish += reward.fishDelta;
    if (reward.woodDelta > 0) this.wood += reward.woodDelta;
    if (reward.stoneDelta > 0) this.stone += reward.stoneDelta;
    if (reward.oreDelta > 0) this.ore += reward.oreDelta;
    if (reward.metalDelta > 0) this.metal += reward.metalDelta;
    if (reward.manpowerDelta && reward.manpowerDelta > 0) {
      this.men = Math.min(Math.max(this.men, this.menCap()), this.men + reward.manpowerDelta);
    }
    if (reward.feastsDelta && reward.feastsDelta > 0) {
      this.work.feasts += reward.feastsDelta;
    }
    if (reward.legitimacyDelta && reward.legitimacyDelta > 0) {
      this.dynasty.legitimacy = Math.min(100, this.dynasty.legitimacy + reward.legitimacyDelta);
    }

    const ours = this.owned();
    if (ours.length > 0) {
      if (reward.unrestDelta && reward.unrestDelta < 0) {
        for (const f of ours) {
          f.unrest = Math.max(0, f.unrest + reward.unrestDelta);
        }
      }
      if (reward.populationDelta && reward.populationDelta > 0) {
        const perFort = reward.populationDelta / ours.length;
        for (const f of ours) {
          f.population = Math.min(250_000, Math.round(f.population + perFort));
        }
      }
    }

    if (reward.relationBoost) {
      const { kingdomId, delta } = reward.relationBoost;
      const rel = this.relations[kingdomId];
      if (rel && kingdomId !== 'valerion') {
        rel.relation = Math.max(-100, Math.min(100, rel.relation + delta));
        if (rel.stance === 'hostile' && rel.relation > -10) rel.stance = 'neutral';
        else if (rel.stance === 'neutral' && rel.relation >= 22) rel.stance = 'trade';
      }
    }

    if (!hasResourceDelta && !reward.headline) return null;

    if (hasResourceDelta) this.work.jobsCompleted++;
    const msg =
      reward.headline ??
      `FARM TRADE SYNCED: +${Math.round(reward.goldDelta)}g${reward.foodDelta > 0 ? `, +${Math.round(reward.foodDelta)} FOOD` : ''}!`;
    this.log(msg, 'alliance');
    return msg;
  }

  static clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* storage unavailable */
    }
  }
}
