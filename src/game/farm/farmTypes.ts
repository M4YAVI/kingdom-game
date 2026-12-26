import type { KingdomId } from '../wars/earthKingdoms';
import type { Good } from '../wars/realm';

export type BiomeId = 'meadow' | 'savannah' | 'arctic' | 'imperial';

export type FarmSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type FarmWeather = 'clear' | 'rain' | 'drought' | 'storm' | 'blizzard';
export type FarmDisaster = 'none' | 'drought' | 'locusts' | 'plague' | 'blizzard';

export type LivestockSpecies =
  | 'chicken'
  | 'duck'
  | 'sheep'
  | 'goat'
  | 'cow'
  | 'pig'
  | 'bee'
  | 'ostrich'
  | 'penguin'
  | 'camel'
  | 'horse'
  | 'yak';

export type HelperSpecies = 'cat' | 'dog';
export type AnimalSpecies = LivestockSpecies | HelperSpecies;

export type VillagerRole = 'waterboy' | 'harvester' | 'artisan' | 'merchant' | 'guard';

export type PredatorSpecies = 'bear' | 'lion' | 'mole' | 'wolf' | 'boar' | 'fox';

export type ProductCategory = 'raw' | 'processed' | 'food' | 'luxury' | 'supply' | 'trophy';

export type ProductId =
  | 'egg'
  | 'duckEgg'
  | 'wool'
  | 'goatMilk'
  | 'milk'
  | 'truffle'
  | 'honey'
  | 'feather'
  | 'caviar'
  | 'camelWool'
  | 'saddle'
  | 'silkFleece'
  | 'flour'
  | 'spice'
  | 'eggPowder'
  | 'butter'
  | 'cheese'
  | 'yarn'
  | 'cloth'
  | 'cupcake'
  | 'feastCake'
  | 'banquetPlatter'
  | 'smokedHam'
  | 'caviarTin'
  | 'royalGarment'
  | 'cagedBear'
  | 'cagedLion'
  | 'cagedMole'
  | 'cagedWolf'
  | 'cagedBoar'
  | 'cagedFox';

export type FactoryId =
  | 'eggMill'
  | 'bakery'
  | 'creamery'
  | 'loomMill'
  | 'smokehouse'
  | 'tailor';

export type UpgradeId = 'well' | 'warehouse' | 'truck' | 'cage' | 'catSpeed' | 'dogGuard';

export interface ProductSpec {
  id: ProductId;
  name: string;
  short: string;
  category: ProductCategory;
  basePrice: number;
  storageSize: number;
  color: string;
  hex: number;
  accentHex: number;
  kingdomFood: number;
  airshipBuyPrice?: number;
  desc: string;
}

export interface LivestockSpec {
  id: LivestockSpecies;
  name: string;
  cost: number;
  product: ProductId;
  produceInterval: number;
  maxHunger: number;
  speed: number;
  scale: number;
  color: string;
  droughtProof?: boolean;
  winterHardiness?: boolean;
  desc: string;
}

export interface HelperSpec {
  id: HelperSpecies;
  name: string;
  cost: number;
  maxCount: number;
  color: string;
  desc: string;
}

export interface VillagerSpec {
  id: VillagerRole;
  name: string;
  cost: number;
  maxCount: number;
  revenuePerMin: number;
  color: string;
  tunicHex: number;
  hatHex: number;
  desc: string;
}

export interface FarmTierSpec {
  tier: number;
  name: string;
  upgradeCost: number;
  halfX: number;
  halfZ: number;
  maxLivestock: number;
  maxVillagersPerRole: number;
  passiveGoldPerMin: number;
  desc: string;
}

export interface PredatorSpec {
  id: PredatorSpecies;
  name: string;
  clicksToCage: number;
  speed: number;
  product: ProductId;
  scale: number;
  color: string;
  dangerText: string;
}

export interface FactoryRecipe {
  id: string;
  name: string;
  inputs: ReadonlyArray<{ product: ProductId; qty: number }>;
  output: ProductId;
  outputQty: number;
  duration: number;
  isFood: boolean;
}

export interface FactorySpec {
  id: FactoryId;
  name: string;
  short: string;
  buildCost: number;
  upgradeBaseCost: number;
  maxLevel: number;
  color: string;
  roofHex: number;
  wallHex: number;
  slotIndex: number;
  recipes: readonly FactoryRecipe[];
  desc: string;
}

export interface UpgradeSpec {
  id: UpgradeId;
  name: string;
  maxLevel: number;
  costs: readonly number[];
  desc: (lvl: number) => string;
}

export interface BiomeSpec {
  id: BiomeId;
  name: string;
  subtitle: string;
  skyTop: number;
  skyHorizon: number;
  groundHex: number;
  soilHex: number;
  grassHex: number;
  grassTipHex: number;
  waterHex: number;
  treeLeafHex: number;
  sunColor: number;
  fogColor: number;
  accentCss: string;
}

export interface CountryMarketProfile {
  kingdomId: KingdomId;
  name: string;
  short: string;
  emblem: string;
  color: string;
  specialty: string;
  demands: ReadonlyArray<{ product: ProductId; multiplier: number }>;
  barterResource: Good;
  barterQtyPer100g: number;
}

export interface TradeContract {
  id: string;
  kingdomId: KingdomId;
  countryName: string;
  emblem: string;
  color: string;
  title: string;
  items: ReadonlyArray<{ product: ProductId; qty: number }>;
  rewardGold: number;
  rewardRelation: number;
  rewardResource?: { good: Good; qty: number };
  timeLeft: number;
  maxTime: number;
}

export interface FarmEstateSnapshot {
  tier: number;
  tierName: string;
  livestockCount: number;
  villagerCount: number;
  revenuePerMin: number;
  foodPerMin: number;
}

export interface KingdomLiveContext {
  kingdomName: string;
  gold: number;
  food: number;
  fish: number;
  population: number;
  avgUnrest: number; // 0..1
  troops: number;
  legitimacy: number;
  activeCrisis: 'none' | 'drought' | 'plague' | 'zombie';
}

export interface FarmSyncReward {
  goldDelta: number;
  foodDelta: number;
  fishDelta: number;
  woodDelta: number;
  stoneDelta: number;
  oreDelta: number;
  metalDelta: number;
  unrestDelta?: number;
  populationDelta?: number;
  manpowerDelta?: number;
  feastsDelta?: number;
  legitimacyDelta?: number;
  estateSync?: FarmEstateSnapshot;
  relationBoost?: { kingdomId: KingdomId; delta: number; reason: string };
  headline?: string;
}

export interface ActiveFactorySnap {
  id: FactoryId;
  level: number;
  recipeIndex: number;
  autoCraft: boolean;
  busy: boolean;
  progress: number;
  batchCount: number;
  overclocked: boolean;
  heat: number;
  canStart: boolean;
}

export interface AnimalStatusSnap {
  id: number;
  x: number;
  y: number;
  hungry: boolean;
  sick: boolean;
  hungerRatio: number;
  produceRatio: number;
  golden: boolean;
  isBaby: boolean;
}

export interface LandmarkLabelSnap {
  id: string;
  x: number;
  y: number;
  title: string;
  sub: string;
  accent: string;
  ready?: boolean;
}

export interface FloatingPopupSnap {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  alpha: number;
}

export interface PredatorAlertSnap {
  id: number;
  species: PredatorSpecies;
  name: string;
  x: number;
  y: number;
  clicksLeft: number;
  totalClicks: number;
  incoming: boolean;
}

export interface FarmHudSnap {
  biome: BiomeId;
  biomeName: string;
  season: FarmSeason;
  year: number;
  weather: FarmWeather;
  disaster: FarmDisaster;
  disasterLeft: number;
  farmTier: number;
  farmTierName: string;
  livestockCount: number;
  livestockCap: number;
  revenuePerMin: number;
  paused: boolean;
  speed: 1 | 2;
  gold: number;
  totalSalesGold: number;
  totalKingdomFoodSent: number;
  contractsCompleted: number;
  water: number;
  maxWater: number;
  wellRefilling: boolean;
  autoSprinkler: boolean;
  warehouseUsed: number;
  warehouseCap: number;
  inventory: Partial<Record<ProductId, number>>;
  truckBusy: boolean;
  truckProgress: number;
  truckPayloadGold: number;
  truckCapacity: number;
  airshipBusy: boolean;
  airshipProgress: number;
  combo: number;
  feverCharge: number;
  feverActive: boolean;
  feverLeft: number;
  animalCounts: Record<AnimalSpecies, number>;
  villagerCounts: Record<VillagerRole, number>;
  factories: Record<FactoryId, ActiveFactorySnap>;
  upgrades: Record<UpgradeId, number>;
  contracts: TradeContract[];
  marketTrend: Partial<Record<ProductId, number>>;
  popups: FloatingPopupSnap[];
  predatorAlerts: PredatorAlertSnap[];
  animalStatuses: AnimalStatusSnap[];
  landmarkLabels: LandmarkLabelSnap[];
  goldenAnimalCount: number;
  sickAnimalCount: number;
  chestActive: boolean;
  locustClicksLeft: number;
  banner: { title: string; sub: string; color: string } | null;
  soundMuted: boolean;
}

// ============================================================================
// EXPANDABLE FARM ESTATE TIERS (1 -> 4)
// ============================================================================

export const FARM_TIERS: readonly FarmTierSpec[] = [
  {
    tier: 1,
    name: 'Homestead Pasture',
    upgradeCost: 0,
    halfX: 11.4,
    halfZ: 7.8,
    maxLivestock: 18,
    maxVillagersPerRole: 2,
    passiveGoldPerMin: 60,
    desc: 'Starter fenced pasture. Expand to fit huge herds & villager automation.',
  },
  {
    tier: 2,
    name: 'Twin-Meadow Manor',
    upgradeCost: 1400,
    halfX: 13.6,
    halfZ: 9.2,
    maxLivestock: 34,
    maxVillagersPerRole: 3,
    passiveGoldPerMin: 180,
    desc: 'Wider 3D pasture, 34 livestock cap, +180g/min estate tax revenue.',
  },
  {
    tier: 3,
    name: 'Grand Duchy Ranch',
    upgradeCost: 3600,
    halfX: 15.8,
    halfZ: 10.6,
    maxLivestock: 54,
    maxVillagersPerRole: 4,
    passiveGoldPerMin: 420,
    desc: 'Massive 3D ranchland, 54 livestock cap, 4 villagers per role, +420g/min.',
  },
  {
    tier: 4,
    name: 'Imperial Harvest Domain',
    upgradeCost: 7800,
    halfX: 18.0,
    halfZ: 12.0,
    maxLivestock: 80,
    maxVillagersPerRole: 5,
    passiveGoldPerMin: 950,
    desc: 'Maximum royal agricultural domain: 80 animals, 25 villagers, +950g/min!',
  },
];

// ============================================================================
// BIOMES & SEASONS
// ============================================================================

export const SEASON_ORDER: readonly FarmSeason[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_DURATION = 75;

export const BIOMES: Record<BiomeId, BiomeSpec> = {
  meadow: {
    id: 'meadow',
    name: 'Valerion Emerald Meadow',
    subtitle: 'Sunlit green valley beside your royal castle',
    skyTop: 0x3b82f6,
    skyHorizon: 0xdbeafe,
    groundHex: 0x5ca63e,
    soilHex: 0x8b6543,
    grassHex: 0x43a82f,
    grassTipHex: 0x9ae64a,
    waterHex: 0x38bdf8,
    treeLeafHex: 0x2f8536,
    sunColor: 0xfff4d6,
    fogColor: 0xcbe8ff,
    accentCss: '#22c55e',
  },
  savannah: {
    id: 'savannah',
    name: 'Savannah Goldfields',
    subtitle: 'Sun-baked plains rich in exotic plumes & spice trade',
    skyTop: 0xd97706,
    skyHorizon: 0xfef3c7,
    groundHex: 0xc29848,
    soilHex: 0x9b6236,
    grassHex: 0x7cb52a,
    grassTipHex: 0xc8e84e,
    waterHex: 0x22d3ee,
    treeLeafHex: 0x658a2d,
    sunColor: 0xffe4a8,
    fogColor: 0xfde6b8,
    accentCss: '#f59e0b',
  },
  arctic: {
    id: 'arctic',
    name: 'Frostfjord Arctic Coast',
    subtitle: 'Glacial bays prized for imperial caviar & winter wool',
    skyTop: 0x0284c7,
    skyHorizon: 0xe0f2fe,
    groundHex: 0xc8dfee,
    soilHex: 0x8aa8be,
    grassHex: 0x34b878,
    grassTipHex: 0x86efac,
    waterHex: 0x0ea5e9,
    treeLeafHex: 0x1d5f4a,
    sunColor: 0xf0f9ff,
    fogColor: 0xd9effc,
    accentCss: '#38bdf8',
  },
  imperial: {
    id: 'imperial',
    name: 'Imperial Grand Estate',
    subtitle: 'Golden highland capital of world trade & agriculture',
    skyTop: 0x4f46e5,
    skyHorizon: 0xfde68a,
    groundHex: 0x6d9c3c,
    soilHex: 0x7a5538,
    grassHex: 0x4db839,
    grassTipHex: 0xbef264,
    waterHex: 0x2563eb,
    treeLeafHex: 0xd97706,
    sunColor: 0xffedd5,
    fogColor: 0xfbe8c4,
    accentCss: '#a855f7',
  },
};

// ============================================================================
// PRODUCTS (31 Raw, Artisan Food, Luxury & Captured Predator Goods)
// ============================================================================

export const PRODUCTS: Record<ProductId, ProductSpec> = {
  egg: {
    id: 'egg',
    name: 'Fresh Egg',
    short: 'Egg',
    category: 'raw',
    basePrice: 20,
    storageSize: 1,
    color: '#fef3c7',
    hex: 0xfef3c7,
    accentHex: 0xf59e0b,
    kingdomFood: 6,
    desc: 'Laid by Golden Hens. Mill into Egg Powder or sell.',
  },
  duckEgg: {
    id: 'duckEgg',
    name: 'Golden Duck Egg',
    short: 'Duck Egg',
    category: 'raw',
    basePrice: 36,
    storageSize: 1,
    color: '#bae6fd',
    hex: 0xe0f2fe,
    accentHex: 0xf59e0b,
    kingdomFood: 11,
    desc: 'Rich gourmet duck egg prized by bakers & courts.',
  },
  wool: {
    id: 'wool',
    name: 'Fine Wool',
    short: 'Wool',
    category: 'raw',
    basePrice: 48,
    storageSize: 1,
    color: '#f8fafc',
    hex: 0xf8fafc,
    accentHex: 0xcbd5e1,
    kingdomFood: 0,
    desc: 'Sheared from Merino Sheep. Spin into Yarn & Tapestry Cloth.',
  },
  goatMilk: {
    id: 'goatMilk',
    name: 'Alpine Goat Milk',
    short: 'Goat Milk',
    category: 'raw',
    basePrice: 60,
    storageSize: 1,
    color: '#fef9c3',
    hex: 0xfef9c3,
    accentHex: 0x84cc16,
    kingdomFood: 15,
    desc: 'Drought-proof mountain milk. Churn directly into Cheese!',
  },
  milk: {
    id: 'milk',
    name: 'Fresh Milk',
    short: 'Milk',
    category: 'raw',
    basePrice: 68,
    storageSize: 1,
    color: '#e0f2fe',
    hex: 0xf8fafc,
    accentHex: 0x38bdf8,
    kingdomFood: 16,
    desc: 'Rich dairy milk from Spotted Cows. Churn into Butter & Cheese.',
  },
  truffle: {
    id: 'truffle',
    name: 'Royal Truffle & Pork',
    short: 'Truffle',
    category: 'raw',
    basePrice: 98,
    storageSize: 2,
    color: '#d6a48e',
    hex: 0x7c4a32,
    accentHex: 0xf4a896,
    kingdomFood: 24,
    desc: 'Foraged by Royal Pigs. Smoke into Ham or cook Banquets.',
  },
  honey: {
    id: 'honey',
    name: 'Royal Golden Honey',
    short: 'Honey',
    category: 'food',
    basePrice: 125,
    storageSize: 1,
    color: '#facc15',
    hex: 0xfacc15,
    accentHex: 0xb45309,
    kingdomFood: 30,
    desc: 'Pure golden nectar from Giant Honeybees! Never spoils in droughts.',
  },
  feather: {
    id: 'feather',
    name: 'Exotic Plume',
    short: 'Plume',
    category: 'raw',
    basePrice: 115,
    storageSize: 1,
    color: '#fde047',
    hex: 0xfef08a,
    accentHex: 0xf97316,
    kingdomFood: 0,
    desc: 'Prized ostrich plumes for Noble Silk Garments.',
  },
  caviar: {
    id: 'caviar',
    name: 'Arctic Roe',
    short: 'Roe',
    category: 'raw',
    basePrice: 140,
    storageSize: 1,
    color: '#38bdf8',
    hex: 0x0f172a,
    accentHex: 0x38bdf8,
    kingdomFood: 28,
    desc: 'Harvested by Emperor Penguins. Tin into Imperial Caviar.',
  },
  camelWool: {
    id: 'camelWool',
    name: 'Caravan Cashmere',
    short: 'Cashmere',
    category: 'raw',
    basePrice: 155,
    storageSize: 1,
    color: '#fdba74',
    hex: 0xfdba74,
    accentHex: 0x9a3412,
    kingdomFood: 0,
    desc: 'Fine drought-proof camel cashmere woven into royal fabrics.',
  },
  saddle: {
    id: 'saddle',
    name: 'Royal War Saddle',
    short: 'Saddle',
    category: 'luxury',
    basePrice: 240,
    storageSize: 2,
    color: '#b45309',
    hex: 0x92400e,
    accentHex: 0xfacc15,
    kingdomFood: 0,
    desc: 'Prized cavalry gear crafted from Shire Stallion stables!',
  },
  silkFleece: {
    id: 'silkFleece',
    name: 'Royal Silk-Fleece',
    short: 'Silk',
    category: 'raw',
    basePrice: 185,
    storageSize: 2,
    color: '#e9d5ff',
    hex: 0xf3e8ff,
    accentHex: 0xc084fc,
    kingdomFood: 0,
    desc: 'Ultra-soft Alpine Yak fleece worth a fortune in global trade.',
  },
  flour: {
    id: 'flour',
    name: 'Golden Flour Sack',
    short: 'Flour',
    category: 'supply',
    basePrice: 15,
    storageSize: 1,
    color: '#fde68a',
    hex: 0xfef08a,
    accentHex: 0xb45309,
    kingdomFood: 8,
    airshipBuyPrice: 22,
    desc: 'Order via Supply Airship to bake Feast Cakes.',
  },
  spice: {
    id: 'spice',
    name: 'Royal Spice Jar',
    short: 'Spice',
    category: 'supply',
    basePrice: 30,
    storageSize: 1,
    color: '#fb7185',
    hex: 0xe11d48,
    accentHex: 0xfacc15,
    kingdomFood: 4,
    airshipBuyPrice: 40,
    desc: 'Order via Airship for King Banquets & Spiced Caviar.',
  },
  eggPowder: {
    id: 'eggPowder',
    name: 'Golden Egg Powder',
    short: 'Powder',
    category: 'processed',
    basePrice: 58,
    storageSize: 1,
    color: '#fcd34d',
    hex: 0xfbbf24,
    accentHex: 0x92400e,
    kingdomFood: 14,
    desc: 'Refined in the Egg Mill. Essential for Royal Bakery recipes.',
  },
  butter: {
    id: 'butter',
    name: 'Churned Butter',
    short: 'Butter',
    category: 'processed',
    basePrice: 165,
    storageSize: 1,
    color: '#fde047',
    hex: 0xfde047,
    accentHex: 0xf59e0b,
    kingdomFood: 28,
    desc: 'Creamy golden butter. Age it into Artisan Cheese!',
  },
  cheese: {
    id: 'cheese',
    name: 'Aged Artisan Cheese',
    short: 'Cheese',
    category: 'food',
    basePrice: 340,
    storageSize: 2,
    color: '#f59e0b',
    hex: 0xf59e0b,
    accentHex: 0xfef08a,
    kingdomFood: 62,
    desc: 'Gourmet aged cheese wheel. Loved by Francia & Britannia!',
  },
  yarn: {
    id: 'yarn',
    name: 'Spun Wool Yarn',
    short: 'Yarn',
    category: 'processed',
    basePrice: 125,
    storageSize: 1,
    color: '#a5f3fc',
    hex: 0x67e8f9,
    accentHex: 0x0e7490,
    kingdomFood: 0,
    desc: 'Spun thread ready to weave into Tapestry Cloth.',
  },
  cloth: {
    id: 'cloth',
    name: 'Royal Tapestry Cloth',
    short: 'Cloth',
    category: 'luxury',
    basePrice: 295,
    storageSize: 2,
    color: '#818cf8',
    hex: 0x4f46e5,
    accentHex: 0xfacc15,
    kingdomFood: 0,
    desc: 'Woven royal fabric. Tailor with plumes into Noble Garments.',
  },
  cupcake: {
    id: 'cupcake',
    name: 'Honey Cupcake',
    short: 'Cupcake',
    category: 'food',
    basePrice: 155,
    storageSize: 1,
    color: '#f472b6',
    hex: 0xf472b6,
    accentHex: 0xfef9c3,
    kingdomFood: 38,
    desc: 'Warm glazed bakery treat! Feeds armies & sells fast.',
  },
  feastCake: {
    id: 'feastCake',
    name: 'Royal Feast Cake',
    short: 'Cake',
    category: 'food',
    basePrice: 440,
    storageSize: 2,
    color: '#fb7185',
    hex: 0xfff1f2,
    accentHex: 0xe11d48,
    kingdomFood: 96,
    desc: 'Multi-tier cream & honey cake prized by royal courts.',
  },
  banquetPlatter: {
    id: 'banquetPlatter',
    name: "King's Banquet Platter",
    short: 'Banquet',
    category: 'food',
    basePrice: 740,
    storageSize: 3,
    color: '#f97316',
    hex: 0xea580c,
    accentHex: 0xfacc15,
    kingdomFood: 180,
    desc: 'Crown-jewel culinary feast! Huge gold & massive army rations.',
  },
  smokedHam: {
    id: 'smokedHam',
    name: 'Smoked Royal Ham',
    short: 'Ham',
    category: 'food',
    basePrice: 285,
    storageSize: 2,
    color: '#b91c1c',
    hex: 0x991b1b,
    accentHex: 0xfca5a5,
    kingdomFood: 75,
    desc: 'Slow-smoked gourmet meat. Nordheim pays top gold!',
  },
  caviarTin: {
    id: 'caviarTin',
    name: 'Imperial Caviar Tin',
    short: 'Caviar',
    category: 'food',
    basePrice: 520,
    storageSize: 2,
    color: '#06b6d4',
    hex: 0x0891b2,
    accentHex: 0xfacc15,
    kingdomFood: 90,
    desc: 'Spiced golden-tin caviar coveted by Shogunate & Celestial courts.',
  },
  royalGarment: {
    id: 'royalGarment',
    name: 'Noble Silk Garment',
    short: 'Garment',
    category: 'luxury',
    basePrice: 790,
    storageSize: 3,
    color: '#c084fc',
    hex: 0x9333ea,
    accentHex: 0xfde047,
    kingdomFood: 0,
    desc: 'Masterpiece tailored attire with exotic plumes & gold trim.',
  },
  cagedBear: {
    id: 'cagedBear',
    name: 'Caged Grizzly Bear',
    short: 'Bear',
    category: 'trophy',
    basePrice: 230,
    storageSize: 3,
    color: '#92400e',
    hex: 0x78350f,
    accentHex: 0xd97706,
    kingdomFood: 0,
    desc: 'Captured predator! Export to Aurelia Colosseum for 2× gold.',
  },
  cagedLion: {
    id: 'cagedLion',
    name: 'Caged Savannah Lion',
    short: 'Lion',
    category: 'trophy',
    basePrice: 360,
    storageSize: 3,
    color: '#ca8a04',
    hex: 0xca8a04,
    accentHex: 0x713f12,
    kingdomFood: 0,
    desc: 'Fierce mane beast! Fetches a massive royal bounty.',
  },
  cagedMole: {
    id: 'cagedMole',
    name: 'Caged Tunnel Mole',
    short: 'Mole',
    category: 'trophy',
    basePrice: 140,
    storageSize: 2,
    color: '#64748b',
    hex: 0x475569,
    accentHex: 0xfda4af,
    kingdomFood: 0,
    desc: 'Caught grass-muncher! Sell for quick bonus coins.',
  },
  cagedWolf: {
    id: 'cagedWolf',
    name: 'Caged Timber Wolf',
    short: 'Wolf',
    category: 'trophy',
    basePrice: 195,
    storageSize: 2,
    color: '#94a3b8',
    hex: 0x64748b,
    accentHex: 0xe2e8f0,
    kingdomFood: 0,
    desc: 'Fierce winter pack hunter captured alive!',
  },
  cagedBoar: {
    id: 'cagedBoar',
    name: 'Caged Tusker Boar',
    short: 'Boar',
    category: 'trophy',
    basePrice: 220,
    storageSize: 2,
    color: '#78350f',
    hex: 0x451a03,
    accentHex: 0xfef3c7,
    kingdomFood: 45,
    desc: 'Wild tusker boar! Sell for gold or send to Kingdom rations.',
  },
  cagedFox: {
    id: 'cagedFox',
    name: 'Caged Red Fox',
    short: 'Fox',
    category: 'trophy',
    basePrice: 175,
    storageSize: 2,
    color: '#ea580c',
    hex: 0xea580c,
    accentHex: 0xffffff,
    kingdomFood: 0,
    desc: 'Clever poultry thief caught in the act!',
  },
};

export const PRODUCT_ORDER: readonly ProductId[] = Object.keys(PRODUCTS) as ProductId[];

// ============================================================================
// 12 LIVESTOCK ANIMALS, 2 HELPERS, 5 VILLAGER WORKERS & 6 PREDATORS
// ============================================================================

export const LIVESTOCK_ORDER: readonly LivestockSpecies[] = [
  'chicken',
  'duck',
  'sheep',
  'goat',
  'cow',
  'pig',
  'bee',
  'ostrich',
  'penguin',
  'camel',
  'horse',
  'yak',
];

export const LIVESTOCK: Record<LivestockSpecies, LivestockSpec> = {
  chicken: {
    id: 'chicken',
    name: 'Golden Hen',
    cost: 90,
    product: 'egg',
    produceInterval: 7.0,
    maxHunger: 30,
    speed: 3.1,
    scale: 1.0,
    color: '#fde047',
    desc: 'Fast, affordable egg producer.',
  },
  duck: {
    id: 'duck',
    name: 'White Farm Duck',
    cost: 165,
    product: 'duckEgg',
    produceInterval: 8.2,
    maxHunger: 32,
    speed: 3.0,
    scale: 1.02,
    color: '#7dd3fc',
    desc: 'Produces gourmet Golden Duck Eggs for high-value baking.',
  },
  sheep: {
    id: 'sheep',
    name: 'Merino Sheep',
    cost: 280,
    product: 'wool',
    produceInterval: 10.2,
    maxHunger: 36,
    speed: 2.5,
    scale: 1.05,
    color: '#e2e8f0',
    winterHardiness: true,
    desc: 'Winter-hardy wool producer for Yarn & Tapestry Cloth.',
  },
  goat: {
    id: 'goat',
    name: 'Alpine Mountain Goat',
    cost: 390,
    product: 'goatMilk',
    produceInterval: 10.8,
    maxHunger: 46,
    speed: 3.2,
    scale: 1.06,
    color: '#bef264',
    droughtProof: true,
    winterHardiness: true,
    desc: 'Drought & winter tough! Yields Goat Milk for quick Cheese.',
  },
  cow: {
    id: 'cow',
    name: 'Spotted Dairy Cow',
    cost: 520,
    product: 'milk',
    produceInterval: 12.0,
    maxHunger: 38,
    speed: 2.1,
    scale: 1.15,
    color: '#93c5fd',
    desc: 'Produces Fresh Milk for Butter, Cheese & Feast Cakes.',
  },
  pig: {
    id: 'pig',
    name: 'Royal Berkshire Pig',
    cost: 680,
    product: 'truffle',
    produceInterval: 13.0,
    maxHunger: 36,
    speed: 2.4,
    scale: 1.05,
    color: '#fda4af',
    desc: 'Forages Royal Truffles & Pork for Smoked Ham & Banquets.',
  },
  bee: {
    id: 'bee',
    name: 'Giant Honeybee',
    cost: 760,
    product: 'honey',
    produceInterval: 11.2,
    maxHunger: 55,
    speed: 4.5,
    scale: 1.0,
    color: '#facc15',
    droughtProof: true,
    desc: 'Hovers above the meadow producing Royal Golden Honey!',
  },
  ostrich: {
    id: 'ostrich',
    name: 'Savannah Ostrich',
    cost: 840,
    product: 'feather',
    produceInterval: 12.2,
    maxHunger: 38,
    speed: 3.8,
    scale: 1.15,
    color: '#fb923c',
    droughtProof: true,
    desc: 'Drought-proof runner yielding Exotic Plumes for Garments.',
  },
  penguin: {
    id: 'penguin',
    name: 'Emperor Penguin',
    cost: 960,
    product: 'caviar',
    produceInterval: 12.8,
    maxHunger: 38,
    speed: 2.6,
    scale: 1.05,
    color: '#38bdf8',
    winterHardiness: true,
    desc: 'Loves Winter! Produces prized Roe for Imperial Caviar.',
  },
  camel: {
    id: 'camel',
    name: 'Arabian Trade Camel',
    cost: 1120,
    product: 'camelWool',
    produceInterval: 13.2,
    maxHunger: 64,
    speed: 2.5,
    scale: 1.24,
    color: '#fdba74',
    droughtProof: true,
    desc: 'Survives long Droughts effortlessly! Yields Caravan Cashmere.',
  },
  horse: {
    id: 'horse',
    name: 'Shire War Stallion',
    cost: 1320,
    product: 'saddle',
    produceInterval: 14.0,
    maxHunger: 44,
    speed: 3.6,
    scale: 1.24,
    color: '#d97706',
    winterHardiness: true,
    desc: 'Produces luxury War Saddles & intimidates wolves & foxes!',
  },
  yak: {
    id: 'yak',
    name: 'Imperial Alpine Yak',
    cost: 1550,
    product: 'silkFleece',
    produceInterval: 14.2,
    maxHunger: 48,
    speed: 2.0,
    scale: 1.26,
    color: '#c084fc',
    winterHardiness: true,
    desc: 'Majestic highland beast producing Royal Silk-Fleece.',
  },
};

export const HELPERS: Record<HelperSpecies, HelperSpec> = {
  cat: {
    id: 'cat',
    name: 'Collector Cat',
    cost: 260,
    maxCount: 4,
    color: '#fb923c',
    desc: 'Dashes around collecting dropped goods into your Warehouse.',
  },
  dog: {
    id: 'dog',
    name: 'Guardian Dog',
    cost: 340,
    maxCount: 4,
    color: '#facc15',
    desc: 'Intercepts Bears, Lions, Wolves & Boars, barking to stun them!',
  },
};

export const VILLAGER_ORDER: readonly VillagerRole[] = [
  'waterboy',
  'harvester',
  'artisan',
  'merchant',
  'guard',
];

export const VILLAGERS: Record<VillagerRole, VillagerSpec> = {
  waterboy: {
    id: 'waterboy',
    name: 'Farm Irrigator',
    cost: 320,
    maxCount: 5,
    revenuePerMin: 20,
    color: '#38bdf8',
    tunicHex: 0x0284c7,
    hatHex: 0xfde68a,
    desc: 'Walks your farm watering grass automatically & refills the well!',
  },
  harvester: {
    id: 'harvester',
    name: 'Village Harvester',
    cost: 420,
    maxCount: 5,
    revenuePerMin: 45,
    color: '#4ade80',
    tunicHex: 0x16a34a,
    hatHex: 0xd97706,
    desc: 'Sprints to scoop products into your Barn & earns +45g/min.',
  },
  artisan: {
    id: 'artisan',
    name: 'Master Artisan',
    cost: 560,
    maxCount: 5,
    revenuePerMin: 85,
    color: '#f472b6',
    tunicHex: 0xf8fafc,
    hatHex: 0xbe185d,
    desc: 'Auto-starts idle factories, speeds all crafting +18%, +85g/min!',
  },
  merchant: {
    id: 'merchant',
    name: 'Royal Merchant',
    cost: 740,
    maxCount: 5,
    revenuePerMin: 185,
    color: '#facc15',
    tunicHex: 0x7e22ce,
    hatHex: 0xfacc15,
    desc: 'Auto-dispatches surplus goods when Barn fills & earns +185g/min!',
  },
  guard: {
    id: 'guard',
    name: 'Militia Ranger',
    cost: 490,
    maxCount: 5,
    revenuePerMin: 35,
    color: '#f87171',
    tunicHex: 0xb91c1c,
    hatHex: 0x94a3b8,
    desc: 'Hunts Bears, Lions, Wolves, Boars & Locusts and cages them for you!',
  },
};

export const PREDATORS: Record<PredatorSpecies, PredatorSpec> = {
  bear: {
    id: 'bear',
    name: 'Grizzly Bear',
    clicksToCage: 5,
    speed: 2.8,
    product: 'cagedBear',
    scale: 1.25,
    color: '#b45309',
    dangerText: 'RAPID-CLICK TO CAGE BEAR!',
  },
  lion: {
    id: 'lion',
    name: 'Savannah Lion',
    clicksToCage: 7,
    speed: 3.6,
    product: 'cagedLion',
    scale: 1.22,
    color: '#eab308',
    dangerText: 'LION ATTACK! RAPID-CLICK TO CAGE!',
  },
  mole: {
    id: 'mole',
    name: 'Tunnel Mole',
    clicksToCage: 3,
    speed: 2.2,
    product: 'cagedMole',
    scale: 0.95,
    color: '#94a3b8',
    dangerText: 'MOLE EATING GRASS! CLICK TO CATCH!',
  },
  wolf: {
    id: 'wolf',
    name: 'Timber Wolf',
    clicksToCage: 4,
    speed: 4.1,
    product: 'cagedWolf',
    scale: 1.05,
    color: '#cbd5e1',
    dangerText: 'WOLF PROWLING! CLICK TO CAGE!',
  },
  boar: {
    id: 'boar',
    name: 'Wild Tusker Boar',
    clicksToCage: 4,
    speed: 3.3,
    product: 'cagedBoar',
    scale: 1.06,
    color: '#78350f',
    dangerText: 'WILD BOAR TRAMPLING GRASS!',
  },
  fox: {
    id: 'fox',
    name: 'Red Fox',
    clicksToCage: 3,
    speed: 4.3,
    product: 'cagedFox',
    scale: 0.85,
    color: '#f97316',
    dangerText: 'SNEAKY FOX RAIDING POULTRY!',
  },
};

// ============================================================================
// FACTORIES & RECIPES
// ============================================================================

export const FACTORIES: Record<FactoryId, FactorySpec> = {
  eggMill: {
    id: 'eggMill',
    name: 'Egg Powder Mill',
    short: 'Egg Mill',
    buildCost: 160,
    upgradeBaseCost: 220,
    maxLevel: 5,
    color: '#f59e0b',
    roofHex: 0xc2410c,
    wallHex: 0xfef3c7,
    slotIndex: 0,
    desc: 'Grinds Hen & Duck Eggs into Golden Egg Powder.',
    recipes: [
      {
        id: 'egg_to_powder',
        name: 'Golden Egg Powder',
        inputs: [{ product: 'egg', qty: 1 }],
        output: 'eggPowder',
        outputQty: 1,
        duration: 5.5,
        isFood: false,
      },
      {
        id: 'duck_to_powder',
        name: 'Double Powder (Duck)',
        inputs: [{ product: 'duckEgg', qty: 1 }],
        output: 'eggPowder',
        outputQty: 2,
        duration: 5.5,
        isFood: false,
      },
    ],
  },
  bakery: {
    id: 'bakery',
    name: 'Royal Bakery & Kitchen',
    short: 'Bakery',
    buildCost: 340,
    upgradeBaseCost: 420,
    maxLevel: 5,
    color: '#f472b6',
    roofHex: 0xbe185d,
    wallHex: 0xffe4e6,
    slotIndex: 1,
    desc: 'Bakes Honey Cupcakes, Royal Feast Cakes & King Banquets!',
    recipes: [
      {
        id: 'bake_cupcake',
        name: 'Honey Cupcake',
        inputs: [{ product: 'eggPowder', qty: 1 }],
        output: 'cupcake',
        outputQty: 1,
        duration: 6.2,
        isFood: true,
      },
      {
        id: 'bake_honey_cake',
        name: 'Honey Feast Cake',
        inputs: [
          { product: 'eggPowder', qty: 1 },
          { product: 'honey', qty: 1 },
        ],
        output: 'feastCake',
        outputQty: 1,
        duration: 7.5,
        isFood: true,
      },
      {
        id: 'bake_feast_cake',
        name: 'Royal Feast Cake',
        inputs: [
          { product: 'eggPowder', qty: 1 },
          { product: 'milk', qty: 1 },
          { product: 'flour', qty: 1 },
        ],
        output: 'feastCake',
        outputQty: 1,
        duration: 8.2,
        isFood: true,
      },
      {
        id: 'cook_banquet',
        name: "King's Banquet Platter",
        inputs: [
          { product: 'cheese', qty: 1 },
          { product: 'smokedHam', qty: 1 },
          { product: 'spice', qty: 1 },
        ],
        output: 'banquetPlatter',
        outputQty: 1,
        duration: 9.5,
        isFood: true,
      },
    ],
  },
  creamery: {
    id: 'creamery',
    name: 'Alpine Creamery',
    short: 'Creamery',
    buildCost: 460,
    upgradeBaseCost: 520,
    maxLevel: 5,
    color: '#38bdf8',
    roofHex: 0x0369a1,
    wallHex: 0xe0f2fe,
    slotIndex: 2,
    desc: 'Churns Cow & Goat Milk into Butter & Aged Artisan Cheese.',
    recipes: [
      {
        id: 'milk_to_butter',
        name: 'Churned Butter',
        inputs: [{ product: 'milk', qty: 1 }],
        output: 'butter',
        outputQty: 1,
        duration: 6.2,
        isFood: false,
      },
      {
        id: 'butter_to_cheese',
        name: 'Aged Artisan Cheese',
        inputs: [{ product: 'butter', qty: 1 }],
        output: 'cheese',
        outputQty: 1,
        duration: 7.2,
        isFood: true,
      },
      {
        id: 'goat_to_cheese',
        name: 'Direct Goat Cheese',
        inputs: [{ product: 'goatMilk', qty: 2 }],
        output: 'cheese',
        outputQty: 1,
        duration: 6.8,
        isFood: true,
      },
    ],
  },
  loomMill: {
    id: 'loomMill',
    name: 'Spinning & Loom Mill',
    short: 'Loom Mill',
    buildCost: 420,
    upgradeBaseCost: 480,
    maxLevel: 5,
    color: '#818cf8',
    roofHex: 0x4338ca,
    wallHex: 0xe0e7ff,
    slotIndex: 3,
    desc: 'Spins Wool, Cashmere & Yak Silk into Tapestry Cloth.',
    recipes: [
      {
        id: 'wool_to_yarn',
        name: 'Spun Wool Yarn',
        inputs: [{ product: 'wool', qty: 1 }],
        output: 'yarn',
        outputQty: 1,
        duration: 5.8,
        isFood: false,
      },
      {
        id: 'yarn_to_cloth',
        name: 'Royal Tapestry Cloth',
        inputs: [{ product: 'yarn', qty: 1 }],
        output: 'cloth',
        outputQty: 1,
        duration: 7.0,
        isFood: false,
      },
      {
        id: 'cashmere_to_cloth',
        name: 'Cashmere Cloth',
        inputs: [{ product: 'camelWool', qty: 1 }],
        output: 'cloth',
        outputQty: 1,
        duration: 6.0,
        isFood: false,
      },
      {
        id: 'silk_to_cloth',
        name: 'Silk-Weave Cloth (×2)',
        inputs: [{ product: 'silkFleece', qty: 1 }],
        output: 'cloth',
        outputQty: 2,
        duration: 6.2,
        isFood: false,
      },
    ],
  },
  smokehouse: {
    id: 'smokehouse',
    name: 'Smokehouse & Cannery',
    short: 'Smokehouse',
    buildCost: 600,
    upgradeBaseCost: 640,
    maxLevel: 5,
    color: '#ef4444',
    roofHex: 0x991b1b,
    wallHex: 0xfee2e2,
    slotIndex: 4,
    desc: 'Smokes Royal Ham and tins Spiced Imperial Caviar.',
    recipes: [
      {
        id: 'smoke_ham',
        name: 'Smoked Royal Ham',
        inputs: [{ product: 'truffle', qty: 1 }],
        output: 'smokedHam',
        outputQty: 1,
        duration: 7.0,
        isFood: true,
      },
      {
        id: 'tin_caviar',
        name: 'Imperial Caviar Tin',
        inputs: [
          { product: 'caviar', qty: 1 },
          { product: 'spice', qty: 1 },
        ],
        output: 'caviarTin',
        outputQty: 1,
        duration: 8.0,
        isFood: true,
      },
    ],
  },
  tailor: {
    id: 'tailor',
    name: 'Imperial Tailor Guild',
    short: 'Tailor',
    buildCost: 760,
    upgradeBaseCost: 760,
    maxLevel: 5,
    color: '#c084fc',
    roofHex: 0x7e22ce,
    wallHex: 0xf3e8ff,
    slotIndex: 5,
    desc: 'Crafts Noble Silk Garments prized across rival kingdoms.',
    recipes: [
      {
        id: 'craft_garment',
        name: 'Noble Silk Garment',
        inputs: [
          { product: 'cloth', qty: 1 },
          { product: 'feather', qty: 1 },
        ],
        output: 'royalGarment',
        outputQty: 1,
        duration: 8.2,
        isFood: false,
      },
      {
        id: 'craft_silk_garment',
        name: 'Emperor Silk Robe',
        inputs: [
          { product: 'cloth', qty: 1 },
          { product: 'silkFleece', qty: 1 },
        ],
        output: 'royalGarment',
        outputQty: 1,
        duration: 7.8,
        isFood: false,
      },
    ],
  },
};

export const FACTORY_ORDER: readonly FactoryId[] = [
  'eggMill',
  'bakery',
  'creamery',
  'loomMill',
  'smokehouse',
  'tailor',
];

// ============================================================================
// ESTATE UPGRADES
// ============================================================================

export const UPGRADES: Record<UpgradeId, UpgradeSpec> = {
  well: {
    id: 'well',
    name: 'Stone Well & Sprinklers',
    maxLevel: 5,
    costs: [140, 280, 480, 780],
    desc: (lvl) =>
      lvl >= 4
        ? `Tank ${12 + lvl * 8} · Auto-Sprinkler UNLOCKED!`
        : `Tank ${12 + lvl * 8} water · Faster refill (Lv.4 unlocks Auto-Sprinkler!)`,
  },
  warehouse: {
    id: 'warehouse',
    name: 'Royal Warehouse',
    maxLevel: 5,
    costs: [180, 360, 620, 980],
    desc: (lvl) => `Capacity ${[0, 24, 48, 84, 130, 220][lvl] ?? 220} crates`,
  },
  truck: {
    id: 'truck',
    name: 'Merchant Steam Truck',
    maxLevel: 5,
    costs: [220, 420, 720, 1150],
    desc: (lvl) => `Cargo ${[0, 16, 32, 56, 90, 150][lvl] ?? 150} · ${Math.max(3.5, 10.5 - lvl * 1.5).toFixed(1)}s trip`,
  },
  cage: {
    id: 'cage',
    name: 'Reinforced Iron Cages',
    maxLevel: 4,
    costs: [200, 440, 820],
    desc: (lvl) => `Cages predators ${lvl}× faster & holds them longer`,
  },
  catSpeed: {
    id: 'catSpeed',
    name: 'Turbo Cat Boots',
    maxLevel: 4,
    costs: [240, 460, 780],
    desc: (lvl) => `Cats sprint +${(lvl - 1) * 30}% faster & boost combos`,
  },
  dogGuard: {
    id: 'dogGuard',
    name: 'Armored Guard Dogs',
    maxLevel: 4,
    costs: [260, 500, 860],
    desc: (lvl) => `Dogs auto-cage predators & stun lions +${(lvl - 1) * 40}%`,
  },
};

export const UPGRADE_ORDER: readonly UpgradeId[] = [
  'well',
  'warehouse',
  'truck',
  'cage',
  'catSpeed',
  'dogGuard',
];

// ============================================================================
// COUNTRY TRADE PROFILES
// ============================================================================

export const COUNTRY_MARKETS: readonly CountryMarketProfile[] = [
  {
    kingdomId: 'francia',
    name: 'Frankish Empire',
    short: 'FRANCIA',
    emblem: '⚜',
    color: '#38bdf8',
    specialty: 'Pays top gold for Aged Cheese, Honey & Feast Cakes',
    demands: [
      { product: 'cheese', multiplier: 1.65 },
      { product: 'feastCake', multiplier: 1.75 },
      { product: 'honey', multiplier: 1.55 },
    ],
    barterResource: 'stone',
    barterQtyPer100g: 28,
  },
  {
    kingdomId: 'britannia',
    name: 'Britannic Realm',
    short: 'BRITANNIA',
    emblem: '♞',
    color: '#6366f1',
    specialty: 'Craves Tapestry Cloth, War Saddles & Honey Cupcakes',
    demands: [
      { product: 'cloth', multiplier: 1.6 },
      { product: 'saddle', multiplier: 1.75 },
      { product: 'cupcake', multiplier: 1.45 },
    ],
    barterResource: 'wood',
    barterQtyPer100g: 34,
  },
  {
    kingdomId: 'shogunate',
    name: 'Tokugawa Shogunate',
    short: 'SHOGUNATE',
    emblem: '❀',
    color: '#fb7185',
    specialty: 'Luxurious bids for Imperial Caviar & Noble Garments',
    demands: [
      { product: 'caviarTin', multiplier: 1.85 },
      { product: 'royalGarment', multiplier: 1.7 },
      { product: 'duckEgg', multiplier: 1.55 },
    ],
    barterResource: 'metal',
    barterQtyPer100g: 16,
  },
  {
    kingdomId: 'rajputana',
    name: 'Rajputana Empire',
    short: 'RAJPUTANA',
    emblem: '❖',
    color: '#f97316',
    specialty: 'Lavish feasts! Pays premium for Banquets, Plumes & Saddles',
    demands: [
      { product: 'banquetPlatter', multiplier: 1.85 },
      { product: 'feather', multiplier: 1.6 },
      { product: 'saddle', multiplier: 1.6 },
    ],
    barterResource: 'ore',
    barterQtyPer100g: 24,
  },
  {
    kingdomId: 'nordheim',
    name: 'Nordheim Jarls',
    short: 'NORDHEIM',
    emblem: 'ᛟ',
    color: '#bae6fd',
    specialty: 'Hungry winters: buys Smoked Ham, Caged Wolves & Wool',
    demands: [
      { product: 'smokedHam', multiplier: 1.75 },
      { product: 'cagedWolf', multiplier: 1.85 },
      { product: 'wool', multiplier: 1.55 },
    ],
    barterResource: 'wood',
    barterQtyPer100g: 38,
  },
  {
    kingdomId: 'aurelia',
    name: 'Aurelian Empire',
    short: 'AURELIA',
    emblem: '⚔',
    color: '#7c3aed',
    specialty: 'Colosseum Arena! Pays 2× for Caged Bears, Lions & Boars!',
    demands: [
      { product: 'cagedLion', multiplier: 2.1 },
      { product: 'cagedBear', multiplier: 1.95 },
      { product: 'cagedBoar', multiplier: 1.85 },
    ],
    barterResource: 'metal',
    barterQtyPer100g: 18,
  },
  {
    kingdomId: 'celestial',
    name: 'Celestial Dynasty',
    short: 'CELESTIAL',
    emblem: '✦',
    color: '#a855f7',
    specialty: 'Imperial Silk Road: prizes Noble Garments & Silk-Fleece',
    demands: [
      { product: 'royalGarment', multiplier: 1.85 },
      { product: 'silkFleece', multiplier: 1.7 },
      { product: 'camelWool', multiplier: 1.65 },
    ],
    barterResource: 'stone',
    barterQtyPer100g: 32,
  },
  {
    kingdomId: 'mali',
    name: 'Mansa Dominion',
    short: 'MALI',
    emblem: '⬢',
    color: '#f59e0b',
    specialty: 'Golden treasury! High cash for Cashmere, Butter & Honey',
    demands: [
      { product: 'camelWool', multiplier: 1.7 },
      { product: 'butter', multiplier: 1.65 },
      { product: 'honey', multiplier: 1.6 },
    ],
    barterResource: 'ore',
    barterQtyPer100g: 28,
  },
];

export function warehouseCapacityFor(level: number): number {
  return [24, 24, 48, 84, 130, 220][Math.min(5, Math.max(1, level))] ?? 24;
}

export function truckCapacityFor(level: number): number {
  return [16, 16, 32, 56, 90, 150][Math.min(5, Math.max(1, level))] ?? 16;
}

export function truckDurationFor(level: number): number {
  return Math.max(3.4, 10.5 - level * 1.45);
}

export function wellCapacityFor(level: number): number {
  return 12 + level * 8;
}
