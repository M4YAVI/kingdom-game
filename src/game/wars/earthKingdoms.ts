import { UNIT_TYPES, type UnitType } from './units';
import { sampleEarthLonLat } from '../earthMap';
import { vnoise } from '../util';
import { WORLD_FORTS } from './worldForts';
import { arcDegrees } from '../countries';
import { emptyTown, rivalTown, type Town } from './realm';

export type KingdomId =
  | 'valerion'
  | 'frontier'
  | 'aztec'
  | 'amazon'
  | 'inca'
  | 'britannia'
  | 'caledonia'
  | 'francia'
  | 'castile'
  | 'nordheim'
  | 'ironreich'
  | 'commonwealth'
  | 'aurelia'
  | 'byzantium'
  | 'ottoman'
  | 'persia'
  | 'pharaoh'
  | 'ethiopia'
  | 'mali'
  | 'zulu'
  | 'rajputana'
  | 'vijayanagara'
  | 'celestial'
  | 'shogunate'
  | 'joseon'
  | 'khanate'
  | 'khmer'
  | 'xyra'
  | 'ashenheim'
  | 'blackhorde';

export type RulerPersonality =
  | 'expansionist'
  | 'diplomat'
  | 'opportunist'
  | 'fortress'
  | 'ruthless'
  | 'merchant';

export type CrisisKind = 'none' | 'drought' | 'plague' | 'zombie';

export interface KingdomDef {
  id: KingdomId;
  name: string;
  short: string;
  emblem: string;
  /** Bold, unmistakable territory & army color (ours is Royal Blue). */
  color: string;
  colorHex: number;
  capitalName: string;
  rulerName: string;
  rulerTitle: string;
  personality: RulerPersonality;
  /** Center lon/lat anchor on real-world Earth */
  lon: number;
  lat: number;
  /** Every Wars warrior belonging to this kingdom */
  warriors: readonly UnitType[];
  /** Friendly to player's Crown by default? */
  allied: boolean;
  /** Primary fort architectural theme */
  style: 'stone' | 'sandstone' | 'timber' | 'obsidian' | 'pagoda' | 'alien';
}

export interface KingdomFort {
  id: string;
  name: string;
  /** Modern country the fort stands in. */
  country: string;
  kingdom: KingdomId;
  originalKingdom: KingdomId;
  lon: number;
  lat: number;
  isCapital: boolean;
  /** 0 = enemy held, 1 = player's Valerion Crown captured */
  captureProgress: number;
  garrisonSpawned: boolean;
  /** Border skirmish heat (0..1) */
  contested: number;
  /** Village and defences belonging to this fort. */
  town: Town;
  /** Standing garrison troops in this fort (scales from hundreds to tens of thousands; big empires hold 1 Lakh+ total). */
  garrison: number;
  /** Civilian population of this fort's province. */
  population: number;
  /** 0 = loyal, 1 = on the brink of rebellion; lowers everything the fort yields. */
  unrest: number;
  /** Growth of the standing crop, 1 = ripe. */
  crop: number;
  /** Active local disaster affecting this fort. */
  crisis: CrisisKind;
  /** Remaining seconds of the active crisis. */
  crisisTimer: number;
  /** 0 = untouched, 1 = village looted and burned (cuts income until rebuilt or recovered). */
  devastation: number;
}

/** Format large army numbers cleanly using Lakh notation at 1,00,000+ (e.g. 1.24 Lakh, 48,500, 850). */
export function formatTroops(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v >= 100_000) return `${(v / 100_000).toFixed(2)} Lakh`;
  return v.toLocaleString('en-IN');
}

/** The disciplined field army each kingdom actually marches to war with. */
export interface KingdomArmy {
  line: readonly UnitType[];
  ranged: readonly UnitType[];
  elite: readonly UnitType[];
  warlord: UnitType;
}

export const KINGDOM_ARMIES: Record<KingdomId, KingdomArmy> = {
  valerion: { line: ['knight', 'swordsman', 'spearman', 'halberdier', 'paladin'], ranged: ['archer', 'arbalist'], elite: ['cavalry'], warlord: 'king' },
  frontier: { line: ['apache', 'cowboy', 'pirate', 'axeman'], ranged: ['cowboy', 'slinger', 'musketeer'], elite: ['cavalry', 'cannon'], warlord: 'chieftain' },
  aztec: { line: ['jaguar', 'jungleHunter', 'apache'], ranged: ['boneArcher', 'slinger'], elite: ['jaguar', 'giant'], warlord: 'chieftain' },
  amazon: { line: ['jungleHunter', 'jaguar', 'maori'], ranged: ['amazon', 'slinger'], elite: ['direWolf', 'bear'], warlord: 'giant' },
  inca: { line: ['jaguar', 'jungleHunter', 'spearman'], ranged: ['slinger', 'boneArcher'], elite: ['sabertooth'], warlord: 'chieftain' },
  britannia: { line: ['swordsman', 'celtic', 'pict', 'spearman'], ranged: ['archer', 'musketeer'], elite: ['cavalry'], warlord: 'paladin' },
  caledonia: { line: ['celtic', 'pict', 'axeman', 'halberdier'], ranged: ['archer', 'slinger'], elite: ['berserker', 'cavalry'], warlord: 'chieftain' },
  francia: { line: ['knight', 'paladin', 'halberdier', 'swordsman'], ranged: ['arbalist', 'napoleonic'], elite: ['cavalry', 'templar'], warlord: 'king' },
  castile: { line: ['iberian', 'swordsman', 'halberdier', 'knight'], ranged: ['musketeer', 'arbalist'], elite: ['cavalry', 'cannon'], warlord: 'paladin' },
  nordheim: { line: ['viking', 'axeman', 'berserker'], ranged: ['archer'], elite: ['direWolf', 'varangian'], warlord: 'valkyrie' },
  ironreich: { line: ['landsknecht', 'halberdier', 'templar', 'knight'], ranged: ['napoleonic', 'arbalist'], elite: ['hussar'], warlord: 'varangian' },
  commonwealth: { line: ['halberdier', 'swordsman', 'cossack', 'spearman'], ranged: ['musketeer', 'arbalist'], elite: ['hussar', 'cavalry'], warlord: 'paladin' },
  aurelia: { line: ['legionary', 'spartan', 'phalanx', 'carthaginian'], ranged: ['archer', 'ballista'], elite: ['cataphract'], warlord: 'immortal' },
  byzantium: { line: ['phalanx', 'legionary', 'varangian', 'spearman'], ranged: ['greekFire', 'archer'], elite: ['cataphract'], warlord: 'paladin' },
  ottoman: { line: ['assassin', 'swordsman', 'spearman'], ranged: ['janissary', 'bombard'], elite: ['cataphract'], warlord: 'chieftain' },
  persia: { line: ['immortal', 'assyrian', 'spearman'], ranged: ['archer', 'horseArcher'], elite: ['cataphract', 'elephant'], warlord: 'elephant' },
  pharaoh: { line: ['zulu', 'masai', 'kushite'], ranged: ['kushite', 'archer'], elite: ['horseArcher'], warlord: 'pharaoh' },
  ethiopia: { line: ['kushite', 'spearman', 'swordsman', 'masai'], ranged: ['archer', 'slinger'], elite: ['lion', 'cavalry'], warlord: 'paladin' },
  mali: { line: ['zulu', 'masai', 'spearman'], ranged: ['kushite', 'slinger'], elite: ['cavalry', 'elephant'], warlord: 'elephant' },
  zulu: { line: ['zulu', 'masai', 'spearman', 'axeman'], ranged: ['slinger', 'kushite'], elite: ['lion', 'berserker'], warlord: 'chieftain' },
  rajputana: { line: ['rajput', 'kalari', 'gurkha'], ranged: ['musketeer', 'archer'], elite: ['cataphract', 'elephant'], warlord: 'elephant' },
  vijayanagara: { line: ['kalari', 'rajput', 'spearman', 'swordsman'], ranged: ['archer', 'musketeer'], elite: ['elephant', 'garuda'], warlord: 'elephant' },
  celestial: { line: ['terracotta', 'shaolin', 'spearman'], ranged: ['archer', 'arbalist', 'nestOfBees'], elite: ['mongol'], warlord: 'wukong' },
  shogunate: { line: ['samurai', 'ronin', 'ninja'], ranged: ['archer', 'musketeer'], elite: ['samurai', 'oni'], warlord: 'oni' },
  joseon: { line: ['samurai', 'spearman', 'shaolin'], ranged: ['hwacha', 'archer', 'arbalist'], elite: ['cavalry'], warlord: 'general' },
  khanate: { line: ['scythian', 'cossack', 'swordsman'], ranged: ['archer', 'horseArcher'], elite: ['mongol', 'horseArcher'], warlord: 'mongol' },
  khmer: { line: ['kalari', 'spearman', 'shaolin'], ranged: ['archer', 'arbalist'], elite: ['elephant'], warlord: 'garuda' },
  xyra: { line: ['maori', 'cyborg'], ranged: ['alien'], elite: ['golem'], warlord: 'cyborg' },
  ashenheim: { line: ['skeleton', 'zombie', 'vampire'], ranged: ['boneArcher'], elite: ['werewolf', 'minotaur'], warlord: 'demon' },
  blackhorde: { line: ['berserker', 'varangian', 'viking', 'assassin'], ranged: ['boneArcher', 'horseArcher'], elite: ['werewolf', 'mongol'], warlord: 'reaper' },
};

export const KINGDOM_ORDER: readonly KingdomId[] = [
  'valerion',
  'frontier',
  'aztec',
  'amazon',
  'inca',
  'britannia',
  'caledonia',
  'francia',
  'castile',
  'nordheim',
  'ironreich',
  'commonwealth',
  'aurelia',
  'byzantium',
  'ottoman',
  'persia',
  'pharaoh',
  'ethiopia',
  'mali',
  'zulu',
  'rajputana',
  'vijayanagara',
  'celestial',
  'shogunate',
  'joseon',
  'khanate',
  'khmer',
  'xyra',
  'ashenheim',
  'blackhorde',
];

export const KINGDOMS: Record<KingdomId, KingdomDef> = {
  // OURS: Vivid Royal Blue!
  valerion: {
    id: 'valerion',
    name: 'VALERION CROWN',
    short: 'VALERION',
    emblem: '♛',
    color: '#2563eb',
    colorHex: 0x2563eb,
    capitalName: 'FORT VALERION',
    rulerName: 'High King Aldric',
    rulerTitle: 'Sovereign of Valerion',
    personality: 'diplomat',
    lon: -76,
    lat: 42,
    allied: true,
    style: 'stone',
    warriors: [
      'knight', 'paladin', 'king', 'swordsman', 'spearman', 'archer',
      'arbalist', 'cavalry', 'musketeer', 'usMarine', 'ww2British',
      'general', 'medic', 'farmer',
    ],
  },
  frontier: {
    id: 'frontier',
    name: 'IRON FRONTIER',
    short: 'FRONTIER',
    emblem: '★',
    color: '#f59e0b',
    colorHex: 0xf59e0b,
    capitalName: 'REDROCK CITADEL',
    rulerName: 'Marshal Boone',
    rulerTitle: 'Iron Warden',
    personality: 'opportunist',
    lon: -102,
    lat: 36,
    allied: false,
    style: 'timber',
    warriors: [
      'cowboy', 'apache', 'pirate', 'caveman', 'neanderthal',
      'slinger', 'boomerang', 'flamethrower', 'cannon', 'organGun',
    ],
  },
  aztec: {
    id: 'aztec',
    name: 'AZTEC TRIPLE ALLIANCE',
    short: 'AZTEC',
    emblem: '❖',
    color: '#0d9488',
    colorHex: 0x0d9488,
    capitalName: 'AZTEC SUN FORT',
    rulerName: 'Tlatoani Moctezuma',
    rulerTitle: 'Sun Emperor',
    personality: 'expansionist',
    lon: -99.1,
    lat: 19.4,
    allied: false,
    style: 'sandstone',
    warriors: ['jaguar', 'jungleHunter', 'apache', 'boneArcher', 'slinger', 'giant'],
  },
  // Vivid Emerald Green
  amazon: {
    id: 'amazon',
    name: 'VERDANT EMPIRE',
    short: 'VERDANT',
    emblem: '◈',
    color: '#16a34a',
    colorHex: 0x16a34a,
    capitalName: 'EMERALD HOLD',
    rulerName: 'Queen Yara',
    rulerTitle: 'Emerald Sovereign',
    personality: 'fortress',
    lon: -60,
    lat: -10,
    allied: false,
    style: 'timber',
    warriors: [
      'jungleHunter', 'jaguar', 'amazon', 'bear', 'sabertooth', 'direWolf',
      'giant', 'troll', 'golem', 'trebuchet', 'batteringRam', 'catapult',
    ],
  },
  inca: {
    id: 'inca',
    name: 'SAPA INCA',
    short: 'INCA',
    emblem: '✹',
    color: '#06b6d4',
    colorHex: 0x06b6d4,
    capitalName: 'ANDES FORTRESS',
    rulerName: 'Pachacuti',
    rulerTitle: 'Sapa Inca',
    personality: 'fortress',
    lon: -72.0,
    lat: -13.5,
    allied: false,
    style: 'stone',
    warriors: ['jaguar', 'slinger', 'jungleHunter', 'maori', 'amazon', 'giant', 'boneArcher'],
  },
  britannia: {
    id: 'britannia',
    name: 'BRITANNIC REALM',
    short: 'BRITANNIA',
    emblem: '♞',
    color: '#6366f1',
    colorHex: 0x6366f1,
    capitalName: 'LONDON TOWER',
    rulerName: 'King Edward IV',
    rulerTitle: 'Lord of the Isles',
    personality: 'merchant',
    lon: -0.1,
    lat: 51.5,
    allied: false,
    style: 'stone',
    warriors: ['swordsman', 'celtic', 'pict', 'spearman', 'archer', 'cavalry', 'ww2British', 'paladin', 'trebuchet'],
  },
  caledonia: {
    id: 'caledonia',
    name: 'HIGHLAND CALEDONIA',
    short: 'CALEDONIA',
    emblem: '⚔',
    color: '#0284c7',
    colorHex: 0x0284c7,
    capitalName: 'EDINBURGH CASTLE',
    rulerName: 'King Robert Bruce',
    rulerTitle: 'Highland King',
    personality: 'fortress',
    lon: -3.3,
    lat: 55.9,
    allied: false,
    style: 'stone',
    warriors: ['celtic', 'pict', 'axeman', 'halberdier', 'archer', 'berserker', 'cavalry'],
  },
  francia: {
    id: 'francia',
    name: 'FRANKISH EMPIRE',
    short: 'FRANCIA',
    emblem: '⚜',
    color: '#38bdf8',
    colorHex: 0x38bdf8,
    capitalName: 'THE BASTILLE',
    rulerName: 'Emperor Charlemagne',
    rulerTitle: 'King of the Franks',
    personality: 'expansionist',
    lon: 2.4,
    lat: 48.9,
    allied: false,
    style: 'stone',
    warriors: ['knight', 'paladin', 'templar', 'halberdier', 'arbalist', 'napoleonic', 'cavalry', 'trebuchet'],
  },
  castile: {
    id: 'castile',
    name: 'CASTILIAN CROWN',
    short: 'CASTILE',
    emblem: '♜',
    color: '#facc15',
    colorHex: 0xfacc15,
    capitalName: 'TOLEDO ALCAZAR',
    rulerName: 'Queen Isabella',
    rulerTitle: 'Sovereign of Iberia',
    personality: 'merchant',
    lon: -4.0,
    lat: 39.9,
    allied: false,
    style: 'sandstone',
    warriors: ['iberian', 'swordsman', 'halberdier', 'musketeer', 'arbalist', 'cavalry', 'cannon'],
  },
  nordheim: {
    id: 'nordheim',
    name: 'NORDHEIM JARLS',
    short: 'NORDHEIM',
    emblem: 'ᛟ',
    color: '#bae6fd',
    colorHex: 0xbae6fd,
    capitalName: 'VALHALLA KEEP',
    rulerName: 'Jarl Ragnar',
    rulerTitle: 'Frost King',
    personality: 'expansionist',
    lon: 10.7,
    lat: 59.9,
    allied: false,
    style: 'timber',
    warriors: ['viking', 'berserker', 'axeman', 'varangian', 'valkyrie', 'thor', 'troll', 'archer', 'direWolf'],
  },
  // Vivid Crimson Red
  ironreich: {
    id: 'ironreich',
    name: 'IRONREICH',
    short: 'IRONREICH',
    emblem: '✚',
    color: '#dc2626',
    colorHex: 0xdc2626,
    capitalName: 'BERLIN CITADEL',
    rulerName: 'Kaiser Friedrich',
    rulerTitle: 'Iron Emperor',
    personality: 'ruthless',
    lon: 13.2,
    lat: 52.5,
    allied: false,
    style: 'stone',
    warriors: [
      'ww2German', 'viking', 'berserker', 'valkyrie', 'thor', 'landsknecht',
      'templar', 'halberdier', 'axeman', 'chieftain', 'hussar', 'napoleonic',
      'celtic', 'pict', 'dacian', 'varangian', 'cossack', 'plagueDoctor',
      'dwarf', 'elf', 'wizard', 'witch', 'mortar', 'bombard', 'siegeTower',
    ],
  },
  commonwealth: {
    id: 'commonwealth',
    name: 'WINGED COMMONWEALTH',
    short: 'POLAND-LITH',
    emblem: '🦅',
    color: '#f43f5e',
    colorHex: 0xf43f5e,
    capitalName: 'WARSAW RAMPART',
    rulerName: 'King Jan Sobieski',
    rulerTitle: 'Grand Hetman',
    personality: 'diplomat',
    lon: 21.0,
    lat: 52.2,
    allied: false,
    style: 'stone',
    warriors: ['hussar', 'halberdier', 'cossack', 'swordsman', 'musketeer', 'arbalist', 'paladin', 'cavalry'],
  },
  aurelia: {
    id: 'aurelia',
    name: 'AURELIAN EMPIRE',
    short: 'AURELIA',
    emblem: '⚔',
    color: '#7c3aed',
    colorHex: 0x7c3aed,
    capitalName: 'ROME COLOSSEUM',
    rulerName: 'Caesar Aurelian',
    rulerTitle: 'Restorer of the World',
    personality: 'expansionist',
    lon: 12.5,
    lat: 41.9,
    allied: false,
    style: 'sandstone',
    warriors: [
      'legionary', 'spartan', 'gladiator', 'phalanx', 'iberian',
      'carthaginian', 'janissary', 'immortal', 'assyrian', 'cataphract',
      'greekFire', 'ballista', 'medusa',
    ],
  },
  byzantium: {
    id: 'byzantium',
    name: 'BYZANTINE EMPIRE',
    short: 'BYZANTIUM',
    emblem: '☩',
    color: '#991b1b',
    colorHex: 0x991b1b,
    capitalName: 'SPARTA GATE',
    rulerName: 'Basileus Justinian',
    rulerTitle: 'Purple-Born Emperor',
    personality: 'opportunist',
    lon: 22.4,
    lat: 37.1,
    allied: false,
    style: 'stone',
    warriors: ['phalanx', 'legionary', 'varangian', 'greekFire', 'cataphract', 'archer', 'ballista'],
  },
  ottoman: {
    id: 'ottoman',
    name: 'OTTOMAN SULTANATE',
    short: 'OTTOMANS',
    emblem: '☾',
    color: '#be185d',
    colorHex: 0xbe185d,
    capitalName: 'TOPKAPI',
    rulerName: 'Sultan Suleiman',
    rulerTitle: 'The Magnificent',
    personality: 'expansionist',
    lon: 28.8,
    lat: 41.1,
    allied: false,
    style: 'sandstone',
    warriors: ['janissary', 'assassin', 'swordsman', 'spearman', 'horseArcher', 'cataphract', 'bombard', 'cannon'],
  },
  persia: {
    id: 'persia',
    name: 'PERSIAN EMPIRE',
    short: 'PERSIA',
    emblem: '♆',
    color: '#ca8a04',
    colorHex: 0xca8a04,
    capitalName: 'PERSEPOLIS',
    rulerName: 'Shahanshah Cyrus',
    rulerTitle: 'King of Kings',
    personality: 'merchant',
    lon: 52.9,
    lat: 29.9,
    allied: false,
    style: 'sandstone',
    warriors: ['immortal', 'assyrian', 'spearman', 'scythian', 'cataphract', 'elephant', 'archer', 'catapult'],
  },
  pharaoh: {
    id: 'pharaoh',
    name: 'SOLAR PHARAOHS',
    short: 'PHARAOHS',
    emblem: '☀',
    color: '#eab308',
    colorHex: 0xeab308,
    capitalName: 'GIZA PYRAMIDS',
    rulerName: 'Pharaoh Ramesses',
    rulerTitle: 'Lord of Two Lands',
    personality: 'fortress',
    lon: 31.1,
    lat: 30.0,
    allied: false,
    style: 'sandstone',
    warriors: [
      'pharaoh', 'anubis', 'zulu', 'masai', 'kushite', 'lion',
      'elephant', 'minotaur', 'horseArcher', 'scythian', 'thief', 'assassin',
    ],
  },
  ethiopia: {
    id: 'ethiopia',
    name: 'SOLOMONIC ETHIOPIA',
    short: 'ETHIOPIA',
    emblem: '🦁',
    color: '#059669',
    colorHex: 0x059669,
    capitalName: 'FASIL GHEBBI',
    rulerName: 'Negus Menelik',
    rulerTitle: 'Lion of Judah',
    personality: 'diplomat',
    lon: 37.5,
    lat: 12.6,
    allied: false,
    style: 'stone',
    warriors: ['kushite', 'masai', 'spearman', 'swordsman', 'archer', 'lion', 'paladin'],
  },
  mali: {
    id: 'mali',
    name: 'MANSA DOMINION',
    short: 'MALI',
    emblem: '⬢',
    color: '#b45309',
    colorHex: 0xb45309,
    capitalName: 'TIMBUKTU',
    rulerName: 'Mansa Musa',
    rulerTitle: 'Golden Sovereign',
    personality: 'merchant',
    lon: -3.0,
    lat: 16.8,
    allied: false,
    style: 'sandstone',
    warriors: ['zulu', 'masai', 'kushite', 'slinger', 'lion', 'elephant', 'cavalry'],
  },
  zulu: {
    id: 'zulu',
    name: 'ZULU IMPI KINGDOM',
    short: 'ZULU',
    emblem: '⛨',
    color: '#15803d',
    colorHex: 0x15803d,
    capitalName: 'ISANDLWANA',
    rulerName: 'King Shaka Zulu',
    rulerTitle: 'Lion of the South',
    personality: 'ruthless',
    lon: 30.6,
    lat: -28.4,
    allied: false,
    style: 'timber',
    warriors: ['zulu', 'masai', 'spearman', 'axeman', 'slinger', 'lion', 'berserker'],
  },
  rajputana: {
    id: 'rajputana',
    name: 'RAJPUTANA EMPIRE',
    short: 'RAJPUT',
    emblem: '❖',
    color: '#f97316',
    colorHex: 0xf97316,
    capitalName: 'DELHI RED FORT',
    rulerName: 'Maharana Pratap',
    rulerTitle: 'Chakravartin',
    personality: 'fortress',
    lon: 77.2,
    lat: 28.7,
    allied: false,
    style: 'sandstone',
    warriors: [
      'rajput', 'kalari', 'gurkha', 'elephant', 'garuda',
      'horseArcher', 'cataphract', 'cannon', 'bombard',
    ],
  },
  vijayanagara: {
    id: 'vijayanagara',
    name: 'VIJAYANAGARA EMPIRE',
    short: 'VIJAYANAGARA',
    emblem: '☀',
    color: '#ea580c',
    colorHex: 0xea580c,
    capitalName: 'KERALA CITADEL',
    rulerName: 'Krishnadevaraya',
    rulerTitle: 'Emperor of the South',
    personality: 'diplomat',
    lon: 76.7,
    lat: 10.8,
    allied: false,
    style: 'sandstone',
    warriors: ['kalari', 'rajput', 'spearman', 'archer', 'musketeer', 'elephant', 'garuda'],
  },
  celestial: {
    id: 'celestial',
    name: 'CELESTIAL DYNASTY',
    short: 'CELESTIAL',
    emblem: '✦',
    color: '#a855f7',
    colorHex: 0xa855f7,
    capitalName: 'FORBIDDEN KEEP',
    rulerName: 'Emperor Yongle',
    rulerTitle: 'Son of Heaven',
    personality: 'expansionist',
    lon: 116.4,
    lat: 39.9,
    allied: false,
    style: 'pagoda',
    warriors: [
      'terracotta', 'shaolin', 'mongol', 'wukong', 'hwacha', 'nestOfBees', 'horseArcher', 'dragon', 'archer', 'arbalist',
    ],
  },
  shogunate: {
    id: 'shogunate',
    name: 'TOKUGAWA SHOGUNATE',
    short: 'SHOGUNATE',
    emblem: '❀',
    color: '#fb7185',
    colorHex: 0xfb7185,
    capitalName: 'KYOTO SHRINE',
    rulerName: 'Shogun Ieyasu',
    rulerTitle: 'Grand Shogun',
    personality: 'fortress',
    lon: 135.7,
    lat: 35.0,
    allied: false,
    style: 'pagoda',
    warriors: ['samurai', 'ninja', 'ronin', 'oni', 'archer', 'musketeer', 'dragon'],
  },
  // Soft Blossom Pink
  joseon: {
    id: 'joseon',
    name: 'JOSEON DYNASTY',
    short: 'JOSEON',
    emblem: '✿',
    color: '#f472b6',
    colorHex: 0xf472b6,
    capitalName: 'GYEONGBOKGUNG',
    rulerName: 'King Sejong',
    rulerTitle: 'Great Scholar King',
    personality: 'diplomat',
    lon: 127.0,
    lat: 37.6,
    allied: false,
    style: 'pagoda',
    warriors: ['hwacha', 'archer', 'arbalist', 'samurai', 'spearman', 'shaolin', 'general'],
  },
  // Vivid Lime Green
  khanate: {
    id: 'khanate',
    name: 'GOLDEN KHANATE',
    short: 'KHANATE',
    emblem: '➶',
    color: '#84cc16',
    colorHex: 0x84cc16,
    capitalName: 'STEPPE FORTRESS',
    rulerName: 'Temujin Khan',
    rulerTitle: 'Great Khan',
    personality: 'ruthless',
    lon: 102.8,
    lat: 47.2,
    allied: false,
    style: 'timber',
    warriors: ['mongol', 'horseArcher', 'cossack', 'scythian', 'swordsman', 'archer', 'trebuchet'],
  },
  // Vivid Hot Pink
  khmer: {
    id: 'khmer',
    name: 'KHMER MANDALA',
    short: 'KHMER',
    emblem: '❁',
    color: '#ec4899',
    colorHex: 0xec4899,
    capitalName: 'ANGKOR',
    rulerName: 'Suryavarman II',
    rulerTitle: 'God-King of Angkor',
    personality: 'merchant',
    lon: 103.9,
    lat: 13.4,
    allied: false,
    style: 'pagoda',
    warriors: ['kalari', 'spearman', 'shaolin', 'elephant', 'garuda', 'archer', 'arbalist', 'hwacha'],
  },
  xyra: {
    id: 'xyra',
    name: 'XYRA DOMINION',
    short: 'XYRA',
    emblem: '◎',
    color: '#d946ef',
    colorHex: 0xd946ef,
    capitalName: 'SYDNEY MONOLITH',
    rulerName: 'Archon Vex',
    rulerTitle: 'Star Regent',
    personality: 'opportunist',
    lon: 151.0,
    lat: -33.8,
    allied: false,
    style: 'alien',
    warriors: [
      'alien', 'cyborg', 'maori', 'boomerang', 'flamethrower',
      'golem', 'medusa', 'titan',
    ],
  },
  // Pitch Black / Obsidian Undead Kingdom
  ashenheim: {
    id: 'ashenheim',
    name: 'ASHENHEIM UNDEAD',
    short: 'ASHENHEIM',
    emblem: '☠',
    color: '#18181b',
    colorHex: 0x18181b,
    capitalName: 'SIBERIA RIFT',
    rulerName: 'Lich-King Malakor',
    rulerTitle: 'Lord of the Dead',
    personality: 'ruthless',
    lon: 129.7,
    lat: 62.0,
    allied: false,
    style: 'obsidian',
    warriors: [
      'demon', 'reaper', 'dragon', 'titan', 'vampire', 'werewolf',
      'zombie', 'skeleton', 'troll', 'giant', 'minotaur',
    ],
  },
  // Charcoal Black Warlord Empire
  blackhorde: {
    id: 'blackhorde',
    name: 'BLACK IRON HORDE',
    short: 'BLACK HORDE',
    emblem: '⚔',
    color: '#3f3f46',
    colorHex: 0x3f3f46,
    capitalName: 'THE KREMLIN',
    rulerName: 'Tsar Volkov the Black',
    rulerTitle: 'Dread Autocrat',
    personality: 'ruthless',
    lon: 37.6,
    lat: 55.8,
    allied: false,
    style: 'obsidian',
    warriors: ['varangian', 'berserker', 'cossack', 'viking', 'mongol', 'reaper', 'werewolf', 'bombard'],
  },
};

/** Old Valerion castles that rivals hold when the campaign opens so player starts as a small kingdom! */
const START_OWNER: Record<string, KingdomId> = {
  'QUEBEC BASTION': 'britannia',
  'HALIFAX CITADEL': 'britannia',
  'FORT TICONDEROGA': 'britannia',
  'FORT GARRY': 'britannia',
};

/**
 * Every fort in the world.
 * Player begins with ONE small castle (~650 garrison, modest village) on a road to total domination,
 * while great empires already command 80,000 to 2,50,000+ (1 Lakh+ to 2.5 Lakh+) troops across their forts!
 */
export function createInitialForts(): KingdomFort[] {
  return WORLD_FORTS.map(([name, kingdom, country, lon, lat, isCapital = false], idx) => {
    const home = name === 'FORT VALERION';
    const owner: KingdomId = START_OWNER[name] ?? (kingdom === 'valerion' && !home ? 'frontier' : kingdom);
    // Realistic strategic troop scale: capitals hold 18k-32k, regular rival forts 3.5k-11k, so big empires have 1 Lakh+ troops!
    const baseGarrison = home
      ? 650
      : isCapital
        ? 18_000 + (idx % 7) * 2_200
        : 3_200 + (idx % 9) * 950;
    const basePop = home ? 4_500 : isCapital ? 140_000 + (idx % 5) * 25_000 : 28_000 + (idx % 8) * 7_500;
    return {
      id: `fort-${idx}`,
      name,
      country,
      kingdom: owner,
      originalKingdom: kingdom,
      lon,
      lat,
      isCapital,
      captureProgress: home ? 1 : 0,
      garrisonSpawned: false,
      contested: 0,
      town: home ? { ...emptyTown(), farm: 1, pasture: 1, market: 1, fishery: 1, walls: 1 } : rivalTown(idx, isCapital),
      garrison: baseGarrison,
      population: basePop,
      unrest: 0,
      crop: 0.45,
      crisis: 'none',
      crisisTimer: 0,
      devastation: 0,
    };
  });
}

/**
 * Deterministic real-world Kingdom ownership lookup for any (lon, lat) on Earth.
 */
export function kingdomAtLonLat(lon: number, lat: number, s = sampleEarthLonLat(lon, lat)): KingdomId {
  const cont = s.continent;
  const u = (lon + 180) / 360;
  const v = (90 - lat) / 180;
  const wLon = lon + (vnoise(u * 14, v * 7, 73, 14) - 0.5) * 4.5;
  const wLat = lat + (vnoise(u * 14, v * 7, 199, 14) - 0.5) * 3.2;

  if (cont === 'NORTH AMERICA') {
    if (wLat < 24) return 'aztec';
    if (wLon > -92 && wLat > 23) return 'valerion';
    return 'frontier';
  }
  if (cont === 'GREENLAND') return 'nordheim';
  if (cont === 'SOUTH AMERICA') return wLon < -67 ? 'inca' : 'amazon';
  if (cont === 'EUROPE') {
    if (wLon > 18 && wLat > 47) return 'commonwealth';
    if (wLat < 44.5 && wLon > 18) return 'byzantium';
    if (wLat < 44.5 && wLon > 4) return 'aurelia';
    return 'ironreich';
  }
  if (cont === 'ARABIA') return 'ottoman';
  if (cont === 'AFRICA') {
    if (wLon > 33 && wLat > 2 && wLat < 16) return 'ethiopia';
    if (wLat > 20) return 'pharaoh';
    return 'mali';
  }
  if (cont === 'INDIA') return 'rajputana';
  if (cont === 'JAPAN') return 'celestial';
  if (cont === 'ASIA') {
    if (wLat > 51) return wLon < 70 ? 'blackhorde' : 'ashenheim';
    if (wLon > 124 && wLat > 33 && wLat < 41) return 'joseon';
    if (wLon < 62) return 'persia';
    if (wLon < 88 && wLat < 33) return 'rajputana';
    if (wLat < 23 && wLon > 92) return 'khmer';
    return 'celestial';
  }
  if (cont === 'AUSTRALIA' || cont === 'NEW ZEALAND') return 'xyra';
  if (cont === 'ANTARCTICA') return 'ashenheim';

  if (lon < -92) return lat < 24 ? 'aztec' : 'frontier';
  if (lon < -32) return lat > 12 ? 'valerion' : 'amazon';
  if (lon < 52) return lat > 44 ? 'ironreich' : lat > 26 ? 'aurelia' : 'pharaoh';
  if (lon < 90) return lat > 50 ? 'blackhorde' : 'rajputana';
  if (lon < 142 && lat > 10) return lat > 52 ? 'ashenheim' : 'celestial';
  return 'xyra';
}

export function getAllWarsRoster(): readonly UnitType[] {
  return UNIT_TYPES;
}

export function pickKingdomWarrior(kid: KingdomId, seed: number): UnitType {
  const list = KINGDOMS[kid].warriors;
  return list[Math.abs(seed) % list.length];
}

export function isKingdomBorder(lon: number, lat: number, stepDeg = 1.1): boolean {
  const c = kingdomAtLonLat(lon, lat);
  return (
    kingdomAtLonLat(lon + stepDeg, lat) !== c ||
    kingdomAtLonLat(lon - stepDeg, lat) !== c ||
    kingdomAtLonLat(lon, lat + stepDeg) !== c ||
    kingdomAtLonLat(lon, lat - stepDeg) !== c
  );
}

export function nearestFort(forts: readonly KingdomFort[], lon: number, lat: number): KingdomFort | null {
  let best: KingdomFort | null = null;
  let bestD = Infinity;
  for (let i = 0; i < forts.length; i++) {
    const f = forts[i];
    const d = arcDegrees(f.lon, f.lat, lon, lat);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}
