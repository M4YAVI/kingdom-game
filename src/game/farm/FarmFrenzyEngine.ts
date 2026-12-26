import * as THREE from 'three';
import { FarmAudio } from './farmAudio';
import {
  createAirshipRig,
  createAnimalRig,
  createButterflyRig,
  createFactoryRig,
  createFarmEnvironment,
  createGrassPatchMesh,
  createParachuteRig,
  createPastureFenceAndSoil,
  createPredatorRig,
  createProductMesh,
  createTreasureChestMesh,
  createTruckRig,
  createVillagerRig,
  createWarehouseRig,
  createWellRig,
  type AirshipRig,
  type AnimalRig,
  type ButterflyRig,
  type FactoryRig,
  type PredatorRig,
  type TruckRig,
  type VillagerRig,
  type WarehouseRig,
  type WellRig,
} from './farmModels';
import {
  BIOMES,
  COUNTRY_MARKETS,
  FACTORIES,
  FACTORY_ORDER,
  FARM_TIERS,
  HELPERS,
  LIVESTOCK,
  PREDATORS,
  PRODUCTS,
  PRODUCT_ORDER,
  SEASON_DURATION,
  SEASON_ORDER,
  UPGRADES,
  VILLAGERS,
  truckCapacityFor,
  truckDurationFor,
  warehouseCapacityFor,
  wellCapacityFor,
  type ActiveFactorySnap,
  type AnimalSpecies,
  type AnimalStatusSnap,
  type BiomeId,
  type FactoryId,
  type FarmDisaster,
  type FarmEstateSnapshot,
  type FarmHudSnap,
  type FarmSeason,
  type FarmSyncReward,
  type FarmWeather,
  type FloatingPopupSnap,
  type LandmarkLabelSnap,
  type LivestockSpecies,
  type PredatorAlertSnap,
  type PredatorSpecies,
  type ProductId,
  type TradeContract,
  type UpgradeId,
  type VillagerRole,
} from './farmTypes';
import type { KingdomId } from '../wars/earthKingdoms';

const FARM_SAVE_KEY = 'kingdoms-farm-tycoon-v2';

const DEFAULT_UPGRADES: Record<UpgradeId, number> = {
  well: 1,
  warehouse: 1,
  truck: 1,
  cage: 1,
  catSpeed: 1,
  dogGuard: 1,
};

interface SavedTycoonData {
  biome: BiomeId;
  season: FarmSeason;
  year: number;
  farmTier: number;
  gold: number;
  inventory: Partial<Record<ProductId, number>>;
  upgrades: Record<UpgradeId, number>;
  animals: Array<{ species: AnimalSpecies; golden: boolean; growth: number }>;
  villagers: VillagerRole[];
  factories: Partial<Record<FactoryId, { level: number; recipeIndex: number; autoCraft: boolean }>>;
  totalSalesGold: number;
  totalKingdomFoodSent: number;
  contractsCompleted: number;
}

function loadSave(): SavedTycoonData | null {
  try {
    const raw = localStorage.getItem(FARM_SAVE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedTycoonData>;
    if (typeof p.gold !== 'number' || !Array.isArray(p.animals)) return null;
    return {
      biome: p.biome ?? 'meadow',
      season: p.season ?? 'spring',
      year: typeof p.year === 'number' ? p.year : 1420,
      farmTier: typeof p.farmTier === 'number' ? Math.max(1, Math.min(4, p.farmTier)) : 1,
      gold: p.gold,
      inventory: p.inventory ?? {},
      upgrades: { ...DEFAULT_UPGRADES, ...(p.upgrades ?? {}) },
      animals: p.animals,
      villagers: Array.isArray(p.villagers) ? p.villagers : [],
      factories: p.factories ?? {},
      totalSalesGold: p.totalSalesGold ?? 0,
      totalKingdomFoodSent: p.totalKingdomFoodSent ?? 0,
      contractsCompleted: p.contractsCompleted ?? 0,
    };
  } catch {
    return null;
  }
}

function writeSave(d: SavedTycoonData) {
  try {
    localStorage.setItem(FARM_SAVE_KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

interface GrassPatch {
  id: number;
  x: number;
  z: number;
  bites: number;
  maxBites: number;
  growT: number;
  mesh: THREE.Group;
}

interface FarmAnimal {
  id: number;
  species: AnimalSpecies;
  isHelper: boolean;
  golden: boolean;
  sick: boolean;
  rig: AnimalRig;
  x: number;
  z: number;
  yaw: number;
  goalX: number;
  goalZ: number;
  wait: number;
  phase: number;
  hunger: number;
  produceT: number;
  growth: number;
  breedCD: number;
  petCD: number;
  bounce: number;
  eatingT: number;
  barkCD: number;
  tossedVel: THREE.Vector3 | null;
}

interface VillagerWorker {
  id: number;
  role: VillagerRole;
  rig: VillagerRig;
  x: number;
  z: number;
  yaw: number;
  goalX: number;
  goalZ: number;
  phase: number;
  actionCD: number;
}

interface DroppedItem {
  id: number;
  product: ProductId;
  mesh: THREE.Group;
  parachute?: THREE.Group;
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
  collecting: boolean;
  collectT: number;
  startPos: THREE.Vector3;
  vy: number;
  fromAirship?: boolean;
}

interface PredatorEntity {
  id: number;
  species: PredatorSpecies;
  rig: PredatorRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  incomingT: number;
  warningRing: THREE.Mesh;
  clicks: number;
  requiredClicks: number;
  stunT: number;
  targetX: number;
  targetZ: number;
  caged: boolean;
  escapeT: number;
  bounce: number;
}

interface FactorySlotState {
  id: FactoryId;
  pos: THREE.Vector3;
  level: number;
  recipeIndex: number;
  autoCraft: boolean;
  busy: boolean;
  progress: number;
  duration: number;
  batchCount: number;
  overclocked: boolean;
  heat: number;
  rig: FactoryRig | null;
  padMesh: THREE.Mesh;
}

interface AmbientButterfly {
  rig: ButterflyRig;
  centerX: number;
  centerZ: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

interface TreasureChestEntity {
  mesh: THREE.Group;
  x: number;
  z: number;
  ttl: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  gravity: number;
  grow: number;
}

interface WorldPopup {
  id: number;
  pos: THREE.Vector3;
  text: string;
  color: string;
  scale: number;
  age: number;
  life: number;
}

const PARTICLE_GEO = new THREE.SphereGeometry(0.14, 6, 6);

export class FarmFrenzyEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly audio = new FarmAudio();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ro: ResizeObserver;

  private envGroup: THREE.Group | null = null;
  private pastureGroup: THREE.Group | null = null;
  private envWater: THREE.Mesh | null = null;
  private envWaterTex: THREE.CanvasTexture | null = null;
  private envClouds: THREE.Group | null = null;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private cursorRing: THREE.Mesh;

  private wellPos = new THREE.Vector3(0, 0, -10.2);
  private warehousePos = new THREE.Vector3(7.2, 0, 10.4);
  private truckHomePos = new THREE.Vector3(14.8, 0, 10.4);
  private fieldHalfX = 11.0;
  private fieldHalfZ = 7.4;

  private wellRig: WellRig;
  private warehouseRig: WarehouseRig;
  private truckRig: TruckRig;
  private airshipRig: AirshipRig;

  private grass: GrassPatch[] = [];
  private animals: FarmAnimal[] = [];
  private villagers: VillagerWorker[] = [];
  private items: DroppedItem[] = [];
  private predators: PredatorEntity[] = [];
  private factories = new Map<FactoryId, FactorySlotState>();
  private butterflies: AmbientButterfly[] = [];
  private chest: TreasureChestEntity | null = null;
  private particles: Particle[] = [];
  private popups: WorldPopup[] = [];

  private nextId = 1;
  private disposed = false;
  private raf = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private autoSaveT = 0;
  private elapsed = 0;

  // Tycoon Economy, Farm Tier, Seasons & Disasters
  private biome: BiomeId = 'meadow';
  private season: FarmSeason = 'spring';
  private year = 1420;
  private seasonT = 0;
  private weather: FarmWeather = 'clear';
  private disaster: FarmDisaster = 'none';
  private disasterLeft = 0;
  private disasterCD = 36;
  private locustClicksLeft = 0;
  private weatherDropT = 0;

  private farmTier = 1;
  private paused = false;
  private speed: 1 | 2 = 1;

  private gold = 1100;
  private totalSalesGold = 0;
  private totalKingdomFoodSent = 0;
  private contractsCompleted = 0;
  private revenueAccum = 0;

  private water = 20;
  private maxWater = 20;
  private wellRefillT = 0;
  private autoSprinkler = false;
  private sprinklerT = 0;

  private inventory: Partial<Record<ProductId, number>> = {};
  private upgrades: Record<UpgradeId, number> = { ...DEFAULT_UPGRADES };

  private truckBusy = false;
  private truckT = 0;
  private truckDur = 9;
  private truckPayloadGold = 0;
  private truckBonusSync: FarmSyncReward | null = null;

  private airshipBusy = false;
  private airshipT = 0;
  private airshipDrops: ProductId[] = [];
  private airshipDropped = false;

  private combo = 0;
  private comboT = 0;
  private feverCharge = 25;
  private feverActive = false;
  private feverLeft = 0;

  private predatorSpawnT = 26;
  private chestSpawnT = 28;
  private contracts: TradeContract[] = [];
  private contractRefreshT = 0;
  private marketTrend: Partial<Record<ProductId, number>> = {};

  private banner: { title: string; sub: string; color: string; ttl: number } | null = null;

  private camYaw = 0;
  private camPitch = 0.84;
  private camDist = 32;
  private shakeT = 0;
  private shakeMag = 0;
  private isPaintingWater = false;
  private isOrbiting = false;
  private lastOrbitX = 0;
  private lastPaintPos = new THREE.Vector3(999, 0, 999);

  constructor(
    private readonly host: HTMLElement,
    private readonly onHud: (snap: FarmHudSnap) => void,
    private readonly onSyncToKingdom?: (reward: FarmSyncReward) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      44,
      (host.clientWidth || window.innerWidth) / Math.max(1, host.clientHeight || window.innerHeight),
      0.5,
      240,
    );

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.15);
    this.sunLight.position.set(24, 38, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 30;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    this.cursorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.22, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
    );
    this.cursorRing.rotation.x = -Math.PI / 2;
    this.cursorRing.position.y = 0.06;
    this.cursorRing.visible = false;
    this.scene.add(this.cursorRing);

    this.wellRig = createWellRig();
    this.scene.add(this.wellRig.root);

    this.warehouseRig = createWarehouseRig();
    this.scene.add(this.warehouseRig.root);

    this.truckRig = createTruckRig();
    this.scene.add(this.truckRig.root);

    this.airshipRig = createAirshipRig();
    this.airshipRig.root.position.set(-40, 12.5, -2);
    this.airshipRig.root.visible = false;
    this.scene.add(this.airshipRig.root);

    for (const id of FACTORY_ORDER) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.35, 0.14, 18),
        new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.85,
          transparent: true,
          opacity: 0.72,
        }),
      );
      pad.receiveShadow = true;
      this.scene.add(pad);
      this.factories.set(id, {
        id,
        pos: new THREE.Vector3(),
        level: 0,
        recipeIndex: 0,
        autoCraft: false,
        busy: false,
        progress: 0,
        duration: FACTORIES[id].recipes[0].duration,
        batchCount: 1,
        overclocked: false,
        heat: 0,
        rig: null,
        padMesh: pad,
      });
    }

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);

    this.initEmpire();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // ============================================================================
  // EMPIRE INITIALIZATION, EXPANDABLE TIERS & PERSISTENCE
  // ============================================================================

  private initEmpire() {
    this.clearEntities();
    const saved = loadSave();

    if (saved && saved.animals.length > 0) {
      this.biome = saved.biome;
      this.season = saved.season;
      this.year = saved.year;
      this.farmTier = saved.farmTier;
      this.gold = Math.max(120, saved.gold);
      this.inventory = { ...saved.inventory };
      this.upgrades = { ...saved.upgrades };
      this.totalSalesGold = saved.totalSalesGold;
      this.totalKingdomFoodSent = saved.totalKingdomFoodSent;
      this.contractsCompleted = saved.contractsCompleted;

      this.rebuildEnvironmentAndLayout();

      for (const a of saved.animals) {
        this.spawnAnimal(
          a.species,
          (Math.random() - 0.5) * this.fieldHalfX * 1.4,
          (Math.random() - 0.5) * this.fieldHalfZ * 1.4,
          a.growth < 0.95,
          a.golden,
        );
      }
      for (const role of saved.villagers) {
        this.spawnVillager(role);
      }
      for (const fid of FACTORY_ORDER) {
        const fs = saved.factories[fid];
        if (fs && fs.level > 0) {
          this.setFactoryLevel(fid, fs.level);
          const slot = this.factories.get(fid);
          if (slot) {
            slot.recipeIndex = Math.min(FACTORIES[fid].recipes.length - 1, fs.recipeIndex);
            slot.autoCraft = fs.level >= 3 && fs.autoCraft;
          }
        }
      }
      this.showBanner('IMPERIAL FARM RESTORED', `Tier ${this.farmTier} · ${this.season.toUpperCase()} ${this.year}`, '#facc15');
    } else {
      this.biome = 'meadow';
      this.season = 'spring';
      this.year = 1420;
      this.farmTier = 1;
      this.gold = 1150;
      this.upgrades = { ...DEFAULT_UPGRADES };
      this.rebuildEnvironmentAndLayout();

      // Welcoming starter estate!
      this.spawnAnimal('chicken', -3, -1, false, false);
      this.spawnAnimal('chicken', -1.5, 1.5, false, true);
      this.spawnAnimal('duck', 1.8, -1.6, false, false);
      this.spawnAnimal('sheep', 3.4, 1.5, false, false);
      this.spawnAnimal('cow', -4.2, 2.2, false, false);
      this.spawnVillager('waterboy');
      this.setFactoryLevel('eggMill', 1);
      this.setFactoryLevel('bakery', 1);
      this.showBanner('IMPERIAL FARM TYCOON', 'Expand farms, hire villagers, survive seasons & trade with empires!', '#facc15');
    }

    this.maxWater = wellCapacityFor(this.upgrades.well);
    this.water = this.maxWater;
    this.autoSprinkler = this.upgrades.well >= 4;
    this.wellRig.sprinklerArm.visible = this.upgrades.well >= 4;

    // Seed starter grass
    for (let i = 0; i < 6; i++) {
      this.spawnGrassAt((Math.random() - 0.5) * this.fieldHalfX * 1.3, (Math.random() - 0.5) * this.fieldHalfZ * 1.3, true);
    }

    this.rollMarketTrends();
    this.contracts = [];
    for (let i = 0; i < 3; i++) this.spawnContract();

    this.syncWarehouseVisuals();
    this.applySeasonAtmosphere();
    this.syncEstateToKingdom();
    this.persist();
    this.pushHud();
  }

  private rebuildEnvironmentAndLayout() {
    const tier = FARM_TIERS[Math.min(FARM_TIERS.length - 1, this.farmTier - 1)];
    this.fieldHalfX = tier.halfX;
    this.fieldHalfZ = tier.halfZ;
    this.camDist = Math.max(this.camDist, 28 + this.farmTier * 3.4);

    if (this.envGroup) {
      this.scene.remove(this.envGroup);
      this.envGroup = null;
    }
    if (this.pastureGroup) {
      this.scene.remove(this.pastureGroup);
      this.pastureGroup = null;
    }
    for (const bf of this.butterflies) this.scene.remove(bf.rig.root);
    this.butterflies = [];

    const b = BIOMES[this.biome];
    const env = createFarmEnvironment(b);
    this.envGroup = env.group;
    this.envWater = env.waterMesh;
    this.envWaterTex = env.waterTex;
    this.envClouds = env.clouds;
    this.scene.add(this.envGroup);

    this.pastureGroup = createPastureFenceAndSoil(this.fieldHalfX, this.fieldHalfZ, b);
    this.scene.add(this.pastureGroup);

    // Reposition Well, Warehouse, Truck & 6 Factories cleanly around the expanded fence!
    this.wellPos.set(0, 0, -(this.fieldHalfZ + 2.6));
    this.wellRig.root.position.copy(this.wellPos);

    this.warehousePos.set(this.fieldHalfX - 4.2, 0, this.fieldHalfZ + 2.9);
    this.warehouseRig.root.position.copy(this.warehousePos);

    this.truckHomePos.set(this.fieldHalfX + 3.4, 0, this.fieldHalfZ + 2.9);
    if (!this.truckBusy) this.truckRig.root.position.copy(this.truckHomePos);

    const fxOff = this.fieldHalfX + 3.3;
    const fzSpan = Math.min(6.4, this.fieldHalfZ * 0.72);
    const coords: [number, number, number][] = [
      [-fxOff, 0, -fzSpan],
      [-fxOff, 0, 0],
      [-fxOff, 0, fzSpan],
      [fxOff, 0, -fzSpan],
      [fxOff, 0, 0],
      [fxOff, 0, fzSpan],
    ];
    FACTORY_ORDER.forEach((fid, idx) => {
      const slot = this.factories.get(fid)!;
      slot.pos.set(coords[idx][0], coords[idx][1], coords[idx][2]);
      slot.padMesh.position.set(slot.pos.x, 0.05, slot.pos.z);
      if (slot.rig) slot.rig.root.position.copy(slot.pos);
    });

    const bColors = [0xfef08a, 0xf9a8d4, 0x7dd3fc, 0xfdba74, 0xd8b4fe, 0x86efac];
    for (let i = 0; i < 6; i++) {
      const rig = createButterflyRig(bColors[i % bColors.length]);
      this.scene.add(rig.root);
      this.butterflies.push({
        rig,
        centerX: (Math.random() - 0.5) * this.fieldHalfX * 1.4,
        centerZ: (Math.random() - 0.5) * this.fieldHalfZ * 1.4,
        radius: 2.2 + Math.random() * 3.5,
        height: 1.6 + Math.random() * 1.4,
        speed: 0.7 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.applySeasonAtmosphere();
  }

  private applySeasonAtmosphere() {
    const b = BIOMES[this.biome];
    let fogHex = b.fogColor;
    let sunHex = b.sunColor;
    let sunIntensity = 2.15;

    if (this.disaster === 'drought') {
      fogHex = 0xf5c07a;
      sunHex = 0xffa73b;
      sunIntensity = 2.65;
    } else if (this.disaster === 'blizzard' || this.season === 'winter') {
      fogHex = 0xcfe8f7;
      sunHex = 0xe0f2fe;
      sunIntensity = this.disaster === 'blizzard' ? 1.4 : 1.75;
    } else if (this.season === 'autumn') {
      fogHex = 0xf7d7a8;
      sunHex = 0xffd28c;
      sunIntensity = 2.05;
    } else if (this.weather === 'storm') {
      fogHex = 0x7a8fa6;
      sunHex = 0xcbd5e1;
      sunIntensity = 1.3;
    }

    this.scene.background = new THREE.Color(fogHex);
    this.scene.fog = new THREE.FogExp2(fogHex, this.disaster === 'blizzard' ? 0.014 : 0.0075);
    this.sunLight.color.setHex(sunHex);
    this.sunLight.intensity = sunIntensity;
    this.hemiLight.color.setHex(b.skyHorizon);
    this.hemiLight.groundColor.setHex(b.groundHex);
  }

  private persist() {
    const factories: SavedTycoonData['factories'] = {};
    for (const fid of FACTORY_ORDER) {
      const s = this.factories.get(fid);
      if (s && s.level > 0) {
        factories[fid] = { level: s.level, recipeIndex: s.recipeIndex, autoCraft: s.autoCraft };
      }
    }
    writeSave({
      biome: this.biome,
      season: this.season,
      year: this.year,
      farmTier: this.farmTier,
      gold: Math.floor(this.gold),
      inventory: { ...this.inventory },
      upgrades: { ...this.upgrades },
      animals: this.animals
        .filter((a) => !a.tossedVel)
        .map((a) => ({ species: a.species, golden: a.golden, growth: a.growth })),
      villagers: this.villagers.map((v) => v.role),
      factories,
      totalSalesGold: Math.floor(this.totalSalesGold),
      totalKingdomFoodSent: this.totalKingdomFoodSent,
      contractsCompleted: this.contractsCompleted,
    });
  }

  private clearEntities() {
    for (const g of this.grass) this.scene.remove(g.mesh);
    this.grass = [];
    for (const a of this.animals) this.scene.remove(a.rig.root);
    this.animals = [];
    for (const v of this.villagers) this.scene.remove(v.rig.root);
    this.villagers = [];
    for (const it of this.items) this.scene.remove(it.mesh);
    this.items = [];
    for (const pr of this.predators) {
      this.scene.remove(pr.rig.root);
      this.scene.remove(pr.warningRing);
    }
    this.predators = [];
    if (this.chest) {
      this.scene.remove(this.chest.mesh);
      this.chest = null;
    }
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    this.popups = [];
    for (const slot of this.factories.values()) {
      if (slot.rig) {
        this.scene.remove(slot.rig.root);
        slot.rig = null;
      }
      slot.level = 0;
      slot.recipeIndex = 0;
      slot.autoCraft = false;
      slot.busy = false;
      slot.progress = 0;
      slot.overclocked = false;
      slot.heat = 0;
      slot.padMesh.visible = true;
    }
  }

  // ============================================================================
  // PLAYER ACTIONS
  // ============================================================================

  setPaused(p: boolean) {
    this.paused = p;
    this.pushHud();
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.pushHud();
  }

  toggleMute() {
    this.audio.muted = !this.audio.muted;
    this.pushHud();
  }

  toggleAutoSprinkler() {
    if (this.upgrades.well < 4) return;
    this.autoSprinkler = !this.autoSprinkler;
    this.audio.play('well');
    this.pushHud();
  }

  switchBiome(biome: BiomeId) {
    this.biome = biome;
    this.rebuildEnvironmentAndLayout();
    this.showBanner(BIOMES[biome].name.toUpperCase(), BIOMES[biome].subtitle, BIOMES[biome].accentCss);
    this.persist();
    this.pushHud();
  }

  /** Expand the 3D Farm Estate (Tier 1 -> 4) for bigger pastures, larger herds, more villagers & higher revenue! */
  expandFarmEstate() {
    if (this.farmTier >= FARM_TIERS.length) return;
    const next = FARM_TIERS[this.farmTier];
    if (this.gold < next.upgradeCost) {
      this.audio.play('error');
      return;
    }
    this.gold -= next.upgradeCost;
    this.farmTier = next.tier;
    this.rebuildEnvironmentAndLayout();
    this.audio.play('win');
    this.shake(0.35, 0.25);
    this.spawnBurst(new THREE.Vector3(0, 2, 0), 0xfacc15, 28, 6);
    this.showBanner(`FARM EXPANDED: ${next.name.toUpperCase()}!`, `Max ${next.maxLivestock} Animals · +${next.passiveGoldPerMin}g/min Estate Revenue!`, '#4ade80');
    this.syncEstateToKingdom(`FARM ESTATE EXPANDED TO ${next.name.toUpperCase()} — CITIZENS PROSPER!`);
    this.persist();
    this.pushHud();
  }

  hireVillager(role: VillagerRole) {
    const spec = VILLAGERS[role];
    const tier = FARM_TIERS[this.farmTier - 1];
    const cur = this.villagers.filter((v) => v.role === role).length;
    if (cur >= tier.maxVillagersPerRole || cur >= spec.maxCount) {
      this.audio.play('error');
      this.showBanner('VILLAGER CAP REACHED', 'Expand your Farm Estate to hire more villagers!', '#fb923c');
      return;
    }
    const cost = Math.round(spec.cost * Math.pow(1.28, cur));
    if (this.gold < cost) {
      this.audio.play('error');
      return;
    }
    this.gold -= cost;
    const v = this.spawnVillager(role);
    this.audio.play('breed');
    this.spawnBurst(new THREE.Vector3(v.x, 1.2, v.z), spec.tunicHex, 14, 3.8);
    this.addPopup(new THREE.Vector3(v.x, 1.9, v.z), `Hired ${spec.name}!`, spec.color, 1.15);
    this.syncEstateToKingdom();
    this.persist();
    this.pushHud();
  }

  /** Emergency Disaster Counterplay: End Drought / Cure Plague / Disperse Locusts! */
  resolveDisaster() {
    if (this.disaster === 'drought') {
      const cost = 220;
      if (this.gold < cost) { this.audio.play('error'); return; }
      this.gold -= cost;
      this.disaster = 'none';
      this.disasterLeft = 0;
      this.weather = 'rain';
      this.water = this.maxWater;
      for (let i = 0; i < 6; i++) {
        this.spawnGrassAt((Math.random() - 0.5) * this.fieldHalfX * 1.4, (Math.random() - 0.5) * this.fieldHalfZ * 1.4, true);
      }
      this.applySeasonAtmosphere();
      this.audio.play('well');
      this.showBanner('EMERGENCY IRRIGATION SUCCESS!', 'Rain & canals restored your lush meadows!', '#38bdf8');
      this.pushHud();
    } else if (this.disaster === 'plague' || this.animals.some((a) => a.sick)) {
      const cost = 240;
      if (this.gold < cost) { this.audio.play('error'); return; }
      this.gold -= cost;
      this.disaster = 'none';
      this.disasterLeft = 0;
      for (const a of this.animals) {
        if (a.sick) {
          a.sick = false;
          this.spawnBurst(new THREE.Vector3(a.x, 1.0, a.z), 0x4ade80, 10, 3.2);
        }
      }
      this.audio.play('breed');
      this.showBanner('HERD CURED BY APOTHECARY!', 'All livestock are healthy & producing again!', '#4ade80');
      this.pushHud();
    } else if (this.disaster === 'locusts') {
      this.hitLocustSwarm(4);
    } else if (this.disaster === 'blizzard') {
      const cost = 200;
      if (this.gold < cost) { this.audio.play('error'); return; }
      this.gold -= cost;
      this.disaster = 'none';
      this.disasterLeft = 0;
      this.weather = 'clear';
      this.applySeasonAtmosphere();
      this.audio.play('factoryPop');
      this.showBanner('BRAZIERS LIT!', 'Warm bonfires broke the blizzard!', '#f59e0b');
      this.pushHud();
    }
  }

  private hitLocustSwarm(power = 1) {
    if (this.disaster !== 'locusts') return;
    this.locustClicksLeft = Math.max(0, this.locustClicksLeft - power);
    this.audio.play('cageClick', 6 - this.locustClicksLeft);
    this.spawnBurst(new THREE.Vector3(0, 2.5, 0), 0x84cc15, 10, 4.5);
    if (this.locustClicksLeft <= 0) {
      this.disaster = 'none';
      this.disasterLeft = 0;
      this.gold += 180;
      this.audio.play('coin');
      this.showBanner('LOCUST SWARM DISPERSED!', '+180g Harvest Protection Bonus!', '#4ade80');
    }
    this.pushHud();
  }

  activateFever() {
    if (this.feverActive || this.feverCharge < 100) return;
    this.feverActive = true;
    this.feverCharge = 0;
    this.feverLeft = 15;
    this.audio.play('fever');
    this.shake(0.35, 0.25);
    this.showBanner('HARVEST FEVER!', '2× Speed · Auto-Magnet · 1.5× Trade Value (15s)', '#facc15');
    this.spawnBurst(new THREE.Vector3(0, 1.5, 0), 0xfacc15, 22, 6);
    this.pushHud();
  }

  refillWell(free = false) {
    if (this.wellRefillT > 0 || this.water >= this.maxWater) return;
    const baseCost = Math.max(8, 20 - this.upgrades.well * 3);
    const cost = free ? 0 : this.disaster === 'drought' ? baseCost * 2 : baseCost;
    if (this.gold < cost) {
      this.audio.play('error');
      this.addPopup(this.wellPos, `Need ${cost}g`, '#f87171');
      return;
    }
    this.gold -= cost;
    this.wellRefillT = Math.max(0.5, 1.45 - this.upgrades.well * 0.2);
    this.audio.play('well');
    this.spawnBurst(this.wellPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0x38bdf8, 12, 3.6);
    if (!free) this.addPopup(this.wellPos, `-${cost}g Refilling!`, '#38bdf8');
    this.pushHud();
  }

  buyAnimal(species: AnimalSpecies) {
    const isHelper = species === 'cat' || species === 'dog';
    const cost = isHelper ? HELPERS[species].cost : LIVESTOCK[species].cost;
    const tier = FARM_TIERS[this.farmTier - 1];
    if (isHelper) {
      const current = this.animals.filter((a) => a.species === species).length;
      if (current >= HELPERS[species].maxCount) {
        this.audio.play('error');
        return;
      }
    } else if (this.animals.filter((a) => !a.isHelper).length >= tier.maxLivestock) {
      this.audio.play('error');
      this.showBanner('PASTURE FULL!', `Expand Farm Estate above Tier ${this.farmTier} to hold more animals!`, '#fb923c');
      return;
    }
    if (this.gold < cost) {
      this.audio.play('error');
      return;
    }
    this.gold -= cost;
    const x = (Math.random() - 0.5) * this.fieldHalfX * 1.4;
    const z = (Math.random() - 0.5) * this.fieldHalfZ * 1.4;
    const rolledGolden = !isHelper && Math.random() < 0.14;
    const animal = this.spawnAnimal(species, x, z, false, rolledGolden);
    animal.bounce = 1;
    this.playAnimalVoice(species);
    this.spawnBurst(new THREE.Vector3(x, 0.8, z), rolledGolden ? 0xfacc15 : 0xfef08a, rolledGolden ? 20 : 10, rolledGolden ? 4.8 : 3.5);
    this.addPopup(
      new THREE.Vector3(x, 1.4, z),
      rolledGolden
        ? `★ RARE GOLDEN ${LIVESTOCK[species as LivestockSpecies].name}!`
        : `+1 ${isHelper ? HELPERS[species].name : LIVESTOCK[species].name}`,
      rolledGolden ? '#facc15' : '#4ade80',
      rolledGolden ? 1.25 : 1.0,
    );
    if (rolledGolden) this.audio.play('breed');
    this.syncEstateToKingdom();
    this.persist();
    this.pushHud();
  }

  buildOrUpgradeFactory(id: FactoryId) {
    const slot = this.factories.get(id);
    if (!slot) return;
    const spec = FACTORIES[id];
    if (slot.level >= spec.maxLevel) return;
    const cost = slot.level === 0 ? spec.buildCost : Math.round(spec.upgradeBaseCost * Math.pow(1.42, slot.level - 1));
    if (this.gold < cost) {
      this.audio.play('error');
      this.addPopup(slot.pos, `Need ${cost}g`, '#f87171');
      return;
    }
    this.gold -= cost;
    this.setFactoryLevel(id, slot.level + 1);
    this.audio.play('factoryPop');
    this.spawnBurst(slot.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xfacc15, 16, 4.8);
    this.addPopup(
      slot.pos,
      slot.level === 1 ? `${spec.short} Built!` : `${spec.short} Lv.${slot.level}!`,
      '#facc15',
    );
    this.syncEstateToKingdom();
    this.persist();
    this.pushHud();
  }

  setFactoryRecipe(id: FactoryId, recipeIdx: number) {
    const slot = this.factories.get(id);
    if (!slot || slot.level === 0) return;
    const recipes = FACTORIES[id].recipes;
    if (recipeIdx < 0 || recipeIdx >= recipes.length) return;
    slot.recipeIndex = recipeIdx;
    this.audio.play('collect');
    this.persist();
    this.pushHud();
  }

  toggleFactoryAuto(id: FactoryId) {
    const slot = this.factories.get(id);
    if (!slot || slot.level < 3) return;
    slot.autoCraft = !slot.autoCraft;
    this.audio.play('collect');
    this.persist();
    this.pushHud();
  }

  triggerFactory(id: FactoryId, byVillager = false) {
    const slot = this.factories.get(id);
    if (!slot || slot.level === 0) return;

    if (slot.busy) {
      if (byVillager) return;
      slot.progress = Math.min(1, slot.progress + 0.14);
      slot.heat = Math.min(1, slot.heat + 0.28);
      if (!slot.overclocked && slot.heat >= 0.72) {
        slot.overclocked = true;
        this.audio.play('overclock');
        this.addPopup(slot.pos, 'TURBO OVERCLOCK!', '#facc15', 1.15);
      } else {
        this.audio.play('factoryStart');
      }
      this.spawnBurst(slot.pos.clone().add(new THREE.Vector3(0, 2.2, 0.5)), 0xfb923c, 6, 3);
      if (slot.rig) slot.rig.body.scale.set(1.12, 0.88, 1.12);
      this.pushHud();
      return;
    }

    const recipe = FACTORIES[id].recipes[slot.recipeIndex];
    const maxBatch = Math.min(slot.level, this.maxCraftableBatches(recipe.inputs));
    if (maxBatch <= 0) {
      if (!byVillager) {
        this.audio.play('error');
        const missing = recipe.inputs
          .filter((inp) => (this.inventory[inp.product] ?? 0) < inp.qty)
          .map((inp) => PRODUCTS[inp.product].short)
          .join(' + ');
        this.addPopup(slot.pos, `Need ${missing}!`, '#fb7185');
      }
      return;
    }

    for (const inp of recipe.inputs) {
      this.consumeInventory(inp.product, inp.qty * maxBatch);
    }
    this.syncWarehouseVisuals();

    slot.busy = true;
    slot.progress = 0;
    slot.batchCount = maxBatch;
    slot.overclocked = false;
    slot.heat = 0;
    slot.duration = Math.max(2.0, recipe.duration * (1 - (slot.level - 1) * 0.1));
    if (slot.rig) slot.rig.body.scale.set(1.15, 0.85, 1.15);
    this.audio.play('factoryStart');
    if (!byVillager) {
      this.addPopup(slot.pos, `Crafting ×${maxBatch} ${PRODUCTS[recipe.output].short}`, FACTORIES[id].color);
    }
    this.pushHud();
  }

  buyUpgrade(id: UpgradeId) {
    const spec = UPGRADES[id];
    const cur = this.upgrades[id];
    if (cur >= spec.maxLevel) return;
    const cost = spec.costs[cur - 1] ?? 999;
    if (this.gold < cost) {
      this.audio.play('error');
      return;
    }
    this.gold -= cost;
    this.upgrades[id] = cur + 1;
    if (id === 'well') {
      this.maxWater = wellCapacityFor(this.upgrades.well);
      this.water = this.maxWater;
      if (this.upgrades.well >= 4) {
        this.autoSprinkler = true;
        this.wellRig.sprinklerArm.visible = true;
        this.showBanner('AUTO-SPRINKLER UNLOCKED!', 'Your well now waters the meadow automatically!', '#38bdf8');
      }
    }
    this.persist();
    this.audio.play('win');
    this.pushHud();
  }

  orderAirship(product: ProductId, qty: number) {
    const spec = PRODUCTS[product];
    if (!spec.airshipBuyPrice || qty <= 0 || this.airshipBusy) {
      this.audio.play('error');
      return;
    }
    const total = spec.airshipBuyPrice * qty;
    if (this.gold < total) {
      this.audio.play('error');
      return;
    }
    this.gold -= total;
    this.airshipBusy = true;
    this.airshipT = 0;
    this.airshipDropped = false;
    this.airshipDrops = Array.from({ length: qty }, () => product);
    this.airshipRig.root.visible = true;
    this.airshipRig.root.position.set(-36, 12.5, -1);
    this.audio.play('airship');
    this.showBanner('AIRSHIP EXPRESS DISPATCHED!', `Parachuting ${qty}× ${spec.name} onto your farm!`, '#f59e0b');
    this.pushHud();
  }

  collectAllItems() {
    let grabbed = 0;
    for (const it of this.items) {
      if (!it.collecting && this.collectItem(it)) grabbed++;
    }
    if (grabbed > 0) this.pushHud();
    else this.audio.play('error');
  }

  sellViaTruck(selection: Partial<Record<ProductId, number>>, countryId?: KingdomId, barterForResource = false) {
    if (this.truckBusy) {
      this.audio.play('error');
      return;
    }
    const cap = truckCapacityFor(this.upgrades.truck);
    let used = 0;
    let grossGold = 0;
    let totalItems = 0;
    const country = countryId ? COUNTRY_MARKETS.find((c) => c.kingdomId === countryId) : undefined;
    const feverMul = this.feverActive ? 1.5 : 1.0;
    const autumnMul = this.season === 'autumn' ? 1.3 : 1.0;

    const toShip: Array<[ProductId, number]> = [];
    for (const pid of PRODUCT_ORDER) {
      const want = Math.floor(selection[pid] ?? 0);
      const have = this.inventory[pid] ?? 0;
      const qty = Math.min(want, have);
      if (qty <= 0) continue;
      const itemSize = PRODUCTS[pid].storageSize;
      const fit = Math.min(qty, Math.floor((cap - used) / itemSize));
      if (fit <= 0) continue;
      used += fit * itemSize;
      totalItems += fit;
      toShip.push([pid, fit]);

      const demandMul = country?.demands.find((d) => d.product === pid)?.multiplier ?? 1.0;
      const trendMul = this.marketTrend[pid] ?? 1.0;
      grossGold += Math.round(PRODUCTS[pid].basePrice * demandMul * trendMul * feverMul * autumnMul) * fit;
    }

    if (totalItems <= 0) {
      this.audio.play('error');
      return;
    }

    for (const [pid, qty] of toShip) {
      this.consumeInventory(pid, qty);
    }
    this.syncWarehouseVisuals();

    this.truckBusy = true;
    this.truckT = 0;
    this.truckDur = truckDurationFor(this.upgrades.truck);
    this.truckRig.cargo.visible = true;

    if (country && barterForResource) {
      const cashPart = Math.round(grossGold * 0.45);
      const resQty = Math.max(15, Math.round((grossGold / 100) * country.barterQtyPer100g));
      const popGain = Math.max(25, Math.round(grossGold * 0.2));
      this.truckPayloadGold = cashPart;
      this.truckBonusSync = {
        goldDelta: cashPart,
        foodDelta: 0,
        fishDelta: 0,
        woodDelta: country.barterResource === 'wood' ? resQty : 0,
        stoneDelta: country.barterResource === 'stone' ? resQty : 0,
        oreDelta: country.barterResource === 'ore' ? resQty : 0,
        metalDelta: country.barterResource === 'metal' ? resQty : 0,
        unrestDelta: -Math.min(0.08, 0.02 + grossGold / 18000),
        populationDelta: popGain,
        estateSync: this.buildEstateSnapshot(),
        relationBoost: {
          kingdomId: country.kingdomId,
          delta: Math.min(18, 4 + Math.floor(grossGold / 220)),
          reason: `Farm barter export with ${country.short}`,
        },
        headline: `FARM CARAVAN BARTERED WITH ${country.short}: +${resQty} ${country.barterResource.toUpperCase()}, +${cashPart}g & +${popGain} CITIZENS!`,
      };
      this.showBanner(`BARTER CARAVAN → ${country.short}`, `Trading for +${resQty} ${country.barterResource.toUpperCase()} & +${cashPart}g!`, country.color);
    } else if (country) {
      const popGain = Math.max(30, Math.round(grossGold * 0.25));
      this.truckPayloadGold = grossGold;
      this.truckBonusSync = {
        goldDelta: grossGold,
        foodDelta: 0,
        fishDelta: 0,
        woodDelta: 0,
        stoneDelta: 0,
        oreDelta: 0,
        metalDelta: 0,
        unrestDelta: -Math.min(0.08, 0.02 + grossGold / 16000),
        populationDelta: popGain,
        estateSync: this.buildEstateSnapshot(),
        relationBoost: {
          kingdomId: country.kingdomId,
          delta: Math.min(14, 3 + Math.floor(grossGold / 280)),
          reason: `Luxury export sold to ${country.short}`,
        },
        headline: `FARM EXPORTS SOLD TO ${country.short}: +${grossGold}g & +${popGain} CITIZENS PROSPER!`,
      };
      this.showBanner(`EXPORTING TO ${country.short}!`, `Cargo value: +${grossGold.toLocaleString()}g`, country.color);
    } else {
      const popGain = Math.max(20, Math.round(grossGold * 0.18));
      this.truckPayloadGold = grossGold;
      this.truckBonusSync = {
        goldDelta: grossGold,
        foodDelta: 0,
        fishDelta: 0,
        woodDelta: 0,
        stoneDelta: 0,
        oreDelta: 0,
        metalDelta: 0,
        unrestDelta: -Math.min(0.06, 0.015 + grossGold / 20000),
        populationDelta: popGain,
        estateSync: this.buildEstateSnapshot(),
        headline: `FARM MARKET SALE: +${grossGold}g & +${popGain} CITIZENS PROSPER!`,
      };
      this.addPopup(this.truckHomePos, `Truck Departed (${grossGold}g)`, '#4ade80');
    }

    this.audio.play('truck');
    this.pushHud();
  }

  quickSellAll(countryId?: KingdomId) {
    const selection: Partial<Record<ProductId, number>> = {};
    const sorted = [...PRODUCT_ORDER].sort((a, b) => PRODUCTS[b].basePrice - PRODUCTS[a].basePrice);
    for (const pid of sorted) {
      const qty = this.inventory[pid] ?? 0;
      if (qty > 0 && PRODUCTS[pid].category !== 'supply') {
        selection[pid] = qty;
      }
    }
    this.sellViaTruck(selection, countryId);
  }

  fulfillContract(contractId: string) {
    const idx = this.contracts.findIndex((c) => c.id === contractId);
    if (idx < 0) return;
    const contract = this.contracts[idx];
    for (const req of contract.items) {
      if ((this.inventory[req.product] ?? 0) < req.qty) {
        this.audio.play('error');
        return;
      }
    }
    for (const req of contract.items) {
      this.consumeInventory(req.product, req.qty);
    }
    this.syncWarehouseVisuals();

    const goldBonus = Math.round(
      contract.rewardGold * (this.feverActive ? 1.5 : 1) * (this.season === 'autumn' ? 1.25 : 1),
    );
    this.gold += goldBonus;
    this.totalSalesGold += goldBonus;
    this.contractsCompleted++;
    this.feverCharge = Math.min(100, this.feverCharge + 22);
    this.audio.play('trade');
    this.spawnBurst(this.warehousePos.clone().add(new THREE.Vector3(0, 2.5, 0)), 0xfacc15, 20, 5.2);

    const res = contract.rewardResource;
    const popBoost = Math.max(60, Math.round(goldBonus * 0.3));
    const menBoost = Math.max(20, Math.round(goldBonus * 0.08));
    this.onSyncToKingdom?.({
      goldDelta: goldBonus,
      foodDelta: res?.good === 'food' ? res.qty : 0,
      fishDelta: res?.good === 'fish' ? res.qty : 0,
      woodDelta: res?.good === 'wood' ? res.qty : 0,
      stoneDelta: res?.good === 'stone' ? res.qty : 0,
      oreDelta: res?.good === 'ore' ? res.qty : 0,
      metalDelta: res?.good === 'metal' ? res.qty : 0,
      unrestDelta: -0.06,
      populationDelta: popBoost,
      manpowerDelta: menBoost,
      legitimacyDelta: 2,
      estateSync: this.buildEstateSnapshot(),
      relationBoost: {
        kingdomId: contract.kingdomId,
        delta: contract.rewardRelation,
        reason: `Fulfilled ${contract.title}`,
      },
      headline: `EXPORT CONTRACT FOR ${contract.countryName}: +${goldBonus}g, +${popBoost} POP, +${menBoost} MEN & +${contract.rewardRelation} RELATION!`,
    });

    this.showBanner(
      `CONTRACT DELIVERED → ${contract.countryName.toUpperCase()}!`,
      `+${goldBonus.toLocaleString()}g · +${contract.rewardRelation} Diplomacy${res ? ` · +${res.qty} ${res.good.toUpperCase()}` : ''}`,
      contract.color,
    );

    this.contracts.splice(idx, 1);
    this.spawnContract();
    this.persist();
    this.pushHud();
  }

  supplyKingdomWithFood() {
    let totalFood = 0;
    let totalFish = 0;
    let stipendGold = 0;
    let shippedCount = 0;

    for (const pid of PRODUCT_ORDER) {
      const spec = PRODUCTS[pid];
      const qty = this.inventory[pid] ?? 0;
      if (qty <= 0 || spec.kingdomFood <= 0 || spec.category === 'supply') continue;
      this.consumeInventory(pid, qty);
      shippedCount += qty;
      if (pid === 'caviar' || pid === 'caviarTin') totalFish += spec.kingdomFood * qty;
      else totalFood += spec.kingdomFood * qty;
      stipendGold += Math.round(spec.basePrice * 0.45) * qty;
    }

    if (shippedCount <= 0) {
      this.audio.play('error');
      return;
    }

    this.syncWarehouseVisuals();
    this.gold += stipendGold;
    this.totalKingdomFoodSent += totalFood + totalFish;
    this.audio.play('coin');
    this.spawnBurst(this.warehousePos.clone().add(new THREE.Vector3(0, 2, 0)), 0x4ade80, 18, 4.5);

    const totalNourishment = totalFood + totalFish;
    const unrestRelief = -Math.min(0.28, 0.05 + totalNourishment / 1400);
    const popGain = Math.max(40, Math.round(totalNourishment * 1.4));
    const menGain = Math.max(15, Math.round(totalNourishment * 0.32));
    const feastsGain = Math.max(1, Math.floor(totalNourishment / 90));
    const legitGain = totalNourishment >= 150 ? 2 : 1;

    this.onSyncToKingdom?.({
      goldDelta: stipendGold,
      foodDelta: totalFood,
      fishDelta: totalFish,
      woodDelta: 0,
      stoneDelta: 0,
      oreDelta: 0,
      metalDelta: 0,
      unrestDelta: unrestRelief,
      populationDelta: popGain,
      manpowerDelta: menGain,
      feastsDelta: feastsGain,
      legitimacyDelta: legitGain,
      estateSync: this.buildEstateSnapshot(),
      headline: `ROYAL FARM FED THE PEOPLE: +${totalFood} FOOD, +${totalFish} FISH, -${Math.round(-unrestRelief * 100)}% UNREST, +${popGain} POP & +${menGain} MEN!`,
    });

    this.showBanner(
      'KINGDOM & PEOPLE FED!',
      `+${totalFood} Food · -${Math.round(-unrestRelief * 100)}% Unrest · +${popGain} Pop · +${menGain} Men · +${feastsGain} Feasts`,
      '#4ade80',
    );
    this.persist();
    this.pushHud();
  }

  // ============================================================================
  // INTERNAL SPAWNING
  // ============================================================================

  private setFactoryLevel(id: FactoryId, level: number) {
    const slot = this.factories.get(id);
    if (!slot) return;
    slot.level = level;
    if (level > 0 && !slot.rig) {
      slot.rig = createFactoryRig(id);
      slot.rig.root.position.copy(slot.pos);
      slot.rig.root.rotation.y = slot.pos.x < 0 ? Math.PI * 0.28 : -Math.PI * 0.28;
      this.scene.add(slot.rig.root);
      slot.padMesh.visible = false;
    }
    if (slot.rig) {
      slot.rig.levelBadges.forEach((b, i) => {
        b.visible = i < level;
      });
    }
  }

  private spawnGrassAt(x: number, z: number, free = false): boolean {
    if (Math.abs(x) > this.fieldHalfX || Math.abs(z) > this.fieldHalfZ) return false;
    for (const g of this.grass) {
      if (Math.hypot(g.x - x, g.z - z) < 1.35 && g.bites >= g.maxBites - 1) return false;
    }
    if (!free) {
      if (this.water <= 0) {
        this.audio.play('error');
        this.addPopup(this.wellPos, 'Well Empty! Click Well (W)', '#38bdf8');
        return false;
      }
      this.water = Math.max(0, this.water - 1);
    }

    const maxBites = this.season === 'spring' ? 5 : this.disaster === 'drought' ? 2 : 4;
    const mesh = createGrassPatchMesh(BIOMES[this.biome]);
    mesh.position.set(x, 0.01, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(0.08);
    this.scene.add(mesh);

    this.grass.push({
      id: this.nextId++,
      x,
      z,
      bites: maxBites,
      maxBites,
      growT: 0,
      mesh,
    });

    if (!free) {
      this.audio.play('water');
      this.spawnBurst(new THREE.Vector3(x, 0.35, z), 0x38bdf8, 8, 2.8);
    }
    return true;
  }

  private spawnAnimal(species: AnimalSpecies, x: number, z: number, isBaby = false, golden = false): FarmAnimal {
    const isHelper = species === 'cat' || species === 'dog';
    const isGolden = !isHelper && golden;
    const rig = createAnimalRig(species, isGolden);
    const baseScale = isHelper ? 1.0 : LIVESTOCK[species].scale;
    const growth = isBaby ? 0.62 : 1.0;
    rig.root.position.set(x, 0.02, z);
    rig.root.scale.setScalar(baseScale * growth);
    this.scene.add(rig.root);

    const maxH = isHelper ? 100 : LIVESTOCK[species].maxHunger;
    const animal: FarmAnimal = {
      id: this.nextId++,
      species,
      isHelper,
      golden: isGolden,
      sick: false,
      rig,
      x,
      z,
      yaw: Math.random() * Math.PI * 2,
      goalX: x,
      goalZ: z,
      wait: Math.random() * 1.5,
      phase: Math.random() * 6,
      hunger: maxH * 0.85,
      produceT: isHelper ? 999 : LIVESTOCK[species].produceInterval * (0.55 + Math.random() * 0.35),
      growth,
      breedCD: 24 + Math.random() * 14,
      petCD: 0,
      bounce: 0.6,
      eatingT: 0,
      barkCD: 0,
      tossedVel: null,
    };
    this.animals.push(animal);
    return animal;
  }

  private spawnVillager(role: VillagerRole): VillagerWorker {
    const rig = createVillagerRig(role);
    const x = (Math.random() - 0.5) * this.fieldHalfX * 1.1;
    const z = (Math.random() - 0.5) * this.fieldHalfZ * 1.1;
    rig.root.position.set(x, 0.02, z);
    this.scene.add(rig.root);
    const worker: VillagerWorker = {
      id: this.nextId++,
      role,
      rig,
      x,
      z,
      yaw: 0,
      goalX: x,
      goalZ: z,
      phase: Math.random() * 6,
      actionCD: 1.0,
    };
    this.villagers.push(worker);
    return worker;
  }

  private spawnDroppedItem(product: ProductId, x: number, z: number, startY = 0.8, fromAirship = false) {
    const mesh = createProductMesh(product);
    let parachute: THREE.Group | undefined;
    if (fromAirship) {
      parachute = createParachuteRig();
      mesh.add(parachute);
    }
    mesh.position.set(x, startY, z);
    this.scene.add(mesh);
    this.items.push({
      id: this.nextId++,
      product,
      mesh,
      parachute,
      x,
      y: startY,
      z,
      age: 0,
      maxAge: product.startsWith('caged') ? 34 : 28,
      collecting: false,
      collectT: 0,
      startPos: new THREE.Vector3(x, startY, z),
      vy: fromAirship ? -1.5 : 4.2,
      fromAirship,
    });
  }

  private spawnPredator(species: PredatorSpecies) {
    const spec = PREDATORS[species];
    const x = (Math.random() - 0.5) * this.fieldHalfX * 1.4;
    const z = (Math.random() - 0.5) * this.fieldHalfZ * 1.3;
    const rig = createPredatorRig(species);
    const isMole = species === 'mole';
    rig.root.position.set(x, isMole ? -1.4 : 18, z);
    rig.root.scale.setScalar(spec.scale);
    this.scene.add(rig.root);

    const warningRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.45, 24),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
    );
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.set(x, 0.08, z);
    this.scene.add(warningRing);

    const reqClicks = Math.max(2, Math.ceil(spec.clicksToCage / (1 + (this.upgrades.cage - 1) * 0.35)));
    this.predators.push({
      id: this.nextId++,
      species,
      rig,
      x,
      y: isMole ? -1.4 : 18,
      z,
      yaw: Math.random() * Math.PI * 2,
      phase: 0,
      incomingT: isMole ? 1.4 : 2.0,
      warningRing,
      clicks: 0,
      requiredClicks: reqClicks,
      stunT: 0,
      targetX: x,
      targetZ: z,
      caged: false,
      escapeT: 10 + this.upgrades.cage * 3,
      bounce: 0,
    });

    this.showBanner(`${spec.name.toUpperCase()} ATTACK!`, spec.dangerText, '#ef4444');
    this.audio.play('roar');
  }

  private clickPredator(p: PredatorEntity) {
    if (p.incomingT > 0 || p.caged) return;
    p.clicks++;
    p.bounce = 1;
    p.stunT = Math.max(p.stunT, 0.55);

    const ratio = p.clicks / p.requiredClicks;
    const stageCount = p.rig.cageStages.length;
    const shown = Math.min(stageCount, Math.ceil(ratio * stageCount));
    for (let i = 0; i < stageCount; i++) {
      p.rig.cageStages[i].visible = i < shown;
    }

    this.spawnBurst(new THREE.Vector3(p.x, 1.1, p.z), 0xfacc15, 7, 3.8);

    if (p.clicks >= p.requiredClicks) {
      p.caged = true;
      this.audio.play('cageLock');
      this.shake(0.22, 0.16);
      this.bumpCombo();
      this.addPopup(new THREE.Vector3(p.x, 2.0, p.z), 'CAGED! Click to Collect!', '#facc15', 1.2);
    } else {
      this.audio.play('cageClick', p.clicks);
      this.addPopup(new THREE.Vector3(p.x, 1.8, p.z), `${p.requiredClicks - p.clicks} more!`, '#fb923c');
    }
  }

  private collectItem(item: DroppedItem, auto = false): boolean {
    if (item.collecting) return false;
    const spec = PRODUCTS[item.product];
    const cap = warehouseCapacityFor(this.upgrades.warehouse);
    if (this.warehouseUsed() + spec.storageSize > cap) {
      if (!auto) {
        this.audio.play('error');
        this.addPopup(this.warehousePos, 'Warehouse Full! Sell or Upgrade!', '#f87171');
      }
      return false;
    }

    item.collecting = true;
    item.collectT = 0;
    item.startPos.set(item.x, item.y, item.z);

    this.inventory[item.product] = (this.inventory[item.product] ?? 0) + 1;
    this.syncWarehouseVisuals();

    this.bumpCombo();
    this.audio.play('collect', this.combo);
    if (!auto || this.combo % 3 === 0) {
      this.addPopup(
        new THREE.Vector3(item.x, 1.1, item.z),
        `+1 ${spec.short}${this.combo >= 3 ? ` ×${this.combo}` : ''}`,
        spec.color,
        this.combo >= 5 ? 1.15 : 1.0,
      );
    }
    return true;
  }

  private bumpCombo() {
    this.combo++;
    this.comboT = 3.2;
    if (!this.feverActive) {
      this.feverCharge = Math.min(100, this.feverCharge + 5 + Math.min(8, this.combo));
    }
  }

  // ============================================================================
  // MAIN SIMULATION LOOP
  // ============================================================================

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.step(rawDt * this.speed, rawDt);
    }
    this.updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.pushHud();
    }
  };

  private computeRevenuePerMin(): number {
    const tier = FARM_TIERS[this.farmTier - 1];
    let rev = tier.passiveGoldPerMin;
    for (const v of this.villagers) {
      rev += VILLAGERS[v.role].revenuePerMin;
    }
    if (this.season === 'autumn') rev *= 1.25;
    if (this.disaster === 'drought' || this.disaster === 'blizzard') rev *= 0.7;
    if (this.feverActive) rev *= 1.5;
    return Math.round(rev);
  }

  private computeFoodPerMin(): number {
    let food = 0;
    for (const a of this.animals) {
      if (a.isHelper) continue;
      const spec = LIVESTOCK[a.species as LivestockSpecies];
      const prod = PRODUCTS[spec.product];
      const baseFood = prod.kingdomFood > 0 ? prod.kingdomFood : 4;
      food += (baseFood / Math.max(6, spec.produceInterval)) * 22 * (a.golden ? 1.5 : 1);
    }
    for (const s of this.factories.values()) {
      if (s.level > 0) food += s.level * 5;
    }
    return Math.round(food);
  }

  private buildEstateSnapshot(): FarmEstateSnapshot {
    const tier = FARM_TIERS[Math.min(FARM_TIERS.length - 1, this.farmTier - 1)];
    const livestockCount = this.animals.filter((a) => !a.isHelper).length;
    return {
      tier: this.farmTier,
      tierName: tier.name,
      livestockCount,
      villagerCount: this.villagers.length,
      revenuePerMin: this.computeRevenuePerMin(),
      foodPerMin: this.computeFoodPerMin(),
    };
  }

  private syncEstateToKingdom(headline?: string) {
    this.onSyncToKingdom?.({
      goldDelta: 0,
      foodDelta: 0,
      fishDelta: 0,
      woodDelta: 0,
      stoneDelta: 0,
      oreDelta: 0,
      metalDelta: 0,
      estateSync: this.buildEstateSnapshot(),
      headline,
    });
  }

  private step(dt: number, realDt: number) {
    this.elapsed += dt;

    // 1. Passive Estate & Villager Revenue stream!
    const revPerMin = this.computeRevenuePerMin();
    this.revenueAccum += (revPerMin / 60) * dt;
    if (this.revenueAccum >= 5) {
      const payout = Math.floor(this.revenueAccum);
      this.revenueAccum -= payout;
      this.gold += payout;
      this.totalSalesGold += payout;
    }

    // 2. Four Seasons & Dynamic Weather / Disasters!
    this.stepSeasonsAndDisasters(dt);

    // 3. Clouds, Water Caustics & Butterflies
    if (this.envClouds) this.envClouds.position.x = Math.sin(this.elapsed * 0.05) * 9;
    if (this.envWater) this.envWater.position.y = 0.03 + Math.sin(this.elapsed * 2.1) * 0.025;
    if (this.envWaterTex) {
      this.envWaterTex.offset.x += dt * 0.035;
      this.envWaterTex.offset.y += dt * 0.022;
    }
    for (const bf of this.butterflies) {
      bf.phase += dt * bf.speed;
      const bx = bf.centerX + Math.cos(bf.phase) * bf.radius;
      const bz = bf.centerZ + Math.sin(bf.phase * 1.35) * (bf.radius * 0.72);
      const by = bf.height + Math.sin(bf.phase * 3.8) * 0.35;
      bf.rig.root.position.set(bx, by, bz);
      bf.rig.root.rotation.y = Math.atan2(-Math.sin(bf.phase), Math.cos(bf.phase * 1.35));
      const flap = Math.sin(this.elapsed * 18 + bf.phase) * 0.72;
      bf.rig.leftWing.rotation.z = flap;
      bf.rig.rightWing.rotation.z = -flap;
    }

    // 4. Hidden Golden Treasure Chest
    if (this.chest) {
      this.chest.ttl -= dt;
      this.chest.mesh.position.y = 0.04 + Math.sin(this.elapsed * 4) * 0.06;
      if (this.chest.ttl <= 0) {
        this.scene.remove(this.chest.mesh);
        this.chest = null;
      }
    } else {
      this.chestSpawnT -= dt;
      if (this.chestSpawnT <= 0) {
        this.chestSpawnT = 44 + Math.random() * 24;
        const side = Math.random() > 0.5 ? 1 : -1;
        const cx = side * (this.fieldHalfX - 1.2);
        const cz = (Math.random() - 0.5) * this.fieldHalfZ * 1.3;
        const mesh = createTreasureChestMesh();
        mesh.position.set(cx, 0.04, cz);
        this.scene.add(mesh);
        this.chest = { mesh, x: cx, z: cz, ttl: 20 };
        this.audio.play('breed');
        this.addPopup(new THREE.Vector3(cx, 1.8, cz), '★ GOLDEN CHEST! CLICK!', '#facc15', 1.2);
      }
    }

    // 5. Combo, Fever & Banner timers
    if (this.comboT > 0) {
      this.comboT -= realDt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.feverActive) {
      this.feverLeft -= dt;
      if (this.feverLeft <= 0) {
        this.feverActive = false;
        this.feverLeft = 0;
      }
    }
    if (this.banner) {
      this.banner.ttl -= realDt;
      if (this.banner.ttl <= 0) this.banner = null;
    }

    // 6. Well refill & Auto-Sprinkler
    if (this.wellRefillT > 0) {
      this.wellRefillT -= dt;
      this.wellRig.crank.rotation.x += dt * 11;
      this.wellRig.bucket.position.y = 0.9 + Math.sin(this.wellRefillT * 5) * 0.45;
      if (this.wellRefillT <= 0) {
        this.water = this.maxWater;
        this.wellRig.bucket.position.y = 1.5;
      }
    }
    this.wellRig.waterDisc.position.y = 0.35 + (this.water / Math.max(1, this.maxWater)) * 0.65;

    if (this.autoSprinkler && this.upgrades.well >= 4) {
      this.wellRig.sprinklerArm.rotation.y += dt * 6;
      this.sprinklerT -= dt;
      if (this.sprinklerT <= 0) {
        this.sprinklerT = this.disaster === 'drought' ? 3.5 : 2.3;
        if (this.grass.length < 14 + this.farmTier * 4) {
          if (this.water <= 1 && this.wellRefillT <= 0) this.water = this.maxWater;
          const rx = (Math.random() - 0.5) * this.fieldHalfX * 1.65;
          const rz = (Math.random() - 0.5) * this.fieldHalfZ * 1.65;
          this.spawnGrassAt(rx, rz, true);
          this.spawnBurst(new THREE.Vector3(rx, 0.4, rz), 0x38bdf8, 5, 2.2);
        }
      }
    }

    // 7. Grass growth (Drought slowly dries grass!)
    for (let i = this.grass.length - 1; i >= 0; i--) {
      const g = this.grass[i];
      g.growT = Math.min(1, g.growT + dt * 3.8);
      if (this.disaster === 'drought' && Math.random() < dt * 0.09) {
        g.bites--;
      } else if (this.disaster === 'locusts' && Math.random() < dt * 0.25) {
        g.bites--;
        this.spawnBurst(new THREE.Vector3(g.x, 0.5, g.z), 0x84cc15, 3, 2);
      }
      const sizeRatio = (g.bites / g.maxBites) * (0.45 + 0.55 * g.growT);
      const targetScale = Math.max(0.25, sizeRatio);
      g.mesh.scale.set(targetScale, targetScale * (0.94 + Math.sin(this.elapsed * 3 + g.id) * 0.06), targetScale);
      if (g.bites <= 0) {
        this.scene.remove(g.mesh);
        this.grass.splice(i, 1);
      }
    }

    this.stepAnimals(dt);
    this.stepVillagers(dt);
    this.stepPredators(dt);
    this.stepFactories(dt);
    this.stepItems(dt);
    this.stepTruck(dt);
    this.stepAirship(dt);
    this.stepContracts(dt);
    this.stepParticles(realDt);
    this.stepPopups(realDt);

    this.autoSaveT += realDt;
    if (this.autoSaveT >= 6) {
      this.autoSaveT = 0;
      this.persist();
    }
  }

  private stepSeasonsAndDisasters(dt: number) {
    this.seasonT += dt;
    if (this.seasonT >= SEASON_DURATION) {
      this.seasonT = 0;
      const nextIdx = (SEASON_ORDER.indexOf(this.season) + 1) % SEASON_ORDER.length;
      this.season = SEASON_ORDER[nextIdx];
      if (this.season === 'spring') this.year++;
      this.weather = this.season === 'spring' ? 'rain' : this.season === 'winter' ? 'blizzard' : 'clear';
      this.applySeasonAtmosphere();
      const seasonHint: Record<FarmSeason, string> = {
        spring: 'Lush rain auto-waters grass (+25% grazing)!',
        summer: '+20% animal production, watch out for Droughts!',
        autumn: '+30% World Trade & Market Harvest Boom!',
        winter: 'Freezing snow! Winter-hardy herds thrive; Timber Wolves prowl!',
      };
      this.showBanner(`${this.season.toUpperCase()} · YEAR ${this.year}`, seasonHint[this.season], '#38bdf8');
    }

    // Active disaster countdown
    if (this.disaster !== 'none') {
      this.disasterLeft -= dt;
      if (this.disasterLeft <= 0) {
        this.disaster = 'none';
        this.weather = 'clear';
        this.applySeasonAtmosphere();
        this.showBanner('SKIES CLEARED', 'The farm crisis has passed!', '#4ade80');
      }
    } else {
      this.disasterCD -= dt;
      if (this.disasterCD <= 0) {
        this.disasterCD = 48 + Math.random() * 28;
        this.triggerSeasonalDanger();
      }
    }

    // Spring gentle rain occasionally sprouts free grass!
    if (this.weather === 'rain' && Math.random() < dt * 0.22 && this.grass.length < 14) {
      this.spawnGrassAt((Math.random() - 0.5) * this.fieldHalfX * 1.6, (Math.random() - 0.5) * this.fieldHalfZ * 1.6, true);
    }

    // Visual 3D Weather Particles (Rain, Snow Blizzard, or Swirling Locusts!)
    this.weatherDropT -= dt;
    if (this.weatherDropT <= 0) {
      this.weatherDropT = 0.08;
      if (this.weather === 'rain' || this.weather === 'storm') {
        this.spawnWeatherDrop(0x7dd3fc, -14);
      } else if (this.season === 'winter' || this.disaster === 'blizzard') {
        this.spawnWeatherDrop(0xf8fafc, -4.5);
      } else if (this.disaster === 'locusts') {
        this.spawnWeatherDrop(0x84cc15, -1.5, true);
      }
    }
  }

  private spawnWeatherDrop(hex: number, vy: number, swirl = false) {
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    const m = new THREE.Mesh(PARTICLE_GEO, mat);
    m.scale.setScalar(swirl ? 0.9 : 0.55);
    m.position.set(
      (Math.random() - 0.5) * this.fieldHalfX * 2.2,
      swirl ? 1.5 + Math.random() * 4 : 14,
      (Math.random() - 0.5) * this.fieldHalfZ * 2.2,
    );
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3(swirl ? (Math.random() - 0.5) * 8 : -1.2, vy, swirl ? (Math.random() - 0.5) * 8 : 0.6),
      age: 0,
      life: 1.2,
      gravity: 0,
      grow: 0,
    });
  }

  private triggerSeasonalDanger() {
    const r = Math.random();
    if (this.season === 'summer' || r < 0.32) {
      this.disaster = 'drought';
      this.weather = 'drought';
      this.disasterLeft = 30;
      this.water = Math.min(this.water, 4);
      this.applySeasonAtmosphere();
      this.audio.play('roar');
      this.showBanner('SEVERE DROUGHT!', 'Grass withers & well costs 2×! Camels/Goats resist or use Emergency Irrigation!', '#f59e0b');
    } else if (this.season === 'winter' && r < 0.72) {
      this.disaster = 'blizzard';
      this.weather = 'blizzard';
      this.disasterLeft = 28;
      this.applySeasonAtmosphere();
      this.audio.play('roar');
      this.showBanner('ARCTIC BLIZZARD!', 'Animals get hungry faster & Wolves prowl! Light Braziers or rely on Winter herds!', '#38bdf8');
      this.spawnPredator('wolf');
    } else if (r < 0.68) {
      this.disaster = 'locusts';
      this.disasterLeft = 24;
      this.locustClicksLeft = 6;
      this.audio.play('roar');
      this.showBanner('LOCUST SWARM!', 'Swarm devouring grass! Click the Emergency Disperse button or pasture!', '#84cc15');
    } else {
      // Herd Plague: infect up to 3 livestock
      const healthy = this.animals.filter((a) => !a.isHelper && !a.sick);
      if (healthy.length > 0) {
        this.disaster = 'plague';
        this.disasterLeft = 34;
        const count = Math.min(3, healthy.length);
        for (let i = 0; i < count; i++) {
          healthy[i].sick = true;
        }
        this.audio.play('roar');
        this.showBanner('HERD PLAGUE OUTBREAK!', `${count} animals fell ill! Call Farm Apothecary to cure them!`, '#a855f7');
      }
    }
  }

  private stepVillagers(dt: number) {
    for (const v of this.villagers) {
      if (v.actionCD > 0) v.actionCD -= dt;
      const spd = v.role === 'guard' ? 6.8 : v.role === 'harvester' ? 6.0 : 4.6;
      let busyTarget = false;

      if (v.role === 'waterboy') {
        // Auto-refill well if low, and water dry pasture spots!
        if (this.water <= 2 && this.wellRefillT <= 0) {
          v.goalX = this.wellPos.x;
          v.goalZ = this.wellPos.z + 2.2;
          busyTarget = true;
          if (Math.hypot(v.x - v.goalX, v.z - v.goalZ) < 1.5 && v.actionCD <= 0) {
            this.refillWell(true);
            v.actionCD = 2.0;
          }
        } else if (this.grass.length < 10 + this.farmTier * 3 && v.actionCD <= 0) {
          if (Math.hypot(v.x - v.goalX, v.z - v.goalZ) < 1.2) {
            this.spawnGrassAt(v.x, v.z, true);
            this.spawnBurst(new THREE.Vector3(v.x, 0.5, v.z), 0x38bdf8, 6, 2.2);
            v.actionCD = this.disaster === 'drought' ? 3.8 : 2.6;
            v.goalX = (Math.random() - 0.5) * this.fieldHalfX * 1.6;
            v.goalZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.6;
          }
          busyTarget = true;
        }
      } else if (v.role === 'harvester') {
        const cap = warehouseCapacityFor(this.upgrades.warehouse);
        const used = this.warehouseUsed();
        const item = this.items.find((it) => !it.collecting && used + PRODUCTS[it.product].storageSize <= cap);
        if (item) {
          v.goalX = item.x;
          v.goalZ = item.z;
          busyTarget = true;
          if (Math.hypot(v.x - item.x, v.z - item.z) < 1.35) {
            this.collectItem(item, true);
          }
        }
      } else if (v.role === 'artisan') {
        // Walk to idle built factories with ready ingredients & start crafting!
        if (v.actionCD <= 0) {
          for (const slot of this.factories.values()) {
            if (slot.level > 0 && !slot.busy) {
              const recipe = FACTORIES[slot.id].recipes[slot.recipeIndex];
              if (this.maxCraftableBatches(recipe.inputs) > 0) {
                v.goalX = slot.pos.x * 0.78;
                v.goalZ = slot.pos.z;
                busyTarget = true;
                if (Math.hypot(v.x - v.goalX, v.z - v.goalZ) < 2.2) {
                  this.triggerFactory(slot.id, true);
                  v.actionCD = 1.6;
                }
                break;
              }
            }
          }
        }
      } else if (v.role === 'merchant') {
        // Auto-sell surplus when warehouse reaches 78% full!
        const cap = warehouseCapacityFor(this.upgrades.warehouse);
        if (!this.truckBusy && this.warehouseUsed() >= cap * 0.78 && v.actionCD <= 0) {
          const bestCountry = COUNTRY_MARKETS[Math.floor(Math.random() * COUNTRY_MARKETS.length)].kingdomId;
          this.quickSellAll(bestCountry);
          v.actionCD = 6.0;
        }
      } else if (v.role === 'guard') {
        // Intercept active predators or disperse locusts!
        const threat = this.predators.find((p) => !p.caged && p.incomingT <= 0);
        if (threat) {
          v.goalX = threat.x;
          v.goalZ = threat.z;
          busyTarget = true;
          if (Math.hypot(v.x - threat.x, v.z - threat.z) < 2.1 && v.actionCD <= 0) {
            threat.stunT = Math.max(threat.stunT, 1.4);
            this.clickPredator(threat);
            v.actionCD = 1.05;
          }
        } else if (this.disaster === 'locusts' && v.actionCD <= 0) {
          this.hitLocustSwarm(1);
          v.actionCD = 1.8;
        }
      }

      const dx = v.goalX - v.x;
      const dz = v.goalZ - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.5) {
        const stepD = Math.min(dist, spd * dt);
        v.x += (dx / dist) * stepD;
        v.z += (dz / dist) * stepD;
        v.yaw = Math.atan2(dx, dz);
        v.phase += dt * 11;
        v.rig.root.position.set(v.x, 0.02, v.z);
        v.rig.root.rotation.y = v.yaw;
        v.rig.leftLeg.rotation.x = Math.sin(v.phase) * 0.65;
        v.rig.rightLeg.rotation.x = -Math.sin(v.phase) * 0.65;
        v.rig.leftArm.rotation.x = -Math.sin(v.phase) * 0.55;
        v.rig.rightArm.rotation.x = Math.sin(v.phase) * 0.45;
      } else if (!busyTarget) {
        v.goalX = (Math.random() - 0.5) * this.fieldHalfX * 1.45;
        v.goalZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.45;
      }
    }
  }

  private stepAnimals(dt: number) {
    const feverMul = this.feverActive ? 1.85 : 1.0;
    const summerMul = this.season === 'summer' ? 1.2 : 1.0;

    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      if (a.tossedVel) {
        a.rig.root.position.addScaledVector(a.tossedVel, dt);
        a.tossedVel.y -= 18 * dt;
        a.rig.root.rotation.z += dt * 7;
        a.rig.root.rotation.x += dt * 4;
        if (a.rig.root.position.y < -4 || Math.abs(a.rig.root.position.x) > 38) {
          this.scene.remove(a.rig.root);
          this.animals.splice(i, 1);
        }
        continue;
      }

      if (a.growth < 1) a.growth = Math.min(1, a.growth + dt * 0.035);
      const baseScale = a.isHelper ? 1.0 : LIVESTOCK[a.species as LivestockSpecies].scale;
      if (a.bounce > 0) a.bounce = Math.max(0, a.bounce - dt * 3.2);
      const squash = 1 + Math.sin(a.bounce * Math.PI) * 0.22;
      a.rig.root.scale.set(
        baseScale * a.growth * (2 - squash),
        baseScale * a.growth * squash,
        baseScale * a.growth * (2 - squash),
      );

      if (a.species === 'cat') this.stepCat(a, dt);
      else if (a.species === 'dog') this.stepDog(a, dt);
      else this.stepLivestock(a, dt, feverMul * summerMul);
    }
  }

  private stepLivestock(a: FarmAnimal, dt: number, prodMul: number) {
    const spec = LIVESTOCK[a.species as LivestockSpecies];
    // Drought & Winter affect hunger unless animal is adapted!
    let hungerDrain = 1.0;
    if (this.disaster === 'drought' && !spec.droughtProof) hungerDrain *= 1.55;
    if ((this.season === 'winter' || this.disaster === 'blizzard') && !spec.winterHardiness) hungerDrain *= 1.3;
    if (spec.droughtProof && this.disaster === 'drought') hungerDrain *= 0.45;

    a.hunger = Math.max(0, a.hunger - dt * hungerDrain);
    if (a.eatingT > 0) a.eatingT -= dt;
    if (a.petCD > 0) a.petCD -= dt;
    if (a.rig.goldenHalo) a.rig.goldenHalo.rotation.z += dt * 1.5;

    if (a.hunger <= 0) {
      this.addPopup(new THREE.Vector3(a.x, 1.4, a.z), `${spec.name} starved!`, '#ef4444');
      this.spawnBurst(new THREE.Vector3(a.x, 0.8, a.z), 0x94a3b8, 10, 2.5);
      this.scene.remove(a.rig.root);
      const idx = this.animals.indexOf(a);
      if (idx >= 0) this.animals.splice(idx, 1);
      return;
    }

    let targetGrass: GrassPatch | null = null;
    if (a.hunger < spec.maxHunger * 0.62 && this.grass.length > 0) {
      let bestD = Infinity;
      for (const g of this.grass) {
        if (g.bites <= 0) continue;
        const d = Math.hypot(g.x - a.x, g.z - a.z);
        if (d < bestD) { bestD = d; targetGrass = g; }
      }
    }

    if (targetGrass) {
      a.goalX = targetGrass.x;
      a.goalZ = targetGrass.z;
      const dist = Math.hypot(targetGrass.x - a.x, targetGrass.z - a.z);
      if (dist < 1.05) {
        if (a.eatingT <= 0) {
          targetGrass.bites--;
          a.hunger = Math.min(spec.maxHunger, a.hunger + spec.maxHunger * 0.5);
          a.eatingT = 1.1;
          a.bounce = 0.7;
          this.spawnBurst(new THREE.Vector3(a.x, 0.4, a.z), BIOMES[this.biome].grassTipHex, 6, 2.2);
        }
      } else {
        this.moveAnimalToward(a, a.goalX, a.goalZ, spec.speed * 1.25, dt);
      }
    } else {
      const dist = Math.hypot(a.goalX - a.x, a.goalZ - a.z);
      if (dist > 0.6) {
        this.moveAnimalToward(a, a.goalX, a.goalZ, spec.speed, dt);
      } else {
        a.wait -= dt;
        a.rig.head.rotation.x = Math.sin(this.elapsed * 3.5 + a.id) * 0.16;
        if (a.wait <= 0) {
          a.wait = 1.5 + Math.random() * 2.5;
          a.goalX = (Math.random() - 0.5) * this.fieldHalfX * 1.75;
          a.goalZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.75;
        }
      }
    }

    if (a.eatingT > 0) a.rig.head.rotation.x = 0.55 + Math.sin(this.elapsed * 14) * 0.16;

    // Sick animals stop producing until cured!
    if (!a.sick && a.hunger > spec.maxHunger * 0.25 && a.growth >= 0.9) {
      const goldenMul = a.golden ? 1.6 : 1.0;
      a.produceT -= dt * prodMul * goldenMul;
      if (a.produceT <= 0) {
        a.produceT = spec.produceInterval * (0.9 + Math.random() * 0.22);
        a.bounce = 1;
        this.playAnimalVoice(a.species);
        const dropCount = a.golden ? 2 : 1;
        for (let d = 0; d < dropCount; d++) {
          this.spawnDroppedItem(
            spec.product,
            a.x + (Math.random() - 0.5) * 0.9,
            a.z + (Math.random() - 0.5) * 0.9,
          );
        }
        if (a.golden) this.spawnBurst(new THREE.Vector3(a.x, 1.0, a.z), 0xfacc15, 8, 3.2);
      }
    }

    // Love / Breeding mechanic
    const tier = FARM_TIERS[this.farmTier - 1];
    if (!a.sick && a.growth >= 1 && a.hunger > spec.maxHunger * 0.72) {
      a.breedCD -= dt;
      if (a.breedCD <= 0) {
        a.breedCD = 36 + Math.random() * 20;
        const livestockCount = this.animals.filter((x) => !x.isHelper).length;
        if (livestockCount < tier.maxLivestock) {
          const mate = this.animals.find(
            (other) =>
              other.id !== a.id &&
              other.species === a.species &&
              !other.sick &&
              other.growth >= 1 &&
              other.hunger > spec.maxHunger * 0.6 &&
              Math.hypot(other.x - a.x, other.z - a.z) < 4.8,
          );
          if (mate) {
            const bx = (a.x + mate.x) * 0.5;
            const bz = (a.z + mate.z) * 0.5;
            const babyGold = a.golden || mate.golden ? Math.random() < 0.45 : Math.random() < 0.14;
            this.spawnAnimal(a.species, bx, bz, true, babyGold);
            this.audio.play('breed');
            this.spawnBurst(new THREE.Vector3(bx, 1.2, bz), babyGold ? 0xfacc15 : 0xf472b6, 16, 4.0);
            this.addPopup(
              new THREE.Vector3(bx, 1.8, bz),
              babyGold ? `★ Golden Baby ${spec.name}!` : `Baby ${spec.name}!`,
              babyGold ? '#facc15' : '#f472b6',
              1.18,
            );
          }
        }
      }
    }
  }

  private stepCat(a: FarmAnimal, dt: number) {
    const spd = 6.2 * (1 + (this.upgrades.catSpeed - 1) * 0.3) * (this.feverActive ? 1.4 : 1);
    let best: DroppedItem | null = null;
    let bestScore = -1;
    const cap = warehouseCapacityFor(this.upgrades.warehouse);
    const used = this.warehouseUsed();

    for (const it of this.items) {
      if (it.collecting) continue;
      if (used + PRODUCTS[it.product].storageSize > cap) continue;
      const dist = Math.hypot(it.x - a.x, it.z - a.z);
      const score = PRODUCTS[it.product].basePrice / (1 + dist * 0.4);
      if (score > bestScore) { bestScore = score; best = it; }
    }

    if (best) {
      if (Math.hypot(best.x - a.x, best.z - a.z) < 1.15) {
        if (this.collectItem(best, true)) {
          a.bounce = 0.8;
          this.audio.play('meow');
        }
      } else {
        this.moveAnimalToward(a, best.x, best.z, spd, dt);
      }
    } else {
      const d = Math.hypot(a.goalX - a.x, a.goalZ - a.z);
      if (d > 0.7) this.moveAnimalToward(a, a.goalX, a.goalZ, 2.8, dt);
      else {
        a.wait -= dt;
        if (a.wait <= 0) {
          a.wait = 2.0 + Math.random() * 2;
          a.goalX = (Math.random() - 0.5) * this.fieldHalfX * 1.4;
          a.goalZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.4;
        }
      }
    }
  }

  private stepDog(a: FarmAnimal, dt: number) {
    if (a.barkCD > 0) a.barkCD -= dt;
    const spd = 7.4 * (1 + (this.upgrades.dogGuard - 1) * 0.2);

    let threat: PredatorEntity | null = null;
    let bestD = Infinity;
    for (const p of this.predators) {
      if (p.caged || p.incomingT > 0) continue;
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d < bestD) { bestD = d; threat = p; }
    }

    if (threat) {
      if (bestD < 2.2) {
        threat.stunT = Math.max(threat.stunT, 0.8 + this.upgrades.dogGuard * 0.35);
        a.yaw = Math.atan2(threat.x - a.x, threat.z - a.z);
        a.rig.root.rotation.y = a.yaw;
        if (a.barkCD <= 0) {
          a.barkCD = Math.max(0.7, 1.4 - this.upgrades.dogGuard * 0.2);
          a.bounce = 0.9;
          this.audio.play('bark');
          this.spawnBurst(new THREE.Vector3(threat.x, 1.2, threat.z), 0xfacc15, 7, 3.2);
          if (this.upgrades.dogGuard >= 2) this.clickPredator(threat);
        }
      } else {
        this.moveAnimalToward(a, threat.x, threat.z, spd, dt);
      }
    } else {
      const d = Math.hypot(a.goalX - a.x, a.goalZ - a.z);
      if (d > 0.8) this.moveAnimalToward(a, a.goalX, a.goalZ, 3.2, dt);
      else {
        a.wait -= dt;
        if (a.wait <= 0) {
          a.wait = 2.0 + Math.random() * 2;
          a.goalX = (Math.random() - 0.5) * this.fieldHalfX * 1.4;
          a.goalZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.4;
        }
      }
    }
  }

  private moveAnimalToward(a: FarmAnimal, tx: number, tz: number, speed: number, dt: number) {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return;

    const targetYaw = Math.atan2(dx, dz);
    const diff = Math.atan2(Math.sin(targetYaw - a.yaw), Math.cos(targetYaw - a.yaw));
    a.yaw += Math.max(-dt * 8, Math.min(dt * 8, diff));

    const stepDist = Math.min(dist, speed * dt);
    a.x = Math.max(-this.fieldHalfX, Math.min(this.fieldHalfX, a.x + (dx / dist) * stepDist));
    a.z = Math.max(-this.fieldHalfZ, Math.min(this.fieldHalfZ, a.z + (dz / dist) * stepDist));

    a.phase += dt * (4 + speed * 2.2);
    const hop = a.species === 'bee' ? Math.sin(this.elapsed * 7 + a.id) * 0.25 : Math.abs(Math.sin(a.phase)) * 0.14;
    a.rig.root.position.set(a.x, 0.02 + hop, a.z);
    a.rig.root.rotation.y = a.yaw;

    a.rig.legs.forEach((leg, idx) => {
      leg.rotation.x = Math.sin(a.phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.65;
    });
    if (a.rig.wings) {
      const freq = a.species === 'bee' ? 4.5 : 1.4;
      const flap = Math.sin(a.phase * freq) * 0.55;
      a.rig.wings[0].rotation.z = 0.25 + flap;
      a.rig.wings[1].rotation.z = -0.25 - flap;
    }
    if (a.rig.tail) {
      a.rig.tail.rotation.y = Math.sin(a.phase * 1.6) * 0.45;
    }
  }

  private stepPredators(dt: number) {
    this.predatorSpawnT -= dt;
    if (this.predatorSpawnT <= 0 && this.predators.length < 2) {
      this.predatorSpawnT = 26 + Math.random() * 14;
      const pool: PredatorSpecies[] =
        this.season === 'winter'
          ? ['wolf', 'wolf', 'bear', 'fox']
          : this.season === 'autumn'
            ? ['boar', 'fox', 'bear', 'wolf']
            : this.biome === 'savannah'
              ? ['lion', 'boar', 'mole', 'fox']
              : ['bear', 'wolf', 'boar', 'fox', 'mole', 'lion'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.spawnPredator(pick);
    }

    for (let i = this.predators.length - 1; i >= 0; i--) {
      const p = this.predators[i];
      const spec = PREDATORS[p.species];

      if (p.bounce > 0) p.bounce = Math.max(0, p.bounce - dt * 5);
      const bScale = 1 + Math.sin(p.bounce * Math.PI) * 0.18;
      p.rig.root.scale.set(spec.scale * bScale, spec.scale * (2 - bScale), spec.scale * bScale);

      if (p.incomingT > 0) {
        p.incomingT -= dt;
        p.warningRing.scale.setScalar(0.85 + Math.sin(this.elapsed * 16) * 0.22);
        p.y = p.species === 'mole' ? -1.4 * Math.max(0, p.incomingT / 1.4) : 18 * Math.pow(Math.max(0, p.incomingT / 2.0), 1.6);
        p.rig.root.position.set(p.x, p.y, p.z);
        if (p.incomingT <= 0) {
          p.y = 0.02;
          p.rig.root.position.y = 0.02;
          p.warningRing.visible = false;
          this.shake(0.32, 0.28);
          this.spawnBurst(new THREE.Vector3(p.x, 0.5, p.z), 0xa8a29e, 16, 5.2);
          this.audio.play('roar');
        }
        continue;
      }

      if (p.caged) {
        p.escapeT -= dt;
        p.rig.root.rotation.z = Math.sin(this.elapsed * 18) * (p.escapeT < 3.5 ? 0.12 : 0.02);
        if (p.escapeT <= 0) {
          p.caged = false;
          p.clicks = 0;
          p.escapeT = 10 + this.upgrades.cage * 3;
          p.rig.cageStages.forEach((s) => (s.visible = false));
          p.rig.root.rotation.z = 0;
          this.audio.play('roar');
          this.addPopup(new THREE.Vector3(p.x, 1.8, p.z), 'BROKE FREE!', '#ef4444');
        }
        continue;
      }

      if (p.stunT > 0) {
        p.stunT -= dt;
        p.rig.head.rotation.y = Math.sin(this.elapsed * 22) * 0.35;
        continue;
      }

      if (p.species === 'mole' || p.species === 'boar') {
        const g = this.grass[0];
        if (g) {
          p.targetX = g.x;
          p.targetZ = g.z;
          if (Math.hypot(g.x - p.x, g.z - p.z) < 1.25) {
            g.bites = 0;
            this.spawnBurst(new THREE.Vector3(g.x, 0.4, g.z), 0x78350f, 10, 3);
            this.addPopup(new THREE.Vector3(g.x, 1.2, g.z), 'Grass Trampled!', '#fb923c');
          }
        }
      } else {
        let prey: FarmAnimal | null = null;
        let bestD = Infinity;
        for (const a of this.animals) {
          if (a.isHelper || a.tossedVel || a.species === 'bee') continue;
          // Shire War Stallions intimidate Wolves & Foxes!
          if ((p.species === 'wolf' || p.species === 'fox') && a.species === 'horse') continue;
          const d = Math.hypot(a.x - p.x, a.z - p.z);
          if (d < bestD) { bestD = d; prey = a; }
        }
        if (prey) {
          p.targetX = prey.x;
          p.targetZ = prey.z;
          if (bestD < 1.45) {
            prey.tossedVel = new THREE.Vector3((prey.x - p.x) * 8, 12.5, (prey.z - p.z) * 8);
            this.audio.play('roar');
            this.shake(0.25, 0.22);
            this.addPopup(new THREE.Vector3(prey.x, 1.8, prey.z), 'TOSSED!', '#ef4444');
          }
        } else if (Math.hypot(p.targetX - p.x, p.targetZ - p.z) < 1) {
          p.targetX = (Math.random() - 0.5) * this.fieldHalfX * 1.5;
          p.targetZ = (Math.random() - 0.5) * this.fieldHalfZ * 1.5;
        }
      }

      const dx = p.targetX - p.x;
      const dz = p.targetZ - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.2) {
        const stepDist = Math.min(dist, spec.speed * dt);
        p.x = Math.max(-this.fieldHalfX, Math.min(this.fieldHalfX, p.x + (dx / dist) * stepDist));
        p.z = Math.max(-this.fieldHalfZ, Math.min(this.fieldHalfZ, p.z + (dz / dist) * stepDist));
        p.yaw = Math.atan2(dx, dz);
        p.phase += dt * 9;
        p.rig.root.position.set(p.x, 0.02 + Math.abs(Math.sin(p.phase)) * 0.18, p.z);
        p.rig.root.rotation.y = p.yaw;
        p.rig.legs.forEach((leg, idx) => {
          leg.rotation.x = Math.sin(p.phase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.72;
        });
      }
    }
  }

  private stepFactories(dt: number) {
    const feverMul = this.feverActive ? 2.0 : 1.0;
    const artisanCount = this.villagers.filter((v) => v.role === 'artisan').length;
    const artisanMul = 1 + artisanCount * 0.18;

    for (const slot of this.factories.values()) {
      if (!slot.rig || slot.level === 0) continue;
      slot.rig.body.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10));
      slot.rig.levelBadges.forEach((b, i) => {
        if (b.visible) b.rotation.y = this.elapsed * 2 + i;
      });

      if (!slot.busy) {
        slot.rig.progressRing.visible = false;
        slot.rig.glowLight.intensity = 0;
        if (slot.rig.spinner) {
          if (slot.id === 'eggMill') slot.rig.spinner.rotation.z += dt * 0.4;
          else slot.rig.spinner.rotation.x += dt * 0.35;
        }
        if (slot.level >= 3 && slot.autoCraft) {
          const recipe = FACTORIES[slot.id].recipes[slot.recipeIndex];
          if (this.maxCraftableBatches(recipe.inputs) > 0) this.triggerFactory(slot.id, true);
        }
        continue;
      }

      const speedBoost = (slot.overclocked ? 1.55 : 1.0) * feverMul * artisanMul;
      slot.progress += (dt * speedBoost) / Math.max(0.5, slot.duration);
      slot.heat = Math.max(0, slot.heat - dt * 0.14);

      const pulse = 1 + Math.sin(this.elapsed * 14) * 0.045;
      slot.rig.body.scale.set(pulse, 1 / pulse, pulse);
      if (slot.rig.spinner) {
        if (slot.id === 'eggMill') slot.rig.spinner.rotation.z += dt * 4.5 * speedBoost;
        else slot.rig.spinner.rotation.x += dt * 5.2 * speedBoost;
      }
      slot.rig.progressRing.visible = true;
      slot.rig.progressRing.scale.setScalar(0.55 + slot.progress * 0.55);
      slot.rig.glowLight.intensity = 1.6 + Math.sin(this.elapsed * 10) * 0.5;

      if (Math.random() < dt * 4.5) {
        this.spawnSmoke(slot.pos.clone().add(slot.rig.smokeOrigin), slot.overclocked ? 0xfbbf24 : 0xf1f5f9);
      }

      if (slot.progress >= 1) {
        const recipe = FACTORIES[slot.id].recipes[slot.recipeIndex];
        const totalOut = recipe.outputQty * slot.batchCount;
        slot.busy = false;
        slot.progress = 0;
        slot.overclocked = false;
        slot.heat = 0;
        slot.rig.body.scale.set(1.22, 0.8, 1.22);

        const outDirX = slot.pos.x < 0 ? 1 : -1;
        for (let k = 0; k < totalOut; k++) {
          const ox = slot.pos.x + outDirX * (3.1 + (k % 2) * 0.9);
          const oz = slot.pos.z + (k - (totalOut - 1) * 0.5) * 0.95;
          this.spawnDroppedItem(recipe.output, ox, oz, 1.6);
        }
        this.audio.play('factoryPop');
        this.spawnBurst(slot.pos.clone().add(new THREE.Vector3(outDirX * 2.4, 1.5, 0)), 0xfacc15, 12, 4);
        this.addPopup(slot.pos, `+${totalOut} ${PRODUCTS[recipe.output].short}!`, '#4ade80', 1.1);
      }
    }
  }

  private stepItems(dt: number) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (this.feverActive && !it.collecting && it.age > 0.35) {
        this.collectItem(it, true);
      }

      if (it.collecting) {
        it.collectT += dt * 2.8;
        const u = Math.min(1, it.collectT);
        const arc = Math.sin(u * Math.PI) * 4.5;
        it.mesh.position.lerpVectors(it.startPos, this.warehousePos, u);
        it.mesh.position.y += arc;
        it.mesh.scale.setScalar(1 - u * 0.55);
        it.mesh.rotation.y += dt * 10;
        if (u >= 1) {
          this.scene.remove(it.mesh);
          this.items.splice(i, 1);
        }
        continue;
      }

      it.age += dt;
      if (it.y > 0.04 || it.vy > 0) {
        it.y += it.vy * dt;
        it.vy -= (it.fromAirship ? 1.8 : 16) * dt;
        if (it.parachute) it.parachute.rotation.z = Math.sin(this.elapsed * 4.5 + it.id) * 0.22;
        if (it.y <= 0.04) {
          it.y = 0.04;
          it.vy = Math.abs(it.vy) > 2.2 && !it.fromAirship ? Math.abs(it.vy) * 0.35 : 0;
          it.fromAirship = false;
          if (it.parachute) {
            it.mesh.remove(it.parachute);
            it.parachute = undefined;
            this.spawnBurst(new THREE.Vector3(it.x, 0.5, it.z), 0xfef3c7, 8, 2.5);
          }
        }
      }
      it.mesh.position.set(it.x, it.y + Math.sin(this.elapsed * 3.5 + it.id) * 0.07, it.z);
      it.mesh.rotation.y += dt * 1.4;

      if (it.age > it.maxAge - 5) it.mesh.visible = Math.floor(this.elapsed * 10) % 2 === 0;
      if (it.age >= it.maxAge) {
        this.scene.remove(it.mesh);
        this.items.splice(i, 1);
      }
    }
  }

  private stepTruck(dt: number) {
    if (!this.truckBusy) return;
    this.truckT += dt;
    const u = Math.min(1, this.truckT / this.truckDur);
    if (u < 0.5) {
      const d = u / 0.5;
      this.truckRig.root.position.set(this.truckHomePos.x, 0, this.truckHomePos.z + d * 28);
      this.truckRig.root.rotation.y = 0;
      this.truckRig.cargo.visible = true;
    } else {
      const d = (u - 0.5) / 0.5;
      this.truckRig.root.position.set(this.truckHomePos.x, 0, this.truckHomePos.z + (1 - d) * 28);
      this.truckRig.root.rotation.y = Math.PI;
      this.truckRig.cargo.visible = false;
    }
    for (const w of this.truckRig.wheels) w.rotation.x += dt * 12;

    if (u >= 1) {
      this.truckBusy = false;
      this.truckRig.root.position.copy(this.truckHomePos);
      this.truckRig.root.rotation.y = 0;

      const earned = this.truckPayloadGold;
      this.gold += earned;
      this.totalSalesGold += earned;
      this.truckPayloadGold = 0;
      this.audio.play('coin');
      this.spawnBurst(this.truckHomePos.clone().add(new THREE.Vector3(0, 2, 0)), 0xfacc15, 22, 5.4);
      this.addPopup(this.truckHomePos, `+${earned.toLocaleString()}g!`, '#facc15', 1.3);

      if (this.truckBonusSync) {
        this.onSyncToKingdom?.(this.truckBonusSync);
        this.truckBonusSync = null;
      }
      this.persist();
    }
  }

  private stepAirship(dt: number) {
    if (!this.airshipBusy) return;
    this.airshipT += dt;
    const u = Math.min(1, this.airshipT / 6.2);
    this.airshipRig.root.position.set(-36 + u * 72, 12.0 + Math.sin(this.elapsed * 2.5) * 0.45, -1);
    this.airshipRig.root.rotation.y = Math.PI / 2;
    this.airshipRig.propeller.rotation.z += dt * 24;

    if (!this.airshipDropped && u >= 0.48) {
      this.airshipDropped = true;
      for (const pid of this.airshipDrops) {
        this.spawnDroppedItem(pid, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, 10.5, true);
      }
      this.airshipDrops = [];
      this.audio.play('collect');
    }
    if (u >= 1) {
      this.airshipBusy = false;
      this.airshipRig.root.visible = false;
    }
  }

  private stepContracts(dt: number) {
    for (let i = this.contracts.length - 1; i >= 0; i--) {
      this.contracts[i].timeLeft -= dt;
      if (this.contracts[i].timeLeft <= 0) this.contracts.splice(i, 1);
    }
    this.contractRefreshT -= dt;
    if (this.contracts.length < 3 && this.contractRefreshT <= 0) {
      this.contractRefreshT = 5;
      this.spawnContract();
    }
  }

  private spawnContract() {
    const pool = COUNTRY_MARKETS.filter((c) => !this.contracts.some((ex) => ex.kingdomId === c.kingdomId));
    const country = (pool.length ? pool : COUNTRY_MARKETS)[Math.floor(Math.random() * (pool.length || COUNTRY_MARKETS.length))];
    const goodsPool: ProductId[] = [
      'cupcake', 'cheese', 'cloth', 'feastCake', 'smokedHam', 'caviarTin',
      'banquetPlatter', 'royalGarment', 'honey', 'saddle', 'cagedBear', 'cagedWolf',
    ];
    const preferred = country.demands.map((d) => d.product);
    const pick1 = preferred[Math.floor(Math.random() * preferred.length)] ?? goodsPool[0];
    const qty1 = PRODUCTS[pick1].basePrice > 350 ? 2 : 3;
    const items: Array<{ product: ProductId; qty: number }> = [{ product: pick1, qty: qty1 }];
    if (Math.random() < 0.5) {
      const alt = goodsPool.filter((p) => p !== pick1);
      const pick2 = alt[Math.floor(Math.random() * alt.length)];
      items.push({ product: pick2, qty: PRODUCTS[pick2].basePrice > 300 ? 1 : 2 });
    }
    const baseSum = items.reduce((s, it) => s + PRODUCTS[it.product].basePrice * it.qty, 0);
    const rewardGold = Math.round(baseSum * 1.9);
    const resQty = Math.max(20, Math.round((rewardGold / 100) * country.barterQtyPer100g * 0.7));

    this.contracts.push({
      id: `ctr-${this.nextId++}`,
      kingdomId: country.kingdomId,
      countryName: country.name,
      emblem: country.emblem,
      color: country.color,
      title: `${country.short} Royal Order`,
      items,
      rewardGold,
      rewardRelation: 10 + Math.floor(rewardGold / 350),
      rewardResource: { good: country.barterResource, qty: resQty },
      timeLeft: 145,
      maxTime: 145,
    });
  }

  private rollMarketTrends() {
    this.marketTrend = {};
    for (const pid of PRODUCT_ORDER) {
      this.marketTrend[pid] = 0.92 + Math.random() * 0.34;
    }
  }

  private stepParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= p.gravity * dt;
      const u = p.age / p.life;
      p.mesh.scale.setScalar(Math.max(0.01, (1 - u) * (1 + p.grow * u)));
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private stepPopups(dt: number) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      pop.pos.y += dt * 1.45;
      if (pop.age >= pop.life) this.popups.splice(i, 1);
    }
  }

  private spawnBurst(origin: THREE.Vector3, hex: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: hex });
      const m = new THREE.Mesh(PARTICLE_GEO, mat);
      m.position.copy(origin);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * speed, Math.sin(ang) * spd),
        age: 0,
        life: 0.45 + Math.random() * 0.35,
        gravity: 11,
        grow: 0,
      });
    }
  }

  private spawnSmoke(origin: THREE.Vector3, hex: number) {
    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.65 });
    const m = new THREE.Mesh(PARTICLE_GEO, mat);
    m.position.copy(origin);
    m.scale.setScalar(1.6);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 1.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.5),
      age: 0,
      life: 1.1,
      gravity: -0.4,
      grow: 2.2,
    });
  }

  private addPopup(pos: THREE.Vector3, text: string, color: string, scale = 1.0) {
    this.popups.push({
      id: this.nextId++,
      pos: pos.clone().add(new THREE.Vector3(0, 0.8, 0)),
      text,
      color,
      scale,
      age: 0,
      life: 1.15,
    });
    if (this.popups.length > 26) this.popups.shift();
  }

  private showBanner(title: string, sub: string, color: string) {
    this.banner = { title, sub, color, ttl: 3.6 };
  }

  private shake(dur: number, mag: number) {
    this.shakeT = Math.max(this.shakeT, dur);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private updateCamera(dt: number) {
    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const s = this.shakeMag * (this.shakeT / 0.35);
      sx = (Math.random() - 0.5) * s;
      sy = (Math.random() - 0.5) * s;
    }
    const cx = Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const cy = Math.sin(this.camPitch) * this.camDist;
    const cz = Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(cx + sx, cy + sy, cz + 2.0);
    this.camera.lookAt(0, 0.4, 0.6);
  }

  // ============================================================================
  // INPUT HANDLING
  // ============================================================================

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private rayToGround(): THREE.Vector3 | null {
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out) ? out : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (e.button === 2) {
      this.isOrbiting = true;
      this.lastOrbitX = e.clientX;
      return;
    }
    if (e.button !== 0 || this.paused) return;

    this.updatePointer(e);
    const groundPt = this.rayToGround();
    if (!groundPt) return;

    // 0. Golden Treasure Chest
    if (this.chest && Math.hypot(this.chest.x - groundPt.x, this.chest.z - groundPt.z) < 2.1) {
      const cx = this.chest.x;
      const cz = this.chest.z;
      this.scene.remove(this.chest.mesh);
      this.chest = null;
      const bonusGold = 200 + Math.floor(Math.random() * 260);
      this.gold += bonusGold;
      this.feverCharge = Math.min(100, this.feverCharge + 40);
      this.inventory.spice = (this.inventory.spice ?? 0) + 1;
      this.inventory.flour = (this.inventory.flour ?? 0) + 1;
      this.syncWarehouseVisuals();
      this.audio.play('win');
      this.shake(0.2, 0.14);
      this.spawnBurst(new THREE.Vector3(cx, 1.0, cz), 0xfacc15, 24, 5.5);
      this.addPopup(new THREE.Vector3(cx, 1.8, cz), `+${bonusGold}g · +Flour/Spice · +40% Fever!`, '#facc15', 1.25);
      this.persist();
      this.pushHud();
      return;
    }

    // 1. Click Predators
    for (let i = this.predators.length - 1; i >= 0; i--) {
      const p = this.predators[i];
      if (p.incomingT > 0) continue;
      if (Math.hypot(p.x - groundPt.x, p.z - groundPt.z) < 2.2) {
        if (p.caged) {
          const prod = PREDATORS[p.species].product;
          const cap = warehouseCapacityFor(this.upgrades.warehouse);
          if (this.warehouseUsed() + PRODUCTS[prod].storageSize <= cap) {
            this.inventory[prod] = (this.inventory[prod] ?? 0) + 1;
            this.syncWarehouseVisuals();
            this.scene.remove(p.rig.root);
            this.scene.remove(p.warningRing);
            this.predators.splice(i, 1);
            this.bumpCombo();
            this.audio.play('collect', this.combo);
            this.addPopup(new THREE.Vector3(p.x, 1.8, p.z), `+1 ${PRODUCTS[prod].name}!`, '#facc15', 1.2);
            this.pushHud();
          } else {
            this.audio.play('error');
            this.addPopup(this.warehousePos, 'Warehouse Full!', '#f87171');
          }
        } else {
          this.clickPredator(p);
          this.pushHud();
        }
        return;
      }
    }

    // 2. Collect dropped items
    let collectedAny = false;
    for (const it of this.items) {
      if (it.collecting) continue;
      if (Math.hypot(it.x - groundPt.x, it.z - groundPt.z) < 1.9) {
        if (this.collectItem(it)) collectedAny = true;
      }
    }
    if (collectedAny) {
      this.pushHud();
      return;
    }

    // 3. Stone Well
    if (Math.hypot(groundPt.x - this.wellPos.x, groundPt.z - this.wellPos.z) < 2.7) {
      this.refillWell();
      return;
    }

    // 4. Factories (built -> craft/overclock, pad -> build)
    for (const slot of this.factories.values()) {
      if (Math.hypot(groundPt.x - slot.pos.x, groundPt.z - slot.pos.z) < 2.8) {
        if (slot.level > 0) this.triggerFactory(slot.id);
        else this.buildOrUpgradeFactory(slot.id);
        return;
      }
    }

    // 5. Truck Quick-Sell
    if (Math.hypot(groundPt.x - this.truckHomePos.x, groundPt.z - this.truckHomePos.z) < 3.1 && !this.truckBusy) {
      this.quickSellAll();
      return;
    }

    // 5b. Petting Animals (+32% speed)
    for (const a of this.animals) {
      if (a.isHelper || a.tossedVel || a.petCD > 0 || a.sick) continue;
      if (Math.hypot(a.x - groundPt.x, a.z - groundPt.z) < 1.15) {
        const spec = LIVESTOCK[a.species as LivestockSpecies];
        if (a.hunger > spec.maxHunger * 0.38) {
          a.petCD = 5.5;
          a.bounce = 1;
          a.produceT = Math.max(0.15, a.produceT - spec.produceInterval * 0.32);
          a.breedCD = Math.max(1, a.breedCD - 6);
          this.playAnimalVoice(a.species);
          this.spawnBurst(new THREE.Vector3(a.x, 1.2, a.z), 0xf472b6, 9, 3.0);
          this.addPopup(new THREE.Vector3(a.x, 1.7, a.z), '♥ LOVED! +32% SPEED', '#f472b6');
          this.pushHud();
          return;
        }
      }
    }

    // 6. Water soil OR swat Locusts!
    if (Math.abs(groundPt.x) <= this.fieldHalfX && Math.abs(groundPt.z) <= this.fieldHalfZ) {
      if (this.disaster === 'locusts') {
        this.hitLocustSwarm(1);
      }
      this.isPaintingWater = true;
      this.lastPaintPos.copy(groundPt);
      this.spawnGrassAt(groundPt.x, groundPt.z);
      this.pushHud();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isOrbiting) {
      const dx = e.clientX - this.lastOrbitX;
      this.lastOrbitX = e.clientX;
      this.camYaw = Math.max(-0.55, Math.min(0.55, this.camYaw - dx * 0.0045));
      return;
    }
    this.updatePointer(e);
    const pt = this.rayToGround();
    if (!pt) {
      this.cursorRing.visible = false;
      return;
    }

    const onField = Math.abs(pt.x) <= this.fieldHalfX && Math.abs(pt.z) <= this.fieldHalfZ;
    this.cursorRing.visible = onField;
    if (onField) this.cursorRing.position.set(pt.x, 0.06, pt.z);

    if (this.isPaintingWater && !this.paused && onField) {
      for (const it of this.items) {
        if (!it.collecting && Math.hypot(it.x - pt.x, it.z - pt.z) < 1.85) {
          this.collectItem(it);
        }
      }
      if (Math.hypot(pt.x - this.lastPaintPos.x, pt.z - this.lastPaintPos.z) >= 1.7) {
        this.lastPaintPos.copy(pt);
        this.spawnGrassAt(pt.x, pt.z);
      }
    }
  };

  private onPointerUp = () => {
    this.isPaintingWater = false;
    this.isOrbiting = false;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.camDist = Math.max(20, Math.min(50, this.camDist + Math.sign(e.deltaY) * 1.8));
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.code === 'KeyW') this.refillWell();
    else if (e.code === 'KeyC') this.collectAllItems();
    else if (e.code === 'KeyS') this.quickSellAll();
    else if (e.code === 'Space') {
      e.preventDefault();
      if (this.feverCharge >= 100 && !this.feverActive) this.activateFever();
      else this.setPaused(!this.paused);
    }
  };

  // ============================================================================
  // HELPERS & HUD SNAPSHOT
  // ============================================================================

  private warehouseUsed(): number {
    let total = 0;
    for (const pid of PRODUCT_ORDER) {
      const qty = this.inventory[pid] ?? 0;
      if (qty > 0) total += qty * PRODUCTS[pid].storageSize;
    }
    return total;
  }

  private consumeInventory(pid: ProductId, qty: number) {
    const next = Math.max(0, (this.inventory[pid] ?? 0) - qty);
    if (next === 0) delete this.inventory[pid];
    else this.inventory[pid] = next;
  }

  private maxCraftableBatches(inputs: ReadonlyArray<{ product: ProductId; qty: number }>): number {
    let maxB = 99;
    for (const inp of inputs) {
      const have = this.inventory[inp.product] ?? 0;
      maxB = Math.min(maxB, Math.floor(have / inp.qty));
    }
    return maxB;
  }

  private syncWarehouseVisuals() {
    const ratio = this.warehouseUsed() / Math.max(1, warehouseCapacityFor(this.upgrades.warehouse));
    const shown = Math.ceil(ratio * this.warehouseRig.crates.length);
    this.warehouseRig.crates.forEach((c, idx) => {
      c.visible = idx < shown;
    });
  }

  private playAnimalVoice(species: AnimalSpecies) {
    switch (species) {
      case 'chicken':
      case 'duck':
      case 'ostrich':
      case 'penguin':
      case 'bee':
        this.audio.play('cluck');
        break;
      case 'cow':
      case 'yak':
      case 'camel':
      case 'horse':
        this.audio.play('moo');
        break;
      case 'sheep':
      case 'goat':
        this.audio.play('baa');
        break;
      case 'pig':
        this.audio.play('oink');
        break;
      case 'cat':
        this.audio.play('meow');
        break;
      case 'dog':
        this.audio.play('bark');
        break;
    }
  }

  private projectToScreen(pos: THREE.Vector3): { x: number; y: number } | null {
    const v = pos.clone().project(this.camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * 100,
      y: (-v.y * 0.5 + 0.5) * 100,
    };
  }

  private pushHud() {
    const animalCounts: Record<AnimalSpecies, number> = {
      chicken: 0, duck: 0, sheep: 0, goat: 0, cow: 0, pig: 0,
      bee: 0, ostrich: 0, penguin: 0, camel: 0, horse: 0, yak: 0,
      cat: 0, dog: 0,
    };
    let livestockCount = 0;
    let goldenAnimalCount = 0;
    let sickAnimalCount = 0;
    const animalStatuses: AnimalStatusSnap[] = [];

    for (const a of this.animals) {
      if (a.tossedVel) continue;
      animalCounts[a.species]++;
      if (a.isHelper) continue;
      livestockCount++;
      if (a.golden) goldenAnimalCount++;
      if (a.sick) sickAnimalCount++;
      const spec = LIVESTOCK[a.species as LivestockSpecies];
      const hungerRatio = Math.max(0, Math.min(1, a.hunger / spec.maxHunger));
      const hungry = hungerRatio < 0.38;
      const produceRatio = Math.max(0, Math.min(1, 1 - a.produceT / spec.produceInterval));
      const isBaby = a.growth < 0.95;
      if (!hungry && !a.sick && !a.golden && !isBaby && produceRatio < 0.72) continue;
      const pt = this.projectToScreen(new THREE.Vector3(a.x, 1.55 * spec.scale, a.z));
      if (!pt) continue;
      animalStatuses.push({
        id: a.id,
        x: pt.x,
        y: pt.y,
        hungry,
        sick: a.sick,
        hungerRatio,
        produceRatio,
        golden: a.golden,
        isBaby,
      });
    }

    const villagerCounts: Record<VillagerRole, number> = {
      waterboy: 0, harvester: 0, artisan: 0, merchant: 0, guard: 0,
    };
    for (const v of this.villagers) villagerCounts[v.role]++;

    const factorySnaps = {} as Record<FactoryId, ActiveFactorySnap>;
    for (const fid of FACTORY_ORDER) {
      const s = this.factories.get(fid)!;
      const recipe = FACTORIES[fid].recipes[s.recipeIndex];
      factorySnaps[fid] = {
        id: fid,
        level: s.level,
        recipeIndex: s.recipeIndex,
        autoCraft: s.autoCraft,
        busy: s.busy,
        progress: s.progress,
        batchCount: s.batchCount,
        overclocked: s.overclocked,
        heat: s.heat,
        canStart: s.level > 0 && !s.busy && this.maxCraftableBatches(recipe.inputs) > 0,
      };
    }

    const popups: FloatingPopupSnap[] = [];
    for (const pop of this.popups) {
      const pt = this.projectToScreen(pop.pos);
      if (!pt) continue;
      popups.push({
        id: pop.id,
        x: pt.x,
        y: pt.y,
        text: pop.text,
        color: pop.color,
        scale: pop.scale,
        alpha: Math.max(0, 1 - pop.age / pop.life),
      });
    }

    const predatorAlerts: PredatorAlertSnap[] = [];
    for (const pr of this.predators) {
      const pt = this.projectToScreen(new THREE.Vector3(pr.x, Math.max(1.8, pr.y + 1.8), pr.z));
      if (!pt) continue;
      predatorAlerts.push({
        id: pr.id,
        species: pr.species,
        name: pr.caged ? `COLLECT ${PREDATORS[pr.species].name}` : PREDATORS[pr.species].name,
        x: pt.x,
        y: pt.y,
        clicksLeft: pr.caged ? 0 : Math.max(0, pr.requiredClicks - pr.clicks),
        totalClicks: pr.requiredClicks,
        incoming: pr.incomingT > 0,
      });
    }

    const landmarkLabels: LandmarkLabelSnap[] = [];
    const wellPt = this.projectToScreen(this.wellPos.clone().add(new THREE.Vector3(0, 4.2, 0)));
    if (wellPt) {
      landmarkLabels.push({
        id: 'well',
        x: wellPt.x,
        y: wellPt.y,
        title: this.autoSprinkler ? 'WELL · AUTO' : 'STONE WELL',
        sub: `${this.water}/${this.maxWater} Water`,
        accent: this.water <= 2 ? '#ef4444' : '#38bdf8',
        ready: this.water <= 2,
      });
    }
    const barnPt = this.projectToScreen(this.warehousePos.clone().add(new THREE.Vector3(0, 4.4, 0)));
    if (barnPt) {
      const used = this.warehouseUsed();
      const cap = warehouseCapacityFor(this.upgrades.warehouse);
      landmarkLabels.push({
        id: 'warehouse',
        x: barnPt.x,
        y: barnPt.y,
        title: 'WAREHOUSE',
        sub: `${used}/${cap}`,
        accent: used >= cap ? '#ef4444' : '#f59e0b',
      });
    }
    const truckPt = this.projectToScreen(this.truckRig.root.position.clone().add(new THREE.Vector3(0, 2.6, 0)));
    if (truckPt && !this.truckBusy) {
      landmarkLabels.push({
        id: 'truck',
        x: truckPt.x,
        y: truckPt.y,
        title: 'TRADE TRUCK',
        sub: 'Click to Sell',
        accent: '#4ade80',
      });
    }
    for (const fid of FACTORY_ORDER) {
      const s = this.factories.get(fid)!;
      const pt = this.projectToScreen(s.pos.clone().add(new THREE.Vector3(0, s.level > 0 ? 4.3 : 1.1, 0)));
      if (!pt) continue;
      const spec = FACTORIES[fid];
      const snap = factorySnaps[fid];
      landmarkLabels.push({
        id: `fac-${fid}`,
        x: pt.x,
        y: pt.y,
        title: s.level === 0 ? `BUILD ${spec.short.toUpperCase()}` : `${spec.short.toUpperCase()} Lv.${s.level}`,
        sub:
          s.level === 0
            ? `${spec.buildCost}g`
            : snap.busy
              ? `${snap.overclocked ? 'TURBO ' : ''}${Math.round(snap.progress * 100)}%`
              : snap.canStart
                ? 'READY! CLICK'
                : s.autoCraft
                  ? 'AUTO ON'
                  : 'Idle',
        accent: spec.color,
        ready: snap.canStart,
      });
    }

    const tier = FARM_TIERS[this.farmTier - 1];
    this.onHud({
      biome: this.biome,
      biomeName: BIOMES[this.biome].name,
      season: this.season,
      year: this.year,
      weather: this.weather,
      disaster: this.disaster,
      disasterLeft: Math.max(0, Math.ceil(this.disasterLeft)),
      farmTier: this.farmTier,
      farmTierName: tier.name,
      livestockCount,
      livestockCap: tier.maxLivestock,
      revenuePerMin: this.computeRevenuePerMin(),
      paused: this.paused,
      speed: this.speed,
      gold: Math.floor(this.gold),
      totalSalesGold: Math.floor(this.totalSalesGold),
      totalKingdomFoodSent: this.totalKingdomFoodSent,
      contractsCompleted: this.contractsCompleted,
      water: this.water,
      maxWater: this.maxWater,
      wellRefilling: this.wellRefillT > 0,
      autoSprinkler: this.autoSprinkler,
      warehouseUsed: this.warehouseUsed(),
      warehouseCap: warehouseCapacityFor(this.upgrades.warehouse),
      inventory: { ...this.inventory },
      truckBusy: this.truckBusy,
      truckProgress: this.truckBusy ? Math.min(1, this.truckT / this.truckDur) : 0,
      truckPayloadGold: this.truckPayloadGold,
      truckCapacity: truckCapacityFor(this.upgrades.truck),
      airshipBusy: this.airshipBusy,
      airshipProgress: this.airshipBusy ? Math.min(1, this.airshipT / 6.2) : 0,
      combo: this.combo,
      feverCharge: Math.round(this.feverCharge),
      feverActive: this.feverActive,
      feverLeft: Math.max(0, this.feverLeft),
      animalCounts,
      villagerCounts,
      factories: factorySnaps,
      upgrades: { ...this.upgrades },
      contracts: this.contracts.map((c) => ({ ...c })),
      marketTrend: { ...this.marketTrend },
      popups,
      predatorAlerts,
      animalStatuses,
      landmarkLabels,
      goldenAnimalCount,
      sickAnimalCount,
      chestActive: !!this.chest,
      locustClicksLeft: this.locustClicksLeft,
      banner: this.banner ? { title: this.banner.title, sub: this.banner.sub, color: this.banner.color } : null,
      soundMuted: this.audio.muted,
    });
  }

  dispose() {
    if (this.disposed) return;
    // Settle any in-transit truck shipment so closing Farm Frenzy never loses goods or gold!
    if (this.truckBusy) {
      this.truckBusy = false;
      const earned = this.truckPayloadGold;
      this.gold += earned;
      this.totalSalesGold += earned;
      this.truckPayloadGold = 0;
      if (this.truckBonusSync) {
        this.onSyncToKingdom?.(this.truckBonusSync);
        this.truckBonusSync = null;
      }
    }
    this.syncEstateToKingdom();
    this.persist();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    this.clearEntities();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.host) {
      this.host.removeChild(dom);
    }
  }
}
