import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  Soldier,
  type BloodTone,
  type Burst,
  type PlayerInput,
  type World as WarsWorld,
} from './Soldier';
import { Effects } from './effects';
import { BattleBlood3D, toneToBattleBlood, type BattleBloodKind } from './battleBlood';
import { SoundFX } from './SoundFX';
import { Debris } from './physics';
import { missile } from './armory';
import { cast, clamp, random, vec, Y } from './contact';
import {
  SHOTS,
  UNIT_SPECS,
  UNIT_TYPES,
  WEAPONS as WARS_WEAPONS,
  type Projectile,
  type SoundKind,
  type Team,
  type UnitType,
} from './units';
import {
  EARTH_HALF_D,
  EARTH_HALF_W,
  createWarsEarthWorld,
  earthTerrainHeightAt,
  earthXZToLonLat,
  nearestDryLandXZ,
  type EarthWorldHandle,
} from './earthWorld';
import {
  KINGDOMS,
  KINGDOM_ARMIES,
  createInitialForts,
  formatTroops,
  type CrisisKind,
  type KingdomFort,
  type KingdomId,
} from './earthKingdoms';
import type { DiplomacySnapshot } from './diplomacy';
import type { BusinessId, EmpireExtrasSnap, TechId } from './empireSystems';
import { InstancedLegions } from './legionMesh';
import { WeatherFX } from './weatherFx';
import { WorldLife } from './worldLife';
import { RoyalHorseWagon } from './wagonRide';
import { WildlifeSystem, type WildHuntResult } from './wildlife';
import { BiomeForest } from './forestBiomes';
import {
  buttPosts, collideFort, dummyPosts, insideCourt, routeAroundFort, segmentHitsFort, supportHeight, toLocal, toWorld,
  type FortLayout,
} from './fortress';
import {
  BUILDINGS,
  GOODS,
  isOurs,
  Realm,
  type BuildingId,
  type EconomyBuildingId,
  type FortDefenseStats,
  type Good,
  type Invasion,
  type WorldBattle,
  type WorldBattleKind,
  type Yields,
} from './realm';
import { FortDefenseView } from './defenses';
import { FORMATIONS, formationSlots, type ArmyGroup, type FormationId } from './tactics';
import { TownView } from './town';
import type { BombKind, Settings, Stats, Status, WeaponId } from '../types';
import { WEAPONS } from '../types';
import type { FarmSyncReward } from '../farm/farmTypes';

export type WarPhase = 'peace' | 'muster' | 'battle' | 'victory';
export type ArmyOrder = 'advance' | 'hold' | 'follow' | 'charge' | 'retreat';
/** How far an assault has got: clear the field, break the gate, then storm the keep. */
export type SiegeStage = 'field' | 'breach' | 'storm';

export interface RecruitOption { unit: UnitType; cost: number; time: number }
export const RECRUITS: readonly RecruitOption[] = [
  { unit: 'spearman', cost: 120, time: 7 },
  { unit: 'swordsman', cost: 140, time: 7 },
  { unit: 'archer', cost: 170, time: 8 },
  { unit: 'arbalist', cost: 210, time: 9 },
  { unit: 'halberdier', cost: 220, time: 9 },
  { unit: 'knight', cost: 280, time: 11 },
  { unit: 'cavalry', cost: 420, time: 13 },
  { unit: 'batteringRam', cost: 500, time: 12 },
];

/** Balanced gold cost and training duration for ANY of the 160+ Wars & TABS characters. */
export function recruitOptionFor(unit: UnitType): RecruitOption {
  const preset = RECRUITS.find((o) => o.unit === unit);
  if (preset) return preset;
  const sp = UNIT_SPECS[unit];
  const w = WARS_WEAPONS[sp.gear];
  const rawPower = sp.hp * 0.72 + (sp.mountHp ?? 0) * 0.52 + w.damage * 1.45 + (sp.siege ? 180 : 0) + (sp.mount ? 120 : 0);
  const cost = Math.max(50, Math.min(1200, Math.round(rawPower / 10) * 10));
  const time = Math.max(3, Math.min(11, Math.round(3 + cost / 140)));
  return { unit, cost, time };
}
export const MAX_VETERANCY = 5;
const SPAR_HITS_PER_RANK = 10;

export type SpectatorCamMode = 'director' | 'free' | 'attacker' | 'defender';

export interface SpectatorHudSnap {
  battleId: string;
  fortName: string;
  kind: WorldBattleKind;
  attackerId: KingdomId;
  defenderId: KingdomId;
  attackerName: string;
  defenderName: string;
  attackerColor: string;
  defenderColor: string;
  attackerAlive: number;
  defenderAlive: number;
  attackerReserves: number;
  defenderReserves: number;
  attackerWarlordHp: number;
  attackerWarlordMaxHp: number;
  defenderWarlordHp: number;
  defenderWarlordMaxHp: number;
  gateHp: number;
  gateMaxHp: number;
  gateBroken: boolean;
  lootStolen: number;
  cameraMode: SpectatorCamMode;
  finished: boolean;
  winnerName: string | null;
  winnerColor: string | null;
  events: string[];
}

export interface RaidAlertSnap {
  plotKind: EconomyBuildingId;
  progress: number;
  x: number;
  y: number;
}

export interface WarsEarthHudSnap {
  status: Status;
  warPhase: WarPhase;
  armyOrder: ArmyOrder;
  ourFortLabel: string;
  enemyFortLabel: string;
  enemyKingdomName: string;
  enemyKingdomColor: string;
  enemyArmyDist: number;
  ourReinforcements: number;
  enemyReinforcements: number;
  highKingHp: number;
  highKingMaxHp: number;
  highKingAlive: boolean;
  highKingUnderAttack: boolean;
  isControllingHighKing: boolean;
  possessions: number;
  hp: number;
  maxHp: number;
  stamina: number;
  kills: number;
  money: number;
  litres: number;
  time: number;
  perfect: number;
  weapon: WeaponId;
  weaponName: string;
  mag: number;
  reserve: number;
  country: string;
  kingdomId: KingdomId;
  kingdomName: string;
  kingdomColor: string;
  forts: KingdomFort[];
  fortsOwned: number;
  fortsTotal: number;
  playerUnitName: string;
  playerUnitRole: string;
  totalWarsUnits: number;
  dayHour: number;
  dayLabel: string;
  flashlight: boolean;
  mapOpen: boolean;
  playerX: number;
  playerZ: number;
  playerLon: number;
  playerLat: number;
  alliesAlive: number;
  enemiesAlive: number;
  bombs: Record<BombKind, number>;
  selectedBomb: BombKind;
  skillCD: number;
  ultCharge: number;
  dodgeReady: boolean;
  feed: string | null;
  banner: { title: string; sub: string; col: string } | null;
  crosshairGap: number;
  crosshairState: 'idle' | 'enemy' | 'head';
  hitmarker: { kind: 'hit' | 'headshot' | 'kill'; id: number } | null;
  aimTarget: AimTargetSnap | null;
  adsActive: boolean;
  popups: HudPopup[];
  siegeStage: SiegeStage;
  objective: string;
  gate: { name: string; hp: number; maxHp: number; broken: boolean; ours: boolean } | null;
  warlord: { name: string; hp: number; maxHp: number } | null;
  barracksOpen: boolean;
  veterancy: number;
  sparHits: number;
  drilling: boolean;
  drillCost: number;
  fieldArmy: number;
  fieldArmyMax: number;
  trainees: Array<{ id: number; name: string; progress: number }>;
  formation: FormationId;
  group: ArmyGroup;
  auto: boolean;
  speed: number;
  kingdomOpen: boolean;
  diplomacyOpen: boolean;
  hereId: string;
  hereOurs: boolean;
  hereCrisis: CrisisKind;
  goods: Record<Good, number>;
  men: number;
  menCap: number;
  strategicTroops: number;
  ourTotalTroops: number;
  enemyFortTroops: number;
  income: Yields;
  diplomacy: DiplomacySnapshot;
  extras: EmpireExtrasSnap;
  tabsMode: boolean;
  tabsFreeCam: boolean;
  tabsUnit: UnitType;
  tabsTeam: Team;
  tabsBrush: 1 | 5 | 10;
  timeScale: number;
  wagonMounted: boolean;
  wagonSpeedKmh: number;
  wildCount: number;
  roster: Array<{ unit: UnitType; count: number }>;
  rosterSize: number;
  armyCap: number;
  quotes: Record<Good, { buy: number; sell: number }>;
  reachable: string[];
  loot: Record<string, number>;
  march: Record<string, number>;
  invasion: Invasion | null;
  settle: { name: string; sack: number; spare: number } | null;
  prompt: string | null;
  routed: { ours: number; theirs: number };
  hornIn: number;
  worldBattles: WorldBattle[];
  mapSimSpeed: number;
  defenseStats: FortDefenseStats;
  hereDevastation: number;
  raidMode: boolean;
  raidAlerts: RaidAlertSnap[];
  spectator: SpectatorHudSnap | null;
}

interface LootBag { mesh: THREE.Group; gold: number; x: number; z: number }
interface Villager { s: Soldier; t: number; works: boolean; post: THREE.Vector3 }

interface Flight {
  object: THREE.Group;
  velocity: THREE.Vector3;
  team: Team;
  kind: Projectile;
  damage: number;
  penetration: number;
  splash?: number;
  fromPlayer?: boolean;
  age: number;
}

export interface HudPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: 'hit' | 'headshot' | 'kill';
  alpha: number;
}

export interface AimTargetSnap {
  name: string;
  hp: number;
  maxHp: number;
  isHead: boolean;
  dist: number;
}

interface WorldPopup {
  id: number;
  pos: THREE.Vector3;
  text: string;
  kind: 'hit' | 'headshot' | 'kill';
  age: number;
  duration: number;
}

function battleBloodKindForUnit(s: Soldier): BattleBloodKind {
  if (s.type === 'alien' || s.type === 'cyborg') return 'purple';
  if (s.spec.blood === 'zombie' || s.spec.blood === 'green' || s.type === 'skeleton' || s.type === 'witch') return 'green';
  if (s.type === 'bear' || s.type === 'lion' || s.type === 'sabertooth' || s.type === 'direWolf' || s.type === 'elephant') return 'yellow';
  return 'red';
}

interface BombFlight {
  kind: BombKind;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  fuse: number;
}

function weaponIdToProjectile(id: WeaponId): { shot: Projectile; dmg: number; pen: number; splash?: number; sound: SoundKind } {
  switch (id) {
    case 1: return { shot: 'bullet', dmg: 68, pen: 0.84, sound: 'pistolShot' };
    case 2: return { shot: 'ball', dmg: 38, pen: 0.78, sound: 'shot' };
    case 3: return { shot: 'bullet', dmg: 76, pen: 0.88, sound: 'rifleShot' };
    case 4: return { shot: 'bullet', dmg: 220, pen: 0.98, sound: 'rifleShot' };
    case 5: return { shot: 'bullet', dmg: 46, pen: 0.78, sound: 'smgShot' };
    case 6: return { shot: 'bullet', dmg: 82, pen: 0.92, sound: 'rifleShot' };
    case 7: return { shot: 'plasma', dmg: 290, pen: 0.98, splash: 2.4, sound: 'plasma' };
    case 8: return { shot: 'fireball', dmg: 165, pen: 0.92, splash: 3.8, sound: 'fireRoar' };
    case 9: return { shot: 'bullet', dmg: 150, pen: 0.95, sound: 'pistolShot' };
    default: return { shot: 'bullet', dmg: 62, pen: 0.82, sound: 'pistolShot' };
  }
}

const MAX_ACTIVE_SOLDIERS = 66;
/** Soldiers on the field at once; the rest of the army waits in reserve and feeds in. */
const MAX_FIELD_ARMY = 28;
const MAX_CORPSES = 30;
const START_ARMY: readonly UnitType[] = [
  'knight', 'swordsman', 'swordsman', 'spearman', 'spearman', 'spearman', 'halberdier', 'archer', 'archer', 'archer', 'arbalist', 'cavalry',
];
/** Free men who answer the call when the army has been gutted. */
const LEVIES: readonly UnitType[] = ['spearman', 'swordsman', 'archer'];
/** The dead do not fear death, and beasts have their own madness. */
const FEARLESS = new Set<UnitType>(['skeleton', 'zombie', 'vampire', 'golem', 'demon', 'terracotta', 'cyborg', 'berserker', 'spartan']);
const TRAIN_SLOTS = 8;
const MARCH_SPEED = 1.9;
/** Rank-and-file trade lighter blows than the player, so a clash of lines lasts. */
const SOLDIER_MIGHT = 0.7;

/** Rough worth of one soldier: how much punishment he takes times how much he deals. */
const unitPower = (u: UnitType) => {
  const spec = UNIT_SPECS[u];
  const w = WARS_WEAPONS[spec.gear];
  return (spec.hp / (1 - spec.armor.torso * 0.6)) * (w.damage / w.duration);
};
const linePower = (line: readonly UnitType[]) => line.reduce((sum, u) => sum + unitPower(u), 0) / line.length;
/** Hosts of very different quality still meet in a fair fight: elites hit a little softer, light troops harder. */
const enemyBalance = (id: KingdomId) => {
  const { line, ranged } = KINGDOM_ARMIES[id];
  const ours = linePower(['spearman', 'halberdier', 'swordsman']) * 2 + linePower(OUR_WALL_UNITS);
  return clamp(ours / (linePower(line) * 2 + linePower(ranged)), 0.35, 1.25);
};
const KNIGHT_MAX_HP = 340;
const HIGH_KING_MAX_HP = 600;
const OUR_WALL_UNITS: readonly UnitType[] = ['archer', 'arbalist'];

function isRangedUnit(u: UnitType): boolean {
  return 'projectile' in WARS_WEAPONS[UNIT_SPECS[u].gear];
}

/**
 * Terra Nova (New Earth) Engine powered by `kimyoungrise-eng/wars`:
 * - Real-world Fort-vs-Fort War: our Valerion Army musters at our Fort while the opposing army
 *   holds their own forward Fort / War Camp across the valley.
 * - War does NOT start immediately: train troops, then sound the war horn (Enter), march across
 *   the frontier line, or open fire to launch the battle.
 * - Armies advance in ranks, clash, and the beaten side falls back behind its walls. Taking a
 *   fort means breaking its gate and storming the keep.
 */
export class WarsEarthEngine implements WarsWorld {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly showcase = false;
  readonly bounds = { halfW: EARTH_HALF_W, halfD: EARTH_HALF_D };

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private earth: EarthWorldHandle;
  private effects: Effects;
  private battleBlood: BattleBlood3D;
  private audio = new SoundFX();
  private ro: ResizeObserver;

  // Valorant / WuWa Two-Stage Raycast Aiming, Dynamic Crosshair & Hit Feedback State
  private raycaster = new THREE.Raycaster();
  private aimCenterNdc = new THREE.Vector2(0, 0);
  private aimPointWorld = new THREE.Vector3();
  private aimTargetSoldier: Soldier | null = null;
  private aimTargetZone: 'head' | 'body' | null = null;
  private aimTargetDist = 0;
  private shotBloom = 0;
  private hitmarkerState: { kind: 'hit' | 'headshot' | 'kill'; id: number; until: number } | null = null;
  private hitmarkerSeq = 1;
  private popupSeq = 1;
  private worldPopups: WorldPopup[] = [];
  private pingCtx: AudioContext | null = null;

  private heroUnit: UnitType = 'king';
  private sovereignKing: Soldier | null = null;
  private sovereignRing: THREE.Mesh | null = null;
  private generalRing: THREE.Mesh | null = null;
  private highKingPrevHp = HIGH_KING_MAX_HP;
  private highKingAlertUntil = 0;
  private playerMaxHp = KNIGHT_MAX_HP;
  private possessions = 0;
  private isLastStand = false;

  // Fort-vs-Fort War Staging State (never starts war immediately!)
  private warPhase: WarPhase = 'muster';
  private armyOrder: ArmyOrder = 'hold';
  private ourFortLabel = 'FORT VALERION';
  private enemyFortLabel = 'IRON FRONTIER CAMP';
  private enemyKingdomId: KingdomId = 'frontier';
  private targetFortId: string | null = null;
  private ourFortPos = new THREE.Vector3();
  private enemyCampPos = new THREE.Vector3();
  private frontDir = new THREE.Vector3(0, 0, 1);
  private frontRight = new THREE.Vector3(-1, 0, 0);
  private frontYaw = 0;
  private enemyYaw = Math.PI;
  /** Local men who join a battle once the reserves are spent. */
  private militia = 6;
  private enemyReinforcementsLeft = 10;
  private campGroup: THREE.Group | null = null;
  private campBanners: Array<{ mesh: THREE.Mesh; orig: Float32Array; phase: number }> = [];
  private borderLineGroup: THREE.Group | null = null;
  private frontlineAlertShown = false;
  /** Distance from our base, along the front, at which no-man's-land is halfway. */
  private frontline = 27;

  // Siege state for the one real fort in the current battle
  private fort!: FortLayout;
  private fortTeam: Team = 'blue';
  private siegeStage: SiegeStage = 'field';
  private warlord: Soldier | null = null;
  private warlordDown = false;
  /** Held behind the line until it is time to go for the gate. */
  private ram: Soldier | null = null;
  private marching = new Set<Soldier>();
  private chargeAt: Record<Team, number> = { blue: 0, red: 0 };
  private fallbackUntil = 0;
  private battleStart = 0;
  private supplyT = 0;
  private ramT = 0;
  private breachT = 0;
  private surrenderT = 0;
  private gateSoundAt = 0;
  private lastGateAttack: object | null = null;

  // Kingdom: recruits, drills and veterancy (carried between battles)
  barracksOpen = false;
  private trainees: Array<{ s: Soldier; unit: UnitType; t: number; time: number; slot: number }> = [];
  private wingSlots = 0;
  private veterancy = 0;
  private sparHits = 0;
  private lastSparAttack: object | null = null;
  private drillT = 0;

  // WuWa-style Lock-On system & 3D spinning golden reticle
  private lockTarget: Soldier | null = null;
  private lockMarker: THREE.Group;

  private forts: KingdomFort[] = createInitialForts();

  // Campaign: the army is permanent, so every casualty and every recruit counts
  private realm = new Realm(this.forts);
  private reserve: UnitType[] = [];
  private enlisted = new Set<Soldier>();
  private militiaMen = new Set<Soldier>();
  private formation: FormationId = 'line';
  private group: ArmyGroup = 'all';
  private auto = false;
  private autoT = 0;
  private speed = 1;
  private lastMouseAt = 0;
  private retreatT = 0;
  private moraleT = 0;
  private fielded: Record<Team, number> = { blue: 1, red: 1 };
  private fallenCount: Record<Team, number> = { blue: 0, red: 0 };
  private panicNewsAt = 0;
  private corpses: Soldier[] = [];
  private counted = new WeakSet<Soldier>();
  private bags: LootBag[] = [];
  private bagGeo = new THREE.SphereGeometry(0.2, 8, 6);
  private coinGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.025, 8);
  private bagMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2c, roughness: 0.9 });
  private coinMat = new THREE.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xb87400, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.7 });
  private towns = new Map<string, TownView>();
  private defenses = new Map<string, FortDefenseView>();
  private townT = 0;
  private villagers: Villager[] = [];
  private villagersAt = '';
  private pendingSettle: KingdomFort | null = null;
  private hornAt = 0;
  private saveT = 0;
  /** World map simulation speed when the globe is open (0=pause, 1, 2, 4). */
  mapSimSpeed = 1;
  /** Active raid mode when player raids an enemy village or enemies raid ours. */
  private raidMode = false;
  /** Raiders actively running into village plots to burn and plunder them in 3D! */
  private villageRaiders = new Map<Soldier, { plotKind: EconomyBuildingId; plotPos: THREE.Vector3; lootT: number; done: boolean }>();
  /** True 3D AI-vs-AI Battle Spectator Simulator state (zero player control). */
  private spectator: {
    battleId: string;
    fortId: string;
    kind: WorldBattleKind;
    attacker: KingdomId;
    defender: KingdomId;
    attackerWarlord: Soldier | null;
    defenderWarlord: Soldier | null;
    attackerReserves: number;
    defenderReserves: number;
    attackerInitial: number;
    defenderInitial: number;
    lootStolen: number;
    cameraMode: SpectatorCamMode;
    directorAngle: number;
    finished: boolean;
    winnerName: string | null;
    winnerColor: string | null;
    events: string[];
    spawnCd: number;
    returnFortId: string;
    savedRoster: UnitType[];
  } | null = null;
  kingdomOpen = false;
  diplomacyOpen = false;
  externalModalOpen = false;
  tabsMode = false;
  tabsFreeCam = false;
  tabsUnit: UnitType = 'knight';
  tabsTeam: Team = 'blue';
  tabsBrush: 1 | 5 | 10 = 1;
  timeScale = 1;
  private freeCamPos = new THREE.Vector3();
  private placementRing: THREE.Mesh;
  private pointerNdc = new THREE.Vector2();
  private legions: InstancedLegions;
  private weatherFx: WeatherFX;
  private worldLife: WorldLife;
  private wagon: RoyalHorseWagon;
  private wildlife: WildlifeSystem;
  private readonly huntedSwings = new WeakSet<object>();
  private biomeForest: BiomeForest;
  private soldiers: Soldier[] = [];
  private blueBuf: Soldier[] = [];
  private redBuf: Soldier[] = [];
  private pieces: Debris[] = [];
  private projectiles: Flight[] = [];
  private bombsFlying: BombFlight[] = [];

  private player: Soldier | null = null;
  private rosterCursor = 0;

  private raf = 0;
  private shadowFrame = false;
  private lastTs = 0;
  private elapsed = 0;
  private playTime = 0;
  private disposed = false;

  status: Status = 'playing';
  settings: Settings;
  goreMul = 1.45;
  litres = 0;
  kills = 0;
  perfect = 0;
  get money() { return Math.floor(this.realm.gold); }
  set money(v: number) { this.realm.gold = v; }
  dayHour = 9.0;
  flashlight = true;
  mapOpen = false;

  weapon: WeaponId = 0;
  owned: boolean[] = [true, true, true, true, true, false, false, false, false, false];
  mag: number[] = WEAPONS.map((w) => w.mag);
  res: number[] = WEAPONS.map((w) => w.startRes);
  fireCD = 0;
  reloadT = 0;

  bombs: Record<BombKind, number> = { he: 2, flash: 1, smoke: 1, molotov: 1, c4: 0 };
  selectedBomb: BombKind = 'he';

  private keys = new Set<string>();
  private mouseDown = false;
  private rightDown = false;
  private attackQ = false;
  private dodgeQ = false;
  private kickQ = false;
  private parryFreshQ = false;
  private skillQ = false;
  private ultQ = false;
  private jumpQ = false;

  private camYaw = Math.PI * 0.5;
  private camPitch = 0.22;
  private targetYaw = Math.PI * 0.5;
  private targetPitch = 0.22;
  private camDist = 6.2;
  private camMode = 0; // 0 = Balanced TPS, 1 = Close Over-The-Shoulder, 2 = Wide Tactical
  private camSmoothPos = new THREE.Vector3();
  private camSmoothLook = new THREE.Vector3();
  private camInit = false;
  private smoothMoveX = 0;
  private smoothMoveZ = 0;
  private stepDist = 0;
  private lastStepPos = new THREE.Vector3();
  private contactShadows: THREE.InstancedMesh | null = null;
  private shadowDummy = new THREE.Object3D();
  private shakeAmt = 0;
  private slowMoT = 0;
  private slowMoScale = 1;
  private hitStop = 0;
  private pointerLocked = false;
  private lastMouse: { x: number; y: number } | null = null;

  private feed: { msg: string; until: number } | null = null;
  private banner: { title: string; sub: string; col: string; until: number } | null = null;
  private spawnT = 3.0;
  private lastHudPush = 0;
  private onHud: (snap: WarsEarthHudSnap) => void;
  private onStats: (s: Stats) => void;
  private onOpenFarm: (() => void) | null = null;


  constructor(
    container: HTMLElement,
    settings: Settings,
    onHud: (snap: WarsEarthHudSnap) => void,
    onStats: (s: Stats) => void,
  ) {
    this.settings = { ...settings };
    this.goreMul = Math.max(0.85, settings.blood * 1.45);
    this.onHud = onHud;
    this.onStats = onStats;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 1400);

    // Half-resolution selective UnrealBloom (~4x faster GPU fillrate!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
      0.09,
      0.22,
      1.68,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    const saved = this.realm.load();
    this.reserve = [...(saved?.army.filter((u) => u in UNIT_SPECS) ?? START_ARMY)];
    this.veterancy = clamp(saved?.veterancy ?? 0, 0, MAX_VETERANCY);
    this.kills = saved?.kills ?? 0;

    // Build real Three.js PBR New Earth with GLSL ocean, GPU grass, nature GLTFs & masonry forts!
    this.earth = createWarsEarthWorld(this.scene, this.renderer, this.forts);
    for (const l of this.earth.layouts) this.resetGate(l);
    this.effects = new Effects(this.scene);
    this.effects.intensity = Math.max(0.8, settings.blood * 1.1);
    this.battleBlood = new BattleBlood3D(this.scene);
    this.battleBlood.setHeightFn(earthTerrainHeightAt);
    this.battleBlood.amount = Math.max(0.75, Math.min(1.65, settings.blood * 1.15));

    // Ground marker rings distinguishing our Real High King (gold) from our General-King (teal)
    this.sovereignRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.18, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.sovereignRing.visible = false;
    this.scene.add(this.sovereignRing);

    this.generalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.74, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide, transparent: true, opacity: 0.28 }),
    );
    this.generalRing.visible = false;
    this.scene.add(this.generalRing);

    this.legions = new InstancedLegions(this.scene);
    this.weatherFx = new WeatherFX(this.scene);
    this.worldLife = new WorldLife(this.scene);
    this.wagon = new RoyalHorseWagon(this.scene);
    this.wildlife = new WildlifeSystem(this.scene);
    this.biomeForest = new BiomeForest(this.scene);

    // TABS glowing ground placement ring for click-to-spawn armies directly on 3D terrain!
    this.placementRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.placementRing.visible = false;
    this.placementRing.renderOrder = 950;
    this.scene.add(this.placementRing);

    // WuWa-style spinning golden lock-on diamond reticle
    this.lockMarker = new THREE.Group();
    const lRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 4),
      new THREE.MeshBasicMaterial({ color: 0xffdf55, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false }),
    );
    const lDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.06, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 1.0, depthTest: false }),
    );
    lRing.renderOrder = 999;
    lDot.renderOrder = 1000;
    this.lockMarker.add(lRing, lDot);
    this.lockMarker.visible = false;
    this.scene.add(this.lockMarker);

    // Soft radial ground contact shadows anchoring every warrior & Knight firmly to the terrain!
    const shCv = document.createElement('canvas');
    shCv.width = shCv.height = 64;
    const shCtx = shCv.getContext('2d')!;
    const shG = shCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    shG.addColorStop(0, 'rgba(0,0,0,0.52)');
    shG.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    shG.addColorStop(1, 'rgba(0,0,0,0)');
    shCtx.fillStyle = shG;
    shCtx.fillRect(0, 0, 64, 64);
    const shTex = new THREE.CanvasTexture(shCv);
    this.contactShadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.65, 1.65).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
      MAX_ACTIVE_SOLDIERS + MAX_CORPSES + 14,
    );
    this.contactShadows.frustumCulled = false;
    this.scene.add(this.contactShadows);

    this.audio.enabled = settings.volume > 0.01;
    this.audio.unlock();

    this.ro = new ResizeObserver(() => this.resize(container));
    this.ro.observe(container);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    // Every campaign opens at peace inside a castle we hold.
    const home = this.forts.find((f) => f.id === saved?.fortId && isOurs(f)) ?? this.realm.owned()[0];
    this.stagePeace(home);
    this.showBanner(home.name, this.realm.time > 20 ? 'YOUR CAMPAIGN CONTINUES' : 'ONE SMALL CASTLE. A WHOLE WORLD TO RULE.', KINGDOMS.valerion.color);

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private resize(container: HTMLElement) {
    if (this.disposed) return;
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  applySettings(s: Settings) {
    this.settings = { ...s };
    this.goreMul = Math.max(0.85, s.blood * 1.45);
    this.effects.intensity = Math.max(0.8, s.blood * 1.1);
    this.battleBlood.amount = Math.max(0.75, Math.min(1.65, s.blood * 1.15));
    this.audio.enabled = s.volume > 0.01;
  }

  /**
   * Player uses NATIVE Wars GitHub character models directly — zero chibi / GLB override!
   */
  private spawnPlayerWarrior(x: number, z: number, unit: UnitType) {
    const wasHighKing = this.player !== null && this.player === this.sovereignKing;
    if (this.player) {
      this.scene.remove(this.player.root);
      this.soldiers = this.soldiers.filter((s) => s !== this.player);
    }
    this.heroUnit = unit;
    const warrior = new Soldier('blue', unit, this, x, z, this.camYaw);
    warrior.controlled = !this.auto;
    if (this.auto) warrior.resist = 1.6;
    warrior.might = this.mightFor();
    const boostedHp = wasHighKing ? HIGH_KING_MAX_HP : Math.max(KNIGHT_MAX_HP, warrior.spec.hp);
    warrior.hp = boostedHp;
    this.playerMaxHp = boostedHp;
    if (wasHighKing) {
      warrior.isSovereignKing = true;
      this.sovereignKing = warrior;
    }
    this.player = warrior;
    this.soldiers.push(warrior);
    this.scene.add(warrior.root);
  }

  /** Roll a random native Wars warrior (all 113 incl. Dragon!) or jump directly to any chosen unit! */
  rollRandomWarrior(forceUnit?: UnitType) {
    if (!this.player) return;
    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;
    const next = forceUnit ?? UNIT_TYPES[Math.floor(Math.random() * UNIT_TYPES.length)];
    this.spawnPlayerWarrior(px, pz, next);
    const sp = UNIT_SPECS[next];
    this.showBanner(sp.name.toUpperCase(), `${sp.role.toUpperCase()} · ${sp.era.toUpperCase()}`, '#fbbf24');
    this.sound('horn', 0.6);
    this.pushHud(true);
  }

  /** Spawn ANY of the 113 Wars warriors right next to the player as an ally or enemy! */
  spawnUnitNearPlayer(unit: UnitType, team: Team) {
    if (!this.player) return;
    const p = this.player.root.position;
    const dist = team === 'blue' ? 4.2 : 10.5;
    const a = this.camYaw + (Math.random() - 0.5) * 0.9;
    const spot = nearestDryLandXZ(p.x + Math.sin(a) * dist, p.z + Math.cos(a) * dist);
    this.spawnSoldier(team, unit, spot.x, spot.z, a + Math.PI);
    const sp = UNIT_SPECS[unit];
    this.pushFeed(`${team === 'blue' ? 'ALLY' : 'FOE'} SPAWNED: ${sp.name.toUpperCase()}`);
    this.sound('horn', 0.45);
  }

  private toggleLockOn() {
    if (!this.player) return;
    if (this.lockTarget) {
      this.lockTarget = null;
      this.pushFeed('LOCK-ON RELEASED');
      return;
    }
    const best = this.nearestFoe(20);
    this.lockTarget = best;
    if (best) {
      this.sound('dash', 0.45);
      this.pushFeed(`LOCKED: ${best.name.toUpperCase()}`);
    }
  }

  private nearestFoe(range: number): Soldier | null {
    let best: Soldier | null = null;
    let bestD = range;
    const p = this.player!.root.position;
    for (const s of this.soldiers) {
      if (s.team !== 'red' || s.dead) continue;
      const d = s.root.position.distanceTo(p);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  private rangedHeld(): boolean {
    return this.weapon > 0 || (!!this.player && 'projectile' in WARS_WEAPONS[this.player.gear]);
  }

  /** Dodge key kept down = sprint. Right mouse aims instead while a ranged weapon is out. */
  private sprintHeld(): boolean {
    const shift = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return this.rangedHeld() ? shift && !this.rightDown : shift || this.rightDown;
  }

  /** Alt-tabbing away swallows the key-up events, so let go of everything. */
  private onBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.rightDown = false;
  };

  private spawnSoldier(team: Team, unit: UnitType, x: number, z: number, yaw = random(0, Math.PI * 2)): Soldier {
    const s = new Soldier(team, unit, this, x, z, yaw);
    s.root.position.y = earthTerrainHeightAt(x, z);
    s.might = SOLDIER_MIGHT * (team === 'blue' ? this.mightFor() : enemyBalance(this.enemyKingdomId) * this.realm.rivalMight());
    this.soldiers.push(s);
    this.scene.add(s.root);
    return s;
  }

  private clearStageProps() {
    if (this.campGroup) {
      this.scene.remove(this.campGroup);
      this.campGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      this.campGroup = null;
      this.campBanners = [];
    }
    if (this.borderLineGroup) {
      this.scene.remove(this.borderLineGroup);
      this.borderLineGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      this.borderLineGroup = null;
    }
  }

  /**
   * Builds a visible forward fort/war-camp structure (timber palisade, flanking towers,
   * glowing blooming braziers, waving banners & capture ring) for whichever side holds a field camp.
   */
  groundHeight(x: number, z: number, y = 0): number {
    return supportHeight(this.earth.layouts, x, z, y, earthTerrainHeightAt(x, z));
  }

  collide(pos: THREE.Vector3, radius: number) {
    collideFort(this.earth.layouts, pos, radius);
  }

  route(s: Soldier, goal: THREE.Vector3): THREE.Vector3 | null {
    const l = this.fort;
    // Up on the walls the quickest way down is over the inner edge.
    if (s.root.position.y - s.jumpY > l.y + 2.5) {
      const p = toLocal(l, s.root.position.x, s.root.position.z);
      const lim = l.inner - 1.6;
      const w = toWorld(l, clamp(p.x, -lim, lim), clamp(p.z, -lim, lim));
      return vec(w.x, goal.y, w.z);
    }
    return routeAroundFort(l, s.root.position, goal);
  }

  private gateShut(): boolean {
    return !this.fort.gateBroken && this.fort.gateOpen < 0.7;
  }

  gateBefore(s: Soldier): THREE.Vector3 | null {
    const l = this.fort;
    if (this.warPhase !== 'battle' || s.team === this.fortTeam || !this.gateShut()) return null;
    const p = toLocal(l, s.root.position.x, s.root.position.z);
    const gap = p.z - l.gate.cz;
    if (Math.abs(p.x) > l.gateHalf + 0.4 || gap < 0 || gap > s.bodyRadius + 2.2) return null;
    const w = toWorld(l, clamp(p.x, -l.gateHalf, l.gateHalf), l.gate.cz);
    return vec(w.x, l.y + 1.5, w.z);
  }

  strikeGate(s: Soldier) {
    const base = WARS_WEAPONS[s.gear].damage;
    const amount = s.type === 'batteringRam' ? 130 : (s.activeMount ? 16 : 5) + base * 0.16;
    const at = this.gateBefore(s);
    if (at) this.damageGate(amount * s.might, at);
  }

  objective(s: Soldier): THREE.Vector3 | null {
    if (s.team === this.fortTeam) return null;
    const l = this.fort;
    const w = this.gateShut() ? toWorld(l, 0, l.R + 1.4) : toWorld(l, 0, l.throneZ + 2);
    return vec(w.x, l.y, w.z);
  }

  private resetGate(l: FortLayout) {
    const f = this.forts.find((e) => e.id === l.id);
    const maxHp = f ? this.realm.defenseStats(f).gateMaxHp : (l.capital ? 1300 : 900);
    l.gateMaxHp = maxHp;
    l.gateHp = l.gateMaxHp;
    l.gateBroken = false;
    l.gateOpen = 0;
  }

  private damageGate(amount: number, at: THREE.Vector3) {
    const l = this.fort;
    if (l.gateBroken || this.warPhase !== 'battle') return;
    l.gateHp -= amount;
    this.effects.emit('splinter', at, Y, clamp(amount / 60, 0.35, 1.6));
    if (this.elapsed > this.gateSoundAt) {
      this.gateSoundAt = this.elapsed + 0.18;
      this.sound('woodBreak', clamp(amount / 80, 0.3, 0.9));
      if (amount > 60) this.shake(0.22);
    }
    if (l.gateHp > 0) return;
    l.gateHp = 0;
    l.gateBroken = true;
    for (let i = 0; i < 5; i++) {
      const w = toWorld(l, (i - 2) * 1.1, l.gate.cz);
      this.effects.emit(i % 2 ? 'dust' : 'splinter', vec(w.x, l.y + 0.6 + (i % 3), w.z), Y, 2.2);
    }
    this.sound('smash', 1);
    this.sound('horn', 0.9);
    this.shake(0.7);
      if (this.spectator) {
        this.pushSpectatorEvent(`${KINGDOMS[this.spectator.attacker].short} BREACHED THE GATE AT ${l.name}!`);
        for (const s of this.soldiers) {
          if (s.team !== 'blue' || s.dead) continue;
          if (s.sentry) this.leaveWall(s);
          else if (s.holdActive) s.defendRadius = Math.max(s.defendRadius, 20);
        }
        return;
      }
      if (this.fortTeam === 'red') {
      this.siegeStage = 'storm';
      this.manGarrison();
      for (const s of this.soldiers) {
        if (s.team !== 'red' || s.dead) continue;
        if (s.sentry) this.leaveWall(s);
        else if (s.holdActive) s.defendRadius = Math.max(s.defendRadius, 18);
      }
      if (this.armyOrder !== 'retreat') { this.group = 'all'; this.setArmyOrder('charge'); }
      this.showBanner('THE GATE IS DOWN!', 'STORM THE FORT · SLAY THE WARLORD', '#facc15');
    } else {
      this.showBanner('OUR GATE HAS FALLEN!', 'FALL BACK · DEFEND THE HIGH KING', '#ef4444');
    }
  }

  /** A sentry abandons the rampart and fights in the courtyard. */
  private leaveWall(s: Soldier) {
    s.sentry = false;
    s.holdActive = false;
  }

  private buildCampProps(pos: THREE.Vector3, facingYaw: number, colorHex: number, isEnemyCamp: boolean) {
    const grp = new THREE.Group();
    grp.position.set(pos.x, earthTerrainHeightAt(pos.x, pos.z), pos.z);
    grp.rotation.y = facingYaw;

    const woodMat = new THREE.MeshStandardMaterial({ color: isEnemyCamp ? 0x4b2f22 : 0x5c4632, roughness: 0.88, metalness: 0.08 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: isEnemyCamp ? 0x3b3336 : 0x5f6772, roughness: 0.82, metalness: 0.12 });
    const trimMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.25 });
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: isEnemyCamp ? 0xff4411 : 0x22d3ee, emissiveIntensity: 2.6, roughness: 0.35 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b1f18, roughness: 0.85 });

    // Front flanking palisade wings (wide 6.4m center gate opening straight along +Z local!)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 0.7), woodMat);
      wing.position.set(side * 6.6, 1.1, 0);
      wing.castShadow = true;
      wing.receiveShadow = true;
      grp.add(wing);

      // Palisade pointed stakes along top
      for (let i = 0; i < 6; i++) {
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), woodMat);
        stake.position.set(side * (3.7 + i * 1.15), 2.55, 0);
        grp.add(stake);
      }

      // Gatehouse flanking watchtower
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 4.2, 8), stoneMat);
      tower.position.set(side * 3.35, 2.1, 0.4);
      tower.castShadow = true;
      tower.receiveShadow = true;
      grp.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.5, 8), trimMat);
      cap.position.set(side * 3.35, 4.95, 0.4);
      grp.add(cap);

      // Blazing gatehouse brazier
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 1.25, 6), stoneMat);
      bowl.position.set(side * 3.35, 0.62, 2.2);
      grp.add(bowl);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), flameMat);
      flame.position.set(side * 3.35, 1.48, 2.2);
      grp.add(flame);

      // Back war tent behind palisade
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.8, 4), trimMat);
      tent.position.set(side * 5.2, 1.4, -4.8);
      tent.rotation.y = Math.PI * 0.25;
      tent.castShadow = true;
      grp.add(tent);
    }

    // Tall fluttering faction banners
    for (const bx of [-8.8, -3.35, 3.35, 8.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 5.6, 6), poleMat);
      pole.position.set(bx, 2.8, bx === -3.35 || bx === 3.35 ? 0.9 : 0);
      grp.add(pole);

      const fGeo = new THREE.PlaneGeometry(1.9, 1.0, 8, 2);
      fGeo.translate(0.95, 4.95, 0);
      const fMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.65, metalness: 0.12, side: THREE.DoubleSide });
      const flag = new THREE.Mesh(fGeo, fMat);
      flag.position.set(bx, 0, bx === -3.35 || bx === 3.35 ? 0.9 : 0);
      grp.add(flag);
      const posAttr = fGeo.getAttribute('position');
      this.campBanners.push({ mesh: flag, orig: new Float32Array(posAttr.array as Float32Array), phase: bx * 0.7 });
    }

    // Straw pells so recruits can drill in the field camp too
    if (!isEnemyCamp) {
      for (const p of this.campDummies()) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.9, 6), poleMat);
        post.position.set(p.x, 0.95, p.z);
        const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.85, 9), new THREE.MeshStandardMaterial({ color: 0xd9b765, roughness: 0.95 }));
        straw.position.set(p.x, 1.2, p.z);
        straw.castShadow = true;
        grp.add(post, straw);
      }
    }

    // Ground capture / muster ring inside the camp
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.1, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.68 }),
    );
    ring.position.set(0, 0.06, -1.5);
    grp.add(ring);

    this.scene.add(grp);
    this.campGroup = grp;
  }

  /**
   * Subtle golden-red frontier line midway between our Fort and the Enemy Army so the player
   * can literally see where no-man's-land begins.
   */
  private buildFrontierLine(midPos: THREE.Vector3, facingYaw: number, enemyColorHex: number) {
    const grp = new THREE.Group();
    grp.position.set(midPos.x, earthTerrainHeightAt(midPos.x, midPos.z), midPos.z);
    grp.rotation.y = facingYaw;

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 0.42).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }),
    );
    line.position.y = 0.05;
    grp.add(line);

    // Low wooden frontier pennant markers along the border
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.85 });
    const penMat = new THREE.MeshBasicMaterial({ color: enemyColorHex, side: THREE.DoubleSide });
    for (let x = -15; x <= 15; x += 7.5) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.9, 5), poleMat);
      pole.position.set(x, 0.95, 0);
      grp.add(pole);
      const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.36), penMat);
      pen.position.set(x + 0.38, 1.65, 0);
      grp.add(pen);
    }

    this.scene.add(grp);
    this.borderLineGroup = grp;
  }

  /**
   * Remove all existing AI soldiers and stage a clean, authentic Fort-vs-Fort standoff:
   * - Our Valerion Army stands in neat battle ranks AT OUR FORT.
   * - Enemy Army stands in neat battle ranks ON THE OTHER SIDE (~48m away across dry land).
   * - War starts in `muster` phase — NOBODY fights until the player blows the war horn (Enter),
   *   advances past the frontier line, or attacks!
   */
  private stageFortBattle(fort: KingdomFort, forceEnemyKingdom?: KingdomId, peace = false, strength?: number, isRaid = false) {
    this.spectator = null;
    this.raidMode = isRaid;
    this.villageRaiders.clear();
    const roster = this.collectRoster();
    if (peace) for (let i = 0; roster.length < 10; i++) roster.push(LEVIES[i % LEVIES.length]);
    this.clearStageProps();
    this.clearBags();
    this.dismissVillagers();
    this.placementRing.visible = false;
    this.corpses.length = 0;
    this.militiaMen.clear();
    this.pendingSettle = null;
    this.retreatT = 0;
    this.hornAt = 0;
    this.autoT = 0;
    this.group = 'all';
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      this.scene.remove(this.soldiers[i].root);
    }
    this.soldiers.length = 0;
    this.player = null;
    this.lockTarget = null;
    for (const p of this.projectiles) this.scene.remove(p.object);
    this.projectiles.length = 0;
    for (const b of this.bombsFlying) this.scene.remove(b.mesh);
    this.bombsFlying.length = 0;
    for (const p of this.pieces) this.scene.remove(p.object);
    this.pieces.length = 0;

    const layout = this.earth.layouts.find((l) => l.id === fort.id)!;
    this.fort = layout;
    this.resetGate(layout);
    this.siegeStage = 'field';
    this.warlord = null;
    this.ram = null;
    this.warlordDown = false;
    this.marching.clear();
    this.trainees.length = 0;
    this.wingSlots = 0;
    this.drillT = 0;

    const fortIsAllied = KINGDOMS[fort.kingdom].allied;
    this.fortTeam = fortIsAllied ? 'blue' : 'red';
    const camp = toWorld(layout, 0, layout.fieldDist);
    const campX = clamp(camp.x, -EARTH_HALF_W + 14, EARTH_HALF_W - 14);
    const campZ = clamp(camp.z, -EARTH_HALF_D + 14, EARTH_HALF_D - 14);
    // The gate always faces the battlefield, so the front runs straight along the gate axis.
    this.frontDir.set(layout.sin, 0, layout.cos);
    if (fortIsAllied) {
      this.ourFortPos.set(layout.x, 0, layout.z);
      this.enemyCampPos.set(campX, 0, campZ);
      this.enemyKingdomId = forceEnemyKingdom ?? this.nearestRival(fort);
      this.ourFortLabel = fort.name;
      this.enemyFortLabel = `${KINGDOMS[this.enemyKingdomId].short} CAMP`;
      this.targetFortId = null;
    } else {
      this.frontDir.negate();
      this.enemyCampPos.set(layout.x, 0, layout.z);
      this.ourFortPos.set(campX, 0, campZ);
      this.enemyKingdomId = fort.kingdom;
      this.ourFortLabel = 'VALERION SIEGE CAMP';
      this.enemyFortLabel = fort.name;
      this.targetFortId = fort.id;
    }

    this.frontRight.set(-this.frontDir.z, 0, this.frontDir.x);
    this.frontYaw = Math.atan2(this.frontDir.x, this.frontDir.z);
    this.enemyYaw = Math.atan2(-this.frontDir.x, -this.frontDir.z);

    // Visual camp prop on whichever end doesn't already have a real 3D stone fort
    if (peace) { /* nobody is camped outside */ } else if (fortIsAllied) {
      this.buildCampProps(this.enemyCampPos, this.enemyYaw, KINGDOMS[this.enemyKingdomId].colorHex, true);
    } else {
      this.buildCampProps(this.ourFortPos, this.frontYaw, KINGDOMS.valerion.colorHex, false);
    }

    // Clear any nature props/boulders inside the active battle valley & enemy camp!
    this.earth.clearBattlefieldCorridor(this.ourFortPos, this.enemyCampPos, 19);

    // Visual frontier line halfway between the two armies
    const gateClear = fortIsAllied ? layout.R + 6 : 5.6;
    const enemyGateClear = fortIsAllied ? 5.6 : layout.R + 6;
    const span = this.ourFortPos.distanceTo(this.enemyCampPos);
    this.frontline = (gateClear + span - enemyGateClear) * 0.5;
    const mid = this.ourFortPos.clone().addScaledVector(this.frontDir, this.frontline);
    if (!peace) this.buildFrontierLine(mid, this.frontYaw, KINGDOMS[this.enemyKingdomId].colorHex);
    this.battleBlood.reset(mid.x, mid.z);

    // Reset royal hierarchy for this battle
    this.sovereignKing = null;
    this.possessions = 0;
    this.isLastStand = false;
    this.highKingPrevHp = HIGH_KING_MAX_HP;
    this.highKingAlertUntil = 0;
    this.weapon = 0;

    // 1. Our HIGH KING stands before his throne in the courtyard with 2 loyal Royal Guards
    const kingBackDist = fortIsAllied ? layout.throneZ : -2.6;
    const kingPos = this.ourFortPos.clone().addScaledVector(this.frontDir, kingBackDist);
    const highKing = this.spawnSoldier('blue', 'king', kingPos.x, kingPos.z, this.frontYaw);
    highKing.isSovereignKing = true;
    highKing.hp = HIGH_KING_MAX_HP;
    highKing.holdActive = true;
    highKing.holdPost = kingPos.clone();
    highKing.holdYaw = this.frontYaw;
    highKing.defendRadius = 15.0;
    this.sovereignKing = highKing;

    for (const side of [-1, 1]) {
      const gx = kingPos.x + this.frontDir.x * 1.4 + this.frontRight.x * (side * 2.1);
      const gz = kingPos.z + this.frontDir.z * 1.4 + this.frontRight.z * (side * 2.1);
      const guard = this.spawnSoldier('blue', side < 0 ? 'paladin' : 'templar', gx, gz, this.frontYaw);
      guard.isRoyalGuard = true;
      guard.holdActive = true;
      guard.holdPost = new THREE.Vector3(gx, 0, gz);
      guard.holdYaw = this.frontYaw;
      guard.defendRadius = 16.0;
    }

    // 2. Place US — the GENERAL-KING — leading the field army outside our fort gate!
    const playerSpawn = this.ourFortPos.clone().addScaledVector(this.frontDir, gateClear + 8);
    this.camYaw = this.frontYaw;
    this.targetYaw = this.frontYaw;
    this.camPitch = 0.14;
    this.targetPitch = 0.14;
    this.camDist = 6.8;
    this.camInit = false;
    this.heroUnit = 'king';
    this.spawnPlayerWarrior(playerSpawn.x, playerSpawn.z, this.heroUnit);

    // 3. Our army forms up before the gate; whoever does not fit waits in reserve.
    this.deployArmy(roster);

    if (!peace) {
      // 4. The enemy host draws up across the valley; zombie-infected forts field undead hordes!
      const hostKingdom: KingdomId = fort.crisis === 'zombie' ? 'ashenheim' : this.enemyKingdomId;
      const baseRes = strength ?? this.realm.reserves(fort);
      this.enemyReinforcementsLeft = Math.min(60, Math.round(isRaid ? baseRes * 0.6 : baseRes));
      this.spawnFormationArmy('red', hostKingdom, this.enemyCampPos, this.frontDir.clone().negate(), this.enemyYaw, enemyGateClear, fort.isCapital && !fortIsAllied);
      this.spawnWarlord();
      // 5. Whoever attacks a fort brings a ram (unless it's a fast village raid!).
      if (!isRaid) this.placeRam(fortIsAllied ? 'red' : 'blue');
      // 6. If defending our fort, arm Village Watch militia near our village plots if Militia Hall is built!
      if (fortIsAllied && fort.town.militiaHall > 0) {
        this.spawnVillageWatch(fort, 'blue');
      }
      // 7. Allied kingdom expeditionary squad joins our flank if we have an active ally!
      const allyId = this.realm.activeAlly();
      if (allyId) {
        const allyUnits = KINGDOM_ARMIES[allyId].line;
        for (let a = 0; a < 3; a++) {
          const ax = this.ourFortPos.x + this.frontDir.x * (gateClear + 3) + this.frontRight.x * (12 + a * 1.8);
          const az = this.ourFortPos.z + this.frontDir.z * (gateClear + 3) + this.frontRight.z * (12 + a * 1.8);
          const s = this.spawnSoldier('blue', allyUnits[a % allyUnits.length], ax, az, this.frontYaw);
          this.post(s, ax, az, this.frontYaw, 8);
        }
      }
    } else this.enemyReinforcementsLeft = 0;
    this.manWalls(fortIsAllied ? 'blue' : 'red');

    // Stage GPU-instanced reserve legions scaled to real strategic army sizes (up to 1 Lakh+!)
    this.legions.stage({
      blueAnchor: this.ourFortPos,
      blueYaw: this.frontYaw,
      blueColorHex: KINGDOMS.valerion.colorHex,
      blueTroops: this.realm.ourTotalTroops(),
      redAnchor: this.enemyCampPos,
      redYaw: this.enemyYaw,
      redColorHex: fort.crisis === 'zombie' ? 0x16a34a : KINGDOMS[this.enemyKingdomId].colorHex,
      redTroops: fort.garrison,
      heightAt: earthTerrainHeightAt,
      show: !peace,
    });

    // Sync living 3D trade caravans & naval warships around the fort
    const wagons = 1 + this.realm.work.businesses.caravanHouse + (fort.town.market > 0 ? 1 : 0);
    const ships = this.realm.fleet.galleys + this.realm.fleet.frigates + this.realm.fleet.carracks;
    this.worldLife.sync(this.ourFortPos.x, this.ourFortPos.z, wagons, ships, earthTerrainHeightAt);

    // Park our Royal Fast Horse Wagon near the gate & populate biome-authentic forest + wildlife!
    this.wagon.mounted = false;
    const wagonSpot = this.ourFortPos.clone().addScaledVector(this.frontDir, gateClear + 4).addScaledVector(this.frontRight, 6.5);
    this.wagon.spawnNear(wagonSpot.x, wagonSpot.z, this.frontYaw, earthTerrainHeightAt);
    this.biomeForest.populate(fort.kingdom, this.ourFortPos.x, this.ourFortPos.z, this.ourFortPos, this.enemyCampPos, earthTerrainHeightAt);
    this.wildlife.populateAround(this.ourFortPos.x, this.ourFortPos.z, earthTerrainHeightAt);

    this.warPhase = peace ? 'peace' : 'muster';
    this.armyOrder = 'hold';
    this.militia = 4;
    this.frontlineAlertShown = false;

    const ekd = KINGDOMS[this.enemyKingdomId];
    this.showBanner(
      fort.crisis === 'zombie'
        ? `ZOMBIE OUTBREAK AT ${fort.name}`
        : isRaid
          ? fortIsAllied
            ? `VILLAGE RAID ON ${fort.name}!`
            : `RAIDING ${fort.name}'S VILLAGE!`
          : `${this.ourFortLabel} (${formatTroops(this.realm.ourTotalTroops())}) VS ${this.enemyFortLabel} (${formatTroops(fort.garrison)})`,
      fort.crisis === 'zombie'
        ? 'PURGE THE UNDEAD HORDE · SAVE THE PROVINCE'
        : isRaid
          ? fortIsAllied
            ? 'STOP RAIDERS FROM BURNING & LOOTING YOUR VILLAGE PLOTS!'
            : 'BURN & PILLAGE VILLAGE PLOTS (J) · RETREAT (L) WITH THE LOOT OR CRUSH THEM'
          : 'CHOOSE YOUR GROUND AND FORMATION · THEN SOUND THE HORN (ENTER)',
      fort.crisis === 'zombie' ? '#22c55e' : isRaid ? '#f97316' : ekd.color,
    );
    this.persist();
    this.pushHud(true);
  }

  private stagePeace(fort: KingdomFort) {
    this.stageFortBattle(fort, undefined, true);
    this.showBanner(fort.name, 'THE REALM IS AT PEACE · K KINGDOM · M WAR MAP', KINGDOMS.valerion.color);
    this.pushHud(true);
  }

  // ---- The standing army

  private rosterTypes(): UnitType[] {
    const out = [...this.reserve];
    for (const s of this.enlisted) if (!s.dead) out.push(s.type);
    for (const t of this.trainees) if (!t.s.dead) out.push(t.unit);
    return out;
  }

  private collectRoster(): UnitType[] {
    const out = this.rosterTypes();
    this.reserve = [];
    this.enlisted.clear();
    this.trainees.length = 0;
    return out;
  }

  private persist() {
    this.saveT = 0;
    if (this.status !== 'playing') return;
    const here = this.forts.find((f) => f.id === this.fort.id);
    const fortId = this.spectator
      ? this.spectator.returnFortId
      : here && isOurs(here) ? here.id : this.homeFort()?.id ?? '';
    const army = this.spectator ? this.spectator.savedRoster : this.rosterTypes();
    this.realm.save({ army, veterancy: this.veterancy, kills: this.kills, fortId });
  }

  /** The castle we hold that is closest to where we are fighting. */
  private homeFort(): KingdomFort | null {
    const l = this.fort;
    let best: KingdomFort | null = null;
    let bestD = Infinity;
    for (const f of this.realm.owned()) {
      const o = this.earth.layouts.find((e) => e.id === f.id)!;
      const d = Math.hypot(o.x - l.x, o.z - l.z);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  private deployArmy(roster: UnitType[]) {
    const limit = { ranged: 10, mounted: 6, siege: 2, foot: MAX_FIELD_ARMY };
    let n = 0;
    for (const unit of roster) {
      const spec = UNIT_SPECS[unit];
      const kind = spec.siege ? 'siege' : spec.mount ? 'mounted' : isRangedUnit(unit) ? 'ranged' : 'foot';
      if (n >= MAX_FIELD_ARMY || limit[kind] <= 0) { this.reserve.push(unit); continue; }
      limit[kind]--;
      n++;
      const s = this.spawnSoldier('blue', unit, this.ourFortPos.x, this.ourFortPos.z, this.frontYaw);
      this.enlisted.add(s);
    }
    this.formUp(true);
  }

  private commandable(s: Soldier): boolean {
    return s.team === 'blue' && s !== this.player && !s.dead && !s.isSovereignKing && !s.isRoyalGuard && !s.sentry
      && !this.trainees.some((t) => t.s === s);
  }

  private inGroup(s: Soldier): boolean {
    switch (this.group) {
      case 'infantry': return !s.spec.mount && !s.spec.siege && !isRangedUnit(s.type);
      case 'archers': return !s.spec.mount && !s.spec.siege && isRangedUnit(s.type);
      case 'cavalry': return !!s.spec.mount;
      default: return true;
    }
  }

  private formationSpec() {
    return FORMATIONS.find((f) => f.id === this.formation)!;
  }

  /** Formation changes how hard ranks hit and how well they cover each other. */
  private applyStance() {
    const spec = this.formationSpec();
    for (const s of this.soldiers) {
      if (!this.commandable(s)) continue;
      const loose = this.formation === 'wall' && this.armyOrder === 'charge';
      s.resist = loose ? 1 : 1 / spec.resist;
      s.might = this.mightFor() * SOLDIER_MIGHT * (loose ? 1 : spec.might);
    }
  }

  /** Draw the army (or the selected group) up in formation at an anchor, facing `yaw`. */
  private formUp(teleport = false, anchor?: THREE.Vector3, yaw = this.frontYaw) {
    const clear = (this.fortTeam === 'blue' ? this.fort.R + 6 : 5.6) + 0.5;
    const at = anchor ?? this.ourFortPos.clone().addScaledVector(this.frontDir, clear);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const men = this.soldiers.filter((s) => this.commandable(s) && !s.routing && s !== this.ram && this.inGroup(s));
    const siege = men.filter((s) => s.spec.siege);
    const cavalry = men.filter((s) => s.spec.mount && !s.spec.siege);
    const ranged = men.filter((s) => !s.spec.mount && !s.spec.siege && isRangedUnit(s.type));
    const melee = men.filter((s) => !s.spec.mount && !s.spec.siege && !isRangedUnit(s.type));
    // Heaviest armour stands at the front.
    melee.sort((a, b) => b.spec.armor.torso - a.spec.armor.torso);
    const slots = formationSlots(this.formation, melee.length, ranged.length, cavalry.length);
    const put = (s: Soldier, f: number, r: number) => {
      const x = at.x + fx * f - fz * r;
      const z = at.z + fz * f + fx * r;
      this.marching.delete(s);
      this.post(s, x, z, yaw, this.warPhase === 'battle' ? 7 : 0);
      s.fireAtWill = this.warPhase === 'battle';
      s.haste = !teleport;
      if (teleport) {
        s.root.position.set(x, earthTerrainHeightAt(x, z), z);
        s.root.rotation.y = yaw;
      }
    };
    melee.forEach((s, i) => put(s, slots.melee[i].f, slots.melee[i].r));
    ranged.forEach((s, i) => put(s, slots.ranged[i].f, slots.ranged[i].r));
    cavalry.forEach((s, i) => put(s, slots.cavalry[i].f, slots.cavalry[i].r));
    siege.forEach((s, i) => put(s, -4, (i % 2 ? 1 : -1) * (14 + i * 2)));
    this.applyStance();
  }

  setFormation(id: FormationId) {
    this.formation = id;
    const men = this.soldiers.filter((s) => this.commandable(s) && !s.routing && s !== this.ram && this.inGroup(s));
    // In the middle of a melee only the stance changes; ranks re-form when there is room to.
    if (men.length && (this.warPhase !== 'battle' || this.armyOrder === 'hold')) {
      let anchor: THREE.Vector3 | undefined;
      if (this.warPhase === 'battle') {
        anchor = vec();
        for (const s of men) anchor.add(s.root.position);
        anchor.divideScalar(men.length);
      }
      this.formUp(false, anchor);
    } else this.applyStance();
    this.sound('horn', 0.4);
    this.pushFeed(`FORMATION: ${this.formationSpec().name.toUpperCase()}`);
    this.pushHud(true);
  }

  setGroup(group: ArmyGroup) {
    this.group = group;
    this.pushFeed(group === 'all' ? 'COMMANDING THE WHOLE ARMY' : `COMMANDING: ${group.toUpperCase()}`);
    this.pushHud(true);
  }

  /** Battle placement: the selected troops take position where we stand, facing where we look. */
  formUpHere() {
    if (!this.player) return;
    this.formUp(false, this.player.root.position.clone(), this.camYaw);
    this.armyOrder = 'hold';
    this.sound('horn', 0.5);
    this.pushFeed('FORM UP ON ME!');
    this.pushHud(true);
  }

  // ---- Retreat and defeat

  retreat() {
    if (this.warPhase === 'muster' && this.fortTeam === 'red') { this.withdraw(); return; }
    if (this.warPhase !== 'battle') { this.pushFeed('NO BATTLE TO RETREAT FROM'); return; }
    this.group = 'all';
    this.armyOrder = 'retreat';
    this.retreatT = this.fortTeam === 'red' ? 0.01 : 0;
    let i = 0;
    for (const s of this.soldiers) {
      if (!this.commandable(s) || s.spec.siege) continue;
      this.marching.delete(s);
      const row = Math.floor(i / 6);
      const lat = ((i % 6) - 2.5) * 1.9;
      const w = this.fortTeam === 'blue'
        ? toWorld(this.fort, lat, this.fort.throneZ + 5 + row * 1.7)
        : { x: this.ourFortPos.x + this.frontRight.x * lat - this.frontDir.x * (3 + row * 1.7), z: this.ourFortPos.z + this.frontRight.z * lat - this.frontDir.z * (3 + row * 1.7) };
      this.post(s, w.x, w.z, this.frontYaw, 0);
      s.fireAtWill = false;
      s.haste = true;
      s.attack = null;
      i++;
    }
    this.sound('horn', 0.9);
    this.showBanner(
      this.fortTeam === 'red' ? 'RETREAT!' : 'FALL BACK BEHIND THE WALLS!',
      this.fortTeam === 'red' ? 'REACH OUR CAMP · STRAGGLERS WILL BE LOST' : 'THE ARMY MAKES ITS STAND IN THE COURTYARD', '#fbbf24',
    );
    this.pushHud(true);
  }

  private stepRetreat(dt: number) {
    if (this.armyOrder !== 'retreat' || this.warPhase !== 'battle') return;
    if (this.fortTeam === 'blue') {
      // Once inside, the men turn and hold the yard.
      for (const s of this.soldiers) {
        if (this.commandable(s) && s.holdActive && s.defendRadius === 0 && insideCourt(this.fort, s.root.position.x, s.root.position.z)) {
          s.defendRadius = 9;
          s.fireAtWill = true;
        }
      }
      return;
    }
    this.retreatT += dt;
    const men = this.soldiers.filter((s) => this.commandable(s) && !s.spec.siege);
    const safe = men.filter((s) => s.root.position.distanceTo(this.ourFortPos) < 18).length;
    const home = this.auto || (this.player && this.player.root.position.distanceTo(this.ourFortPos) < 14);
    if (home && (this.retreatT > 16 || (this.retreatT > 3 && safe >= men.length * 0.85))) this.withdraw();
  }

  /** Break off the siege and march home with whoever got away. */
  private withdraw() {
    let lost = 0;
    if (this.warPhase === 'battle') {
      for (const s of [...this.enlisted]) {
        if (s.dead || s === this.player || s.root.position.distanceTo(this.ourFortPos) < 28) continue;
        this.enlisted.delete(s);
        lost++;
      }
    }
    const home = this.homeFort();
    if (!home) { this.fallOfTheRealm(); return; }
    this.stagePeace(home);
    this.showBanner('THE ARMY RETURNS HOME', lost ? `${lost} SOLDIERS WERE LEFT BEHIND` : 'EVERY SURVIVOR MADE IT BACK', '#fbbf24');
  }

  /** The king is dead or the army is gone. The war goes on while one castle still flies our banner. */
  private loseBattle(why: string) {
    const lostFort = this.fortTeam === 'blue' ? this.forts.find((f) => f.id === this.fort.id)! : null;
    if (lostFort) {
      lostFort.kingdom = this.enemyKingdomId;
      lostFort.captureProgress = 0;
      lostFort.garrison = 6;
      lostFort.unrest = 0.6;
    }
    // Half of those still standing find their way home.
    [...this.enlisted].filter((s) => !s.dead).forEach((s, i) => { if (i % 2) this.enlisted.delete(s); });
    const home = this.homeFort();
    if (!home) { this.fallOfTheRealm(); return; }
    this.stagePeace(home);
    this.showBanner(`DEFEAT: ${why}`, lostFort ? `${lostFort.name} IS LOST · AN HEIR RAISES THE BANNER AT ${home.name}` : `AN HEIR RAISES THE BANNER AT ${home.name}`, '#ef4444');
  }

  private fallOfTheRealm() {
    this.status = 'dead';
    Realm.clearSave();
    this.exitPointerLock();
    this.showBanner('THE REALM HAS FALLEN', 'NO CASTLE FLIES YOUR BANNER', '#ef4444');
    this.onStats(this.stats());
    this.pushHud(true);
  }

  // ---- Morale: men break when hurt, outnumbered and leaderless, and rally out of reach

  private stepMorale(dt: number) {
    this.moraleT -= dt;
    if (this.warPhase !== 'battle' || this.moraleT > 0) return;
    this.moraleT = 0.5;
    const running: Record<Team, number> = { blue: 0, red: 0 };
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      if (s.dead || s === this.player || s.sentry || s.spec.siege || s.isBeast || s.isSovereignKing || s.isRoyalGuard
        || s === this.warlord || FEARLESS.has(s.type) || s.rampaging) continue;
      const blue = s.team === 'blue';
      const base = blue ? this.ourFortPos : this.enemyCampPos;
      if (s.routing) {
        s.routT -= 0.5;
        const safe = s.root.position.distanceTo(base) < 9;
        if (safe && !blue && this.fortTeam === 'blue') {
          // Raiders who reach their camp keep running.
          this.scene.remove(s.root);
          this.soldiers.splice(i, 1);
          continue;
        }
        if (s.routT > 0 && !safe) { running[s.team]++; continue; }
        s.routing = false;
        s.shaken++;
        if (blue) this.joinArmy(s);
        else if (this.siegeStage !== 'field' && this.fortTeam === 'red') this.post(s, s.root.position.x, s.root.position.z, this.enemyYaw, 14);
        continue;
      }
      if (s.shaken >= 2) continue; // cornered men fight on
      let friends = 0;
      let foes = 0;
      for (const o of this.soldiers) {
        if (o.dead || o === s || o.root.position.distanceToSquared(s.root.position) > 81) continue;
        if (o.team === s.team) { if (!o.routing) friends++; } else foes++;
      }
      if (!foes) continue;
      const king = blue && ((this.player && this.player.root.position.distanceTo(s.root.position) < 13)
        || (this.sovereignKing && this.sovereignKing.root.position.distanceTo(s.root.position) < 13));
      const fear = (1 - s.hp / s.spec.hp) * 0.5
        + clamp((foes - friends) * 0.11, 0, 0.42)
        + Math.min(1, this.fallenCount[s.team] / this.fielded[s.team]) * 0.34
        + (!blue && this.warlordDown ? 0.28 : 0)
        + (blue && this.realm.food <= 0 ? 0.15 : 0)
        - (blue ? this.veterancy * 0.045 : 0)
        - (king ? 0.2 : 0)
        - (blue && this.formation === 'wall' ? 0.1 : 0);
      if (fear < 0.67 || Math.random() > 0.3) continue;
      this.marching.delete(s);
      s.routing = true;
      s.routT = random(5, 9);
      s.fleeTo = base.clone();
      s.holdActive = false;
      s.followLeader = null;
      s.attack = null;
      running[s.team]++;
    }
    if (this.elapsed > this.panicNewsAt && (running.red >= 4 || running.blue >= 4)) {
      this.panicNewsAt = this.elapsed + 16;
      this.pushFeed(running.red >= running.blue ? 'THEIR LINE IS BREAKING! RUN THEM DOWN!' : 'OUR LINE IS BREAKING! RALLY THE MEN!');
      this.sound('horn', 0.5);
    }
  }

  // ---- The dead and what they carried

  private stepFallen() {
    for (const s of this.soldiers) {
      if (!s.dead || this.counted.has(s)) continue;
      this.counted.add(s);
      this.fallenCount[s.team]++;
      this.enlisted.delete(s);
      this.militiaMen.delete(s);
      this.corpses.push(s);
      if (s.team === 'red') this.dropBag(s);
    }
    // The field stays littered, but only the most recent dead are kept.
    while (this.corpses.length > MAX_CORPSES) {
      const old = this.corpses.shift()!;
      if (old === this.player) continue;
      this.scene.remove(old.root);
      const i = this.soldiers.indexOf(old);
      if (i >= 0) this.soldiers.splice(i, 1);
    }
    const p = this.player?.root.position;
    if (!p) return;
    for (let i = this.bags.length - 1; i >= 0; i--) {
      const b = this.bags[i];
      b.mesh.rotation.y = this.elapsed * 1.6;
      if (Math.hypot(b.x - p.x, b.z - p.z) > 1.9) continue;
      this.realm.gold += b.gold;
      this.pushFeed(`LOOTED ${b.gold} GOLD`);
      this.sound('bladeDraw', 0.35);
      this.scene.remove(b.mesh);
      this.bags.splice(i, 1);
    }
  }

  private dropBag(s: Soldier) {
    if (this.bags.length >= 40) return;
    const chief = s === this.warlord;
    const mesh = new THREE.Group();
    const sack = new THREE.Mesh(this.bagGeo, this.bagMat);
    sack.scale.set(1, 0.85, 1);
    sack.position.y = 0.17;
    mesh.add(sack);
    for (let i = 0; i < 5; i++) {
      const coin = new THREE.Mesh(this.coinGeo, this.coinMat);
      coin.position.set(Math.sin(i * 1.3) * 0.27, 0.05 + (i % 2) * 0.03, Math.cos(i * 1.3) * 0.27);
      coin.rotation.set(i * 0.4, 0, i * 0.3);
      mesh.add(coin);
    }
    if (chief) mesh.scale.setScalar(1.8);
    const x = s.root.position.x + random(-0.5, 0.5);
    const z = s.root.position.z + random(-0.5, 0.5);
    mesh.position.set(x, this.groundHeight(x, z, s.root.position.y), z);
    this.scene.add(mesh);
    this.bags.push({ mesh, x, z, gold: Math.round((chief ? 260 : 18) + s.spec.hp * random(0.12, 0.26)) });
  }

  /** The army strips the field after a victory. */
  private plunder(): number {
    const sum = Math.round(this.bags.reduce((n, b) => n + b.gold, 0) * 0.75);
    this.clearBags();
    this.realm.gold += sum;
    return sum;
  }

  private clearBags() {
    for (const b of this.bags) this.scene.remove(b.mesh);
    this.bags.length = 0;
  }

  /** Boots carry blood out of the killing ground. */
  private stepFootprints(dt: number) {
    for (const s of this.soldiers) {
      if (s.dead || s.activeMount || s.spec.siege) continue;
      s.strideAcc += Math.hypot(s.velocity.x, s.velocity.z) * dt;
      if (s.strideAcc < 0.62) continue;
      s.strideAcc = 0;
      const p = s.root.position;
      if (this.battleBlood.wetness(p.x, p.z) > 0.55) s.bloodSteps = 11;
      else if (s.bloodSteps > 0) {
        s.bloodSteps--;
        this.battleBlood.footprint(p.x, p.z, s.root.rotation.y, s.bloodSteps % 2 ? 1 : -1, 0.15 + s.bloodSteps * 0.055);
      }
    }
  }

  // ---- Village life

  private stepTowns(dt: number) {
    const focus = this.player ? this.player.root.position : this.camera.position;
    this.townT -= dt;
    if (this.townT <= 0) {
      this.townT = 0.4;
      for (const l of this.earth.layouts) {
        const near = Math.hypot(l.x - focus.x, l.z - focus.z);
        const f = this.forts.find((e) => e.id === l.id)!;
        const cur = this.towns.get(l.id);
        if (cur && (near > 190 || !TownView.matches(cur, f))) {
          cur.dispose();
          this.towns.delete(l.id);
        }
        const curDef = this.defenses.get(l.id);
        if (curDef && (near > 190 || !FortDefenseView.matches(curDef, f))) {
          curDef.dispose();
          this.defenses.delete(l.id);
        }
        if (near < 150 && !this.towns.has(l.id)) {
          this.towns.set(l.id, new TownView(this.scene, l, f, earthTerrainHeightAt));
          break; // one per tick keeps frames smooth
        }
        if (near < 150 && !this.defenses.has(l.id)) {
          this.defenses.set(l.id, new FortDefenseView(this.scene, l, f, earthTerrainHeightAt));
          break;
        }
      }
    }
    for (const [id, v] of this.towns) {
      const f = this.forts.find((e) => e.id === id)!;
      v.update(dt, f.crop, focus.x, focus.z, f.crisis === 'drought');
    }
    // Tick active 3D fortification defenses (watchtowers, ballistas, spikes, boiling oil)!
    const activeDef = this.defenses.get(this.fort.id);
    if (activeDef && this.warPhase === 'battle') {
      const attackers = this.fortTeam === 'blue' ? this.redBuf : this.blueBuf;
      activeDef.update(
        dt,
        this.fortTeam,
        attackers,
        {
          shootProjectile: (team, kind, origin, aim, damage, penetration, splash) => {
            this.spawnDefenseProjectile(team, kind, origin, aim, damage, penetration, splash);
          },
          burnArea: (point, radius, team, dps, life) => {
            this.effects.burnZones.push({
              x: point.x,
              z: point.z,
              radius,
              life,
              maxLife: life,
              spawnTimer: 0,
              smokeTimer: 0,
              lightTimer: 0,
              team,
              dps,
            });
          },
          emitEffect: (kind, point, strength = 1) => {
            this.effects.emit(kind, point, Y, strength);
          },
          playSound: (kind, gain = 0.45) => {
            this.sound(kind, gain);
          },
        },
        true,
      );
    }
    this.stepVillagers(dt);
  }

  /** Fire a real arrow, ballista bolt, or cannonball from a built watchtower or bastion turret. */
  private spawnDefenseProjectile(
    team: Team,
    kind: Projectile,
    origin: THREE.Vector3,
    aim: THREE.Vector3,
    damage: number,
    penetration: number,
    splash?: number,
  ) {
    const spec = SHOTS[kind];
    const d = aim.clone().sub(origin);
    const dist = Math.max(1, Math.hypot(d.x, d.z));
    const speed = spec.speed * 1.15;
    const t = dist / speed;
    const gravity = spec.gravity ?? 9.81;
    const vy = (d.y + 0.5 * gravity * t * t) / Math.max(0.05, t);
    const velocity = vec((d.x / dist) * speed, vy, (d.z / dist) * speed);
    const obj = missile(this.scene, kind, team);
    obj.position.copy(origin);
    obj.lookAt(origin.clone().add(velocity));
    this.projectiles.push({
      object: obj,
      velocity,
      team,
      kind,
      damage,
      penetration,
      splash,
      age: 0,
    });
  }

  /** Station armed Village Watch militia near village plots when Militia Hall is upgraded! */
  private spawnVillageWatch(fort: KingdomFort, team: Team) {
    const count = Math.min(6, 1 + fort.town.militiaHall);
    const plots = this.fort.plots.filter((p) => fort.town[p.kind] > 0);
    if (!plots.length) return;
    const units = KINGDOM_ARMIES[fort.kingdom].line;
    for (let i = 0; i < count; i++) {
      const p = plots[i % plots.length];
      const w = toWorld(this.fort, p.x + ((i % 2) ? 2.5 : -2.5), p.z + 2.5);
      const s = this.spawnSoldier(team, units[i % units.length], w.x, w.z, this.fort.yaw);
      this.post(s, w.x, w.z, this.fort.yaw, 12);
      s.fireAtWill = true;
      if (team === 'blue' && !this.spectator) this.militiaMen.add(s);
    }
  }

  private stepVillagers(dt: number) {
    const town = this.towns.get(this.fort.id);
    const spots = this.warPhase === 'peace' && town ? town.workSpots() : [];
    if (!spots.length || this.villagersAt !== this.fort.id) this.dismissVillagers();
    this.villagersAt = this.fort.id;
    if (!spots.length) return;
    const want = Math.min(7, spots.length);
    if (this.villagers.length < want) {
      // Villagers share the soldiers' bodies and path-finding, but go about in silence.
      const quiet = Object.create(this) as WarsWorld;
      quiet.sound = () => { };
      const at = spots[this.villagers.length];
      const s = new Soldier('blue', 'farmer', quiet, at.x, at.z, random(0, 6));
      const post = vec(at.x, 0, at.z);
      s.holdActive = true;
      s.holdPost = post;
      this.villagers.push({ s, t: random(3, 9), works: at.kind !== 'market', post });
    }
    for (const v of this.villagers) {
      v.t -= dt;
      if (v.t <= 0) {
        const at = spots[Math.floor(Math.random() * spots.length)];
        v.t = random(9, 18);
        v.works = at.kind !== 'market';
        v.post.set(at.x + random(-1, 1), 0, at.z + random(-1, 1));
        v.s.holdYaw = random(0, 6);
      }
      const there = Math.hypot(v.s.root.position.x - v.post.x, v.s.root.position.z - v.post.z) < 1;
      v.s.manual = there && v.works ? 'attack' : null;
      v.s.animate(dt, true, []);
      v.s.resolve(dt, []);
    }
  }

  private dismissVillagers() {
    for (const v of this.villagers) this.scene.remove(v.s.root);
    this.villagers.length = 0;
  }

  private nearPlot(): { fort: KingdomFort; kind: ReturnType<TownView['plotAt']> } | null {
    if (!this.player) return null;
    const p = this.player.root.position;
    for (const [id, v] of this.towns) {
      const kind = v.plotAt(p.x, p.z);
      const fort = this.forts.find((f) => f.id === id)!;
      if (kind && fort.town[kind] > 0) return { fort, kind };
    }
    return null;
  }

  private promptText(): string | null {
    const at = this.nearPlot();
    if (!at?.kind) return null;
    if (!isOurs(at.fort)) return `F · PILLAGE THE ${at.kind.toUpperCase()}`;
    if (at.kind === 'farm') return at.fort.crop > 0.75 ? 'F · HARVEST RIPE CROPS' : 'F · PLANT WHEAT SEEDS';
    if (at.kind === 'pasture') return 'F · PLAY FARM FRENZY (ANIMALS & KINGDOM ECONOMY)';
    if (at.kind === 'fishery') return 'F · GO FISHING (FRESH FISH & PEARLS)';
    if (at.kind === 'mine' || at.kind === 'quarry') return 'F · MINE ORE & QUARRY STONE';
    if (at.kind === 'smelter') return 'F · SMELT ORE INTO METAL';
    if (at.kind === 'granary') return 'F · COOK ROYAL FEASTS';
    if (at.kind === 'market') return 'F · TRADE & BUSINESSES (K)';
    return null;
  }

  interact() {
    const at = this.nearPlot();
    if (!at?.kind) { this.pushFeed('NOTHING TO USE HERE'); return; }
    const { fort, kind } = at;
    const lvl = fort.town[kind!];
    if (!isOurs(fort)) {
      const gold = 85 + lvl * 55;
      const food = kind === 'farm' || kind === 'pasture' || kind === 'granary' ? 48 : 14;
      const wood = kind === 'lumber' || kind === 'cottages' ? 35 : 10;
      fort.town[kind!] = Math.max(0, fort.town[kind!] - 1);
      fort.devastation = Math.min(1, (fort.devastation ?? 0) + 0.25);
      fort.unrest = Math.min(1, fort.unrest + 0.14);
      this.realm.gold += gold;
      this.realm.food += food;
      this.realm.wood += wood;
      this.effects.emit('fire', this.player!.root.position.clone().add(vec(0, 0.7, 0)), Y, 1.8);
      this.effects.emit('smoke', this.player!.root.position.clone().add(vec(0, 1.4, 0)), Y, 1.6);
      this.sound('fireRoar', 0.55);
      this.sound('woodBreak', 0.7);
      this.pushFeed(`LOOTED ${kind!.toUpperCase()}: +${gold}g · +${food} FOOD · +${wood} WOOD!`);
      this.realm.log(`Valerion raiders looted ${kind} at ${fort.name} (+${gold}g)!`, 'raid');
      if (this.warPhase === 'peace' && Math.random() < 0.45) {
        this.stageFortBattle(fort, undefined, false, undefined, true);
        this.showBanner('THE GARRISON RIDES OUT!', 'DEFEND YOUR RAIDERS OR RETREAT WITH THE LOOT (L)', KINGDOMS[fort.kingdom].color);
      }
    } else if (kind === 'farm') {
      this.doJob(fort.crop > 0.75 ? 'harvest' : 'plant');
    } else if (kind === 'pasture') {
      if (this.onOpenFarm) {
        this.setExternalModalOpen(true);
        this.onOpenFarm();
        return;
      }
      this.doJob('animals');
    } else if (kind === 'fishery') {
      this.doJob('fish');
    } else if (kind === 'mine' || kind === 'quarry') {
      this.doJob('mine');
    } else if (kind === 'smelter') {
      this.doJob('smelt');
    } else if (kind === 'granary') {
      this.doJob('cook');
    } else if (kind === 'market') {
      this.toggleKingdom();
    }
    this.pushHud(true);
  }

  // ---- Kingdom management

  private hereFort(): KingdomFort { return this.forts.find((f) => f.id === this.fort.id)!; }

  toggleKingdom() {
    this.kingdomOpen = !this.kingdomOpen;
    this.diplomacyOpen = false;
    this.barracksOpen = false;
    this.mouseDown = false;
    if (this.kingdomOpen) this.exitPointerLock();
    this.pushHud(true);
  }

  toggleDiplomacy() {
    this.diplomacyOpen = !this.diplomacyOpen;
    this.kingdomOpen = false;
    this.barracksOpen = false;
    this.mouseDown = false;
    if (this.diplomacyOpen) this.exitPointerLock();
    this.pushHud(true);
  }

  setOnOpenFarm(cb: (() => void) | null) {
    this.onOpenFarm = cb;
  }

  setExternalModalOpen(open: boolean) {
    this.externalModalOpen = open;
    this.mouseDown = false;
    this.rightDown = false;
    if (open) {
      this.keys.clear();
      this.exitPointerLock();
    }
    this.pushHud(true);
  }

  applyFarmSync(reward: FarmSyncReward) {
    const msg = this.realm.applyFarmSync(reward);
    if (msg) this.pushFeed(msg.toUpperCase());
    this.persist();
    this.pushHud(true);
  }

  build(id: BuildingId) {
    if (this.warPhase === 'battle') { this.pushFeed('NOT DURING A BATTLE'); return; }
    const f = this.hereFort();
    if (!this.realm.build(f, id)) { this.pushFeed('NOT ENOUGH RESOURCES'); return; }
    if (id === 'walls' || id === 'watchtower' || id === 'spikes' || id === 'oil' || id === 'ballista' || id === 'militiaHall') {
      this.resetGate(this.fort);
    }
    this.townT = 0;
    this.sound('woodBreak', 0.55);
    this.pushFeed(`${BUILDINGS.find((b) => b.id === id)!.name.toUpperCase()} RAISED TO LEVEL ${f.town[id]}`);
    this.persist();
    this.pushHud(true);
  }

  repairFort() {
    const msg = this.realm.repairFort(this.hereFort());
    if (msg) {
      this.sound('woodBreak', 0.45);
      this.pushFeed(msg.toUpperCase());
      this.persist();
      this.pushHud(true);
    }
  }

  setMapSimSpeed(speed: number) {
    this.mapSimSpeed = clamp(speed, 0, 4);
    this.pushHud(true);
  }

  sparkWorldWar() {
    const b = this.realm.spawnAiWorldBattle(false);
    if (b) {
      const msg = `${KINGDOMS[b.attacker].short} ${b.kind === 'raid' ? 'RAIDS' : 'MARCHES AGAINST'} ${KINGDOMS[b.defender].short}!`;
      this.realm.log(msg, b.kind === 'raid' ? 'raid' : 'war');
      this.pushFeed(msg);
      this.sound('horn', 0.45);
      this.pushHud(true);
    }
  }

  triggerPlayerThreat(kind: WorldBattleKind = 'raid') {
    const msg = this.realm.launchAttackOnPlayer(kind);
    if (msg) {
      this.sound('horn', 0.85);
      this.showBanner(msg, 'BUILD WALLS, WATCHTOWERS & SPIKES OR MARCH TO DEFEND!', '#ef4444');
      this.pushHud(true);
    } else {
      this.pushFeed('AN ENEMY ARMY IS ALREADY MARCHING ON YOUR FORT');
    }
  }

  /** Launch a fast Chevauchée Village Raid on a reachable enemy fort to loot its farms, market & granary! */
  raidOn(fortId: string) {
    const f = this.forts.find((e) => e.id === fortId);
    if (!f || isOurs(f)) return;
    if (this.spectator) this.exitSpectator(false);
    if (!this.player) return;
    if (this.warPhase === 'battle') { this.pushFeed('RETREAT FIRST (L)'); return; }
    if (this.pendingSettle) this.settleFort(false);
    if (!this.realm.reachable().has(f.id)) { this.pushFeed('TOO FAR: TAKE A CLOSER FORT FIRST'); return; }
    this.mapOpen = false;
    this.kingdomOpen = false;
    this.sound('horn', 0.7);
    const halfCost = Math.max(1, Math.round(this.realm.marchCost(f, this.rosterTypes().length) * 0.5));
    this.realm.food = Math.max(0, this.realm.food - halfCost);
    this.realm.relations[f.kingdom].relation = Math.max(-100, this.realm.relations[f.kingdom].relation - 28);
    if (this.realm.relations[f.kingdom].stance !== 'war') this.realm.relations[f.kingdom].stance = 'hostile';
    this.stageFortBattle(f, undefined, false, undefined, true);
  }

  /**
   * True Zero-Control 3D AI-vs-AI Battle Spectator Simulator!
   * Watch any live world war unfold in full 3D with real kingdom rosters, walls, watchtowers,
   * siege rams, village raiders, and cinematic camera — with zero player control.
   */
  spectateBattle(battleId: string) {
    const battle = this.realm.worldBattles.find((b) => b.id === battleId);
    if (!battle || battle.defender === 'valerion') return;
    const fort = this.forts.find((f) => f.id === battle.targetFortId);
    if (!fort) return;

    const returnFortId = this.spectator ? this.spectator.returnFortId : (this.homeFort()?.id ?? this.fort.id);
    const savedRoster = this.spectator ? this.spectator.savedRoster : this.collectRoster();

    // Mark battle as live-spectated so background world-sim hands control to 3D engine
    for (const wb of this.realm.worldBattles) wb.spectating = false;
    battle.spectating = true;
    battle.phase = battle.kind === 'raid' ? 'looting' : 'fighting';

    this.mapOpen = false;
    this.kingdomOpen = false;
    this.diplomacyOpen = false;
    this.barracksOpen = false;
    this.tabsMode = false;
    this.tabsFreeCam = false;
    this.wagon.mounted = false;
    this.exitPointerLock();

    this.clearStageProps();
    this.clearBags();
    this.dismissVillagers();
    this.villageRaiders.clear();
    this.placementRing.visible = false;
    this.corpses.length = 0;
    this.militiaMen.clear();
    this.pendingSettle = null;
    this.retreatT = 0;
    this.hornAt = 0;
    this.auto = false;
    this.timeScale = 1;

    for (let i = this.soldiers.length - 1; i >= 0; i--) this.scene.remove(this.soldiers[i].root);
    this.soldiers.length = 0;
    this.player = null;
    this.sovereignKing = null;
    this.lockTarget = null;
    for (const p of this.projectiles) this.scene.remove(p.object);
    this.projectiles.length = 0;
    for (const b of this.bombsFlying) this.scene.remove(b.mesh);
    this.bombsFlying.length = 0;
    for (const p of this.pieces) this.scene.remove(p.object);
    this.pieces.length = 0;

    const layout = this.earth.layouts.find((l) => l.id === fort.id)!;
    this.fort = layout;
    this.resetGate(layout);
    this.fortTeam = 'blue'; // Defender holds the fort ('blue' internal team), Attacker storms it ('red')
    this.enemyKingdomId = battle.attacker;
    this.targetFortId = fort.id;
    this.raidMode = battle.kind === 'raid';

    const camp = toWorld(layout, 0, layout.fieldDist);
    const campX = clamp(camp.x, -EARTH_HALF_W + 14, EARTH_HALF_W - 14);
    const campZ = clamp(camp.z, -EARTH_HALF_D + 14, EARTH_HALF_D - 14);
    this.frontDir.set(layout.sin, 0, layout.cos);
    this.ourFortPos.set(layout.x, 0, layout.z);
    this.enemyCampPos.set(campX, 0, campZ);
    this.frontRight.set(-this.frontDir.z, 0, this.frontDir.x);
    this.frontYaw = Math.atan2(this.frontDir.x, this.frontDir.z);
    this.enemyYaw = Math.atan2(-this.frontDir.x, -this.frontDir.z);

    this.ourFortLabel = `${KINGDOMS[battle.defender].short} (${fort.name})`;
    this.enemyFortLabel = `${KINGDOMS[battle.attacker].short} HOST`;

    const atkKd = KINGDOMS[battle.attacker];
    const defKd = KINGDOMS[battle.defender];
    this.buildCampProps(this.enemyCampPos, this.enemyYaw, atkKd.colorHex, true);
    this.earth.clearBattlefieldCorridor(this.ourFortPos, this.enemyCampPos, 19);

    const mid = this.ourFortPos.clone().lerp(this.enemyCampPos, 0.5);
    this.battleBlood.reset(mid.x, mid.z);

    // Build Fort & Village immediately around this battlefield so watchtowers & walls fight live!
    this.townT = 0;
    if (!this.towns.has(layout.id)) {
      this.towns.set(layout.id, new TownView(this.scene, layout, fort, earthTerrainHeightAt));
    }
    if (!this.defenses.has(layout.id)) {
      this.defenses.set(layout.id, new FortDefenseView(this.scene, layout, fort, earthTerrainHeightAt));
    }

    // Spawn Defender Army ('blue') outside & inside their fort + Defender Warlord in courtyard
    const defArmy = KINGDOM_ARMIES[battle.defender];
    const atkArmy = KINGDOM_ARMIES[battle.attacker];
    this.spawnFormationArmy('blue', battle.defender, this.ourFortPos, this.frontDir, this.frontYaw, layout.R + 6, fort.isCapital);
    this.manWallsForKingdom('blue', battle.defender);
    if (fort.town.militiaHall > 0) this.spawnVillageWatch(fort, 'blue');

    const throneWorld = toWorld(layout, 0, layout.throneZ);
    const defLord = this.spawnSoldier('blue', defArmy.warlord, throneWorld.x, throneWorld.z, this.frontYaw);
    defLord.hp = defLord.spec.hp * 2.2;
    defLord.might = 1.1;
    this.post(defLord, throneWorld.x, throneWorld.z, this.frontYaw, 15);

    // Spawn Attacker Army ('red') across the valley + Attacker Warlord + Battering Ram (for sieges)
    this.spawnFormationArmy('red', battle.attacker, this.enemyCampPos, this.frontDir.clone().negate(), this.enemyYaw, 6, battle.attackerTroops > battle.defenderTroops * 1.15);
    const atkLordPos = this.enemyCampPos.clone().addScaledVector(this.frontDir, -3);
    const atkLord = this.spawnSoldier('red', atkArmy.warlord, atkLordPos.x, atkLordPos.z, this.enemyYaw);
    atkLord.hp = atkLord.spec.hp * 2.2;
    atkLord.might = 1.1;

    if (battle.kind === 'siege') {
      this.placeRam('red');
      if (this.ram) {
        this.ram.holdActive = false;
        this.ram.defendRadius = 0;
      }
    }

    // Release BOTH AI armies immediately so the simulated clash starts on frame 1!
    for (const s of this.soldiers) {
      if (s.sentry || s === defLord) continue;
      s.holdActive = false;
      s.defendRadius = 0;
      s.fireAtWill = true;
    }

    // Assign attacking village raiders during raids (or flank raiders in sieges)
    this.assignVillageRaiders(fort, 'red', battle.kind === 'raid' ? 5 : 2);

    // Stage GPU-instanced reserve legions in BOTH real kingdoms' true colors!
    this.legions.stage({
      blueAnchor: this.ourFortPos,
      blueYaw: this.frontYaw,
      blueColorHex: defKd.colorHex,
      blueTroops: battle.defenderTroops,
      redAnchor: this.enemyCampPos,
      redYaw: this.enemyYaw,
      redColorHex: atkKd.colorHex,
      redTroops: battle.attackerTroops,
      heightAt: earthTerrainHeightAt,
      show: true,
    });
    this.biomeForest.populate(fort.kingdom, this.ourFortPos.x, this.ourFortPos.z, this.ourFortPos, this.enemyCampPos, earthTerrainHeightAt);
    this.wildlife.populateAround(this.ourFortPos.x, this.ourFortPos.z, earthTerrainHeightAt);

    const scaleReserves = (n: number) => Math.max(6, Math.min(28, Math.round(Math.sqrt(Math.max(400, n)) * 0.2)));
    const atkRes = scaleReserves(battle.attackerTroops);
    const defRes = scaleReserves(battle.defenderTroops);

    this.spectator = {
      battleId: battle.id,
      fortId: fort.id,
      kind: battle.kind,
      attacker: battle.attacker,
      defender: battle.defender,
      attackerWarlord: atkLord,
      defenderWarlord: defLord,
      attackerReserves: atkRes,
      defenderReserves: defRes,
      attackerInitial: this.soldiers.filter((s) => s.team === 'red').length + atkRes,
      defenderInitial: this.soldiers.filter((s) => s.team === 'blue').length + defRes,
      lootStolen: battle.lootStolen,
      cameraMode: 'director',
      directorAngle: this.frontYaw + 0.85,
      finished: false,
      winnerName: null,
      winnerColor: null,
      events: [`${atkKd.name} ${battle.kind === 'raid' ? 'raids' : 'besieges'} ${fort.name} (${defKd.name})!`],
      spawnCd: 4,
      returnFortId,
      savedRoster,
    };

    // Position spectator camera overlooking the valley clash!
    this.freeCamPos.set(mid.x + Math.sin(this.frontYaw + 0.9) * 32, layout.y + 18, mid.z + Math.cos(this.frontYaw + 0.9) * 32);
    this.targetYaw = Math.atan2(mid.x - this.freeCamPos.x, mid.z - this.freeCamPos.z);
    this.targetPitch = 0.42;
    this.camYaw = this.targetYaw;
    this.camPitch = this.targetPitch;
    this.camInit = false;

    this.warPhase = 'battle';
    this.battleStart = this.elapsed;
    this.sound('horn', 0.9);
    this.showBanner(
      `LIVE SIMULATOR: ${atkKd.short} VS ${defKd.short}`,
      `${battle.kind === 'raid' ? 'VILLAGE RAID' : 'FORT SIEGE'} AT ${fort.name} · NO CONTROL · SPECTATOR VIEW`,
      atkKd.color,
    );
    this.pushHud(true);
  }

  setSpectatorCamera(mode: SpectatorCamMode) {
    if (!this.spectator) return;
    this.spectator.cameraMode = mode;
    if (mode === 'free') {
      this.freeCamPos.copy(this.camera.position);
    }
    this.pushHud(true);
  }

  private pushSpectatorEvent(msg: string) {
    if (!this.spectator) return;
    this.spectator.events.unshift(msg);
    if (this.spectator.events.length > 6) this.spectator.events.length = 6;
  }

  /** Leave 3D Spectator Simulator and return cleanly to our own castle (or straight back to the World Globe). */
  exitSpectator(openMap = true) {
    const sp = this.spectator;
    if (!sp) return;
    // Release world battle back to background sim if still running
    const wb = this.realm.worldBattles.find((b) => b.id === sp.battleId);
    if (wb) wb.spectating = false;

    const home = this.forts.find((f) => f.id === sp.returnFortId && isOurs(f)) ?? this.homeFort() ?? this.forts[0];
    const saved = sp.savedRoster;
    this.spectator = null;
    this.timeScale = 1;
    this.reserve = [...saved];
    this.stagePeace(home);
    if (openMap) {
      this.mapOpen = true;
      this.exitPointerLock();
    }
    this.pushHud(true);
  }

  /** Assign several attackers to run straight into village plots to burn & loot them! */
  private assignVillageRaiders(fort: KingdomFort, raiderTeam: Team, maxRaiders: number) {
    const targets = this.fort.plots.filter((p) => fort.town[p.kind] > 0);
    if (!targets.length) return;
    const pool = this.soldiers.filter(
      (s) => s.team === raiderTeam && !s.dead && !s.sentry && !s.spec.siege && s !== this.warlord && s !== this.spectator?.attackerWarlord,
    );
    let assigned = 0;
    for (let i = pool.length - 1; i >= 0 && assigned < maxRaiders; i--) {
      const s = pool[i];
      const plot = targets[assigned % targets.length];
      const w = toWorld(this.fort, plot.x, plot.z);
      this.villageRaiders.set(s, {
        plotKind: plot.kind,
        plotPos: vec(w.x, earthTerrainHeightAt(w.x, w.z), w.z),
        lootT: 0,
        done: false,
      });
      this.post(s, w.x, w.z, Math.atan2(w.x - s.root.position.x, w.z - s.root.position.z), 4.5);
      s.haste = true;
      assigned++;
    }
  }

  /** Tick enemy (or spectator attacker) raiders looting village buildings in 3D! */
  private stepVillageRaiders(dt: number) {
    if (this.warPhase !== 'battle' || this.villageRaiders.size === 0) return;
    const fort = this.hereFort();
    const plots = this.fort.plots.filter((p) => fort.town[p.kind] > 0);
    const lootRate = 1 / Math.max(5.5, 7.5 + fort.town.militiaHall * 1.8);

    for (const [raider, task] of this.villageRaiders) {
      if (raider.dead) {
        // Slain raiders drop bonus recovered loot bags!
        if (task.lootT > 0.25 && !this.spectator) {
          this.dropBag(raider);
        }
        this.villageRaiders.delete(raider);
        continue;
      }
      const dist = Math.hypot(raider.root.position.x - task.plotPos.x, raider.root.position.z - task.plotPos.z);
      if (dist > 5.2) continue;

      // Actively looting & torching the village building!
      task.lootT += dt * lootRate;
      if (Math.random() < dt * 4.5) {
        this.effects.emit('fire', task.plotPos.clone().add(vec(random(-2, 2), 0.7, random(-2, 2))), Y, 1.3);
        this.effects.emit('smoke', task.plotPos.clone().add(vec(random(-1.5, 1.5), 1.6, random(-1.5, 1.5))), Y, 1.5);
      }

      if (task.lootT >= 1) {
        if (this.spectator) {
          const stolen = 90 + fort.town[task.plotKind] * 40;
          this.spectator.lootStolen += stolen;
          fort.devastation = Math.min(1, (fort.devastation ?? 0) + 0.22);
          this.pushSpectatorEvent(`${KINGDOMS[this.spectator.attacker].short} LOOTED ${task.plotKind.toUpperCase()} (+${stolen}g)!`);
        } else if (isOurs(fort)) {
          const res = this.realm.applyPlayerVillageLoot(fort, task.plotKind);
          this.townT = 0;
          this.sound('fireRoar', 0.65);
          this.showBanner(
            `VILLAGE LOOTED: ${task.plotKind.toUpperCase()}!`,
            `STOLEN -${res.gold}g · -${res.food} FOOD · -${res.wood} WOOD${res.damaged ? ' · BUILDING DAMAGED!' : ''}`,
            '#f97316',
          );
        }
        // Move raider to another village plot or join the main assault!
        const nextPlot = plots.find((p) => p.kind !== task.plotKind && fort.town[p.kind] > 0);
        if (nextPlot) {
          const w = toWorld(this.fort, nextPlot.x, nextPlot.z);
          task.plotKind = nextPlot.kind;
          task.plotPos.set(w.x, earthTerrainHeightAt(w.x, w.z), w.z);
          task.lootT = 0;
          this.post(raider, w.x, w.z, raider.root.rotation.y, 4.5);
        } else {
          raider.holdActive = false;
          raider.defendRadius = 0;
          this.villageRaiders.delete(raider);
        }
      }
    }
  }

  /** Step autonomous AI vs AI battle reinforcement waves, warlord tracking, and outcome resolution! */
  private stepSpectatorBattle(dt: number) {
    const sp = this.spectator;
    if (!sp || sp.finished) return;

    const blues = this.blueBuf;
    const reds = this.redBuf;

    if (sp.defenderWarlord?.dead) {
      this.pushSpectatorEvent(`${KINGDOMS[sp.defender].short} COMMANDER SLAIN!`);
      sp.defenderWarlord = null;
      sp.defenderReserves = 0;
    }
    if (sp.attackerWarlord?.dead) {
      this.pushSpectatorEvent(`${KINGDOMS[sp.attacker].short} COMMANDER SLAIN!`);
      sp.attackerWarlord = null;
      sp.attackerReserves = 0;
    }

    // Feed reinforcements for BOTH sides so the simulated battle feels epic & balanced!
    sp.spawnCd -= dt;
    if (sp.spawnCd <= 0) {
      sp.spawnCd = 4.5;
      const totalAlive = blues.length + reds.length;
      if (totalAlive < MAX_ACTIVE_SOLDIERS) {
        if (sp.defenderReserves > 0 && blues.length < 18) {
          const army = KINGDOM_ARMIES[sp.defender];
          const k = this.rosterCursor++;
          const u = k % 3 === 2 ? army.ranged[k % army.ranged.length] : army.line[k % army.line.length];
          const w = toWorld(this.fort, random(-3, 3), this.fort.inner - 5);
          const s = this.spawnSoldier('blue', u, w.x, w.z, this.frontYaw);
          s.fireAtWill = true;
          sp.defenderReserves--;
        }
        if (sp.attackerReserves > 0 && reds.length < 20) {
          const army = KINGDOM_ARMIES[sp.attacker];
          const k = this.rosterCursor++;
          const u = k % 3 === 2 ? army.ranged[k % army.ranged.length] : army.line[k % army.line.length];
          const lat = random(-5, 5);
          const s = this.spawnSoldier('red', u, this.enemyCampPos.x + this.frontRight.x * lat, this.enemyCampPos.z + this.frontRight.z * lat, this.enemyYaw);
          s.fireAtWill = true;
          sp.attackerReserves--;
        }
      }
      // If wall archers are the only defenders left, bring them down so battle resolves cleanly!
      if (blues.length > 0 && blues.every((s) => s.sentry)) {
        for (const s of blues) this.leaveWall(s);
      }
    }

    // Check Victory / Defeat of the real 3D simulated battle!
    const atkLeft = reds.length + sp.attackerReserves;
    const defLeft = blues.length + sp.defenderReserves;
    if (atkLeft === 0 || defLeft === 0 || (this.fort.gateBroken && !sp.defenderWarlord && blues.length <= 2)) {
      const attackerWon = defLeft === 0 || (this.fort.gateBroken && !sp.defenderWarlord && blues.length <= 2);
      sp.finished = true;
      const winKd = KINGDOMS[attackerWon ? sp.attacker : sp.defender];
      sp.winnerName = winKd.name;
      sp.winnerColor = winKd.color;
      const headline = this.realm.resolveSpectatedBattle(
        sp.battleId,
        attackerWon,
        atkLeft / Math.max(1, sp.attackerInitial),
        defLeft / Math.max(1, sp.defenderInitial),
        sp.lootStolen,
      );
      if (headline) this.pushSpectatorEvent(headline);
      this.sound('horn', 0.95);
      this.showBanner(
        `${winKd.short} VICTORY!`,
        headline ?? `${winKd.name} WON THE SIMULATED BATTLE · RETURN TO GLOBE (M)`,
        winKd.color,
      );
      this.persist();
      this.pushHud(true);
    }
  }

  trade(good: Good, buying: boolean) {
    if (!this.realm.trade(this.hereFort(), good, buying)) this.pushFeed('NO DEAL');
    else this.sound('bladeDraw', 0.25);
    this.pushHud(true);
  }

  reinforceGarrison() {
    if (!this.realm.reinforceGarrison(this.hereFort())) this.pushFeed('NEEDS 240 GOLD & 250 MEN');
    else {
      this.sound('horn', 0.35);
      this.pushFeed('+500 GARRISON TROOPS POSTED');
    }
    this.pushHud(true);
  }

  raiseRegiment() {
    if (!this.realm.raiseRegiment()) this.pushFeed('NEEDS 450 GOLD, 500 MEN & 25 METAL');
    else {
      this.sound('horn', 0.55);
      this.pushFeed(`+2,500 TROOPS MOBILIZED! TOTAL: ${formatTroops(this.realm.ourTotalTroops())}`);
    }
    this.pushHud(true);
  }

  pacifyFort() {
    if (!this.realm.pacifyFort(this.hereFort())) this.pushFeed('NEEDS 180 GOLD & 60 FOOD');
    else this.pushFeed('UNREST PACIFIED · REBELLION AVERTED');
    this.pushHud(true);
  }

  treatCrisis() {
    if (!this.realm.treatCrisis(this.hereFort())) this.pushFeed('NOT ENOUGH GOLD / FISH / METAL FOR RELIEF');
    else this.pushFeed('RELIEF CONVOYS DISPATCHED');
    this.pushHud(true);
  }

  diplomacyAction(kind: 'gift' | 'trade' | 'alliance' | 'vassal' | 'war' | 'aid', id: KingdomId) {
    let msg: string | null = null;
    if (kind === 'gift') msg = this.realm.sendGift(id);
    else if (kind === 'trade') msg = this.realm.signTradePact(id);
    else if (kind === 'alliance') msg = this.realm.proposeAlliance(id);
    else if (kind === 'vassal') msg = this.realm.demandVassal(id);
    else if (kind === 'war') msg = this.realm.declareWar(id);
    else if (kind === 'aid') msg = this.realm.callAllyAid(id);
    if (msg) {
      this.pushFeed(msg.toUpperCase());
      this.sound(kind === 'war' ? 'horn' : 'bladeDraw', 0.45);
    } else {
      this.pushFeed('DIPLOMATIC ACTION UNAVAILABLE');
    }
    this.persist();
    this.pushHud(true);
  }

  // ---- Hands-On Jobs, Businesses, Tech Tree, Navy, Spies & Dynasty Actions

  doJob(job: 'plant' | 'harvest' | 'animals' | 'fish' | 'mine' | 'smelt' | 'cook') {
    const msg = this.realm.doJob(job, this.hereFort());
    this.sound('bladeDraw', 0.35);
    this.pushFeed(msg.toUpperCase());
    this.pushHud(true);
  }

  sellFeasts() {
    const msg = this.realm.sellFeasts();
    if (msg) {
      this.sound('bladeDraw', 0.45);
      this.pushFeed(msg.toUpperCase());
    } else {
      this.pushFeed('COOK FEASTS FIRST BEFORE SELLING');
    }
    this.pushHud(true);
  }

  upgradeBusiness(id: BusinessId) {
    const msg = this.realm.upgradeBusiness(id);
    if (msg) {
      this.sound('woodBreak', 0.45);
      this.pushFeed(msg.toUpperCase());
    }
    const here = this.hereFort();
    const wagons = 1 + this.realm.work.businesses.caravanHouse + (here.town.market > 0 ? 1 : 0);
    const ships = this.realm.fleet.galleys + this.realm.fleet.frigates + this.realm.fleet.carracks;
    this.worldLife.sync(this.ourFortPos.x, this.ourFortPos.z, wagons, ships, earthTerrainHeightAt);
    this.persist();
    this.pushHud(true);
  }

  unlockTech(id: TechId) {
    const msg = this.realm.unlockTech(id);
    if (msg) {
      this.sound('horn', 0.6);
      this.pushFeed(msg.toUpperCase());
    }
    this.persist();
    this.pushHud(true);
  }

  buildShip(kind: 'galley' | 'frigate' | 'carrack') {
    const msg = this.realm.buildShip(kind);
    this.sound('woodBreak', 0.5);
    this.pushFeed(msg.toUpperCase());
    const here = this.hereFort();
    const wagons = 1 + this.realm.work.businesses.caravanHouse + (here.town.market > 0 ? 1 : 0);
    const ships = this.realm.fleet.galleys + this.realm.fleet.frigates + this.realm.fleet.carracks;
    this.worldLife.sync(this.ourFortPos.x, this.ourFortPos.z, wagons, ships, earthTerrainHeightAt);
    this.persist();
    this.pushHud(true);
  }

  bombardKingdom(id: KingdomId) {
    const msg = this.realm.bombardKingdom(id);
    this.sound('smash', 0.7);
    this.pushFeed(msg.toUpperCase());
    this.persist();
    this.pushHud(true);
  }

  recruitSpy() {
    const msg = this.realm.recruitSpy();
    this.sound('bladeDraw', 0.35);
    this.pushFeed(msg.toUpperCase());
    this.pushHud(true);
  }

  spyOperation(op: 'intel' | 'sabotage' | 'poison' | 'assassinate', id: KingdomId) {
    const msg = this.realm.spyOperation(op, id);
    this.sound('horn', 0.45);
    this.pushFeed(msg.toUpperCase());
    this.persist();
    this.pushHud(true);
  }

  appointGeneral() {
    const msg = this.realm.appointGeneral();
    this.sound('horn', 0.5);
    this.pushFeed(msg.toUpperCase());
    this.persist();
    this.pushHud(true);
  }

  rewardGeneral(id: string) {
    const msg = this.realm.rewardGeneral(id);
    this.sound('bladeDraw', 0.35);
    this.pushFeed(msg.toUpperCase());
    this.persist();
    this.pushHud(true);
  }

  // ---- TABS Sandbox: Click-to-Place Units, Free-Fly God Cam, Unit Possession & Slow-Mo

  toggleTabsMode() {
    this.tabsMode = !this.tabsMode;
    this.tabsFreeCam = this.tabsMode;
    if (this.tabsMode) {
      this.exitPointerLock();
      if (this.player) {
        this.freeCamPos.copy(this.player.root.position).add(vec(0, 14, -18));
        this.player.controlled = false;
      }
      this.targetPitch = 0.55;
      this.showBanner('TABS BATTLE SANDBOX', 'LEFT-CLICK GROUND TO PLACE UNITS · RIGHT-DRAG TO LOOK · CLICK UNIT TO POSSESS', '#3b82f6');
    } else {
      this.placementRing.visible = false;
      if (this.player && !this.player.dead) this.player.controlled = !this.auto;
      this.pushFeed('EXITED TABS SANDBOX');
    }
    this.pushHud(true);
  }

  setTabsUnit(u: UnitType) {
    this.tabsUnit = u;
    this.pushHud(true);
  }

  setTabsTeam(t: Team) {
    this.tabsTeam = t;
    (this.placementRing.material as THREE.MeshBasicMaterial).color.setHex(t === 'blue' ? 0x3b82f6 : 0xef4444);
    this.pushHud(true);
  }

  setTabsBrush(n: 1 | 5 | 10) {
    this.tabsBrush = n;
    this.pushHud(true);
  }

  setTimeScale(scale: number) {
    this.timeScale = clamp(scale, 0, 3);
    this.pushFeed(this.timeScale === 0 ? 'TIME PAUSED (0×)' : `TIME SCALE: ${this.timeScale}×`);
    this.pushHud(true);
  }

  toggleFreeCam() {
    this.tabsFreeCam = !this.tabsFreeCam;
    if (this.tabsFreeCam) {
      this.exitPointerLock();
      if (this.player) {
        this.freeCamPos.copy(this.camera.position);
        this.player.controlled = false;
      }
      this.pushFeed('TABS FREE-FLY GOD CAMERA (WASD FLY · CLICK SOLDIER TO POSSESS)');
    } else if (this.player && !this.player.dead) {
      this.player.controlled = !this.auto;
      this.pushFeed(`POSSESSING ${this.player.name.toUpperCase()}`);
    }
    this.pushHud(true);
  }

  /** Clear non-essential units in TABS Sandbox so player can set up fresh custom battles! */
  clearSandboxField() {
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      if (s === this.player || s === this.sovereignKing) continue;
      this.scene.remove(s.root);
      this.soldiers.splice(i, 1);
    }
    this.corpses.length = 0;
    this.warPhase = 'muster';
    this.pushFeed('SANDBOX FIELD CLEARED · PLACE ARMIES & PRESS FIGHT!');
    this.pushHud(true);
  }

  /** Start a TABS sandbox clash immediately between all placed Blue & Red units! */
  startTabsFight() {
    this.warPhase = 'battle';
    this.placementRing.visible = false;
    for (const s of this.soldiers) {
      if (s.dead) continue;
      s.holdActive = false;
      s.followLeader = null;
      s.fireAtWill = true;
    }
    this.sound('horn', 0.9);
    this.showBanner('TABS BATTLE BEGIN!', 'CLICK ANY WARRIOR TO POSSESS · USE SLOW-MO CONTROLS', '#facc15');
    this.pushHud(true);
  }

  /** True TABS Unit Possession: jump directly into any living soldier on the battlefield! */
  possessSoldier(target: Soldier) {
    if (target.dead) return;
    if (this.player && this.player !== target) this.player.controlled = false;
    this.player = target;
    this.heroUnit = target.type;
    this.playerMaxHp = Math.max(target.spec.hp, target.hp);
    this.weapon = 0;
    target.controlled = true;
    target.holdActive = false;
    target.followLeader = null;
    this.tabsFreeCam = false;
    this.placementRing.visible = false;
    this.camYaw = target.root.rotation.y;
    this.targetYaw = target.root.rotation.y;
    this.camPitch = 0.18;
    this.targetPitch = 0.18;
    this.camDist = target.spec.mount === 'dragon' ? 12 : target.spec.mount === 'elephant' ? 9.5 : 6.0;
    this.sound('horn', 0.45);
    this.showBanner(`POSSESSING ${target.name.toUpperCase()}`, 'WASD MOVE · LMB ATTACK · SHIFT/RMB DODGE · E SKILL · R BURST · C FREE-CAM', target.team === 'blue' ? '#3b82f6' : '#ef4444');
    this.pushHud(true);
  }

  private screenRayToGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const origin = this.raycaster.ray.origin;
    const dir = this.raycaster.ray.direction;
    // Raymarch against terrain heightfield for exact 3D placement!
    for (let dist = 2; dist <= 160; dist += 1.2) {
      const px = origin.x + dir.x * dist;
      const py = origin.y + dir.y * dist;
      const pz = origin.z + dir.z * dist;
      const gy = earthTerrainHeightAt(px, pz);
      if (py <= gy + 0.15) return vec(px, gy, pz);
    }
    return null;
  }

  private pickSoldierAtScreen(clientX: number, clientY: number): Soldier | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    let best: Soldier | null = null;
    let bestDist = 0.085;
    const proj = vec();
    for (const s of this.soldiers) {
      if (s.dead) continue;
      proj.copy(s.root.position).add(vec(0, 1.1, 0)).project(this.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const d = Math.hypot(proj.x - nx, proj.y - ny);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  }

  private placeTabsUnitsAt(pt: THREE.Vector3) {
    const yaw = this.tabsTeam === 'blue' ? this.frontYaw : this.enemyYaw;
    const n = this.tabsBrush;
    const cols = n === 1 ? 1 : n === 5 ? 5 : 5;
    for (let i = 0; i < n; i++) {
      const col = (i % cols) - (cols - 1) / 2;
      const row = Math.floor(i / cols);
      const x = pt.x + col * 1.85;
      const z = pt.z + row * 1.95;
      const s = this.spawnSoldier(this.tabsTeam, this.tabsUnit, x, z, yaw);
      if (this.warPhase !== 'battle') {
        this.post(s, x, z, yaw, 0);
      }
    }
    this.sound('woodBreak', 0.35);
    this.pushFeed(`PLACED ${n}× ${UNIT_SPECS[this.tabsUnit].name.toUpperCase()} (${this.tabsTeam.toUpperCase()})`);
    this.pushHud(true);
  }

  toggleWagon() {
    if (!this.player || this.player.dead) return;
    if (this.wagon.mounted) {
      this.wagon.mounted = false;
      this.wagon.speed *= 0.2;
      const dismountX = this.wagon.root.position.x + Math.cos(this.wagon.yaw) * 2.8;
      const dismountZ = this.wagon.root.position.z - Math.sin(this.wagon.yaw) * 2.8;
      this.player.root.position.set(dismountX, earthTerrainHeightAt(dismountX, dismountZ), dismountZ);
      this.player.controlled = !this.auto;
      this.camDist = 6.2;
      this.pushFeed('DISMOUNTED ROYAL HORSE WAGON');
    } else {
      // Summon wagon right next to you if far away, then mount immediately!
      const p = this.player.root.position;
      if (p.distanceTo(this.wagon.root.position) > 16) {
        this.wagon.spawnNear(p.x, p.z, this.camYaw, earthTerrainHeightAt);
      }
      this.wagon.mounted = true;
      this.tabsFreeCam = false;
      this.camDist = 11.2;
      this.targetPitch = 0.26;
      this.sound('hoof', 0.8);
      this.showBanner('ROYAL FAST HORSE WAGON', 'W/S SPEED · A/D STEER · SHIFT GALLOP · SPACE WHIP BOOST · V DISMOUNT', '#3b82f6');
    }
    this.pushHud(true);
  }

  /** Damage forest animals with the player's current swing, once per swing (sword, kick, skill, burst). */
  private huntWithSwing() {
    const p = this.player;
    const a = p?.attack;
    if (!p || p.dead || !a || a.kind in SHOTS || a.t <= 0.34 || this.huntedSwings.has(a)) return;
    this.huntedSwings.add(a);
    const kick = a.kind === 'punch' || a.kind === 'bash';
    const damage = kick ? 35 : Math.max(55, WARS_WEAPONS[a.gear].damage) * (a.power ?? 1) * p.might;
    for (const res of this.wildlife.strike(p.root.position, [p.root.rotation.y, this.camYaw], 3.2, damage)) {
      this.huntReward(res);
    }
  }

  /** Blood, sound, and the food & gold for a hunted animal. */
  private huntReward(res: WildHuntResult) {
    this.battleBlood.spray(res.pos.clone().add(vec(0, 0.7, 0)), vec(0, 1, 0), res.killed ? 1.8 : 0.9, 'red');
    this.playHitPing(res.killed ? 'kill' : 'hit');
    if (res.killed) {
      this.realm.food += res.food;
      this.realm.gold += res.gold;
      this.kills++;
      this.pushFeed(`HUNTED ${res.name.toUpperCase()}! +${res.food} FOOD · +${res.gold} GOLD`);
      this.pushHud(true);
    } else {
      this.pushFeed(`HIT ${res.name.toUpperCase()}!`);
    }
  }

  newCampaign() {
    Realm.clearSave();
    this.status = 'paused'; // stops the farewell save on destroy
  }

  /** Move the court to a fort we hold, or lay siege to one within reach. */
  marchOn(fortId: string) {
    if (this.spectator) this.exitSpectator(false);
    const f = this.forts.find((e) => e.id === fortId);
    if (!f || !this.player) return;
    if (this.warPhase === 'battle') { this.pushFeed('RETREAT FIRST (L)'); return; }
    if (this.pendingSettle) this.settleFort(false);
    if (this.status !== 'playing') return;
    if (!isOurs(f) && !this.realm.reachable().has(f.id)) { this.pushFeed('TOO FAR: TAKE A CLOSER FORT FIRST'); return; }
    this.mapOpen = false;
    this.kingdomOpen = false;
    this.sound('horn', 0.6);
    if (isOurs(f)) { this.stagePeace(f); return; }
    this.realm.food = Math.max(0, this.realm.food - this.realm.marchCost(f, this.rosterTypes().length));
    this.stageFortBattle(f);
  }

  /** Decide the fate of a captured fort. */
  settleFort(sack: boolean) {
    const f = this.pendingSettle;
    if (!f) return;
    this.pendingSettle = null;
    const got = this.realm.settle(f, sack);
    const room = Math.max(0, this.realm.armyCap() - this.rosterTypes().length);
    const joined = got.recruits.slice(0, room);
    this.reserve.push(...joined);
    if (this.realm.owned().length === this.forts.length) {
      this.status = 'won';
      Realm.clearSave();
      this.exitPointerLock();
      this.onStats(this.stats());
      this.pushHud(true);
      return;
    }
    this.stagePeace(f);
    this.showBanner(
      sack ? `${f.name} IS SACKED` : `${f.name} SWEARS LOYALTY`,
      `+${got.gold} GOLD · +${got.food} FOOD · ${joined.length} SOLDIERS JOIN US`, sack ? '#fb923c' : '#2dd4bf',
    );
  }

  /** Economy, rival kingdoms and threats to our land. */
  private stepRealm(dt: number) {
    if (this.realm.tick(dt, this.rosterTypes().length)) {
      if (this.reserve.length) this.reserve.pop();
      else {
        const gone = [...this.enlisted].find((s) => !s.dead && s !== this.player);
        if (gone && this.warPhase !== 'battle') {
          this.enlisted.delete(gone);
          this.scene.remove(gone.root);
          this.soldiers = this.soldiers.filter((s) => s !== gone);
        }
      }
      this.pushFeed('NO FOOD: A SOLDIER DESERTS');
    }
    const news = this.realm.stepWorld(dt);
    if (news) {
      if (this.realm.invasion) { this.showBanner(news, 'STRENGTHEN THE GARRISON OR MARCH TO ITS AID', '#f87171'); this.sound('horn', 0.8); }
      else this.pushFeed(news);
    }
    const inv = this.realm.invasion;
    if (inv) {
      inv.eta -= dt;
      const f = this.forts.find((e) => e.id === inv.fortId)!;
      if (!isOurs(f)) this.realm.invasion = null;
      else if (inv.eta <= 0) {
        if (f.id === this.fort.id && this.warPhase !== 'battle' && !this.spectator) {
          this.realm.invasion = null;
          if (inv.battleId) this.realm.worldBattles = this.realm.worldBattles.filter((b) => b.id !== inv.battleId);
          this.mapOpen = false;
          this.stageFortBattle(f, inv.kingdom, false, Math.max(10, Math.round(Math.sqrt(inv.strength) * 0.25)), inv.kind === 'raid');
          this.hornAt = this.elapsed + 14;
          this.showBanner(
            inv.kind === 'raid'
              ? `${KINGDOMS[inv.kingdom].name} RAIDERS AT ${f.name}!`
              : `${KINGDOMS[inv.kingdom].name} IS AT THE GATES!`,
            inv.kind === 'raid'
              ? 'DEFEND YOUR VILLAGE PLOTS FROM LOOTERS · THEY STRIKE IN 14 SECONDS!'
              : 'FORM YOUR LINES: THEY ATTACK IN 14 SECONDS',
            KINGDOMS[inv.kingdom].color,
          );
        } else {
          const held = this.realm.resolveInvasion();
          this.showBanner(
            held ? `${f.name} HELD!` : inv.kind === 'raid' ? `${f.name} WAS LOOTED!` : `${f.name} HAS FALLEN`,
            held ? 'YOUR WALLS & GARRISON DROVE THEM OFF' : inv.kind === 'raid' ? 'BUILD WALLS, WATCHTOWERS & SPIKES TO STOP RAIDERS' : `TAKEN BY ${KINGDOMS[inv.kingdom].name}`,
            held ? '#2dd4bf' : '#ef4444',
          );
        }
        this.persist();
      }
    }
    if (this.hornAt && this.elapsed > this.hornAt) {
      this.hornAt = 0;
      if (this.warPhase === 'muster') this.startBattle();
    }
    this.saveT += dt;
    if (this.saveT > 15) this.persist();
  }

  // ---- Auto command: a general who runs the whole campaign

  toggleAuto() {
    this.auto = !this.auto;
    this.autoT = 0;
    if (!this.auto) this.speed = 1;
    const p = this.player;
    if (p) {
      p.controlled = !this.auto;
      p.resist = this.auto ? 1.6 : 1;
      p.setPlayerInput(null);
      p.holdActive = false;
      p.attack = null;
    }
    this.pushFeed(this.auto ? 'AUTO COMMAND: YOUR GENERAL TAKES OVER' : 'YOU ARE IN COMMAND');
    this.pushHud(true);
  }

  setSpeed(n: number) { this.speed = clamp(Math.round(n), 1, 3); this.pushHud(true); }

  private stepAuto(dt: number) {
    if (!this.auto || !this.player) return;
    const p = this.player;
    // Outside battle the king waits at his post instead of charging alone.
    // In battle he advances with his ranks and joins the fight when the lines meet.
    if (this.warPhase === 'battle') {
      const engaged = this.armyOrder !== 'advance' || this.redBuf.some((f) => f.root.position.distanceToSquared(p.root.position) < 100);
      if (this.armyOrder === 'retreat') {
        const w = this.fortTeam === 'blue' ? toWorld(this.fort, 0, this.fort.throneZ + 4) : this.ourFortPos;
        this.post(p, w.x, w.z, this.frontYaw, this.fortTeam === 'blue' ? 8 : 0);
        p.haste = true;
      } else if (engaged) p.holdActive = false;
      else if (p.holdPost) p.holdPost.addScaledVector(this.frontDir, MARCH_SPEED * 0.75 * dt);
    }
    else if (!p.holdActive) this.post(p, p.root.position.x, p.root.position.z, this.frontYaw);
    this.autoT += dt;
    const size = this.rosterTypes().length;
    if (this.warPhase === 'peace') {
      if (this.autoT % 1.2 < dt) this.autoManage(size);
      if (this.realm.invasion?.fortId === this.fort.id) return;
      const ready = size >= Math.min(this.realm.armyCap(), 15 + this.realm.owned().length * 2);
      if (this.autoT < 6 || this.trainees.length || (!ready && this.autoT < 60)) return;
      const goals = [...this.realm.reachable()].map((id) => this.forts.find((f) => f.id === id)!);
      goals.sort((a, b) => this.realm.reserves(a) - this.realm.reserves(b));
      if (goals[0]) this.marchOn(goals[0].id);
    } else if (this.warPhase === 'muster') {
      if (this.autoT > 4 && !this.hornAt) {
        if (this.formation === 'line' && size > 16) this.setFormation('crescent');
        this.startBattle();
      }
    } else if (this.warPhase === 'victory') {
      if (this.autoT > 5) this.nextWave();
    } else if (this.fortTeam === 'red' && this.armyOrder !== 'retreat' && this.elapsed > this.battleStart + 12) {
      const foes = this.redBuf.length + this.enemyReinforcementsLeft;
      if (this.fieldArmy() + this.reserve.length + this.militia < Math.min(5, foes * 0.25)) this.retreat();
    }
  }

  private autoManage(size: number) {
    const f = this.hereFort();
    if (!isOurs(f)) return;
    if (this.realm.food < 60 && this.realm.canBuild(f, 'farm')) { this.build('farm'); return; }
    if (this.realm.food < 50 && f.town.market > 0 && this.realm.gold > 150) this.realm.trade(f, 'food', true);
    if (size < this.realm.armyCap() && this.realm.men >= 1) {
      const pick = RECRUITS.filter((o) => !UNIT_SPECS[o.unit].siege && o.cost <= this.realm.gold);
      if (pick.length && this.trainees.length < TRAIN_SLOTS) { this.recruit(pick[Math.floor(Math.random() * pick.length)].unit); return; }
    }
    if (this.realm.gold > 700) {
      const b = [...BUILDINGS].sort((a, c) => f.town[a.id] - f.town[c.id]).find((o) => this.realm.canBuild(f, o.id));
      if (b) this.build(b.id);
    }
  }

  private spawnFormationArmy(
    team: Team,
    kingdomId: KingdomId,
    fortPos: THREE.Vector3,
    outDir: THREE.Vector3,
    faceYaw: number,
    gateClear: number,
    strong: boolean,
  ) {
    const right = new THREE.Vector3(-outDir.z, 0, outDir.x);
    const army = KINGDOM_ARMIES[kingdomId];
    const cursor = this.rosterCursor++;

    const place = (unit: UnitType, forwardOff: number, lateralOff: number) => {
      const px = fortPos.x + outDir.x * forwardOff + right.x * lateralOff;
      const pz = fortPos.z + outDir.z * forwardOff + right.z * lateralOff;
      const s = this.spawnSoldier(team, unit, px, pz, faceYaw);
      s.holdActive = true;
      s.holdPost = new THREE.Vector3(px, 0, pz);
      s.holdYaw = faceYaw;
    };

    // Front rank: a solid line of infantry, one troop type per half so it reads as units.
    const front = Math.min(12, 6 + Math.floor(this.realm.owned().length / 3) + (strong ? 3 : 0));
    for (let i = 0; i < front; i++) {
      const half = i < front / 2 ? 0 : 1;
      const lat = (i - (front - 1) * 0.5) * 1.9;
      place(army.line[(half + cursor) % army.line.length], gateClear + 0.5, lat);
    }
    // Second rank: archers shooting over the line.
    const bows = strong ? 5 : 3;
    for (let i = 0; i < bows; i++) {
      place(army.ranged[(i + cursor) % army.ranged.length], gateClear - 1.9, (i - (bows - 1) / 2) * 2.4);
    }
    // Elite troops guard both flanks.
    for (const side of [-1, 1]) {
      place(army.elite[(side > 0 ? 1 : 0) % army.elite.length], gateClear + 0.2, side * (front * 0.95 + 2.2));
    }
  }

  private nearestRival(fort: KingdomFort): KingdomId {
    let best: KingdomId = 'frontier';
    let bestD = Infinity;
    for (const f of this.forts) {
      if (KINGDOMS[f.kingdom].allied) continue;
      const d = Math.hypot(f.lon - fort.lon, f.lat - fort.lat);
      if (d < bestD) { bestD = d; best = f.kingdom; }
    }
    return best;
  }

  /** Their commander, with two bodyguards, before the throne or in the heart of the camp. */
  private spawnWarlord() {
    const l = this.fort;
    const army = KINGDOM_ARMIES[this.enemyKingdomId];
    const inFort = this.fortTeam === 'red';
    const at = (lat: number, fwd: number) => {
      if (inFort) return toWorld(l, lat, l.throneZ + fwd);
      return {
        x: this.enemyCampPos.x - this.frontDir.x * fwd + this.frontRight.x * lat,
        z: this.enemyCampPos.z - this.frontDir.z * fwd + this.frontRight.z * lat,
      };
    };
    [army.warlord, army.line[0], army.line[army.line.length - 1]].forEach((unit, i) => {
      const p = at(i === 0 ? 0 : i === 1 ? -2.1 : 2.1, i ? 1.4 : 0);
      const s = this.spawnSoldier('red', unit, p.x, p.z, this.enemyYaw);
      this.post(s, p.x, p.z, this.enemyYaw, 14);
      if (i === 0) {
        s.hp = s.spec.hp * 2;
        s.might = 1;
        this.warlord = s;
      }
    });
  }

  private post(s: Soldier, x: number, z: number, yaw: number, radius = 0) {
    s.holdActive = true;
    s.holdPost = vec(x, 0, z);
    s.holdYaw = yaw;
    s.defendRadius = radius;
    s.followLeader = null;
    s.followOffset = null;
  }

  /** Archers on the front rampart; Watchtower & Wall upgrades station more defenders! */
  private manWalls(team: Team) {
    const kid: KingdomId = team === 'blue' ? 'valerion' : this.enemyKingdomId;
    this.manWallsForKingdom(team, kid);
  }

  private manWallsForKingdom(team: Team, kid: KingdomId) {
    const l = this.fort;
    const fort = this.forts.find((f) => f.id === l.id);
    const ranged = kid === 'valerion' ? OUR_WALL_UNITS : KINGDOM_ARMIES[kid].ranged;
    const outer = l.gateHalf + 3.4;
    const baseSlots = [-(l.R - 3), -(outer + 1), outer + 1, l.R - 3];
    const extra = fort ? Math.min(4, Math.floor((fort.town.walls + fort.town.watchtower) / 2)) : 0;
    const extraSlots = [-(l.R - 1.5), -(outer + 3.2), outer + 3.2, l.R - 1.5].slice(0, extra);
    for (const [i, x] of [...baseSlots, ...extraSlots].entries()) {
      const w = toWorld(l, x, l.R - 0.95);
      const s = this.spawnSoldier(team, ranged[i % ranged.length], w.x, w.z, l.yaw);
      s.root.position.y = l.y + l.wallH;
      s.sentry = true;
      s.might *= 0.6;
      s.holdYaw = l.yaw;
    }
  }

  private placeRam(team: Team) {
    const [base, dir, yaw] = team === 'blue'
      ? [this.ourFortPos, 1, this.frontYaw] as const
      : [this.enemyCampPos, -1, this.enemyYaw] as const;
    const x = base.x + this.frontDir.x * dir * 9 + this.frontRight.x * 12.5;
    const z = base.z + this.frontDir.z * dir * 9 + this.frontRight.z * 12.5;
    const ram = this.spawnSoldier(team, 'batteringRam', x, z, yaw);
    this.post(ram, x, z, yaw);
    ram.hp *= 2.2;
    this.ram = ram;
  }

  // ---- Kingdom: training yard, recruits & veterancy

  private mightFor() {
    return (1 + this.veterancy * 0.08) * this.realm.steelBonus();
  }

  private campDummies() {
    return [-4.5, -1.5, 1.5, 4.5].map((x) => ({ x, z: -9.5 }));
  }

  /** Where trainee `slot` stands, and which way they face. */
  private drillPost(slot: number, ranged: boolean): { x: number; z: number; yaw: number } {
    const l = this.fort;
    if (this.fortTeam === 'blue') {
      if (ranged) {
        const butts = buttPosts(l.capital);
        const b = butts[slot % butts.length];
        return { ...toWorld(l, b.x, b.z + (l.capital ? 11 : 9)), yaw: l.yaw + Math.PI };
      }
      const pells = dummyPosts(l.capital);
      const d = pells[slot % pells.length];
      return { ...toWorld(l, d.x + 1.45 + Math.floor(slot / pells.length) * 1.8, d.z), yaw: l.yaw - Math.PI / 2 };
    }
    const d = this.campDummies()[slot % 4];
    // Camp props are yawed by frontYaw, whose local +X is -frontRight.
    return {
      x: this.ourFortPos.x - this.frontRight.x * d.x + this.frontDir.x * (d.z + 1.45),
      z: this.ourFortPos.z - this.frontRight.z * d.x + this.frontDir.z * (d.z + 1.45),
      yaw: this.frontYaw + Math.PI,
    };
  }

  private fieldArmy(): number {
    let n = 0;
    for (const s of this.soldiers) if (s.team === 'blue' && !s.dead && !s.sentry && !s.isSovereignKing && !s.isRoyalGuard) n++;
    return n;
  }

  private addTrainee(unit: UnitType, time: number): boolean {
    let slot = 0;
    while (this.trainees.some((t) => t.slot === slot)) slot++;
    if (slot >= TRAIN_SLOTS) return false;
    const siege = !!UNIT_SPECS[unit].siege;
    const p = this.drillPost(slot, isRangedUnit(unit) && !siege);
    const s = this.spawnSoldier('blue', unit, p.x, p.z, p.yaw);
    this.post(s, p.x, p.z, p.yaw);
    if (!siege) s.manual = 'attack';
    this.trainees.push({ s, unit, t: 0, time, slot });
    return true;
  }

  recruit(unit: UnitType, count = 1) {
    const opt = recruitOptionFor(unit);
    if (!opt || this.status !== 'playing') return;
    if (!isOurs(this.hereFort()) && this.warPhase !== 'muster') {
      this.pushFeed('RECRUIT AT YOUR CASTLE OR SIEGE CAMP (MUSTER)');
      return;
    }
    const want = Math.max(1, Math.min(5, Math.round(count)));
    let trained = 0;
    let enlistedDirect = 0;
    for (let i = 0; i < want; i++) {
      if (this.money < opt.cost) {
        if (i === 0) this.pushFeed(`NEEDS ${opt.cost} GOLD`);
        break;
      }
      if (this.realm.men < 1) {
        if (i === 0) this.pushFeed('NO FREE MEN: BUILD COTTAGES OR TAKE LAND');
        break;
      }
      if (this.rosterTypes().length >= this.realm.armyCap()) {
        if (i === 0) this.pushFeed('ARMY LIMIT REACHED: COTTAGES AND FORTS RAISE IT');
        break;
      }
      if (this.trainees.length < TRAIN_SLOTS && i === 0 && this.warPhase === 'peace') {
        if (!this.addTrainee(unit, opt.time)) break;
        trained++;
      } else {
        // Deploy straight into our marching battle ranks (or reserve if field is full)
        if (this.fieldArmy() < MAX_FIELD_ARMY) {
          const spawnAt = this.ourFortPos.clone().addScaledVector(this.frontDir, 6);
          const s = this.spawnSoldier('blue', unit, spawnAt.x + random(-4, 4), spawnAt.z + random(-4, 4), this.frontYaw);
          this.enlisted.add(s);
        } else {
          this.reserve.push(unit);
        }
        enlistedDirect++;
      }
      this.realm.gold -= opt.cost;
      this.realm.men -= 1;
    }
    if (enlistedDirect > 0) this.formUp(false);
    const total = trained + enlistedDirect;
    if (total > 0) {
      this.sound('bladeDraw', 0.6);
      this.pushFeed(
        enlistedDirect > 0
          ? `${total}× ${UNIT_SPECS[unit].name.toUpperCase()} JOINED YOUR RANKS!`
          : `${UNIT_SPECS[unit].name.toUpperCase()} REPORTS FOR TRAINING`,
      );
      this.persist();
      this.pushHud(true);
    }
  }

  drillCost() {
    return 200 + this.veterancy * 150;
  }

  /** The whole field army drills in unison, then gains a veterancy rank. */
  drillArmy() {
    if (this.drillT > 0 || this.status !== 'playing') return;
    if (this.veterancy >= MAX_VETERANCY) { this.pushFeed('YOUR ARMY IS ALREADY ELITE'); return; }
    if (this.warPhase === 'battle') { this.pushFeed('NO TIME TO DRILL IN BATTLE'); return; }
    if (this.money < this.drillCost()) { this.pushFeed('NOT ENOUGH GOLD'); return; }
    this.realm.gold -= this.drillCost();
    this.drillT = 5.5;
    for (const s of this.soldiers) if (this.drills(s)) s.manual = 'attack';
    this.sound('horn', 0.7);
    this.pushFeed('ARMY DRILL — STRIKE AS ONE!');
    this.pushHud(true);
  }

  private drills(s: Soldier) {
    return s.team === 'blue' && !s.dead && s !== this.player && !s.sentry && !s.isSovereignKing
      && !s.isRoyalGuard && !s.spec.siege && !isRangedUnit(s.type) && !this.trainees.some((t) => t.s === s);
  }

  private gainVeterancy() {
    if (this.veterancy >= MAX_VETERANCY) return;
    this.veterancy++;
    for (const s of this.soldiers) {
      if (s.team !== 'blue' || s.dead) continue;
      s.might = this.mightFor() * (s === this.player ? 1 : SOLDIER_MIGHT);
      s.hp *= 1.08;
      if (s === this.player) this.playerMaxHp = Math.max(this.playerMaxHp, s.hp);
    }
    this.applyStance();
    this.sound('horn', 0.8);
    this.showBanner(`ARMY VETERANCY ${this.veterancy}/${MAX_VETERANCY}`, '+8% STRENGTH AND HEALTH', '#fbbf24');
  }

  toggleBarracks() {
    this.barracksOpen = !this.barracksOpen;
    this.kingdomOpen = false;
    this.mouseDown = false;
    if (this.barracksOpen) this.exitPointerLock();
    this.pushHud(true);
  }

  /** Send a finished recruit to the next free place on the wings of the line. */
  private placeOnWing(s: Soldier, teleport = false): Soldier {
    const k = this.wingSlots++;
    const side = k % 2 ? 1 : -1;
    const lat = side * (3.2 + Math.floor((k % 8) / 2) * 2.1);
    const clear = (this.fortTeam === 'blue' ? this.fort.R + 6 : 5.6) + 2.6 + Math.floor(k / 8) * 2;
    const x = this.ourFortPos.x + this.frontDir.x * clear + this.frontRight.x * lat;
    const z = this.ourFortPos.z + this.frontDir.z * clear + this.frontRight.z * lat;
    this.post(s, x, z, this.frontYaw);
    if (teleport) s.root.position.set(x, earthTerrainHeightAt(x, z), z);
    return s;
  }

  /** Give a soldier who just became available whatever the army is currently doing. */
  private joinArmy(s: Soldier) {
    s.manual = null;
    if (this.fieldArmy() > MAX_FIELD_ARMY && this.enlisted.delete(s)) {
      this.reserve.push(s.type);
      this.scene.remove(s.root);
      this.soldiers = this.soldiers.filter((o) => o !== s);
      return;
    }
    this.applyStance();
    if (this.warPhase !== 'battle') {
      const keep = this.group;
      this.group = 'all';
      if (this.armyOrder === 'hold') this.formUp();
      else this.placeOnWing(s);
      this.group = keep;
      return;
    }
    if (this.armyOrder === 'retreat') {
      this.post(s, this.ourFortPos.x, this.ourFortPos.z, this.frontYaw);
      s.haste = true;
      return;
    }
    if (this.armyOrder === 'follow' && this.player) {
      s.holdActive = false;
      s.followLeader = this.player;
      s.followOffset = vec(random(-3, 3), 0, random(-3, 3));
    } else if (this.armyOrder === 'hold') {
      this.placeOnWing(s);
      s.fireAtWill = true;
      s.defendRadius = 7;
    } else s.holdActive = false;
  }

  private stepTraining(dt: number) {
    for (let i = this.trainees.length - 1; i >= 0; i--) {
      const tr = this.trainees[i];
      tr.t += dt;
      if (tr.s.dead) { this.trainees.splice(i, 1); continue; }
      const overrun = this.fort.gateBroken && this.fortTeam === 'blue';
      if (tr.t < tr.time && !overrun) continue;
      this.trainees.splice(i, 1);
      this.enlisted.add(tr.s);
      this.joinArmy(tr.s);
      this.pushFeed(`${UNIT_SPECS[tr.unit].name.toUpperCase()} TRAINED — JOINS THE ARMY`);
    }
    if (this.drillT > 0) {
      this.drillT -= dt;
      if (this.drillT <= 0 || this.warPhase === 'battle') {
        this.drillT = 0;
        for (const s of this.soldiers) if (this.drills(s)) s.manual = null;
        this.gainVeterancy();
      }
    }
    // The player can spar at the pells too: ten good strikes teach the whole army.
    const a = this.player?.attack;
    if (this.player && a && a !== this.lastSparAttack && a.t > 0.4 && this.veterancy < MAX_VETERANCY) {
      this.lastSparAttack = a;
      const p = this.player.root.position;
      const inYard = this.fortTeam === 'blue';
      const pells = inYard
        ? dummyPosts(this.fort.capital).map((d) => toWorld(this.fort, d.x, d.z))
        : this.campDummies().map((d) => ({
          x: this.ourFortPos.x - this.frontRight.x * d.x + this.frontDir.x * d.z,
          z: this.ourFortPos.z - this.frontRight.z * d.x + this.frontDir.z * d.z,
        }));
      const hit = pells.find((d) => Math.hypot(d.x - p.x, d.z - p.z) < 2.6);
      if (hit) {
        this.effects.emit('splinter', vec(hit.x, p.y + 1.3, hit.z), Y, 0.7);
        this.sound('arrowWood', 0.8);
        if (++this.sparHits >= SPAR_HITS_PER_RANK) {
          this.sparHits = 0;
          this.gainVeterancy();
        } else this.pushFeed(`SPARRING ${this.sparHits}/${SPAR_HITS_PER_RANK}`);
      }
    }
  }

  // ---- War flow

  /** Ranks march together, then break into a charge once the lines are close. */
  private stepMarch(dt: number) {
    if (this.marching.size === 0) return;
    for (const s of this.marching) {
      if (s.dead || s.controlled || !s.holdActive || !s.holdPost) { this.marching.delete(s); continue; }
      const dir = s.team === 'blue' ? 1 : -1;
      s.holdPost.addScaledVector(this.frontDir, dir * Math.min(MARCH_SPEED * (dir > 0 ? this.formationSpec().pace : 1), s.effectiveSpeed * 0.8) * dt);
      const ranged = isRangedUnit(s.type);
      const reach = ranged ? 18 : 10.5;
      const foes = s.team === 'blue' ? this.redBuf : this.blueBuf;
      const close = foes.some((f) => !f.dead && !(f.sentry && !ranged) && f.root.position.distanceToSquared(s.root.position) < reach * reach);
      if (close && !this.chargeAt[s.team] && !ranged) this.chargeAt[s.team] = this.elapsed + 0.35;
      const charge = this.chargeAt[s.team] > 0 && this.elapsed > this.chargeAt[s.team] + (ranged ? 1.5 : 0);
      if (charge || (close && ranged)) {
        s.holdActive = false;
        this.marching.delete(s);
      }
    }
    for (const team of ['blue', 'red'] as const) {
      if (this.chargeAt[team] > 0 && this.elapsed > this.chargeAt[team]) {
        this.chargeAt[team] = -1;
        for (const s of this.marching) if (s.team === team) { s.holdActive = false; this.marching.delete(s); }
        this.sound('horn', 0.7);
        if (team === 'blue') {
          this.armyOrder = 'charge';
          this.applyStance();
          this.pushFeed('THE LINES CLASH — CHARGE!');
        }
      }
    }
  }

  private stepGates(dt: number) {
    for (const l of this.earth.layouts) {
      if (l !== this.fort) {
        const ft = this.forts.find((f) => f.id === l.id);
        l.gateOpen = ft?.kingdom === 'valerion' ? 1 : 0;
        continue;
      }
      if (l.gateBroken) continue;
      let threat = false;
      let passing = false;
      let blocked = false;
      for (const s of this.soldiers) {
        if (s.dead || s.sentry) continue;
        const p = toLocal(l, s.root.position.x, s.root.position.z);
        if (s.team !== this.fortTeam) {
          if (p.z > 0 && Math.hypot(p.x, p.z - l.R) < 11) threat = true;
          continue;
        }
        if (Math.abs(p.x) < l.gateHalf + 1 && p.z > l.inner - 4 && p.z < l.R + 6 && s.velocity.lengthSq() > 0.05) passing = true;
        if (Math.abs(p.x) < l.gateHalf + 0.3 && Math.abs(p.z - l.gate.cz) < 1.2) blocked = true;
      }
      const peace = this.warPhase !== 'battle' && this.fortTeam === 'blue';
      const open = peace || blocked || (passing && !threat) || (this.fortTeam === 'blue' && this.warPhase === 'battle' && this.playerAtOwnGate(l) && !threat);
      l.gateOpen = clamp(l.gateOpen + (open ? dt * 1.8 : -dt * 1.4), 0, 1);
    }
  }

  private playerAtOwnGate(l: FortLayout) {
    if (!this.player) return false;
    const p = toLocal(l, this.player.root.position.x, this.player.root.position.z);
    return Math.abs(p.x) < 4 && Math.abs(p.z - l.R) < 6;
  }

  private rollRam() {
    if (!this.ram || this.ram.dead) return;
    this.ram.holdActive = false;
    this.pushFeed(this.ram.team === 'blue' ? 'OUR RAM ROLLS FORWARD — ESCORT IT!' : 'ENEMY RAM ADVANCING ON OUR GATE!');
    this.ram = null;
  }

  /** Reserves take up positions around the keep instead of trickling out. */
  private manGarrison() {
    const l = this.fort;
    const army = KINGDOM_ARMIES[this.enemyKingdomId];
    const n = Math.min(this.enemyReinforcementsLeft, 7);
    for (let i = 0; i < n; i++) {
      if (this.soldiers.filter((s) => !s.dead).length >= MAX_ACTIVE_SOLDIERS) break;
      const w = toWorld(l, (i - (n - 1) / 2) * 1.8, l.throneZ + 5.5 + (i % 2) * 1.4);
      const pool = i % 3 === 2 ? army.ranged : army.line;
      const s = this.spawnSoldier('red', pool[i % pool.length], w.x, w.z, this.enemyYaw);
      this.post(s, w.x, w.z, this.enemyYaw, 12);
      s.fireAtWill = true;
      this.enemyReinforcementsLeft--;
    }
  }

  private stepSiege(dt: number) {
    if (this.warPhase !== 'battle' || !this.player) return;
    const l = this.fort;
    const reds = this.redBuf.filter((s) => !s.dead);

    // Player strikes on the gate
    const a = this.player.attack;
    if (a && a !== this.lastGateAttack && a.t > 0.42 && !(a.kind in SHOTS)) {
      const at = this.gateBefore(this.player);
      if (at) {
        this.lastGateAttack = a;
        this.damageGate(55 * this.player.might, at);
      }
    }

    if (this.warlord?.dead && !this.warlordDown) {
      this.warlordDown = true;
      this.enemyReinforcementsLeft = 0;
      for (const s of reds) s.might *= 0.6;
      this.showBanner('ENEMY WARLORD SLAIN!', 'THEIR ARMY LOSES HEART', '#facc15');
      this.sound('horn', 1);
    }

    const field = reds.filter((s) => !s.sentry && !s.spec.siege && s !== this.warlord && s.defendRadius === 0);
    if (this.siegeStage === 'field' && field.length <= 3) {
      if (this.fortTeam === 'red' && !l.gateBroken) {
        this.siegeStage = 'breach';
        this.manGarrison();
        this.militia += 6;
        this.rollRam();
        this.fallbackUntil = this.elapsed + 12;
        field.forEach((s, i) => {
          this.marching.delete(s);
          const w = toWorld(l, (i - 1) * 2, l.inner - 5);
          this.post(s, w.x, w.z, this.enemyYaw);
        });
        this.showBanner('THE ENEMY FALLS BACK!', 'RESERVES ARRIVE · BRING UP THE RAM · BREAK THE GATE', '#facc15');
        this.sound('horn', 0.9);
      } else if (this.fortTeam === 'blue' && this.enemyReinforcementsLeft === 0 && this.warlord && !this.warlord.dead) {
        this.siegeStage = 'storm';
        for (const s of reds) { s.holdActive = false; s.defendRadius = 0; }
        this.showBanner('THE WARLORD TAKES THE FIELD!', 'FINISH THEM', '#facc15');
        this.sound('horn', 0.9);
      }
    }
    if (this.fortTeam === 'blue' && this.ram && (this.fieldArmy() < 7 || this.elapsed > this.battleStart + 30)) this.rollRam();
    // Stragglers cut off outside the walls turn and fight.
    if (this.siegeStage === 'breach' && this.elapsed > this.fallbackUntil) {
      for (const s of reds) {
        if (s.holdActive && s.defendRadius === 0) {
          if (insideCourt(l, s.root.position.x, s.root.position.z)) s.defendRadius = 14;
          else s.holdActive = false;
        }
      }
    }
    // Siege engines without a single fighter beside them are abandoned.
    if (this.enemyReinforcementsLeft === 0 && reds.length > 0 && reds.every((s) => s.spec.siege)) {
      for (const s of reds) s.die();
      this.pushFeed('THE ENEMY ABANDONS THEIR SIEGE ENGINES');
      return;
    }
    // A leaderless, broken remnant lays down its arms.
    if (this.warlordDown && this.enemyReinforcementsLeft === 0 && reds.length > 0 && reds.length <= 2) {
      this.surrenderT += dt;
      if (this.surrenderT > 6) {
        for (const s of reds) {
          this.leaveWall(s);
          s.attack = null;
          s.team = 'blue';
          if (this.rosterTypes().length < this.realm.armyCap()) this.enlisted.add(s);
          s.target = null;
          s.might = 0.1;
          this.post(s, s.root.position.x, s.root.position.z, s.root.rotation.y);
        }
        this.pushFeed('THE LAST DEFENDERS LAY DOWN THEIR ARMS');
        return;
      }
    } else this.surrenderT = 0;
    // Once only wall archers are left they come down rather than stall the battle.
    if (this.fortTeam === 'red' && reds.length > 0 && reds.every((s) => s.sentry)) for (const s of reds) this.leaveWall(s);

    const assault = this.fortTeam === 'red' && this.siegeStage !== 'field';
    if (assault && !l.gateBroken) {
      // The siege camp hammers together a new ram whenever one is lost.
      if (!this.soldiers.some((s) => s.team === 'blue' && s.type === 'batteringRam' && !s.dead)) {
        this.ramT += dt;
        if (this.ramT > 18) { this.ramT = 0; this.placeRam('blue'); this.rollRam(); }
      }
      // A garrison never sits behind its walls forever.
      this.breachT += dt;
      if (this.breachT > 90) {
        this.breachT = -Infinity;
        for (const s of reds) {
          if (s.sentry || s === this.warlord) continue;
          s.holdActive = false;
          s.defendRadius = 0;
        }
        this.showBanner('THE GARRISON SALLIES OUT!', 'MEET THEM BEFORE THE GATE', '#f87171');
        this.sound('horn', 0.9);
      }
    }

    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 5;
    const alive = this.soldiers.filter((s) => !s.dead).length;
    const pick = (team: Team): Soldier => {
      const army = KINGDOM_ARMIES[team === 'blue' ? 'valerion' : this.enemyKingdomId];
      const k = this.rosterCursor++;
      const night = this.dayHour >= 20 || this.dayHour < 5;
      const unit: UnitType = team === 'red' && night && this.enemyKingdomId === 'ashenheim'
        ? (k % 2 ? 'skeleton' : 'zombie')
        : k % 3 === 2 ? army.ranged[k % army.ranged.length] : army.line[k % army.line.length];
      const fromReserve = team === 'blue' ? this.reserve.shift() : undefined;
      if (team === 'blue' && !fromReserve) this.militia--;
      const lat = random(-3, 3);
      const base = team === 'blue' ? this.ourFortPos : this.enemyCampPos;
      const w = this.fortTeam === team ? toWorld(l, lat, l.inner - 6) : { x: base.x + this.frontRight.x * lat, z: base.z + this.frontRight.z * lat };
      const s = this.spawnSoldier(team, fromReserve ?? unit, w.x, w.z, team === 'blue' ? this.frontYaw : this.enemyYaw);
      this.fielded[team]++;
      if (team === 'blue') (fromReserve ? this.enlisted : this.militiaMen).add(s);
      return s;
    };
    if (alive < MAX_ACTIVE_SOLDIERS && this.enemyReinforcementsLeft > 0 && field.length < 16) {
      const s = pick('red');
      if (this.siegeStage !== 'field' && this.fortTeam === 'red') this.post(s, s.root.position.x, s.root.position.z, this.enemyYaw, 14);
      this.enemyReinforcementsLeft--;
    }
    if (assault && this.armyOrder !== 'retreat') {
      // Reserves storm in as whole companies; trickling in one by one would only feed the wall archers.
      this.supplyT += 5;
      if (this.supplyT < 15 || this.fieldArmy() > 10) return;
      this.supplyT = 0;
      const n = Math.min(6, MAX_ACTIVE_SOLDIERS - alive - 1, this.reserve.length + this.militia);
      if (n <= 0) return;
      for (let i = 0; i < n; i++) this.joinArmy(pick('blue'));
      this.pushFeed('A FRESH COMPANY JOINS THE ASSAULT!');
      return;
    }
    if (this.armyOrder !== 'retreat' && alive + 1 < MAX_ACTIVE_SOLDIERS && this.reserve.length + this.militia > 0 && this.fieldArmy() < 20) this.joinArmy(pick('blue'));
  }

  /** Bodies take up room: ranks hold their shape instead of merging into one pile. */
  private separate(dt: number) {
    const n = this.soldiers.length;
    const k = Math.min(1, dt * 10);
    for (let i = 0; i < n; i++) {
      const a = this.soldiers[i];
      if (a.dead) continue;
      const pa = a.root.position;
      for (let j = i + 1; j < n; j++) {
        const b = this.soldiers[j];
        if (b.dead) continue;
        const pb = b.root.position;
        const dx = pb.x - pa.x;
        const dz = pb.z - pa.z;
        const min = (a.bodyRadius + b.bodyRadius) * 0.92;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6 || Math.abs(pa.y - pb.y) > 1.4) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * k;
        const wa = a.sentry ? 0 : b.sentry ? 1 : b.effectiveMass / (a.effectiveMass + b.effectiveMass);
        const wb = b.sentry ? 0 : 1 - wa;
        pa.x -= dx * push * wa; pa.z -= dz * push * wa;
        pb.x += dx * push * wb; pb.z += dz * push * wb;
      }
    }
  }

  /**
   * Launch the real war! Both armies sound horns and march across the valley to clash.
   */
  startBattle() {
    if (this.warPhase !== 'muster') return;
    this.hornAt = 0;
    this.kingdomOpen = false;
    this.group = 'all';
    this.fallenCount = { blue: 0, red: 0 };
    this.fielded = {
      blue: Math.max(1, this.soldiers.filter((s) => s.team === 'blue' && !s.dead).length),
      red: Math.max(1, this.soldiers.filter((s) => s.team === 'red' && !s.dead).length),
    };
    this.warPhase = 'battle';
    this.armyOrder = 'advance';
    this.spawnT = 9;
    this.battleStart = this.elapsed;
    this.supplyT = 0;
    this.ramT = 0;
    this.breachT = 0;
    this.chargeAt = { blue: 0, red: 0 };
    this.marching.clear();
    if (this.barracksOpen) this.barracksOpen = false;
    if (this.drillT > 0) this.stepTraining(0);
    for (const s of this.soldiers) {
      if (s === this.player || s.dead || s.sentry || s.isSovereignKing || s.isRoyalGuard || s.defendRadius > 0) continue;
      if (this.trainees.some((t) => t.s === s) || s === this.ram) continue;
      if (s.team === 'blue' && s.followLeader) continue;
      s.fireAtWill = true;
      if (s.holdActive && s.holdPost) this.marching.add(s);
    }
    if (this.fortTeam === 'blue' && !this.spectator) {
      // When enemies attack/raid our fort, send enemy raiders to loot our unprotected village plots!
      this.assignVillageRaiders(this.hereFort(), 'red', this.raidMode ? 5 : 2);
    }
    this.sound('horn', 1.0);
    this.shake(0.35);
    this.showBanner(
      this.raidMode ? 'RAID UNDERWAY!' : 'WAR! THE ARMY ADVANCES',
      this.fortTeam === 'red'
        ? this.raidMode ? 'PILLAGE VILLAGE PLOTS (J) & CRUSH THE GARRISON' : 'WIN THE FIELD · BREAK THE GATE · TAKE THE KEEP'
        : this.raidMode ? 'STOP ENEMY RAIDERS FROM LOOTING YOUR VILLAGE!' : 'HOLD THE FIELD · PROTECT THE GATE, VILLAGE & HIGH KING',
      '#facc15',
    );
    this.pushHud(true);
  }

  setArmyOrder(order: ArmyOrder) {
    if (order === 'retreat') { this.retreat(); return; }
    if (this.warPhase === 'peace' && (order === 'charge' || order === 'advance')) { this.pushFeed('NO ENEMY HERE: PICK A TARGET ON THE MAP (M)'); return; }
    this.armyOrder = order;
    this.retreatT = 0;
    if (!this.player) return;
    let idx = 0;
    for (const s of this.soldiers) {
      if (s === this.player || s.team !== 'blue' || s.dead || s.isSovereignKing || s.isRoyalGuard || s.sentry) continue;
      if (this.trainees.some((t) => t.s === s) || s.routing || !this.inGroup(s)) continue;
      if (s === this.ram && order !== 'hold' && this.siegeStage === 'field') continue;
      this.marching.delete(s);
      s.defendRadius = 0;
      s.fireAtWill = true;
      if (order === 'hold' || order === 'advance') {
        s.holdActive = true;
        s.holdPost = s.root.position.clone().setY(0);
        s.holdYaw = this.frontYaw;
        s.followLeader = null;
        s.followOffset = null;
        if (order === 'advance') this.marching.add(s);
        else if (this.warPhase === 'battle') s.defendRadius = 7; // fight whoever reaches the line
      } else if (order === 'follow') {
        s.holdActive = false;
        s.followLeader = this.player;
        const side = idx % 2 === 0 ? -1 : 1;
        const row = Math.floor(idx / 2) + 1;
        s.followOffset = new THREE.Vector3(
          -this.frontDir.x * (2.2 * row) + this.frontRight.x * (side * 2.1),
          0,
          -this.frontDir.z * (2.2 * row) + this.frontRight.z * (side * 2.1),
        );
        idx++;
      } else {
        s.holdActive = false;
        s.followLeader = null;
        s.followOffset = null;
      }
    }
    if (this.warPhase === 'muster' && (order === 'charge' || order === 'advance')) {
      this.startBattle();
      if (order === 'charge') { this.setArmyOrder('charge'); return; }
    } else if (order === 'advance') this.chargeAt.blue = 0;
    this.applyStance();
    this.sound('horn', 0.48);
    const label: Record<ArmyOrder, string> = { hold: 'HOLD THE LINE', follow: 'FOLLOW ME', charge: 'CHARGE!', advance: 'ADVANCE IN RANKS', retreat: 'RETREAT' };
    this.pushFeed(`${this.group === 'all' ? 'ARMY' : this.group.toUpperCase()}: ${label[order]}`);
    this.pushHud(true);
  }

  /** Leave the battlefield behind: settle what we took and return to ruling. */
  nextWave() {
    if (!this.player || this.warPhase !== 'victory') return;
    if (this.pendingSettle) this.settleFort(false);
    else this.stagePeace(this.hereFort());
  }

  /** An enemy fort close enough to lay siege to on foot. */
  private siegeCandidate(): KingdomFort | null {
    if (!this.player || this.warPhase === 'battle') return null;
    const p = this.player.root.position;
    for (const l of this.earth.layouts) {
      if (l === this.fort || Math.hypot(l.x - p.x, l.z - p.z) > l.R + 34) continue;
      const f = this.forts.find((e) => e.id === l.id);
      if (f && f.kingdom !== 'valerion') return f;
    }
    return null;
  }

  toggleMap() {
    this.mapOpen = !this.mapOpen;
    if (this.mapOpen) this.exitPointerLock();
    this.pushHud(true);
  }

  toggleDayNight() {
    const h = this.dayHour;
    this.dayHour = h < 12 ? 18.2 : h < 20 ? 23.0 : 9.0;
    const lbl = this.dayHour >= 20 ? 'NIGHTFALL' : this.dayHour >= 17 ? 'DUSK' : 'DAYLIGHT';
    this.showBanner(lbl, this.dayHour >= 20 ? 'F: FLASHLIGHT · ASHENHEIM RAISES ITS DEAD' : 'CLEAR VISIBILITY', this.dayHour >= 20 ? '#84cc16' : '#fde047');
    this.pushHud(true);
  }

  stats(): Stats {
    return {
      status: this.status,
      kills: this.kills,
      time: this.playTime,
      litres: this.litres,
      dodges: this.perfect,
      perfect: this.perfect,
    };
  }

  // ---- Input Handlers
  private requestPointerLock() {
    try {
      if (typeof this.renderer.domElement.requestPointerLock === 'function') {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => { });
      }
    } catch { /* ignore */ }
  }

  private exitPointerLock() {
    try {
      if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
        document.exitPointerLock();
      }
    } catch { /* ignore */ }
  }

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onWheel = (e: WheelEvent) => {
    if (this.mapOpen || this.kingdomOpen || this.diplomacyOpen || this.externalModalOpen) return;
    this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 0.9, 3.8, 16);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.status !== 'playing' || this.mapOpen || this.barracksOpen || this.kingdomOpen || this.diplomacyOpen || this.externalModalOpen) return;
    this.audio.unlock();
    // Spectator Simulator: zero player control — drag only rotates the observer camera!
    if (this.spectator) {
      if (e.button === 0 || e.button === 2) {
        this.rightDown = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
      }
      return;
    }
    // TABS Sandbox & Free-Fly God Camera click handling:
    if (this.tabsFreeCam) {
      if (e.button === 0) {
        if (this.tabsMode && this.warPhase !== 'battle') {
          const pt = this.screenRayToGround(e.clientX, e.clientY);
          if (pt) this.placeTabsUnitsAt(pt);
        } else {
          const picked = this.pickSoldierAtScreen(e.clientX, e.clientY);
          if (picked) this.possessSoldier(picked);
        }
      } else if (e.button === 2) {
        this.rightDown = true;
        this.lastMouse = { x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (!this.pointerLocked) this.requestPointerLock();
    if (e.button === 0) {
      this.mouseDown = true;
      this.attackQ = true;
      if (this.weapon > 0) this.fireGun();
    } else if (e.button === 1) {
      e.preventDefault();
      this.toggleLockOn();
    } else if (e.button === 2) {
      this.rightDown = true;
      // Dodge on the press, not the release, so it answers instantly.
      if (!this.rangedHeld()) this.dodgeQ = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (this.spectator) {
      if (e.button === 0 || e.button === 2) this.rightDown = false;
      return;
    }
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) this.rightDown = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.status !== 'playing' || this.mapOpen || this.barracksOpen || this.kingdomOpen || this.diplomacyOpen || this.externalModalOpen) return;
    if (this.spectator) {
      if (this.rightDown && this.lastMouse) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.targetYaw -= dx * 0.004;
        this.targetPitch = clamp(this.targetPitch + dy * 0.0035, 0.05, 1.2);
        if (this.spectator.cameraMode === 'director') this.spectator.directorAngle -= dx * 0.004;
      }
      this.lastMouse = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.tabsFreeCam) {
      // Update 3D ground placement ring in TABS Sandbox mode
      if (this.tabsMode && this.warPhase !== 'battle') {
        const pt = this.screenRayToGround(e.clientX, e.clientY);
        this.placementRing.visible = !!pt;
        if (pt) {
          this.placementRing.position.set(pt.x, pt.y + 0.12, pt.z);
          this.placementRing.scale.setScalar(this.tabsBrush === 10 ? 3.2 : this.tabsBrush === 5 ? 2.1 : 1.0);
        }
      } else {
        this.placementRing.visible = false;
      }
      if (this.rightDown && this.lastMouse) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.targetYaw -= dx * 0.004;
        this.targetPitch = clamp(this.targetPitch + dy * 0.0035, -0.35, 1.15);
      }
      this.lastMouse = { x: e.clientX, y: e.clientY };
      return;
    }
    // Alt frees the cursor for the menus; the camera stays put meanwhile.
    if (this.keys.has('AltLeft')) { this.lastMouse = null; return; }
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this.lastMouse) {
      const rx = e.clientX - this.lastMouse.x;
      const ry = e.clientY - this.lastMouse.y;
      if (Math.abs(rx) < 90 && Math.abs(ry) < 90) {
        dx = rx;
        dy = ry;
      }
    }
    this.lastMouse = { x: e.clientX, y: e.clientY };
    if (dx || dy) this.lastMouseAt = performance.now();
    const ads = this.isAdsActive();
    const sensX = ads ? 0.0012 : 0.0021;
    const sensY = ads ? 0.0011 : 0.0018;
    this.targetYaw -= dx * sensX;
    this.targetPitch = clamp(this.targetPitch + dy * sensY, -0.22, 0.85);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.externalModalOpen) return;
    this.keys.add(e.code);
    if (e.repeat) return;

    // In Spectator Simulator mode: strictly observer controls only (no combat/command keys!)
    if (this.spectator) {
      if (e.code === 'KeyM') { this.exitSpectator(true); return; }
      if (e.code === 'KeyC') {
        const order: SpectatorCamMode[] = ['director', 'free', 'attacker', 'defender'];
        const next = order[(order.indexOf(this.spectator.cameraMode) + 1) % order.length];
        this.setSpectatorCamera(next);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.setTimeScale(this.timeScale === 0 ? 1 : 0);
        return;
      }
      return;
    }

    if (e.code === 'Enter') {
      e.preventDefault();
      const target = this.siegeCandidate();
      if (target) this.stageFortBattle(target);
      else if (this.warPhase === 'muster') this.startBattle();
      else if (this.warPhase === 'victory') this.nextWave();
      else if (this.warPhase === 'peace') this.toggleMap();
      return;
    }
    if (e.code === 'F1') { e.preventDefault(); this.setArmyOrder('hold'); return; }
    if (e.code === 'F2') { e.preventDefault(); this.setArmyOrder('follow'); return; }
    if (e.code === 'F3') { e.preventDefault(); this.setArmyOrder('charge'); return; }
    if (e.code === 'F4') { e.preventDefault(); this.setArmyOrder('advance'); return; }
    if (e.code === 'F5') {
      e.preventDefault();
      const all: ArmyGroup[] = ['all', 'infantry', 'archers', 'cavalry'];
      this.setGroup(all[(all.indexOf(this.group) + 1) % all.length]);
      return;
    }
    if (e.code === 'KeyI') { this.setFormation(FORMATIONS[(FORMATIONS.findIndex((f) => f.id === this.formation) + 1) % FORMATIONS.length].id); return; }
    if (e.code === 'KeyY') { this.formUpHere(); return; }
    if (e.code === 'KeyL') { this.retreat(); return; }
    if (e.code === 'KeyO') { this.toggleAuto(); return; }
    if (e.code === 'KeyK') { this.toggleKingdom(); return; }
    if (e.code === 'KeyP') { this.toggleDiplomacy(); return; }
    if (e.code === 'KeyT' && (this.tabsMode || e.shiftKey)) { this.toggleTabsMode(); return; }
    if (e.code === 'KeyC' && (this.tabsMode || this.tabsFreeCam)) { this.toggleFreeCam(); return; }
    if (e.code === 'AltLeft') { e.preventDefault(); this.mouseDown = false; this.exitPointerLock(); return; }
    if (e.code === 'KeyQ' && !this.rangedHeld()) { this.parryFreshQ = true; }
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') { this.kickQ = true; return; }
    if (e.code === 'KeyF') {
      if (this.warPhase === 'battle' || !this.nearPlot()) { this.kickQ = true; return; }
      this.interact();
      return;
    }
    if (e.code === 'KeyB') { this.toggleBarracks(); return; }
    if (e.code === 'KeyM') { this.toggleMap(); return; }
    if (e.code === 'KeyN') { this.toggleDayNight(); return; }
    if (e.code === 'KeyH') { this.rollRandomWarrior(); return; }
    if (e.code === 'Tab') { e.preventDefault(); this.toggleLockOn(); return; }
    if (e.code === 'KeyJ') {
      this.flashlight = !this.flashlight;
      this.pushFeed(this.flashlight ? 'FLASHLIGHT: ON' : 'FLASHLIGHT: OFF');
      return;
    }
    if (e.code === 'Space') {
      if (this.wagon.mounted) {
        this.wagon.whipBoost();
        this.sound('hoof', 0.9);
        this.pushFeed('WHIP BOOST! FULL GALLOP!');
        return;
      }
      this.jumpQ = true;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.dodgeQ = true; return; }
    if (e.code === 'KeyG') {
      this.camMode = (this.camMode + 1) % 4;
      this.camDist = this.camMode === 0 ? 6.2 : this.camMode === 1 ? 4.1 : this.camMode === 2 ? 10.8 : 26.0;
      if (this.camMode === 3) this.targetPitch = 0.72;
      else if (this.targetPitch > 0.55) this.targetPitch = 0.22;
      const labels = ['CAM: THIRD-PERSON', 'CAM: OVER-SHOULDER', 'CAM: TACTICAL WIDE', 'CAM: SKY-CAM COMMANDER'];
      this.pushFeed(labels[this.camMode]);
      return;
    }
    if (e.code === 'KeyE') { this.skillQ = true; return; }
    if (e.code === 'KeyR') {
      if (this.weapon > 0) this.startReload();
      else if (this.player && this.player.ultCharge < 100) this.pushFeed(`BURST CHARGING ${Math.floor(this.player.ultCharge)}%`);
      else this.ultQ = true;
      return;
    }
    if (e.code === 'KeyZ') { this.throwBomb('he'); return; }
    if (e.code === 'KeyX') { this.throwBomb('flash'); return; }
    if (e.code === 'KeyC') { this.throwBomb('smoke'); return; }
    if (e.code === 'KeyT') { this.throwBomb('molotov'); return; }
    if (e.code === 'KeyV') { this.toggleWagon(); return; }

    const digit = e.code.startsWith('Digit') ? parseInt(e.code.slice(5), 10) : -1;
    if (digit >= 0 && digit <= 9) {
      const idx = (digit === 0 ? 9 : digit - 1) as WeaponId;
      if (this.owned[idx]) {
        this.weapon = idx;
        this.pushFeed(WEAPONS[idx].name);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'AltLeft') {
      e.preventDefault();
      const menu = this.mapOpen || this.barracksOpen || this.kingdomOpen || this.diplomacyOpen || this.tabsFreeCam || this.externalModalOpen;
      if (this.status === 'playing' && !menu) this.requestPointerLock();
    }
  };

  private startReload() {
    const w = WEAPONS[this.weapon];
    if (w.melee || this.reloadT > 0 || this.mag[this.weapon] >= w.mag || this.res[this.weapon] <= 0) return;
    this.reloadT = w.reloadDur;
    this.sound('rifleReload', 0.55);
  }

  private isAdsActive(): boolean {
    if (!this.rightDown || !this.player || this.player.dead) return false;
    if (this.weapon > 0) return true;
    return 'projectile' in WARS_WEAPONS[this.player.gear];
  }

  /**
   * Valorant-style crisp Web Audio hit / headshot / kill confirm pings!
   */
  private playHitPing(kind: 'hit' | 'headshot' | 'kill') {
    if (this.settings.volume <= 0.01) return;
    try {
      if (!this.pingCtx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.pingCtx = new AC();
      }
      if (this.pingCtx.state === 'suspended') this.pingCtx.resume().catch(() => { });
      const ctx = this.pingCtx;
      const now = ctx.currentTime;
      const vol = this.settings.volume * 0.24;

      const tone = (freq: number, endFreq: number, dur: number, delay: number, type: OscillatorType, gainMul = 1) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + dur);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(vol * gainMul, now + delay + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      };

      if (kind === 'headshot') {
        tone(1480, 1340, 0.11, 0, 'triangle', 1.35);
        tone(2240, 1980, 0.09, 0.004, 'sine', 0.9);
      } else if (kind === 'kill') {
        tone(880, 820, 0.09, 0, 'triangle', 1.1);
        tone(1320, 1260, 0.16, 0.055, 'sine', 1.25);
      } else {
        tone(420, 190, 0.055, 0, 'triangle', 0.85);
      }
    } catch { /* ignore audio errors */ }
  }

  private pushHitFeedback(point: THREE.Vector3, damage: number, kind: 'hit' | 'headshot' | 'kill') {
    this.hitmarkerState = { kind, id: this.hitmarkerSeq++, until: this.elapsed + (kind === 'hit' ? 0.18 : 0.28) };
    const label = kind === 'kill' ? `KILL ${Math.round(damage)}` : kind === 'headshot' ? `${Math.round(damage)}!` : `${Math.round(damage)}`;
    this.worldPopups.push({
      id: this.popupSeq++,
      pos: point.clone().add(vec(random(-0.22, 0.22), 0.35, random(-0.22, 0.22))),
      text: label,
      kind,
      age: 0,
      duration: kind === 'hit' ? 0.55 : 0.85,
    });
    if (this.worldPopups.length > 18) this.worldPopups.shift();
    this.playHitPing(kind);
  }

  /**
   * Two-Stage TPS Aiming (Stage 1: exact screen-center camera raycast -> world target & body zone).
   * Eliminates ALL over-the-shoulder parallax error so bullets, arrows, and bolts land dead-center!
   */
  private computeCrosshairTarget() {
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.aimCenterNdc, this.camera);
    const rayOrigin = this.raycaster.ray.origin;
    const rayDir = this.raycaster.ray.direction;
    const farPoint = rayOrigin.clone().addScaledVector(rayDir, 120);

    let bestT = 120;
    // March the ray over the real terrain, then clip it against walls and buildings.
    for (let t = 2, step = 0.6; t < 120; t += step, step *= 1.03) {
      const x = rayOrigin.x + rayDir.x * t;
      const z = rayOrigin.z + rayDir.z * t;
      if (rayOrigin.y + rayDir.y * t <= earthTerrainHeightAt(x, z)) { bestT = t; break; }
    }
    const wall = segmentHitsFort(this.earth.layouts, rayOrigin, rayOrigin.clone().addScaledVector(rayDir, bestT), 0.6);
    if (wall) bestT = Math.max(1.5, wall.point.distanceTo(rayOrigin));

    let bestSoldier: Soldier | null = null;
    let bestZone: 'head' | 'body' | null = null;
    let bestPoint: THREE.Vector3 | null = null;

    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (s.team !== 'red' || s.dead) continue;
      const hit = cast(rayOrigin, farPoint, 0.14, s.boxes.entries, null, s.type);
      if (!hit) continue;
      const d = hit.point.distanceTo(rayOrigin);
      if (d < 1.2 || d >= bestT) continue;
      bestT = d;
      bestSoldier = s;
      bestPoint = hit.point.clone();
      bestZone = hit.zone === 'head' || hit.zone === 'mountHead' ? 'head' : 'body';
    }

    const preyDist = this.wildlife.rayDistance(this.raycaster.ray, bestT);
    if (preyDist !== null) {
      bestT = preyDist;
      bestSoldier = null;
    }

    if (bestSoldier && bestPoint) {
      this.aimTargetSoldier = bestSoldier;
      this.aimTargetZone = bestZone;
      this.aimTargetDist = this.player ? Math.round(bestPoint.distanceTo(this.player.root.position)) : Math.round(bestT);
      this.aimPointWorld.copy(bestPoint);
    } else {
      this.aimTargetSoldier = null;
      this.aimTargetZone = null;
      this.aimTargetDist = Math.round(bestT);
      this.aimPointWorld.copy(rayOrigin).addScaledVector(rayDir, bestT);
    }
  }

  private fireGun() {
    if (!this.player || this.player.dead || this.fireCD > 0 || this.reloadT > 0) return;
    const spec = WEAPONS[this.weapon];
    if (spec.melee) return;
    if (this.mag[this.weapon] <= 0) { this.startReload(); return; }
    if (this.warPhase === 'muster') this.startBattle();
    this.mag[this.weapon]--;
    this.fireCD = spec.fireCD;

    // Recompute exact screen-center crosshair convergence right on the shot frame!
    this.computeCrosshairTarget();

    const info = weaponIdToProjectile(this.weapon);
    const origin = this.player.root.position.clone().add(vec(0, 1.46, 0));
    const toTarget = this.aimPointWorld.clone().sub(origin);
    const baseDir = toTarget.lengthSq() > 0.01 ? toTarget.normalize() : vec(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    this.player.root.rotation.y = Math.atan2(baseDir.x, baseDir.z);
    origin.addScaledVector(baseDir, 0.72);

    this.muzzleFlash(origin, baseDir, this.weapon === 1 || this.weapon === 9 ? 'pistol' : this.weapon === 5 ? 'smg' : 'rifle');
    this.sound(info.sound, 0.78);
    this.shake(spec.shake * 0.032);

    // Valorant-style tight first-shot accuracy with dynamic bloom under movement / spraying
    const ads = this.isAdsActive();
    const moveMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const effectiveSpread = spec.pellets > 1
      ? spec.spread
      : (ads ? 0.0018 : 0.0055) + moveMag * (ads ? 0.008 : 0.018) + this.shotBloom * 0.012;
    this.shotBloom = Math.min(1.0, this.shotBloom + (spec.auto ? 0.22 : 0.34));

    const dist = Math.max(2, this.aimPointWorld.distanceTo(origin));
    for (let i = 0; i < spec.pellets; i++) {
      const targetPt = this.aimPointWorld.clone();
      if (effectiveSpread > 0.0005) {
        const off = dist * effectiveSpread;
        targetPt.x += random(-off, off);
        targetPt.y += random(-off * 0.75, off * 0.75);
        targetPt.z += random(-off, off);
      }
      this.shoot(this.player, info.shot, origin, targetPt, info.dmg, info.pen, info.splash);
    }
  }

  private throwBomb(kind: BombKind) {
    if (!this.player || this.player.dead || this.bombs[kind] <= 0) return;
    this.bombs[kind]--;
    this.selectedBomb = kind;
    if (this.warPhase === 'muster') this.startBattle();
    const col = kind === 'he' ? 0xff5a28 : kind === 'flash' ? 0xe0f6ff : kind === 'smoke' ? 0x94a3b8 : kind === 'molotov' ? 0xff9d2e : 0xff2244;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 }),
    );
    mesh.position.copy(this.player.root.position).add(vec(0, 1.5, 0));
    this.scene.add(mesh);
    const fwd = vec(Math.sin(this.camYaw), 0.48, Math.cos(this.camYaw)).normalize();
    this.bombsFlying.push({ kind, mesh, vel: fwd.multiplyScalar(14.5), fuse: kind === 'c4' ? 2.4 : 1.15 });
    this.sound('grenadeThrow', 0.65);
    this.pushFeed(`THREW ${kind.toUpperCase()}!`);
  }

  private pushFeed(msg: string) {
    this.feed = { msg, until: this.elapsed + 2.4 };
  }

  private showBanner(title: string, sub: string, col: string) {
    this.banner = { title, sub, col, until: this.elapsed + 3.0 };
  }

  // ---- Wars `World` interface wired directly to Battleworld's layered glossy liquid blood!
  sound(kind: SoundKind, gain = 1, pan = 0) {
    this.audio.play(kind, gain * this.settings.volume, pan);
  }

  effect(kind: Burst, point: THREE.Vector3, dir?: THREE.Vector3, strength = 1) {
    const isBlood = kind === 'blood' || kind === 'bloodMist' || kind === 'bloodGreen' || kind === 'bloodZombie' || kind === 'bloodDemon';
    if (isBlood) {
      const bk: BattleBloodKind =
        kind === 'bloodGreen' || kind === 'bloodZombie' ? 'green' : 'red';
      const d = dir ?? Y;
      this.battleBlood.spray(point, d, Math.max(0.5, strength * 0.9), bk);
      if (strength >= 0.65) this.battleBlood.groundSplat(point, d, Math.min(1.6, strength * 0.8), bk);
      this.litres = this.battleBlood.litres;
      return;
    }
    this.effects.emit(kind, this.aboveGround(point), dir, strength);
  }

  /** Shared soldier code places ground effects near y = 0; lift those onto the terrain. */
  private aboveGround(point: THREE.Vector3): THREE.Vector3 {
    const g = earthTerrainHeightAt(point.x, point.z);
    return point.y < g + 0.05 ? point.clone().setY(g + 0.12) : point;
  }

  muzzleFlash(origin: THREE.Vector3, dir: THREE.Vector3, caliber?: 'pistol' | 'rifle' | 'smg' | 'musket' | 'cannon') {
    this.effects.muzzleFlash(origin, dir, caliber);
  }

  explode(point: THREE.Vector3, radius: number, kind: 'fire' | 'hex' | 'plasma' | 'dragon' = 'fire', team?: Team, power = 1) {
    this.effects.explode(point, radius, kind, team);
    this.sound('explosion', 0.85 * Math.max(0.35, power));
    this.shake(0.6 * power);
    if (team === 'blue') {
      for (const res of this.wildlife.hitBlast(point, radius, 155 * power)) this.huntReward(res);
    }
    const gw = toWorld(this.fort, 0, this.fort.gate.cz);
    const gd = Math.hypot(point.x - gw.x, point.z - gw.z);
    if (gd < radius + 2.5) this.damageGate(150 * power * clamp(1 - gd / (radius + 3), 0.25, 1), vec(gw.x, this.fort.y + 1.5, gw.z));
    for (const s of this.soldiers) {
      const d = s.root.position.distanceTo(point);
      if (d > radius + 1.2 || s.dead) continue;
      if (power < 0.6 && s.team === team) continue;
      if (s === this.player && s.evade(s.team !== team)) continue;
      const falloff = clamp(1 - d / (radius + 1.2), 0.2, 1);
      const pushDir = s.root.position.clone().sub(point).setY(0.35).normalize();
      s.receive(
        { t: 0, zone: 'torso', part: 'rider', point: s.root.position.clone().add(vec(0, 1.1, 0)), normal: pushDir.clone().negate() },
        { damage: 155 * falloff * power, force: 8.8 * falloff * Math.sqrt(power), penetration: 0.9, kind: 'blunt', dir: pushDir, sever: power > 0.6 && falloff > 0.52 },
      );
      const bk = battleBloodKindForUnit(s);
      this.battleBlood.spray(s.root.position.clone().add(vec(0, 1.0, 0)), pushDir, 2.2 * falloff, bk);
      this.battleBlood.groundSplat(s.root.position, pushDir, 1.65 * falloff, bk);
      this.battleBlood.addPool(s.root.position, 1.45 * falloff, bk);
      this.litres = this.battleBlood.litres;
      if (s.dead && power > 0.6 && falloff > 0.48 && !s.missing('armR')) {
        s.sever(falloff > 0.72 ? 'head' : 'armR', pushDir, 8.2 * falloff);
      }
    }
  }

  spill(pos: THREE.Vector3, size: number, tone: BloodTone = 'red') {
    const bk = toneToBattleBlood(tone);
    this.battleBlood.addPool(pos, Math.max(0.45, size * 0.85), bk);
    this.litres = this.battleBlood.litres;
  }

  streak(pos: THREE.Vector3, dir: THREE.Vector3, size: number, tone: BloodTone = 'red') {
    const bk = toneToBattleBlood(tone);
    this.battleBlood.groundSplat(pos, dir, Math.max(0.4, size * 0.9), bk);
    this.litres = this.battleBlood.litres;
  }

  ring(point: THREE.Vector3, colorHex = 0xffffff, maxScale = 2.5, duration = 0.4) {
    this.effects.ring(this.aboveGround(point), colorHex, maxScale, duration);
  }

  slash(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0xffffff, width = 0.14) {
    this.effects.slash(from, to, colorHex, width);
  }

  event(team: Team, text: string) {
    this.pushFeed(text);
    if (team === 'blue' && /slain|killed|down|severed/i.test(text)) {
      this.litres += 0.24 * this.goreMul;
    }
  }

  impact(amount: number) {
    this.hitStop = Math.max(this.hitStop, Math.min(0.08, amount * 0.04));
    this.shake(Math.min(0.45, amount * 0.18));
  }

  drop(object: THREE.Object3D, dir: THREE.Vector3, flesh: boolean, power: number) {
    // Into world space first: the physics reads the object's own position as its place in the world.
    this.scene.attach(object);
    const piece = new Debris(object, dir, flesh, power);
    piece.ground = (x, z) => this.groundHeight(x, z, object.position.y);
    this.pieces.push(piece);
    if (flesh) {
      this.litres += 0.36 * this.goreMul;
      this.effects.spot(object.position, 1.25 * this.goreMul, true, 'red');
    }
  }

  toppleMount(object: THREE.Object3D, side: number, restY: number, duration = 0.85, slideDist = 0.28) {
    this.scene.attach(object);
    const piece = Debris.topple(object, side, restY, duration, slideDist);
    this.pieces.push(piece);
  }

  shoot(shooter: Soldier, kind: Projectile, origin: THREE.Vector3, aim: THREE.Vector3, damage: number, penetration: number, splash?: number) {
    const obj = missile(this.scene, kind, shooter.team);
    obj.position.copy(origin);

    // Bright tracer streak on bullets/balls/plasma so every shot is razor-readable!
    if (kind === 'bullet' || kind === 'ball' || kind === 'plasma') {
      const col = kind === 'plasma' ? 0x5cf2ff : shooter.team === 'blue' ? 0xffe596 : 0xff9b71;
      const tracer = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.032, kind === 'bullet' ? 1.85 : 1.05),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }),
      );
      tracer.position.set(0, 0, kind === 'bullet' ? -0.9 : -0.5);
      obj.add(tracer);
    }

    const baseSpeed = SHOTS[kind]?.speed ?? 38;
    const speed = shooter === this.player && (kind === 'bullet' || kind === 'ball' || kind === 'plasma')
      ? Math.max(baseSpeed, 115)
      : shooter === this.player && (kind === 'arrow' || kind === 'bolt')
        ? Math.max(baseSpeed, 46)
        : baseSpeed;

    // FIX CRITICAL BUG: `aim` is a 3D WORLD TARGET POINT (from Soldier.ts AND fireGun()),
    // NOT a direction vector! Subtract `origin` and add exact ballistic gravity compensation!
    const delta = aim.clone().sub(origin);
    const flatDist = Math.hypot(delta.x, delta.z);
    const flightT = flatDist / Math.max(1, speed);
    const g = kind === 'bullet' ? 0.35 : kind === 'plasma' ? 0.1 : kind === 'ball' ? 0.9 : (SHOTS[kind]?.gravity ?? 9.81);
    const dir = delta.clone();
    if (kind === 'arrow' || kind === 'bolt' || kind === 'harpoon' || kind === 'boulder' || kind === 'cannonball' || kind === 'grenade' || kind === 'fireball') {
      dir.y += 0.5 * g * flightT * flightT;
    }
    if (dir.lengthSq() < 1e-5) dir.set(0, 0, 1);
    dir.normalize();
    const vel = dir.multiplyScalar(speed);
    if (vel.lengthSq() > 0.01) obj.lookAt(origin.clone().add(vel));

    this.projectiles.push({
      object: obj,
      velocity: vel,
      team: shooter.team,
      kind,
      damage: damage * shooter.might,
      penetration,
      splash,
      fromPlayer: shooter === this.player,
      age: 0,
    });
  }

  shake(amount: number) {
    this.shakeAmt = Math.max(this.shakeAmt, amount * Math.max(0.2, this.settings.shake));
  }

  recoil(amount: number) {
    this.camPitch = clamp(this.camPitch - amount * 0.02, -0.18, 0.95);
  }

  slowMo(duration: number, scale: number) {
    this.slowMoT = Math.max(this.slowMoT, duration);
    this.slowMoScale = scale;
  }

  damagePopup(point: THREE.Vector3, text: string, kind: 'normal' | 'headshot' | 'crit' | 'block' | 'parry') {
    const mapped: 'hit' | 'headshot' | 'kill' =
      kind === 'headshot' ? 'kill' : kind === 'crit' || kind === 'parry' ? 'headshot' : 'hit';
    this.worldPopups.push({
      id: this.popupSeq++,
      pos: point.clone().add(vec(random(-0.18, 0.18), 0.25, random(-0.18, 0.18))),
      text,
      kind: mapped,
      age: 0,
      duration: mapped === 'kill' ? 1.05 : mapped === 'headshot' ? 0.85 : 0.58,
    });
    if (this.worldPopups.length > 24) this.worldPopups.shift();
  }

  onPlayerFeedback(kind: 'hit' | 'headshot' | 'parry' | 'dodge' | 'ult' | 'rampage') {
    if (this.warPhase === 'muster' && (kind === 'hit' || kind === 'headshot')) {
      this.startBattle();
    }
    if (kind === 'dodge') {
      this.perfect++;
      this.pushFeed('PERFECT DODGE! SLOW-MO');
      this.slowMo(0.6, 0.3);
    } else if (kind === 'headshot') {
      this.pushFeed('HEADSHOT!');
      this.shake(0.3);
    } else if (kind === 'parry') {
      this.pushFeed('SHIELD PARRY!');
    }
  }

  onRampage(_soldier: Soldier) { }

  allies(team: Team): Soldier[] {
    return this.soldiers.filter((s) => s.team === team && !s.dead);
  }

  // ---- Main Loop
  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    // Pause background 3D rendering & combat while Farm Frenzy 3D is open full-screen.
    if (this.externalModalOpen) return;
    // While the World War Globe is open, keep AI kings marching, fighting, and raiding LIVE!
    if (this.mapOpen) {
      if (this.status === 'playing' && this.mapSimSpeed > 0) {
        const worldDt = rawDt * this.mapSimSpeed;
        this.elapsed += worldDt;
        this.playTime += worldDt;
        this.stepRealm(worldDt);
      }
      if (now - this.lastHudPush > 150) {
        this.pushHud(true);
        this.lastHudPush = now;
      }
      return;
    }

    if (this.status === 'playing' && this.timeScale > 0) {
      if (this.hitStop > 0) this.hitStop -= rawDt;
      else {
        const autoSlow = this.slowMoT > 0 ? this.slowMoScale : 1;
        if (this.slowMoT > 0) this.slowMoT -= rawDt;
        const effectiveScale = Math.min(autoSlow, this.timeScale);
        const steps = this.timeScale > 1 ? Math.round(this.timeScale) : this.speed;
        const dt = rawDt * (this.timeScale > 1 ? 1 : effectiveScale);
        for (let i = 0; i < steps && this.status === 'playing'; i++) {
          this.elapsed += dt;
          this.playTime += dt;
          this.dayHour = (this.dayHour + dt * (24 / 420)) % 24;
          this.stepSimulation(dt);
        }
      }
    }

    this.updateCamera(rawDt);
    this.earth.syncForts(this.forts, this.elapsed);
    this.legions.update(this.elapsed, this.warPhase === 'battle');
    this.worldLife.update(rawDt, this.elapsed, earthTerrainHeightAt, this.warPhase === 'peace');

    // Update Drivable Royal Fast Horse Wagon
    const wRes = this.wagon.update(rawDt, this.keys, earthTerrainHeightAt, EARTH_HALF_W, EARTH_HALF_D);
    if (wRes.dustPos) this.effects.emit('dust', wRes.dustPos, Y, 0.9);
    if (this.wagon.mounted && this.player && !this.player.dead) {
      this.wagon.seatWorldPos(this.player.root.position);
      this.player.root.rotation.y = this.wagon.yaw;
      if (Math.abs(this.wagon.speed) > 1.5 && performance.now() - this.lastMouseAt > 1200) {
        const diff = Math.atan2(Math.sin(this.wagon.yaw - this.targetYaw), Math.cos(this.wagon.yaw - this.targetYaw));
        this.targetYaw += diff * Math.min(1, rawDt * 3.5);
      }
    }

    // Update Realistic Forest Wildlife Ecosystem & weather/lighting around player (or spectator camera!)
    const here = this.hereFort();
    const focusPos = this.player ? this.player.root.position : this.camera.position;
    if (this.player) {
      const farmPlot = this.fort.plots.find((pl) => pl.kind === 'farm');
      const farmWorld = farmPlot && isOurs(here) && here.town.farm > 0 ? toWorld(this.fort, farmPlot.x, farmPlot.z) : null;
      this.wildlife.update(
        rawDt,
        this.elapsed,
        this.player.root.position,
        farmWorld,
        earthTerrainHeightAt,
        () => {
          here.crop = Math.max(0.05, here.crop - 0.14);
          this.realm.food = Math.max(0, this.realm.food - 12);
        },
        (dmg, name) => {
          if (this.wagon.mounted || !this.player || this.player.dead || this.player.evade()) return;
          this.player.hp = Math.max(1, this.player.hp - dmg);
          this.shake(0.28);
          this.pushFeed(`${name.toUpperCase()} ATTACKED YOU (-${dmg} HP)!`);
        },
        (msg) => this.pushFeed(msg),
      );
    }
    const crisis = here.crisis;
    this.weatherFx.update(rawDt, this.elapsed, focusPos, this.realm.weather, crisis, this.warPhase === 'battle');
    this.earth.update(
      this.elapsed,
      this.dayHour,
      this.camera.position,
      focusPos,
      this.camYaw,
      this.flashlight,
      crisis,
    );
    // Refreshing the shadow map on alternate frames is invisible in motion and saves a full pass.
    this.shadowFrame = !this.shadowFrame;
    this.renderer.shadowMap.needsUpdate = this.shadowFrame;
    this.composer.render();

    if (now - this.lastHudPush > 75) {
      this.pushHud(false);
      this.lastHudPush = now;
    }
  };

  private stepSimulation(dt: number) {
    if (this.fireCD > 0) this.fireCD -= dt;
    if (this.shotBloom > 0) this.shotBloom = Math.max(0, this.shotBloom - dt * 2.8);
    this.battleBlood.update(dt);
    for (let i = this.worldPopups.length - 1; i >= 0; i--) {
      const wp = this.worldPopups[i];
      wp.age += dt;
      wp.pos.y += dt * 1.1;
      if (wp.age >= wp.duration) this.worldPopups.splice(i, 1);
    }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const spec = WEAPONS[this.weapon];
        const need = spec.mag - this.mag[this.weapon];
        const take = Math.min(need, this.res[this.weapon]);
        this.mag[this.weapon] += take;
        this.res[this.weapon] -= take;
        this.pushFeed('RELOADED');
      }
    }
    if (this.mouseDown && this.weapon > 0 && WEAPONS[this.weapon].auto) this.fireGun();

    if (this.player && !this.player.dead) {
      let rawF = 0;
      let rawR = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawF += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawF -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawR += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawR -= 1;

      // TRUE camera-relative WASD steering! (cross(fwd, up) = (-cos, +sin))
      const fwdX = Math.sin(this.camYaw);
      const fwdZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);
      let goalX = fwdX * rawF + rightX * rawR;
      let goalZ = fwdZ * rawF + rightZ * rawR;
      const gLen = Math.hypot(goalX, goalZ);
      if (gLen > 1) {
        goalX /= gLen;
        goalZ /= gLen;
      }

      // Snappy, responsive player movement with crisp start & stop control
      const accel = gLen > 0.05 ? 18.0 : 24.0;
      const blend = 1 - Math.exp(-dt * accel);
      this.smoothMoveX += (goalX - this.smoothMoveX) * blend;
      this.smoothMoveZ += (goalZ - this.smoothMoveZ) * blend;

      // Two-stage Valorant/WuWa raycast straight through screen center (0, 0)!
      this.computeCrosshairTarget();

      const sprinting = this.sprintHeld() && gLen > 0.1;
      const isRangedHeld = this.rangedHeld();
      const onFoot = !this.tabsFreeCam && !this.wagon.mounted;
      const canAct = onFoot && !this.barracksOpen && !this.kingdomOpen && !this.diplomacyOpen && !this.externalModalOpen;
      const input: PlayerInput = {
        moveX: this.tabsFreeCam || this.wagon.mounted ? 0 : this.smoothMoveX,
        moveZ: this.tabsFreeCam || this.wagon.mounted ? 0 : this.smoothMoveZ,
        sprint: sprinting,
        attack: canAct && this.weapon === 0 && this.attackQ,
        attackHold: canAct && this.weapon === 0 && this.mouseDown,
        dodge: onFoot && this.dodgeQ,
        dodgeX: goalX,
        dodgeZ: goalZ,
        jump: onFoot && this.jumpQ,
        skill: canAct && this.skillQ,
        ult: canAct && this.ultQ,
        kick: canAct && this.kickQ,
        parryFresh: canAct && !isRangedHeld && this.parryFreshQ,
        block: canAct && !isRangedHeld && this.keys.has('KeyQ'),
        zoomAim: isRangedHeld && this.rightDown,
        aimYaw: this.camYaw,
        aimPitch: this.camPitch,
        aimPoint: this.aimPointWorld.clone(),
        aimZone: this.aimTargetZone === 'head' ? 'head' : this.aimTargetZone === 'body' ? 'torso' : null,
        aimTarget: this.aimTargetSoldier ?? this.lockTarget,
        lockTarget: this.lockTarget,
      };
      this.player.setPlayerInput(input);
      this.attackQ = false;
      this.dodgeQ = false;
      this.kickQ = false;
      this.parryFreshQ = false;
      this.jumpQ = false;
      this.skillQ = false;
      this.ultQ = false;

      // Grounded armored Knight footstep dust & muffled step audio synced to real stride!
      const moved = Math.hypot(
        this.player.root.position.x - this.lastStepPos.x,
        this.player.root.position.z - this.lastStepPos.z,
      );
      if (moved < 2.5 && this.player.jumpY < 0.05) {
        this.stepDist += moved;
        const stride = sprinting ? 1.55 : 1.18;
        if (this.stepDist >= stride) {
          this.stepDist = 0;
          this.effects.emit('step', this.player.root.position.clone().setY(0.05), Y, sprinting ? 1.1 : 0.65);
          this.sound('step', sprinting ? 0.34 : 0.2);
        }
      }
      this.lastStepPos.copy(this.player.root.position);

      // Spin glowing Lock-On diamond above target
      if (this.lockTarget) {
        if (this.lockTarget.dead || this.lockTarget.root.position.distanceTo(this.player.root.position) > 26) {
          // Target down or gone: roll the lock on to the next foe in reach.
          this.lockTarget = this.nearestFoe(12);
        } else {
          this.lockMarker.visible = true;
          this.lockMarker.position.copy(this.lockTarget.root.position).add(vec(0, 1.45, 0));
          this.lockMarker.lookAt(this.camera.position);
          this.lockMarker.children[0].rotation.z = this.elapsed * 3.2;
        }
      } else {
        this.lockMarker.visible = false;
      }

      // Clamp player cleanly within Earth bounds & update dry-land spawn waves!
      this.player.root.position.x = clamp(this.player.root.position.x, -EARTH_HALF_W + 2, EARTH_HALF_W - 2);
      this.player.root.position.z = clamp(this.player.root.position.z, -EARTH_HALF_D + 2, EARTH_HALF_D - 2);

    }

    this.stepGates(dt);
    this.stepTraining(dt);
    this.stepTowns(dt);
    this.stepRealm(dt);
    this.stepAuto(dt);
    if (this.status !== 'playing') return;
    this.stepMorale(dt);
    this.stepRetreat(dt);

    // Zero-allocation per-frame team buffers (huge FPS & GC speedup!)
    this.blueBuf.length = 0;
    this.redBuf.length = 0;
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      if (s.dead) continue;
      if (s.team === 'blue') this.blueBuf.push(s);
      else this.redBuf.push(s);
    }
    const prevAliveRed = this.redBuf.length;
    this.stepMarch(dt);
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      s.animate(dt, true, s.team === 'blue' ? this.redBuf : this.blueBuf);
    }
    for (let i = 0; i < this.soldiers.length; i++) {
      const s = this.soldiers[i];
      s.resolve(dt, s.team === 'blue' ? this.redBuf : this.blueBuf);
    }
    this.huntWithSwing();
    this.separate(dt);
    let nowAliveRed = 0;
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      if (!s.dead && s.team === 'red') nowAliveRed++;
    }
    this.stepFallen();
    this.stepFootprints(dt);
    if (nowAliveRed < prevAliveRed) {
      const gained = prevAliveRed - nowAliveRed;
      this.kills += gained;
      this.litres += gained * 0.48 * this.goreMul;
    }

    // Step flying projectiles with exact gravity matching launch compensation & Valorant headshots!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const f = this.projectiles[i];
      f.age += dt;
      const g = f.kind === 'bullet' ? 0.35 : f.kind === 'plasma' ? 0.1 : f.kind === 'ball' ? 0.9 : (SHOTS[f.kind]?.gravity ?? 9.81);
      const prev = f.object.position.clone();
      f.velocity.y -= g * dt;
      f.object.position.addScaledVector(f.velocity, dt);
      if (f.velocity.lengthSq() > 0.01) f.object.lookAt(f.object.position.clone().add(f.velocity));

      const wall = segmentHitsFort(this.earth.layouts, prev, f.object.position);
      if (wall) f.object.position.copy(wall.point);
      let hit = false;
      // A soldier's plasma bolt bursts like a hard punch; only siege shot goes off like a bomb.
      const blast = f.kind === 'plasma' && !f.fromPlayer ? 0.12 : 1;
      const hitRadius = f.fromPlayer ? (f.kind === 'bullet' || f.kind === 'ball' ? 0.24 : 0.28) : 0.18;
      for (const s of this.soldiers) {
        if (s.team === f.team || s.dead) continue;
        s.boxes.refresh();
        const hitInfo = cast(prev, f.object.position, hitRadius, s.boxes.entries, f.fromPlayer ? null : s.offhand, s.type);
        // A dodged shot flies on past instead of bursting on the player.
        if (hitInfo && s === this.player && s.evade()) continue;
        if (hitInfo) {
          const isHead = hitInfo.zone === 'head' || hitInfo.zone === 'mountHead';
          const dmgMul = f.fromPlayer && isHead ? 2.5 : f.fromPlayer ? 1.15 : 1.0;
          const finalDmg = f.damage * dmgMul;
          const wasAlive = !s.dead;
          const hitDir = f.velocity.clone().normalize();
          s.receive(hitInfo, {
            damage: finalDmg,
            force: f.kind === 'cannonball' || f.kind === 'boulder' ? 7.5 : isHead ? 5.2 : 3.6,
            penetration: f.fromPlayer ? Math.min(1, f.penetration + (isHead ? 0.18 : 0.08)) : f.penetration,
            kind: f.kind === 'fireball' || f.kind === 'cannonball' || f.kind === 'boulder' ? 'blunt' : 'pierce',
            dir: hitDir,
            projectile: f.kind,
            fromPlayer: f.fromPlayer,
            crit: isHead,
            sever: (isHead && !!f.fromPlayer) || finalDmg >= 120,
          });
          const bk = battleBloodKindForUnit(s);
          this.battleBlood.spray(hitInfo.point, hitDir, isHead ? 1.55 : 0.95, bk);
          this.battleBlood.groundSplat(s.root.position, hitDir, isHead ? 1.15 : 0.72, bk);
          if (s.dead && wasAlive) this.battleBlood.addPool(s.root.position, 1.05, bk);
          this.litres = this.battleBlood.litres;

          if (f.fromPlayer) {
            const killed = wasAlive && s.dead;
            this.pushHitFeedback(hitInfo.point, finalDmg, killed ? 'kill' : isHead ? 'headshot' : 'hit');
            if (isHead && !killed) this.shake(0.14);
            if (killed) this.shake(0.2);
          }
          if (f.splash) this.explode(hitInfo.point, f.splash, f.kind === 'plasma' ? 'plasma' : 'fire', f.team, blast);
          hit = true;
          break;
        }
      }

      if (!hit && f.fromPlayer) {
        const prey = this.wildlife.hitSegment(prev, f.object.position, f.damage);
        if (prey) {
          this.huntReward(prey);
          if (f.splash) this.explode(prey.pos, f.splash, f.kind === 'plasma' ? 'plasma' : 'fire', f.team, blast);
          hit = true;
        }
      }

      const projGroundY = earthTerrainHeightAt(f.object.position.x, f.object.position.z);
      if (!hit && wall) {
        const shut = wall.layout === this.fort && wall.solid === this.fort.gate && f.team !== this.fortTeam;
        const heavy = f.kind === 'cannonball' || f.kind === 'boulder' || f.kind === 'harpoon';
        if (shut) this.damageGate(f.damage * (heavy ? 1.1 : 0.12), wall.point);
        else this.effects.emit(heavy ? 'dust' : 'spark', wall.point, Y, heavy ? 1.5 : 0.35);
      }
      if (hit || wall || f.object.position.y <= projGroundY || f.age > 5) {
        if (!hit && f.splash && (wall || f.object.position.y <= projGroundY + 0.12)) {
          this.explode(wall ? wall.point : f.object.position.setY(projGroundY + 0.12), f.splash, f.kind === 'plasma' ? 'plasma' : 'fire', f.team, blast);
        }
        this.scene.remove(f.object);
        this.projectiles.splice(i, 1);
      }
    }

    // Step thrown bombs
    for (let i = this.bombsFlying.length - 1; i >= 0; i--) {
      const b = this.bombsFlying[i];
      b.fuse -= dt;
      b.vel.y -= 18 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const bGroundY = earthTerrainHeightAt(b.mesh.position.x, b.mesh.position.z);
      if (b.mesh.position.y <= bGroundY + 0.18) {
        b.mesh.position.y = bGroundY + 0.18;
        b.vel.y *= -0.35;
        b.vel.x *= 0.6;
        b.vel.z *= 0.6;
      }
      if (b.fuse <= 0) {
        const pt = b.mesh.position.clone();
        if (b.kind === 'he') this.explode(pt, 5.5, 'fire', 'blue');
        else if (b.kind === 'c4') this.explode(pt, 8.2, 'fire', 'blue');
        else if (b.kind === 'molotov') {
          this.explode(pt, 4.2, 'fire', 'blue');
          this.effects.burnZones.push({
            x: pt.x, z: pt.z, radius: 4.0, life: 7.5, maxLife: 7.5,
            spawnTimer: 0, smokeTimer: 0, lightTimer: 0, team: 'blue', dps: 22,
          });
        } else if (b.kind === 'smoke') {
          for (let k = 0; k < 14; k++) this.effects.emit('smoke', pt.clone().add(vec(random(-1.8, 1.8), random(0.4, 2.2), random(-1.8, 1.8))), Y, 1.6);
        } else if (b.kind === 'flash') {
          this.ring(pt, 0xffffff, 7.5, 0.45);
          this.sound('horn', 0.55);
        }
        this.scene.remove(b.mesh);
        this.bombsFlying.splice(i, 1);
      }
    }

    // Step debris (oldest leavings are cleared so long wars stay smooth)
    while (this.pieces.length > 70) this.scene.remove(this.pieces.shift()!.object);
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.update(dt);
      if (p.age > 18) {
        this.scene.remove(p.object);
        this.pieces.splice(i, 1);
      }
    }

    this.effects.update(dt, this.camera);
    for (const bz of this.effects.burnZones) {
      const r2 = bz.radius * bz.radius;
      for (const s of this.soldiers) {
        if (s.dead || s.isDragon || s.type === 'titan') continue;
        const dx = s.root.position.x - bz.x;
        const dz = s.root.position.z - bz.z;
        if (dx * dx + dz * dz < r2 && s.burnTimer < 1.2) s.burnTimer = 2.1;
      }
    }

    // Animate fluttering camp banners
    for (const b of this.campBanners) {
      const posAttr = b.mesh.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        const u = posAttr.getX(i);
        posAttr.setZ(i, u * 0.16 * Math.sin(4.4 * u - 3.6 * this.elapsed + b.phase));
        posAttr.setY(i, b.orig[i * 3 + 1] - u * 0.04);
      }
      posAttr.needsUpdate = true;
    }

    // In MUSTER phase: crossing the halfway frontier border naturally begins the war!
    if (this.warPhase === 'muster' && this.player && !this.player.dead) {
      const relX = this.player.root.position.x - this.ourFortPos.x;
      const relZ = this.player.root.position.z - this.ourFortPos.z;
      const along = relX * this.frontDir.x + relZ * this.frontDir.z;
      if (along > this.frontline) {
        this.startBattle();
      } else if (along > this.frontline - 8 && !this.frontlineAlertShown) {
        this.frontlineAlertShown = true;
        this.pushFeed('APPROACHING ENEMY BORDER — CROSS LINE OR PRESS ENTER FOR WAR');
      }
    }

    this.stepVillageRaiders(dt);
    if (this.spectator) {
      this.stepSpectatorBattle(dt);
    } else {
      this.stepSiege(dt);
    }
    if (this.warPhase === 'battle' && this.player && !this.player.dead) {
      // Check Victory: Enemy Army defeated and no enemy reinforcements remaining!
      const redRemaining = this.soldiers.filter((s) => s.team === 'red' && !s.dead).length;
      if (redRemaining === 0 && this.enemyReinforcementsLeft === 0) {
        this.warPhase = 'victory';
        this.autoT = 0;
        this.group = 'all';
        const spoils = this.plunder();
        for (const s of this.militiaMen) if (!s.dead && this.rosterTypes().length < this.realm.armyCap()) this.enlisted.add(s);
        this.militiaMen.clear();
        this.player.hp = Math.min(this.playerMaxHp, this.player.hp + 150);
        if (this.targetFortId) {
          const ft = this.forts.find((f) => f.id === this.targetFortId);
          if (ft && ft.kingdom !== 'valerion') {
            ft.kingdom = 'valerion';
            ft.captureProgress = 1;
            ft.garrison = 3;
            this.pendingSettle = ft;
            this.showBanner(`CAPTURED ${ft.name}!`, `THE LAND IS OURS · PLUNDER +${spoils} GOLD`, '#2dd4bf');
          }
        } else this.showBanner('THE ENEMY IS DRIVEN OFF!', `PLUNDER +${spoils} GOLD · ENTER TO CONTINUE`, '#2dd4bf');
        this.sound('horn', 1.0);
        this.ring(this.player.root.position, 0x2dd4bf, 6.5, 0.85);
        for (const s of this.soldiers) if (s.team === 'blue' && !s.dead) s.hp = Math.max(s.hp, s.spec.hp * 0.8);
        this.setArmyOrder('hold');
        this.persist();
        this.pushHud(true);
      }
    }

    // Track High King health & alert when enemies breach the fort!
    if (this.sovereignKing) {
      if (this.sovereignKing.hp < this.highKingPrevHp - 0.5 && !this.sovereignKing.dead) {
        this.highKingAlertUntil = this.elapsed + 3.0;
        this.pushFeed('WARNING: HIGH KING UNDER ATTACK AT THE FORT!');
      }
      this.highKingPrevHp = this.sovereignKing.hp;
      if (this.sovereignKing.dead && this.status === 'playing') {
        this.loseBattle('THE HIGH KING HAS FALLEN');
        return;
      }
    }

    // Update royal aura rings beneath High King (gold) & Player General-King (teal)
    if (this.sovereignRing) {
      if (this.sovereignKing && !this.sovereignKing.dead && this.player !== this.sovereignKing) {
        this.sovereignRing.visible = true;
        const sgy = earthTerrainHeightAt(this.sovereignKing.root.position.x, this.sovereignKing.root.position.z);
        this.sovereignRing.position.set(this.sovereignKing.root.position.x, sgy + 0.06, this.sovereignKing.root.position.z);
        const pulse = 1 + Math.sin(this.elapsed * 3.0) * 0.06;
        this.sovereignRing.scale.set(pulse, 1, pulse);
      } else {
        this.sovereignRing.visible = false;
      }
    }
    if (this.generalRing) {
      if (this.player && !this.player.dead) {
        this.generalRing.visible = true;
        const ggy = earthTerrainHeightAt(this.player.root.position.x, this.player.root.position.z);
        this.generalRing.position.set(this.player.root.position.x, ggy + 0.055, this.player.root.position.z);
        (this.generalRing.material as THREE.MeshBasicMaterial).color.setHex(this.isLastStand ? 0xfbbf24 : 0x2dd4bf);
      } else {
        this.generalRing.visible = false;
      }
    }

    // Succession on death: possess a RANDOM surviving allied field soldier!
    // If zero field soldiers remain, take control of the High King in a Last Stand!
    if (this.player && this.player.dead && this.status === 'playing') {
      this.handlePlayerFallen();
    }
  }

  /**
   * When our General-King (or current vessel) falls in combat, keep the war alive by
   * seamlessly taking control of a RANDOM surviving allied soldier. If no field allies
   * remain, control passes directly to the High King inside the fort for a Last Stand!
   */
  private handlePlayerFallen() {
    const fallen = this.player;
    if (fallen) {
      fallen.controlled = false;
      fallen.setPlayerInput(null);
    }

    // Clear held inputs & lock target so nothing sticks across body switch
    this.mouseDown = false;
    this.rightDown = false;
    this.attackQ = false;
    this.dodgeQ = false;
    this.jumpQ = false;
    this.lockTarget = null;
    this.weapon = 0;

    // 1. Prefer any surviving allied FIELD soldier (never yank the High King off his fort while troops remain!)
    const fieldCandidates = this.soldiers.filter(
      (s) => s.team === 'blue' && !s.dead && s !== fallen && s !== this.sovereignKing && !s.isRoyalGuard && !s.sentry && !s.spec.siege,
    );
    const guardCandidates = fieldCandidates.length > 0
      ? fieldCandidates
      : this.soldiers.filter((s) => s.team === 'blue' && !s.dead && s !== fallen && s !== this.sovereignKing);

    let next: Soldier | null = null;
    if (guardCandidates.length > 0) {
      next = guardCandidates[Math.floor(Math.random() * guardCandidates.length)];
      this.isLastStand = false;
      // Grant a fair morale rally floor so you don't insta-die on the exact frame of possession
      const minHp = Math.min(next.spec.hp, Math.round(next.spec.hp * 0.65));
      next.hp = Math.max(next.hp, minHp);
      this.playerMaxHp = Math.max(next.spec.hp, next.hp);
    } else if (this.sovereignKing && !this.sovereignKing.dead && this.sovereignKing !== fallen) {
      next = this.sovereignKing;
      this.isLastStand = true;
      this.playerMaxHp = HIGH_KING_MAX_HP;
    }

    if (!next) {
      this.loseBattle('THE ARMY IS DESTROYED');
      return;
    }

    next.controlled = !this.auto;
    next.resist = this.auto ? 1.6 : 1;
    next.routing = false;
    next.manual = null;
    next.might = this.mightFor();
    next.sentry = false;
    this.trainees = this.trainees.filter((t) => t.s !== next);
    this.marching.delete(next);
    next.holdActive = false;
    next.followLeader = null;
    next.followOffset = null;
    next.invulnTimer = Math.max(next.invulnTimer, 1.2);
    this.player = next;
    this.heroUnit = next.type;
    this.possessions++;

    // Keep camera smoothly gliding onto the newly possessed soldier, facing the enemy front
    const toEnemyYaw = Math.atan2(
      this.enemyCampPos.x - next.root.position.x,
      this.enemyCampPos.z - next.root.position.z,
    );
    this.targetYaw = this.camYaw + Math.atan2(Math.sin(toEnemyYaw - this.camYaw), Math.cos(toEnemyYaw - this.camYaw));
    this.slowMo(0.55, 0.35);
    this.ring(next.root.position, this.isLastStand ? 0xfbbf24 : 0x2dd4bf, 5.2, 0.65);
    this.sound('horn', 0.85);

    if (this.isLastStand) {
      this.showBanner(
        'ARMY FALLEN — LAST STAND!',
        'YOU ARE NOW THE HIGH KING · DEFEND THE FORT',
        '#fbbf24',
      );
    } else {
      this.showBanner(
        `FALLEN! NOW LEADING: ${next.name.toUpperCase()}`,
        `${guardCandidates.length} ALLIES LEFT · HIGH KING SAFE IN FORT`,
        '#2dd4bf',
      );
    }
    this.pushHud(true);
  }

  private updateCamera(dt: number) {
    if (this.spectator) {
      const sp = this.spectator;
      const rotK = 1 - Math.exp(-dt * 12);
      if (sp.cameraMode === 'free') {
        this.camYaw += (this.targetYaw - this.camYaw) * rotK;
        this.camPitch += (this.targetPitch - this.camPitch) * rotK;
        const flySpeed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 45 : 22) * dt;
        const fwd = vec(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
        const right = vec(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.freeCamPos.addScaledVector(fwd, flySpeed);
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.freeCamPos.addScaledVector(fwd, -flySpeed);
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.freeCamPos.addScaledVector(right, flySpeed);
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.freeCamPos.addScaledVector(right, -flySpeed);
        if (this.keys.has('KeyE')) this.freeCamPos.y += flySpeed * 0.8;
        if (this.keys.has('KeyQ')) this.freeCamPos.y -= flySpeed * 0.8;
        const floorY = earthTerrainHeightAt(this.freeCamPos.x, this.freeCamPos.z) + 2.5;
        this.freeCamPos.y = clamp(this.freeCamPos.y, floorY, 72);
        this.camera.position.copy(this.freeCamPos);
        const lookDir = vec(
          Math.sin(this.camYaw) * Math.cos(this.camPitch),
          -Math.sin(this.camPitch),
          Math.cos(this.camYaw) * Math.cos(this.camPitch),
        );
        this.camera.lookAt(this.freeCamPos.clone().addScaledVector(lookDir, 14));
        return;
      }

      // Compute dynamic battle focal point: Warlord follow OR live clash centroid!
      const focus = vec();
      const followTarget =
        sp.cameraMode === 'attacker' ? sp.attackerWarlord
          : sp.cameraMode === 'defender' ? sp.defenderWarlord
            : null;
      if (followTarget && !followTarget.dead) {
        focus.copy(followTarget.root.position).add(vec(0, 1.8, 0));
      } else {
        let count = 0;
        for (const s of this.soldiers) {
          if (s.dead || s.sentry) continue;
          focus.add(s.root.position);
          count++;
        }
        if (count > 0) focus.divideScalar(count);
        else focus.copy(this.ourFortPos).lerp(this.enemyCampPos, 0.45);
        focus.y += 1.6;
      }

      if (!this.rightDown) sp.directorAngle += dt * 0.14;
      const dist = sp.cameraMode === 'director' ? clamp(this.camDist * 3.1, 16, 44) : clamp(this.camDist * 1.4, 7, 22);
      const pitch = sp.cameraMode === 'director' ? 0.52 : 0.34;
      const desired = vec(
        focus.x + Math.sin(sp.directorAngle) * Math.cos(pitch) * dist,
        Math.max(earthTerrainHeightAt(focus.x, focus.z) + 3.5, focus.y + Math.sin(pitch) * dist + 2),
        focus.z + Math.cos(sp.directorAngle) * Math.cos(pitch) * dist,
      );
      if (!this.camInit) {
        this.camSmoothPos.copy(desired);
        this.camSmoothLook.copy(focus);
        this.camInit = true;
      } else {
        this.camSmoothPos.lerp(desired, 1 - Math.exp(-dt * 4.5));
        this.camSmoothLook.lerp(focus, 1 - Math.exp(-dt * 6));
      }
      this.camera.position.copy(this.camSmoothPos);
      this.camera.lookAt(this.camSmoothLook);
      return;
    }
    if (this.tabsFreeCam) {
      const rotK = 1 - Math.exp(-dt * 16);
      this.camYaw += (this.targetYaw - this.camYaw) * rotK;
      this.camPitch += (this.targetPitch - this.camPitch) * rotK;
      const flySpeed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 42 : 20) * dt;
      const fwd = vec(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      const right = vec(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      if (this.keys.has('KeyW')) this.freeCamPos.addScaledVector(fwd, flySpeed);
      if (this.keys.has('KeyS')) this.freeCamPos.addScaledVector(fwd, -flySpeed);
      if (this.keys.has('KeyA')) this.freeCamPos.addScaledVector(right, flySpeed);
      if (this.keys.has('KeyD')) this.freeCamPos.addScaledVector(right, -flySpeed);
      if (this.keys.has('KeyE') || this.keys.has('Space')) this.freeCamPos.y += flySpeed * 0.8;
      if (this.keys.has('KeyQ')) this.freeCamPos.y -= flySpeed * 0.8;
      const floorY = earthTerrainHeightAt(this.freeCamPos.x, this.freeCamPos.z) + 2.5;
      this.freeCamPos.y = clamp(this.freeCamPos.y, floorY, 68);
      this.camera.position.copy(this.freeCamPos);
      const lookDir = vec(
        Math.sin(this.camYaw) * Math.cos(this.camPitch),
        -Math.sin(this.camPitch),
        Math.cos(this.camYaw) * Math.cos(this.camPitch),
      );
      this.camera.lookAt(this.freeCamPos.clone().addScaledVector(lookDir, 12));
      return;
    }
    if (!this.player) return;

    // If locked onto an enemy (WuWa style!), smoothly frame BOTH Knight and Target!
    if (this.lockTarget && !this.lockTarget.dead) {
      const lp = this.lockTarget.root.position;
      const pp = this.player.root.position;
      // Shortest way round: assigning the raw angle spun the camera through full turns.
      const off = Math.atan2(lp.x - pp.x, lp.z - pp.z) - this.targetYaw;
      this.targetYaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 9));
    }

    // Auto command: the camera drifts round behind the general unless the mouse is in use.
    if (this.auto && this.player && performance.now() - this.lastMouseAt > 2500) {
      const turn = this.player.root.rotation.y - this.targetYaw;
      this.targetYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 0.7);
      this.targetPitch += (0.3 - this.targetPitch) * Math.min(1, dt);
    }

    // Smooth camera orbit damping for buttery, cinematic control
    const rotK = 1 - Math.exp(-dt * 14);
    this.camYaw += (this.targetYaw - this.camYaw) * rotK;
    this.camPitch += (this.targetPitch - this.camPitch) * rotK;

    // Update grounded contact shadows under every active soldier + Knight!
    if (this.contactShadows) {
      let idx = 0;
      const maxS = this.contactShadows.instanceMatrix.count;
      for (let i = 0; i < this.soldiers.length && idx < maxS; i++) {
        const s = this.soldiers[i];
        const sc = s.spec.mount === 'dragon' ? 2.4 : s.spec.mount === 'elephant' ? 2.1 : s.spec.mount === 'horse' ? 1.45 : s.spec.scale * (s.fallen ? 1.25 : 0.92);
        const cgy = s.root.position.y - s.jumpY;
        this.shadowDummy.position.set(s.root.position.x, cgy + 0.035, s.root.position.z);
        this.shadowDummy.scale.set(sc, 1, sc);
        this.shadowDummy.updateMatrix();
        this.contactShadows.setMatrixAt(idx++, this.shadowDummy.matrix);
      }
      this.contactShadows.count = idx;
      this.contactShadows.instanceMatrix.needsUpdate = true;
    }

    // Subtle organic walk head-bob + dynamic sprint FOV kick!
    const speedMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const sprinting = this.sprintHeld() && speedMag > 0.25;
    const bob = speedMag > 0.15 ? Math.sin(this.elapsed * (sprinting ? 12.5 : 8.2)) * (sprinting ? 0.065 : 0.032) * speedMag : 0;
    const ads = this.isAdsActive();
    const desiredFov = ads ? 33 : this.camMode === 2 ? 52 : sprinting ? 53 : 47;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov += (desiredFov - this.camera.fov) * (1 - Math.exp(-dt * 10));
      this.camera.updateProjectionMatrix();
    }

    // Clean over-the-shoulder TPS framing so the General-King sits in the left third
    // and the screen-center crosshair always has a wide unobstructed sightline!
    const shoulderOffset = ads ? 0.86 : this.camMode === 1 ? 0.96 : this.camMode === 0 ? (this.rangedHeld() ? 1.08 : 0.25) : 0;
    const rightX = -Math.cos(this.camYaw) * shoulderOffset;
    const rightZ = Math.sin(this.camYaw) * shoulderOffset;

    const targetY = ads ? 1.92 : 2.02;
    const target = this.player.root.position.clone().add(vec(rightX, targetY + bob, rightZ));
    const sx = (Math.random() - 0.5) * this.shakeAmt;
    const sy = (Math.random() - 0.5) * this.shakeAmt;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.4);

    const camGroundMin = earthTerrainHeightAt(
      target.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
      target.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
    ) + 0.95;
    const desired = vec(
      target.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
      Math.max(camGroundMin, target.y + Math.sin(this.camPitch) * this.camDist + 0.55),
      target.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist,
    );

    const blocked = segmentHitsFort(this.earth.layouts, target, desired, 0.25);
    if (blocked) {
      desired.copy(blocked.point).lerp(target, 0.12);
      if (this.camSmoothPos.distanceTo(target) > desired.distanceTo(target)) this.camSmoothPos.lerp(desired, 0.5);
    }

    if (!this.camInit) {
      this.camSmoothPos.copy(desired);
      this.camSmoothLook.copy(target);
      this.camInit = true;
    } else {
      const followK = 1 - Math.exp(-dt * 10);
      this.camSmoothPos.lerp(desired, followK);
      this.camSmoothLook.lerp(target, 1 - Math.exp(-dt * 14));
    }

    this.camera.position.set(this.camSmoothPos.x + sx, this.camSmoothPos.y + sy, this.camSmoothPos.z);
    this.camera.lookAt(this.camSmoothLook);
  }

  private objectiveText(): string {
    const near = this.siegeCandidate();
    if (near) return `ENTER · LAY SIEGE TO ${near.name}`;
    if (this.warPhase === 'peace') return 'RULE YOUR LAND (K) · CHOOSE YOUR NEXT CONQUEST (M)';
    if (this.warPhase === 'muster') return 'PLACE YOUR TROOPS (Y) · FORMATION (I) · HORN (ENTER)';
    if (this.warPhase === 'victory') return this.pendingSettle ? 'DECIDE THE FATE OF THE TOWN' : 'THE FIELD IS YOURS';
    if (this.armyOrder === 'retreat') return this.fortTeam === 'red' ? 'GET BACK TO OUR CAMP' : 'HOLD THE COURTYARD';
    if (this.fortTeam === 'blue') {
      return this.fort.gateBroken ? 'GATE LOST — DEFEND THE HIGH KING'
        : this.siegeStage === 'storm' ? 'SLAY THE ENEMY WARLORD' : 'DEFEAT THE ATTACKERS · PROTECT THE GATE';
    }
    return this.siegeStage === 'field' ? 'DEFEAT THEIR FIELD ARMY'
      : this.siegeStage === 'breach' ? 'BREAK DOWN THE GATE · ESCORT THE RAM' : 'STORM THE KEEP · SLAY THE WARLORD';
  }

  private pushHud(force: boolean) {
    if (!this.player && !this.spectator && !force) return;
    const px = this.player?.root.position.x ?? 0;
    const pz = this.player?.root.position.z ?? 0;
    const { lon, lat } = earthXZToLonLat(px, pz);
    // Land belongs to whoever holds the nearest fort.
    let nearest = 0;
    let nearestD = Infinity;
    this.earth.layouts.forEach((l, i) => {
      // A siege camp may stand nearer to a neighbour than to the fort it is besieging.
      const d = Math.hypot(l.x - px, l.z - pz) - (l === this.fort ? l.fieldDist : 0);
      if (d < nearestD) { nearestD = d; nearest = i; }
    });
    const kid = this.forts[nearest].kingdom;
    const kd = KINGDOMS[kid];
    const h = this.dayHour;
    const dayLabel = h >= 20 || h < 5 ? 'NIGHT' : h >= 17 ? 'DUSK' : h >= 10 ? 'DAY' : 'MORNING';
    const alliesAlive = this.soldiers.filter((s) => s.team === 'blue' && !s.dead && !s.isSovereignKing).length;
    const enemiesAlive = this.soldiers.filter((s) => s.team === 'red' && !s.dead).length;
    const fortsOwned = this.forts.filter((f) => f.kingdom === 'valerion').length;

    const enemyArmyDist = Math.round(Math.hypot(px - this.enemyCampPos.x, pz - this.enemyCampPos.z));
    const ekd = KINGDOMS[this.enemyKingdomId];

    const nativeGear = this.player ? WARS_WEAPONS[this.player.gear].name.toUpperCase() : WEAPONS[this.weapon].name;
    const activeWeaponName = this.weapon === 0 ? nativeGear : WEAPONS[this.weapon].name;
    const displayName = this.isLastStand
      ? 'HIGH KING (LAST STAND)'
      : this.possessions === 0 && this.heroUnit === 'king'
        ? 'GENERAL-KING'
        : UNIT_SPECS[this.heroUnit].name.toUpperCase();
    const displayRole = this.isLastStand
      ? 'SOVEREIGN OF VALERION'
      : this.possessions === 0
        ? 'COMMANDER · FIGHTING FOR HIGH KING'
        : `SUCCESSION #${this.possessions} · ${UNIT_SPECS[this.heroUnit].role}`;

    const adsActive = this.isAdsActive();
    const moveMag = Math.hypot(this.smoothMoveX, this.smoothMoveZ);
    const crosshairGap = Math.round(
      clamp(
        (adsActive ? 2 : 5) + moveMag * (adsActive ? 3 : 8) + this.shotBloom * 10,
        2,
        22,
      ),
    );
    const crosshairState: 'idle' | 'enemy' | 'head' =
      this.aimTargetSoldier && this.aimTargetZone === 'head'
        ? 'head'
        : this.aimTargetSoldier
          ? 'enemy'
          : 'idle';
    const aimTarget: AimTargetSnap | null =
      this.aimTargetSoldier && !this.aimTargetSoldier.dead
        ? {
          name: this.aimTargetSoldier.name.toUpperCase(),
          hp: Math.max(0, Math.round(this.aimTargetSoldier.hp)),
          maxHp: Math.round(this.aimTargetSoldier.spec.hp),
          isHead: this.aimTargetZone === 'head',
          dist: this.aimTargetDist,
        }
        : null;

    const projVec = new THREE.Vector3();
    const popups: HudPopup[] = [];
    for (let i = 0; i < this.worldPopups.length; i++) {
      const wp = this.worldPopups[i];
      projVec.copy(wp.pos).project(this.camera);
      if (projVec.z > 1 || projVec.z < -1) continue;
      popups.push({
        id: wp.id,
        x: (projVec.x * 0.5 + 0.5) * 100,
        y: (-projVec.y * 0.5 + 0.5) * 100,
        text: wp.text,
        kind: wp.kind,
        alpha: clamp(1 - wp.age / wp.duration, 0, 1),
      });
    }

    const hitmarker =
      this.hitmarkerState && this.elapsed < this.hitmarkerState.until
        ? { kind: this.hitmarkerState.kind, id: this.hitmarkerState.id }
        : null;

    const here = this.hereFort();
    const types = this.rosterTypes();
    const tally = new Map<UnitType, number>();
    for (const u of types) tally.set(u, (tally.get(u) ?? 0) + 1);
    const reachable = this.mapOpen ? [...this.realm.reachable()] : [];
    const targets = this.mapOpen ? this.forts.filter((f) => !isOurs(f)) : [];

    const raidAlerts: RaidAlertSnap[] = [];
    for (const [raider, task] of this.villageRaiders) {
      if (raider.dead || task.lootT <= 0.02) continue;
      projVec.copy(task.plotPos).add(vec(0, 3.2, 0)).project(this.camera);
      if (projVec.z > 1 || projVec.z < -1) continue;
      raidAlerts.push({
        plotKind: task.plotKind,
        progress: clamp(task.lootT, 0, 1),
        x: (projVec.x * 0.5 + 0.5) * 100,
        y: (-projVec.y * 0.5 + 0.5) * 100,
      });
    }

    const sp = this.spectator;
    const spectatorSnap: SpectatorHudSnap | null = sp
      ? {
        battleId: sp.battleId,
        fortName: this.fort.name,
        kind: sp.kind,
        attackerId: sp.attacker,
        defenderId: sp.defender,
        attackerName: KINGDOMS[sp.attacker].name,
        defenderName: KINGDOMS[sp.defender].name,
        attackerColor: KINGDOMS[sp.attacker].color,
        defenderColor: KINGDOMS[sp.defender].color,
        attackerAlive: enemiesAlive,
        defenderAlive: alliesAlive,
        attackerReserves: sp.attackerReserves,
        defenderReserves: sp.defenderReserves,
        attackerWarlordHp: Math.max(0, Math.round(sp.attackerWarlord?.hp ?? 0)),
        attackerWarlordMaxHp: Math.round((sp.attackerWarlord?.spec.hp ?? 100) * 2.2),
        defenderWarlordHp: Math.max(0, Math.round(sp.defenderWarlord?.hp ?? 0)),
        defenderWarlordMaxHp: Math.round((sp.defenderWarlord?.spec.hp ?? 100) * 2.2),
        gateHp: Math.max(0, Math.ceil(this.fort.gateHp)),
        gateMaxHp: Math.max(1, Math.round(this.fort.gateMaxHp)),
        gateBroken: this.fort.gateBroken,
        lootStolen: Math.round(sp.lootStolen),
        cameraMode: sp.cameraMode,
        finished: sp.finished,
        winnerName: sp.winnerName,
        winnerColor: sp.winnerColor,
        events: [...sp.events],
      }
      : null;

    this.onHud({
      status: this.status,
      warPhase: this.warPhase,
      armyOrder: this.armyOrder,
      ourFortLabel: this.ourFortLabel,
      enemyFortLabel: this.enemyFortLabel,
      enemyKingdomName: `${ekd.emblem} ${ekd.name}`,
      enemyKingdomColor: ekd.color,
      enemyArmyDist,
      ourReinforcements: this.reserve.length + (this.warPhase === 'battle' ? this.militia : 0),
      enemyReinforcements: this.enemyReinforcementsLeft,
      highKingHp: Math.max(0, Math.round(this.sovereignKing?.hp ?? 0)),
      highKingMaxHp: HIGH_KING_MAX_HP,
      highKingAlive: !!this.sovereignKing && !this.sovereignKing.dead,
      highKingUnderAttack: this.elapsed < this.highKingAlertUntil,
      isControllingHighKing: this.player !== null && this.player === this.sovereignKing,
      possessions: this.possessions,
      hp: Math.max(0, Math.round(this.player?.hp ?? 0)),
      maxHp: Math.max(1, Math.round(this.playerMaxHp)),
      stamina: Math.round(this.player?.stamina ?? 0),
      kills: this.kills,
      money: this.money,
      litres: this.litres,
      time: this.playTime,
      perfect: this.perfect,
      weapon: this.weapon,
      weaponName: activeWeaponName,
      mag: this.mag[this.weapon],
      reserve: this.res[this.weapon],
      country: this.forts[nearest].country.toUpperCase(),
      kingdomId: kid,
      kingdomName: `${kd.emblem} ${kd.name}`,
      kingdomColor: kd.color,
      forts: this.forts.map((f) => ({ ...f })),
      fortsOwned,
      fortsTotal: this.forts.length,
      playerUnitName: displayName,
      playerUnitRole: displayRole,
      totalWarsUnits: UNIT_TYPES.length,
      dayHour: this.dayHour,
      dayLabel,
      flashlight: this.flashlight,
      mapOpen: this.mapOpen,
      playerX: px,
      playerZ: pz,
      playerLon: lon,
      playerLat: lat,
      alliesAlive,
      enemiesAlive,
      bombs: { ...this.bombs },
      selectedBomb: this.selectedBomb,
      skillCD: this.player?.skillCooldown ?? 0,
      ultCharge: Math.floor(this.player?.ultCharge ?? 0),
      dodgeReady: !!this.player && this.player.dodgeCooldown <= 0 && this.player.stamina >= 10,
      feed: this.feed && this.elapsed < this.feed.until ? this.feed.msg : null,
      banner: this.banner && this.elapsed < this.banner.until ? { title: this.banner.title, sub: this.banner.sub, col: this.banner.col } : null,
      crosshairGap,
      crosshairState,
      hitmarker,
      aimTarget,
      adsActive,
      popups,
      siegeStage: this.siegeStage,
      objective: this.objectiveText(),
      gate: this.fort.gateBroken || this.warPhase !== 'battle' || this.fort.gateHp >= this.fort.gateMaxHp && this.siegeStage !== 'breach' ? null : {
        name: this.fort.name, hp: Math.ceil(this.fort.gateHp), maxHp: this.fort.gateMaxHp, broken: this.fort.gateBroken, ours: this.fortTeam === 'blue',
      },
      warlord: this.warlord && !this.warlord.dead && this.siegeStage === 'storm'
        ? { name: this.warlord.name.toUpperCase(), hp: Math.round(this.warlord.hp), maxHp: Math.round(this.warlord.spec.hp * 2) }
        : null,
      barracksOpen: this.barracksOpen,
      veterancy: this.veterancy,
      sparHits: this.sparHits,
      drilling: this.drillT > 0,
      drillCost: this.drillCost(),
      fieldArmy: this.fieldArmy(),
      fieldArmyMax: MAX_FIELD_ARMY,
      trainees: this.trainees.map((t) => ({ id: t.s.id, name: UNIT_SPECS[t.unit].name, progress: clamp(t.t / t.time, 0, 1) })),
      formation: this.formation,
      group: this.group,
      auto: this.auto,
      speed: this.speed,
      kingdomOpen: this.kingdomOpen,
      diplomacyOpen: this.diplomacyOpen,
      hereId: here.id,
      hereOurs: isOurs(here),
      hereCrisis: here.crisis,
      goods: {
        food: Math.floor(this.realm.food),
        fish: Math.floor(this.realm.fish),
        wood: Math.floor(this.realm.wood),
        stone: Math.floor(this.realm.stone),
        ore: Math.floor(this.realm.ore),
        metal: Math.floor(this.realm.metal),
      },
      men: Math.floor(this.realm.men),
      menCap: this.realm.menCap(),
      strategicTroops: Math.floor(this.realm.strategicTroops),
      ourTotalTroops: this.realm.ourTotalTroops(),
      enemyFortTroops: Math.round(here.garrison),
      income: this.realm.income(types.length),
      diplomacy: this.realm.snapshotDiplomacy(),
      extras: this.realm.snapshotExtras(),
      tabsMode: this.tabsMode,
      tabsFreeCam: this.tabsFreeCam,
      tabsUnit: this.tabsUnit,
      tabsTeam: this.tabsTeam,
      tabsBrush: this.tabsBrush,
      timeScale: this.timeScale,
      wagonMounted: this.wagon.mounted,
      wagonSpeedKmh: Math.round(Math.abs(this.wagon.speed) * 3.6),
      wildCount: this.wildlife.animals.filter((a) => !a.dead).length,
      roster: [...tally].map(([unit, count]) => ({ unit, count })).sort((a, b) => b.count - a.count),
      rosterSize: types.length,
      armyCap: this.realm.armyCap(),
      quotes: Object.fromEntries(GOODS.map((g) => [g, { buy: this.realm.quote(here, g, true), sell: this.realm.quote(here, g, false) }])) as WarsEarthHudSnap['quotes'],
      reachable,
      loot: Object.fromEntries(targets.map((f) => [f.id, this.realm.loot(f)])),
      march: Object.fromEntries(targets.map((f) => [f.id, this.realm.marchCost(f, types.length)])),
      invasion: this.realm.invasion ? { ...this.realm.invasion } : null,
      settle: this.pendingSettle ? { name: this.pendingSettle.name, sack: this.realm.loot(this.pendingSettle), spare: Math.round(this.realm.loot(this.pendingSettle) * 0.35) } : null,
      prompt: this.warPhase === 'battle' || this.spectator ? null : this.promptText(),
      routed: { ours: this.blueBuf.filter((s) => s.routing).length, theirs: this.redBuf.filter((s) => s.routing).length },
      hornIn: this.hornAt ? Math.max(0, Math.ceil(this.hornAt - this.elapsed)) : 0,
      worldBattles: this.realm.worldBattles.map((b) => ({ ...b })),
      mapSimSpeed: this.mapSimSpeed,
      defenseStats: this.realm.defenseStats(here),
      hereDevastation: here.devastation ?? 0,
      raidMode: this.raidMode,
      raidAlerts,
      spectator: spectatorSnap,
    });
  }

  destroy() {
    if (!this.disposed) this.persist();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.exitPointerLock();
    this.ro.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.clearStageProps();
    this.clearBags();
    this.dismissVillagers();
    this.legions.dispose();
    this.weatherFx.dispose();
    this.worldLife.dispose();
    this.wagon.dispose();
    this.wildlife.dispose();
    this.biomeForest.dispose();
    this.scene.remove(this.placementRing);
    this.placementRing.geometry.dispose();
    (this.placementRing.material as THREE.Material).dispose();
    for (const v of this.towns.values()) v.dispose();
    this.towns.clear();
    for (const d of this.defenses.values()) d.dispose();
    this.defenses.clear();
    for (const o of [this.bagGeo, this.coinGeo, this.bagMat, this.coinMat]) o.dispose();
    this.earth.dispose();
    if (this.contactShadows) {
      this.scene.remove(this.contactShadows);
      this.contactShadows.geometry.dispose();
      (this.contactShadows.material as THREE.Material).dispose();
      this.contactShadows = null;
    }
    this.effects.clear();
    this.battleBlood.dispose();
    if (this.pingCtx) {
      this.pingCtx.close().catch(() => { });
      this.pingCtx = null;
    }
    if (this.sovereignRing) {
      this.scene.remove(this.sovereignRing);
      this.sovereignRing.geometry.dispose();
      (this.sovereignRing.material as THREE.Material).dispose();
      this.sovereignRing = null;
    }
    if (this.generalRing) {
      this.scene.remove(this.generalRing);
      this.generalRing.geometry.dispose();
      (this.generalRing.material as THREE.Material).dispose();
      this.generalRing = null;
    }
    this.scene.remove(this.lockMarker);
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
