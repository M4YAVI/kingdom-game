import * as THREE from 'three';
import { Forge } from '../wars/forge';
import { getBiomeTextures } from './farmTextures';
import {
  FACTORIES,
  PRODUCTS,
  VILLAGERS,
  type AnimalSpecies,
  type BiomeSpec,
  type FactoryId,
  type PredatorSpecies,
  type ProductId,
  type VillagerRole,
} from './farmTypes';

/** Shared warm PBR material for vertex-colored Forge meshes. */
const FARM_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.62,
  metalness: 0.08,
  side: THREE.DoubleSide,
});

const SHINY_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.3,
  metalness: 0.25,
  side: THREE.DoubleSide,
});

export interface AnimalRig {
  root: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  legs: THREE.Mesh[];
  wings?: [THREE.Mesh, THREE.Mesh];
  tail?: THREE.Mesh;
  shadow: THREE.Mesh;
  goldenHalo?: THREE.Mesh;
}

export interface ButterflyRig {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
}

export interface VillagerRig {
  root: THREE.Group;
  body: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
}

export interface PredatorRig extends AnimalRig {
  cageStages: THREE.Group[];
}

export interface FactoryRig {
  root: THREE.Group;
  body: THREE.Group;
  spinner: THREE.Object3D | null;
  progressRing: THREE.Mesh;
  glowLight: THREE.PointLight;
  smokeOrigin: THREE.Vector3;
  levelBadges: THREE.Mesh[];
}

export interface WellRig {
  root: THREE.Group;
  crank: THREE.Object3D;
  bucket: THREE.Object3D;
  waterDisc: THREE.Mesh;
  sprinklerArm: THREE.Object3D;
}

export interface WarehouseRig {
  root: THREE.Group;
  crates: THREE.Mesh[];
}

export interface TruckRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  cargo: THREE.Group;
}

export interface AirshipRig {
  root: THREE.Group;
  propeller: THREE.Object3D;
}

interface AnimalGeoPack {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
  wing?: THREE.BufferGeometry;
  tail?: THREE.BufferGeometry;
  headPos: [number, number, number];
  legPositions: Array<[number, number, number]>;
  wingPositions?: [[number, number, number], [number, number, number]];
  tailPos?: [number, number, number];
  shadowRadius: number;
}

const animalCache = new Map<AnimalSpecies | PredatorSpecies, AnimalGeoPack>();
const productCache = new Map<ProductId, THREE.BufferGeometry>();

function addEyes(f: Forge, xOff: number, y: number, z: number, r = 0.04) {
  for (const s of [-1, 1]) {
    f.oval(0xffffff, [s * xOff, y, z], [r * 1.35, r * 1.35, r * 0.9], undefined, 8);
    f.oval(0x111827, [s * xOff, y, z + r * 0.65], [r * 0.78, r * 0.78, r * 0.55], undefined, 8);
    f.oval(0xffffff, [s * xOff + s * r * 0.25, y + r * 0.25, z + r * 1.05], [r * 0.28, r * 0.28, r * 0.25], undefined, 6);
  }
}

function buildAnimalPack(kind: AnimalSpecies | PredatorSpecies): AnimalGeoPack {
  const cached = animalCache.get(kind);
  if (cached) return cached;

  const bf = new Forge();
  const hf = new Forge();
  const lf = new Forge();
  let wf: Forge | null = null;
  let tf: Forge | null = null;

  let headPos: [number, number, number] = [0, 0.8, 0.5];
  let legPositions: Array<[number, number, number]> = [
    [-0.2, 0.45, 0.3],
    [0.2, 0.45, 0.3],
    [-0.2, 0.45, -0.3],
    [0.2, 0.45, -0.3],
  ];
  let wingPositions: [[number, number, number], [number, number, number]] | undefined;
  let tailPos: [number, number, number] | undefined;
  let shadowRadius = 0.65;

  switch (kind) {
    case 'chicken': {
      // Plump golden-cream hen with tail fan, flapping wings, red comb & wattle
      bf.oval(0xfffbeb, [0, 0.42, 0], [0.28, 0.28, 0.36], undefined, 12);
      bf.oval(0xfef3c7, [0, 0.34, 0.08], [0.24, 0.2, 0.28], undefined, 10);
      // Tail fan feathers
      bf.oval(0xf59e0b, [0, 0.58, -0.34], [0.16, 0.22, 0.14], [-0.45, 0, 0], 8);
      bf.oval(0xfef3c7, [0, 0.62, -0.3], [0.12, 0.2, 0.12], [-0.3, 0, 0], 8);
      // Expressive head + crimson comb + golden beak
      hf.oval(0xfffbeb, [0, 0.12, 0.04], [0.17, 0.19, 0.18], undefined, 10);
      // 3-lobe red comb
      hf.oval(0xdc2626, [0, 0.33, 0.02], [0.045, 0.09, 0.06], undefined, 8);
      hf.oval(0xdc2626, [0, 0.31, 0.09], [0.04, 0.075, 0.055], undefined, 8);
      hf.oval(0xdc2626, [0, 0.29, -0.05], [0.04, 0.065, 0.05], undefined, 8);
      // Wattle
      hf.oval(0xdc2626, [0, 0.02, 0.19], [0.045, 0.06, 0.04], undefined, 6);
      // Beak
      hf.rod(0xf59e0b, [0, 0.11, 0.18], [0, 0.09, 0.35], 0.065, 0.008, 6);
      addEyes(hf, 0.11, 0.16, 0.14, 0.036);

      wf = new Forge();
      wf.oval(0xfde68a, [0, 0, 0], [0.08, 0.18, 0.24], undefined, 8);

      lf.rod(0xf59e0b, [0, 0, 0], [0, -0.24, 0], 0.026, 0.022, 6);
      lf.box(0xf59e0b, [0, -0.24, 0.05], [0.11, 0.025, 0.14]);

      headPos = [0, 0.54, 0.25];
      legPositions = [
        [-0.1, 0.24, 0.02],
        [0.1, 0.24, 0.02],
      ];
      wingPositions = [
        [-0.27, 0.44, -0.02],
        [0.27, 0.44, -0.02],
      ];
      shadowRadius = 0.42;
      break;
    }

    case 'sheep': {
      // Cloud-like fluffy Merino sheep with layered fleece puffs & cute dark face
      bf.oval(0xf8fafc, [0, 0.72, 0], [0.46, 0.42, 0.62], undefined, 12);
      const puffs: Array<[number, number, number, number]> = [
        [0.28, 0.84, 0.24, 0.24],
        [-0.28, 0.84, 0.24, 0.24],
        [0.3, 0.76, -0.24, 0.25],
        [-0.3, 0.76, -0.24, 0.25],
        [0, 1.0, 0.05, 0.27],
        [0, 0.86, -0.45, 0.23],
        [0, 0.85, 0.42, 0.22],
      ];
      puffs.forEach(([x, y, z, r], i) => {
        bf.oval(i % 2 ? 0xffffff : 0xf1f5f9, [x, y, z], [r, r * 0.92, r], undefined, 8);
      });
      // Head
      hf.oval(0x334155, [0, 0.02, 0.16], [0.21, 0.22, 0.28], undefined, 10);
      hf.oval(0xffffff, [0, 0.22, 0.08], [0.2, 0.14, 0.18], undefined, 8); // Wool tuft hat!
      hf.oval(0xfda4af, [0, -0.03, 0.41], [0.07, 0.045, 0.04], undefined, 6); // Cute nose
      for (const s of [-1, 1]) {
        hf.oval(0x334155, [s * 0.24, 0.06, 0.08], [0.13, 0.065, 0.08], [0, 0, -s * 0.4], 7);
      }
      addEyes(hf, 0.12, 0.08, 0.34, 0.042);

      lf.rod(0x334155, [0, 0, 0], [0, -0.44, 0], 0.068, 0.052, 6);
      lf.rod(0x0f172a, [0, -0.44, 0], [0, -0.5, 0], 0.056, 0.06, 6);

      headPos = [0, 0.82, 0.52];
      legPositions = [
        [-0.22, 0.48, 0.34],
        [0.22, 0.48, 0.34],
        [-0.22, 0.48, -0.34],
        [0.22, 0.48, -0.34],
      ];
      shadowRadius = 0.68;
      break;
    }

    case 'cow': {
      // Classic spotted Holstein dairy cow with pink snout, horns, golden cowbell & udder!
      bf.oval(0xfafaf9, [0, 1.0, 0], [0.5, 0.48, 0.92], undefined, 12);
      // Black Holstein patches
      bf.oval(0x1f2937, [0.3, 1.12, 0.26], [0.28, 0.32, 0.36], undefined, 9);
      bf.oval(0x1f2937, [-0.28, 1.06, -0.32], [0.3, 0.32, 0.38], undefined, 9);
      bf.oval(0x1f2937, [0.1, 1.32, -0.1], [0.26, 0.18, 0.3], undefined, 8);
      // Pink udder
      bf.oval(0xf9a8d4, [0, 0.6, -0.35], [0.22, 0.15, 0.24], undefined, 8);
      // Red collar + golden cowbell!
      bf.hoop(0xdc2626, [0, 1.04, 0.72], 0.29, 0.045, [1, 1, 1], [0.4, 0, 0], 10);
      bf.oval(0xfacc15, [0, 0.72, 0.86], [0.09, 0.11, 0.09], undefined, 8);

      // Head
      hf.oval(0xfafaf9, [0, 0.08, 0.18], [0.27, 0.26, 0.32], undefined, 10);
      hf.oval(0x1f2937, [0.14, 0.16, 0.16], [0.16, 0.18, 0.2], undefined, 8);
      hf.oval(0xf9a8d4, [0, -0.02, 0.46], [0.22, 0.16, 0.16], undefined, 9); // Big rosy snout
      for (const s of [-1, 1]) {
        hf.oval(0x7c2d12, [s * 0.08, 0.0, 0.59], [0.032, 0.024, 0.02], undefined, 6); // Nostrils
        hf.rod(0xfef3c7, [s * 0.17, 0.26, 0.1], [s * 0.34, 0.46, 0.14], 0.05, 0.015, 6); // Ivory horns
        hf.oval(0x1f2937, [s * 0.3, 0.18, 0.06], [0.13, 0.07, 0.06], [0, 0, -s * 0.3], 7); // Ears
      }
      addEyes(hf, 0.16, 0.14, 0.38, 0.048);

      tf = new Forge();
      tf.rod(0xfafaf9, [0, 0, 0], [0, -0.52, -0.14], 0.04, 0.028, 6);
      tf.oval(0x1f2937, [0, -0.56, -0.16], [0.075, 0.11, 0.075], undefined, 7);

      lf.rod(0xfafaf9, [0, 0, 0], [0, -0.66, 0], 0.105, 0.072, 7);
      lf.rod(0x1f2937, [0, -0.66, 0], [0, -0.76, 0], 0.082, 0.088, 7);

      headPos = [0, 1.15, 0.85];
      legPositions = [
        [-0.28, 0.74, 0.52],
        [0.28, 0.74, 0.52],
        [-0.28, 0.74, -0.52],
        [0.28, 0.74, -0.52],
      ];
      tailPos = [0, 1.24, -0.88];
      shadowRadius = 0.92;
      break;
    }

    case 'pig': {
      // Rosy plump Berkshire Pig with twitching flat snout, floppy ears & curly spring tail
      bf.oval(0xf9a8b8, [0, 0.6, 0], [0.44, 0.38, 0.62], undefined, 12);
      bf.oval(0xf47292, [0, 0.64, 0.08], [0.32, 0.26, 0.35], undefined, 9);
      // Curly tail
      tf = new Forge();
      tf.hoop(0xf47292, [0, 0.06, -0.08], 0.09, 0.024, [1, 1, 1], [0, Math.PI / 2, 0], 10);

      hf.oval(0xf9a8b8, [0, 0.06, 0.16], [0.27, 0.25, 0.28], undefined, 10);
      hf.rod(0xf47292, [0, -0.02, 0.34], [0, -0.02, 0.5], 0.13, 0.125, 10);
      for (const s of [-1, 1]) {
        hf.oval(0x881337, [s * 0.045, -0.02, 0.5], [0.024, 0.032, 0.015], undefined, 6);
        hf.oval(0xf47292, [s * 0.2, 0.24, 0.14], [0.1, 0.12, 0.05], [0.35, 0, -s * 0.35], 7);
      }
      addEyes(hf, 0.15, 0.13, 0.36, 0.044);

      lf.rod(0xf47292, [0, 0, 0], [0, -0.34, 0], 0.085, 0.065, 6);
      lf.rod(0x4c1d24, [0, -0.34, 0], [0, -0.4, 0], 0.068, 0.072, 6);

      headPos = [0, 0.66, 0.52];
      legPositions = [
        [-0.22, 0.4, 0.34],
        [0.22, 0.4, 0.34],
        [-0.22, 0.4, -0.34],
        [0.22, 0.4, -0.34],
      ];
      tailPos = [0, 0.72, -0.62];
      shadowRadius = 0.68;
      break;
    }

    case 'ostrich': {
      // Elegant Savannah Ostrich with lush black-and-white tail plumes & tall S-neck
      bf.oval(0x1f2937, [0, 0.96, 0], [0.36, 0.32, 0.54], undefined, 12);
      // Magnificent white tail plumes!
      bf.oval(0xffffff, [0, 1.06, -0.52], [0.28, 0.26, 0.26], undefined, 9);
      bf.oval(0xfef08a, [0, 1.15, -0.56], [0.2, 0.2, 0.22], undefined, 8);

      // Long graceful neck + head
      hf.rod(0xfda4af, [0, 0, 0], [0, 0.68, 0.14], 0.085, 0.065, 8);
      hf.oval(0xfda4af, [0, 0.76, 0.2], [0.12, 0.12, 0.16], undefined, 9);
      hf.rod(0xf59e0b, [0, 0.74, 0.3], [0, 0.72, 0.52], 0.055, 0.014, 6);
      addEyes(hf, 0.08, 0.8, 0.28, 0.036);

      wf = new Forge();
      wf.oval(0x111827, [0, 0, 0], [0.1, 0.24, 0.36], undefined, 8);
      wf.oval(0xffffff, [0, -0.08, -0.18], [0.09, 0.14, 0.18], undefined, 7);

      lf.rod(0xfda4af, [0, 0, 0], [0, -0.78, 0], 0.05, 0.036, 6);
      lf.box(0xf59e0b, [0, -0.78, 0.08], [0.12, 0.04, 0.22]);

      headPos = [0, 1.05, 0.38];
      legPositions = [
        [-0.16, 0.78, 0.02],
        [0.16, 0.78, 0.02],
      ];
      wingPositions = [
        [-0.36, 0.98, -0.02],
        [0.36, 0.98, -0.02],
      ];
      shadowRadius = 0.62;
      break;
    }

    case 'penguin': {
      // Adorable Emperor Penguin with tuxedo belly, golden throat gradient & flippers!
      bf.oval(0x0f172a, [0, 0.62, 0], [0.32, 0.48, 0.3], undefined, 12);
      bf.oval(0xf8fafc, [0, 0.58, 0.12], [0.25, 0.4, 0.22], undefined, 10);
      bf.oval(0xfbbf24, [0, 0.9, 0.14], [0.2, 0.14, 0.16], undefined, 8);

      hf.oval(0x0f172a, [0, 0.12, 0], [0.22, 0.22, 0.22], undefined, 10);
      for (const s of [-1, 1]) {
        hf.oval(0xfacc15, [s * 0.16, 0.08, 0.06], [0.08, 0.09, 0.07], undefined, 7);
      }
      hf.rod(0xf97316, [0, 0.08, 0.18], [0, 0.03, 0.38], 0.06, 0.01, 6);
      addEyes(hf, 0.11, 0.16, 0.17, 0.036);

      wf = new Forge();
      wf.oval(0x0f172a, [0, -0.14, 0], [0.06, 0.28, 0.12], undefined, 8);

      lf.box(0xf97316, [0, -0.14, 0.06], [0.14, 0.05, 0.22]);

      headPos = [0, 1.0, 0.04];
      legPositions = [
        [-0.14, 0.16, 0.02],
        [0.14, 0.16, 0.02],
      ];
      wingPositions = [
        [-0.31, 0.74, 0.02],
        [0.31, 0.74, 0.02],
      ];
      shadowRadius = 0.5;
      break;
    }

    case 'yak': {
      // Majestic Imperial Alpine Yak with royal purple-trimmed shaggy coat & sweeping golden horns!
      bf.oval(0x4c1d95, [0, 0.96, 0], [0.56, 0.52, 0.92], undefined, 12);
      bf.oval(0xf3e8ff, [0, 1.15, 0.22], [0.52, 0.45, 0.56], undefined, 10);
      bf.oval(0xe9d5ff, [0, 0.74, 0], [0.58, 0.28, 0.9], undefined, 10); // Shaggy skirt!
      bf.box(0xfacc15, [0, 1.4, -0.05], [0.68, 0.1, 0.52]); // Royal silk saddle cloth

      hf.oval(0x3b0764, [0, 0.05, 0.18], [0.3, 0.28, 0.34], undefined, 10);
      hf.oval(0xf3e8ff, [0, 0.26, 0.16], [0.28, 0.16, 0.24], undefined, 8);
      for (const s of [-1, 1]) {
        hf.rod(0xfde047, [s * 0.2, 0.22, 0.16], [s * 0.54, 0.42, 0.26], 0.065, 0.02, 7);
        hf.rod(0xfde047, [s * 0.54, 0.42, 0.26], [s * 0.44, 0.68, 0.28], 0.026, 0.01, 6);
      }
      addEyes(hf, 0.17, 0.1, 0.4, 0.046);

      lf.rod(0x3b0764, [0, 0, 0], [0, -0.62, 0], 0.13, 0.095, 7);
      lf.rod(0x111827, [0, -0.62, 0], [0, -0.72, 0], 0.1, 0.11, 7);

      headPos = [0, 1.06, 0.85];
      legPositions = [
        [-0.3, 0.7, 0.5],
        [0.3, 0.7, 0.5],
        [-0.3, 0.7, -0.5],
        [0.3, 0.7, -0.5],
      ];
      shadowRadius = 0.96;
      break;
    }

    case 'cat': {
      // Sleek Ginger Tabby Collector Cat with red ribbon collar & upright swishing tail!
      bf.oval(0xf97316, [0, 0.46, 0], [0.21, 0.2, 0.4], undefined, 10);
      bf.oval(0xffedd5, [0, 0.4, 0.18], [0.16, 0.15, 0.22], undefined, 8);
      bf.hoop(0xef4444, [0, 0.5, 0.32], 0.15, 0.032, [1, 1, 1], [0.4, 0, 0], 8);
      bf.oval(0xfacc15, [0, 0.36, 0.4], [0.045, 0.045, 0.045], undefined, 6); // Bell

      hf.oval(0xf97316, [0, 0.1, 0.08], [0.18, 0.17, 0.19], undefined, 10);
      hf.oval(0xffedd5, [0, 0.04, 0.22], [0.11, 0.08, 0.08], undefined, 8);
      hf.oval(0xf472b6, [0, 0.07, 0.28], [0.035, 0.025, 0.02], undefined, 6);
      for (const s of [-1, 1]) {
        hf.rod(0xf97316, [s * 0.12, 0.21, 0.05], [s * 0.16, 0.38, 0.06], 0.065, 0.01, 5);
        hf.rod(0xfda4af, [s * 0.12, 0.22, 0.08], [s * 0.15, 0.34, 0.08], 0.035, 0.008, 4);
      }
      addEyes(hf, 0.09, 0.13, 0.22, 0.04);

      tf = new Forge();
      tf.rod(0xf97316, [0, 0, 0], [0, 0.42, -0.18], 0.042, 0.03, 6);
      tf.oval(0xffedd5, [0, 0.45, -0.2], [0.045, 0.06, 0.045], undefined, 6);

      lf.rod(0xf97316, [0, 0, 0], [0, -0.32, 0], 0.05, 0.04, 6);
      lf.oval(0xffedd5, [0, -0.32, 0.03], [0.055, 0.035, 0.065], undefined, 6);

      headPos = [0, 0.56, 0.34];
      legPositions = [
        [-0.12, 0.32, 0.24],
        [0.12, 0.32, 0.24],
        [-0.12, 0.32, -0.24],
        [0.12, 0.32, -0.24],
      ];
      tailPos = [0, 0.56, -0.36];
      shadowRadius = 0.48;
      break;
    }

    case 'dog': {
      // Heroic Golden Shepherd Guard Dog with blue spiked collar & wagging tail!
      bf.oval(0xd97706, [0, 0.64, 0], [0.27, 0.27, 0.56], undefined, 12);
      bf.oval(0x78350f, [0, 0.78, -0.05], [0.24, 0.18, 0.42], undefined, 9);
      bf.hoop(0x2563eb, [0, 0.72, 0.44], 0.21, 0.045, [1, 1, 1], [0.4, 0, 0], 10);
      bf.oval(0xfacc15, [0, 0.54, 0.54], [0.06, 0.06, 0.06], undefined, 6); // Shield tag

      hf.oval(0xd97706, [0, 0.1, 0.1], [0.21, 0.2, 0.24], undefined, 10);
      hf.oval(0x78350f, [0, 0.04, 0.32], [0.13, 0.11, 0.18], undefined, 8);
      hf.oval(0x111827, [0, 0.08, 0.47], [0.055, 0.042, 0.04], undefined, 6);
      for (const s of [-1, 1]) {
        hf.rod(0x78350f, [s * 0.14, 0.24, 0.04], [s * 0.18, 0.46, 0.08], 0.07, 0.014, 5);
      }
      addEyes(hf, 0.11, 0.15, 0.27, 0.042);

      tf = new Forge();
      tf.rod(0xd97706, [0, 0, 0], [0, 0.36, -0.34], 0.065, 0.032, 6);

      lf.rod(0xd97706, [0, 0, 0], [0, -0.48, 0], 0.07, 0.052, 6);
      lf.oval(0xfef3c7, [0, -0.48, 0.04], [0.07, 0.04, 0.08], undefined, 6);

      headPos = [0, 0.76, 0.48];
      legPositions = [
        [-0.18, 0.48, 0.34],
        [0.18, 0.48, 0.34],
        [-0.18, 0.48, -0.34],
        [0.18, 0.48, -0.34],
      ];
      tailPos = [0, 0.72, -0.52];
      shadowRadius = 0.65;
      break;
    }

    case 'bear': {
      // Big fierce Grizzly Bear with shoulder hump, angry brows & chunky paws
      bf.oval(0x5c361e, [0, 0.96, 0], [0.56, 0.52, 0.88], undefined, 12);
      bf.oval(0x4a2914, [0, 1.28, 0.4], [0.44, 0.38, 0.42], undefined, 10);
      bf.oval(0x784a2a, [0, 0.76, 0.1], [0.42, 0.32, 0.56], undefined, 8);

      hf.oval(0x5c361e, [0, 0.12, 0.16], [0.32, 0.3, 0.34], undefined, 10);
      hf.oval(0x9a6b48, [0, 0.04, 0.44], [0.18, 0.15, 0.2], undefined, 9);
      hf.oval(0x111827, [0, 0.1, 0.6], [0.08, 0.06, 0.05], undefined, 6);
      // Angry brows + glowing fierce eyes
      for (const s of [-1, 1]) {
        hf.oval(0x4a2914, [s * 0.24, 0.34, 0.12], [0.1, 0.1, 0.06], undefined, 7);
        hf.box(0x271308, [s * 0.12, 0.24, 0.42], [0.13, 0.04, 0.05], [0, 0, -s * 0.32]);
        hf.oval(0xfef08a, [s * 0.13, 0.18, 0.43], [0.048, 0.042, 0.03], undefined, 6);
        hf.oval(0xdc2626, [s * 0.13, 0.18, 0.46], [0.025, 0.025, 0.02], undefined, 6);
      }

      lf.rod(0x4a2914, [0, 0, 0], [0, -0.68, 0], 0.16, 0.13, 7);
      lf.oval(0x1f2937, [0, -0.68, 0.06], [0.15, 0.07, 0.18], undefined, 7);

      headPos = [0, 1.06, 0.78];
      legPositions = [
        [-0.34, 0.68, 0.48],
        [0.34, 0.68, 0.48],
        [-0.34, 0.68, -0.48],
        [0.34, 0.68, -0.48],
      ];
      shadowRadius = 1.05;
      break;
    }

    case 'lion': {
      // Fierce Savannah Lion with grand golden-amber mane & tufted whip tail!
      bf.oval(0xd99b26, [0, 0.86, 0], [0.42, 0.4, 0.84], undefined, 12);
      bf.oval(0xfde68a, [0, 0.68, 0.08], [0.32, 0.26, 0.56], undefined, 8);

      // Thick royal mane!
      hf.oval(0x92400e, [0, 0.14, 0.04], [0.44, 0.44, 0.36], undefined, 12);
      hf.oval(0x78350f, [0, 0.22, -0.04], [0.46, 0.42, 0.28], undefined, 10);
      hf.oval(0xd99b26, [0, 0.1, 0.26], [0.25, 0.24, 0.26], undefined, 10);
      hf.oval(0xfef3c7, [0, 0.02, 0.46], [0.15, 0.12, 0.14], undefined, 8);
      hf.oval(0x1f2937, [0, 0.08, 0.57], [0.07, 0.05, 0.04], undefined, 6);
      for (const s of [-1, 1]) {
        hf.oval(0xfef08a, [s * 0.12, 0.16, 0.46], [0.046, 0.042, 0.03], undefined, 6);
        hf.oval(0x991b1b, [s * 0.12, 0.16, 0.49], [0.025, 0.025, 0.02], undefined, 6);
      }

      tf = new Forge();
      tf.rod(0xd99b26, [0, 0, 0], [0, -0.25, -0.68], 0.048, 0.034, 6);
      tf.oval(0x78350f, [0, -0.28, -0.74], [0.1, 0.1, 0.13], undefined, 7);

      lf.rod(0xd99b26, [0, 0, 0], [0, -0.62, 0], 0.12, 0.095, 7);

      headPos = [0, 0.96, 0.72];
      legPositions = [
        [-0.26, 0.62, 0.48],
        [0.26, 0.62, 0.48],
        [-0.26, 0.62, -0.48],
        [0.26, 0.62, -0.48],
      ];
      tailPos = [0, 0.96, -0.78];
      shadowRadius = 0.98;
      break;
    }

    case 'duck': {
      // Snowy-white plump Farm Duck with bright orange flat bill, fluttering wings & webbed feet
      bf.oval(0xffffff, [0, 0.36, 0], [0.27, 0.24, 0.42], undefined, 12);
      bf.oval(0xf8fafc, [0, 0.46, -0.36], [0.15, 0.16, 0.16], [-0.4, 0, 0], 8);
      hf.rod(0xffffff, [0, 0, 0], [0, 0.22, 0.06], 0.11, 0.1, 8);
      hf.oval(0xffffff, [0, 0.28, 0.09], [0.16, 0.16, 0.18], undefined, 10);
      hf.box(0xf97316, [0, 0.24, 0.28], [0.15, 0.055, 0.22]); // Flat orange duck bill!
      addEyes(hf, 0.11, 0.32, 0.19, 0.036);

      wf = new Forge();
      wf.oval(0xf1f5f9, [0, 0, 0], [0.07, 0.16, 0.28], undefined, 8);

      lf.rod(0xf97316, [0, 0, 0], [0, -0.2, 0], 0.028, 0.022, 6);
      lf.box(0xf97316, [0, -0.2, 0.06], [0.14, 0.025, 0.16]);

      headPos = [0, 0.42, 0.28];
      legPositions = [
        [-0.11, 0.2, 0],
        [0.11, 0.2, 0],
      ];
      wingPositions = [
        [-0.26, 0.38, -0.02],
        [0.26, 0.38, -0.02],
      ];
      shadowRadius = 0.44;
      break;
    }

    case 'goat': {
      // Agile Alpine Mountain Goat with swept horns, cute goatee beard & warm cream coat
      bf.oval(0xfef3c7, [0, 0.72, 0], [0.34, 0.34, 0.62], undefined, 12);
      bf.oval(0x92400e, [0, 0.8, 0.12], [0.3, 0.26, 0.32], undefined, 9);
      hf.oval(0xfef3c7, [0, 0.12, 0.14], [0.18, 0.19, 0.26], undefined, 10);
      hf.oval(0xd6d3d1, [0, -0.08, 0.3], [0.065, 0.11, 0.06], undefined, 7); // Goatee beard!
      for (const s of [-1, 1]) {
        hf.rod(0x57534e, [s * 0.1, 0.28, 0.12], [s * 0.22, 0.56, -0.06], 0.04, 0.014, 6); // Swept horns
        hf.oval(0xfef3c7, [s * 0.22, 0.16, 0.08], [0.11, 0.05, 0.05], [0, 0, -s * 0.25], 6);
      }
      addEyes(hf, 0.12, 0.16, 0.31, 0.04);

      tf = new Forge();
      tf.rod(0xfef3c7, [0, 0, 0], [0, 0.18, -0.14], 0.05, 0.03, 6);

      lf.rod(0xd6d3d1, [0, 0, 0], [0, -0.46, 0], 0.06, 0.045, 6);
      lf.rod(0x1f2937, [0, -0.46, 0], [0, -0.54, 0], 0.048, 0.054, 6);

      headPos = [0, 0.86, 0.52];
      legPositions = [
        [-0.18, 0.54, 0.36],
        [0.18, 0.54, 0.36],
        [-0.18, 0.54, -0.36],
        [0.18, 0.54, -0.36],
      ];
      tailPos = [0, 0.86, -0.6];
      shadowRadius = 0.62;
      break;
    }

    case 'bee': {
      // Adorable hovering Giant Golden Honeybee with black-and-gold stripes & fluttering wings!
      bf.oval(0xfacc15, [0, 1.35, 0], [0.34, 0.32, 0.46], undefined, 12);
      bf.hoop(0x111827, [0, 1.35, 0.08], 0.32, 0.055, [1, 1, 1], [0, 0, 0], 12);
      bf.hoop(0x111827, [0, 1.35, -0.14], 0.3, 0.055, [1, 1, 1], [0, 0, 0], 12);
      bf.rod(0x111827, [0, 1.32, -0.44], [0, 1.28, -0.62], 0.045, 0.008, 6); // Stinger

      hf.oval(0x1f2937, [0, 0, 0.04], [0.22, 0.22, 0.22], undefined, 10);
      for (const s of [-1, 1]) {
        hf.rod(0x111827, [s * 0.08, 0.18, 0.1], [s * 0.16, 0.36, 0.24], 0.02, 0.015, 5);
        hf.oval(0xfacc15, [s * 0.16, 0.36, 0.24], [0.04, 0.04, 0.04], undefined, 6);
      }
      addEyes(hf, 0.11, 0.04, 0.2, 0.052);

      wf = new Forge();
      wf.oval(0xe0f2fe, [0, 0.08, 0], [0.32, 0.04, 0.18], undefined, 8);

      lf.rod(0x111827, [0, 0, 0], [0, -0.14, 0], 0.02, 0.015, 5);

      headPos = [0, 1.36, 0.44];
      legPositions = [
        [-0.14, 1.06, 0.1],
        [0.14, 1.06, 0.1],
      ];
      wingPositions = [
        [-0.24, 1.62, 0.02],
        [0.24, 1.62, 0.02],
      ];
      shadowRadius = 0.45;
      break;
    }

    case 'camel': {
      // Tall Arabian Trade Camel with desert hump, crimson-and-gold caravan blanket & proud neck!
      bf.oval(0xd99b52, [0, 1.15, 0], [0.46, 0.44, 0.88], undefined, 12);
      bf.oval(0xc2833d, [0, 1.65, -0.04], [0.36, 0.38, 0.44], undefined, 10); // Camel hump!
      bf.box(0xb91c1c, [0, 1.48, -0.04], [0.84, 0.14, 0.72]); // Royal caravan blanket
      bf.box(0xfacc15, [0, 1.56, -0.04], [0.88, 0.05, 0.76]);

      hf.rod(0xd99b52, [0, -0.1, 0], [0, 0.56, 0.38], 0.18, 0.13, 8);
      hf.oval(0xd99b52, [0, 0.62, 0.58], [0.17, 0.17, 0.3], undefined, 10);
      addEyes(hf, 0.12, 0.68, 0.72, 0.04);

      tf = new Forge();
      tf.rod(0xc2833d, [0, 0, 0], [0, -0.5, -0.14], 0.04, 0.028, 6);

      lf.rod(0xd99b52, [0, 0, 0], [0, -0.88, 0], 0.095, 0.068, 7);
      lf.oval(0x78350f, [0, -0.9, 0.04], [0.11, 0.06, 0.13], undefined, 7);

      headPos = [0, 1.24, 0.78];
      legPositions = [
        [-0.28, 0.9, 0.54],
        [0.28, 0.9, 0.54],
        [-0.28, 0.9, -0.54],
        [0.28, 0.9, -0.54],
      ];
      tailPos = [0, 1.25, -0.84];
      shadowRadius = 0.92;
      break;
    }

    case 'horse': {
      // Noble Chestnut Shire War Stallion with flowing dark mane, white forehead blaze & golden saddle!
      bf.oval(0x854d27, [0, 1.18, 0], [0.42, 0.42, 0.96], undefined, 12);
      bf.box(0x1d4ed8, [0, 1.52, -0.04], [0.76, 0.14, 0.62]); // Royal Valerion saddle!
      bf.box(0xfacc15, [0, 1.6, -0.04], [0.54, 0.08, 0.44]);

      hf.rod(0x854d27, [0, -0.1, 0], [0, 0.56, 0.28], 0.22, 0.14, 9);
      hf.box(0x271308, [0, 0.34, 0.06], [0.09, 0.58, 0.16], [0.42, 0, 0]); // Flowing mane
      hf.oval(0x854d27, [0, 0.6, 0.48], [0.15, 0.16, 0.34], undefined, 10);
      hf.box(0xffffff, [0, 0.68, 0.62], [0.06, 0.04, 0.22]); // White forehead blaze!
      for (const s of [-1, 1]) {
        hf.rod(0x854d27, [s * 0.09, 0.74, 0.32], [s * 0.11, 0.92, 0.34], 0.045, 0.012, 5);
      }
      addEyes(hf, 0.12, 0.66, 0.56, 0.042);

      tf = new Forge();
      tf.rod(0x271308, [0, 0, 0], [0, -0.65, -0.22], 0.1, 0.04, 7);

      lf.rod(0x7c4321, [0, 0, 0], [0, -0.82, 0], 0.1, 0.06, 7);
      lf.rod(0xf8fafc, [0, -0.82, 0], [0, -0.94, 0], 0.085, 0.09, 7); // White Shire feathered hooves!

      headPos = [0, 1.32, 0.76];
      legPositions = [
        [-0.25, 0.94, 0.58],
        [0.25, 0.94, 0.58],
        [-0.25, 0.94, -0.58],
        [0.25, 0.94, -0.58],
      ];
      tailPos = [0, 1.32, -0.9];
      shadowRadius = 0.92;
      break;
    }

    case 'wolf': {
      // Sleek grey Timber Wolf with pointed ears, bushy tail & fierce amber eyes
      bf.oval(0x64748b, [0, 0.74, 0], [0.3, 0.3, 0.72], undefined, 12);
      bf.oval(0xcbd5e1, [0, 0.62, 0.14], [0.24, 0.2, 0.48], undefined, 9);
      hf.oval(0x64748b, [0, 0.1, 0.14], [0.2, 0.19, 0.24], undefined, 10);
      hf.oval(0x475569, [0, 0.04, 0.36], [0.11, 0.1, 0.2], undefined, 8);
      for (const s of [-1, 1]) {
        hf.rod(0x475569, [s * 0.13, 0.24, 0.08], [s * 0.16, 0.44, 0.1], 0.06, 0.012, 5);
        hf.oval(0xfacc15, [s * 0.1, 0.14, 0.32], [0.042, 0.038, 0.025], undefined, 6);
      }
      tf = new Forge();
      tf.rod(0x64748b, [0, 0, 0], [0, -0.18, -0.58], 0.09, 0.04, 7);
      lf.rod(0x475569, [0, 0, 0], [0, -0.54, 0], 0.075, 0.052, 6);
      headPos = [0, 0.84, 0.6];
      legPositions = [
        [-0.2, 0.54, 0.42],
        [0.2, 0.54, 0.42],
        [-0.2, 0.54, -0.42],
        [0.2, 0.54, -0.42],
      ];
      tailPos = [0, 0.82, -0.68];
      shadowRadius = 0.76;
      break;
    }

    case 'boar': {
      // Stocky dark-brown Wild Tusker Boar with bristle crest & curved ivory tusks!
      bf.oval(0x451a03, [0, 0.66, 0], [0.44, 0.4, 0.68], undefined, 12);
      bf.box(0x271308, [0, 1.02, 0.06], [0.12, 0.16, 0.92]); // Spine bristles
      hf.oval(0x451a03, [0, 0.06, 0.16], [0.26, 0.25, 0.3], undefined, 10);
      hf.rod(0x78350f, [0, -0.02, 0.38], [0, -0.02, 0.54], 0.12, 0.11, 8);
      for (const s of [-1, 1]) {
        hf.rod(0xfef3c7, [s * 0.16, -0.02, 0.38], [s * 0.28, 0.22, 0.54], 0.04, 0.01, 6); // Tusks!
        hf.oval(0xef4444, [s * 0.14, 0.14, 0.36], [0.04, 0.036, 0.025], undefined, 6);
      }
      lf.rod(0x271308, [0, 0, 0], [0, -0.44, 0], 0.09, 0.065, 6);
      headPos = [0, 0.72, 0.56];
      legPositions = [
        [-0.24, 0.44, 0.38],
        [0.24, 0.44, 0.38],
        [-0.24, 0.44, -0.38],
        [0.24, 0.44, -0.38],
      ];
      shadowRadius = 0.76;
      break;
    }

    case 'fox': {
      // Clever orange-red Fox with big pointed ears & white-tipped bushy tail!
      bf.oval(0xea580c, [0, 0.58, 0], [0.24, 0.24, 0.56], undefined, 12);
      bf.oval(0xffffff, [0, 0.5, 0.18], [0.18, 0.16, 0.34], undefined, 8);
      hf.oval(0xea580c, [0, 0.08, 0.12], [0.18, 0.16, 0.22], undefined, 10);
      hf.oval(0xffffff, [0, 0.02, 0.32], [0.1, 0.08, 0.18], undefined, 8);
      for (const s of [-1, 1]) {
        hf.rod(0xea580c, [s * 0.12, 0.2, 0.06], [s * 0.16, 0.42, 0.08], 0.06, 0.01, 5);
      }
      addEyes(hf, 0.09, 0.12, 0.27, 0.036);
      tf = new Forge();
      tf.rod(0xea580c, [0, 0, 0], [0, -0.05, -0.52], 0.1, 0.08, 7);
      tf.oval(0xffffff, [0, -0.06, -0.58], [0.09, 0.09, 0.14], undefined, 7);
      lf.rod(0x1f2937, [0, 0, 0], [0, -0.42, 0], 0.055, 0.04, 6);
      headPos = [0, 0.66, 0.46];
      legPositions = [
        [-0.16, 0.42, 0.32],
        [0.16, 0.42, 0.32],
        [-0.16, 0.42, -0.32],
        [0.16, 0.42, -0.32],
      ];
      tailPos = [0, 0.62, -0.52];
      shadowRadius = 0.58;
      break;
    }

    case 'mole': {
      // Mischievous Burrowing Tunnel Mole emerging from a dirt mound with mining helmet & big claws!
      bf.oval(0x57534e, [0, 0.22, 0], [0.68, 0.24, 0.68], undefined, 10); // Dirt mound base
      bf.oval(0x475569, [0, 0.52, 0], [0.34, 0.36, 0.36], undefined, 10);
      bf.oval(0x94a3b8, [0, 0.48, 0.16], [0.24, 0.24, 0.2], undefined, 8);

      hf.oval(0x475569, [0, 0.08, 0.04], [0.26, 0.22, 0.26], undefined, 10);
      hf.oval(0xfacc15, [0, 0.25, 0.04], [0.28, 0.12, 0.28], undefined, 9); // Cute miner helmet!
      hf.oval(0xfda4af, [0, 0.05, 0.3], [0.09, 0.075, 0.11], undefined, 8); // Pink star nose
      // Little goggles
      for (const s of [-1, 1]) {
        hf.oval(0x38bdf8, [s * 0.11, 0.14, 0.24], [0.065, 0.055, 0.04], undefined, 7);
      }

      lf.box(0xfda4af, [0, -0.06, 0.12], [0.18, 0.08, 0.22]);

      headPos = [0, 0.72, 0.08];
      legPositions = [
        [-0.32, 0.5, 0.22],
        [0.32, 0.5, 0.22],
      ];
      shadowRadius = 0.72;
      break;
    }
  }

  const pack: AnimalGeoPack = {
    body: bf.build(),
    head: hf.build(),
    leg: lf.build(),
    wing: wf ? wf.build() : undefined,
    tail: tf ? tf.build() : undefined,
    headPos,
    legPositions,
    wingPositions,
    tailPos,
    shadowRadius,
  };
  animalCache.set(kind, pack);
  return pack;
}

const SHADOW_GEO = new THREE.CircleGeometry(1, 16);
SHADOW_GEO.rotateX(-Math.PI / 2);
const SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x090d12,
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
});

export function createAnimalRig(species: AnimalSpecies, golden = false): AnimalRig {
  const pack = buildAnimalPack(species);
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);
  shadow.scale.setScalar(pack.shadowRadius);
  shadow.position.y = 0.03;
  root.add(shadow);

  let goldenHalo: THREE.Mesh | undefined;
  if (golden) {
    goldenHalo = new THREE.Mesh(
      new THREE.RingGeometry(pack.shadowRadius * 0.95, pack.shadowRadius * 1.28, 22),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    goldenHalo.rotation.x = -Math.PI / 2;
    goldenHalo.position.y = 0.05;
    root.add(goldenHalo);
  }

  const mat = golden
    ? new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: 0xffe484,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.28,
        metalness: 0.45,
        side: THREE.DoubleSide,
      })
    : FARM_MAT;

  const body = new THREE.Mesh(pack.body, mat);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const head = new THREE.Mesh(pack.head, mat);
  head.position.set(...pack.headPos);
  head.castShadow = true;
  root.add(head);

  const legs: THREE.Mesh[] = [];
  for (const [lx, ly, lz] of pack.legPositions) {
    const leg = new THREE.Mesh(pack.leg, mat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    root.add(leg);
    legs.push(leg);
  }

  let wings: [THREE.Mesh, THREE.Mesh] | undefined;
  if (pack.wing && pack.wingPositions) {
    const lw = new THREE.Mesh(pack.wing, mat);
    lw.position.set(...pack.wingPositions[0]);
    lw.castShadow = true;
    const rw = new THREE.Mesh(pack.wing, mat);
    rw.position.set(...pack.wingPositions[1]);
    rw.castShadow = true;
    root.add(lw, rw);
    wings = [lw, rw];
  }

  let tail: THREE.Mesh | undefined;
  if (pack.tail && pack.tailPos) {
    tail = new THREE.Mesh(pack.tail, mat);
    tail.position.set(...pack.tailPos);
    tail.castShadow = true;
    root.add(tail);
  }

  return { root, body, head, legs, wings, tail, shadow, goldenHalo };
}

export function createPredatorRig(species: PredatorSpecies): PredatorRig {
  const pack = buildAnimalPack(species);
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);
  shadow.scale.setScalar(pack.shadowRadius * 1.1);
  shadow.position.y = 0.03;
  root.add(shadow);

  const body = new THREE.Mesh(pack.body, FARM_MAT);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const head = new THREE.Mesh(pack.head, FARM_MAT);
  head.position.set(...pack.headPos);
  head.castShadow = true;
  root.add(head);

  const legs: THREE.Mesh[] = [];
  for (const [lx, ly, lz] of pack.legPositions) {
    const leg = new THREE.Mesh(pack.leg, FARM_MAT);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    root.add(leg);
    legs.push(leg);
  }

  let tail: THREE.Mesh | undefined;
  if (pack.tail && pack.tailPos) {
    tail = new THREE.Mesh(pack.tail, FARM_MAT);
    tail.position.set(...pack.tailPos);
    tail.castShadow = true;
    root.add(tail);
  }

  // 4-stage progressive Timber + Forged Iron Cage that snaps around the predator as you click!
  const cageStages: THREE.Group[] = [];
  const half = 1.05;
  const h = 1.75;

  // Stage 0: Base timber frame + corner posts
  {
    const g = new THREE.Group();
    const f = new Forge();
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        f.rod(0x78350f, [sx * half, 0, sz * half], [sx * half, h, sz * half], 0.09, 0.09, 6);
      }
      f.box(0x92400e, [sx * half, 0.1, 0], [0.16, 0.16, half * 2 + 0.12]);
      f.box(0x92400e, [0, 0.1, sx * half], [half * 2 + 0.12, 0.16, 0.16]);
    }
    const m = new THREE.Mesh(f.build(), FARM_MAT);
    m.castShadow = true;
    g.add(m);
    g.visible = false;
    root.add(g);
    cageStages.push(g);
  }

  // Stage 1: Iron side bars
  {
    const g = new THREE.Group();
    const f = new Forge();
    for (const side of [-1, 1]) {
      for (const u of [-0.55, 0, 0.55]) {
        f.rod(0x475569, [side * half, 0.1, u], [side * half, h, u], 0.045, 0.045, 6);
      }
    }
    const m = new THREE.Mesh(f.build(), SHINY_MAT);
    m.castShadow = true;
    g.add(m);
    g.visible = false;
    root.add(g);
    cageStages.push(g);
  }

  // Stage 2: Front & back iron bars + top rim
  {
    const g = new THREE.Group();
    const f = new Forge();
    for (const side of [-1, 1]) {
      for (const u of [-0.55, 0, 0.55]) {
        f.rod(0x475569, [u, 0.1, side * half], [u, h, side * half], 0.045, 0.045, 6);
      }
      f.box(0x92400e, [side * half, h, 0], [0.18, 0.18, half * 2 + 0.18]);
      f.box(0x92400e, [0, h, side * half], [half * 2 + 0.18, 0.18, 0.18]);
    }
    const m = new THREE.Mesh(f.build(), SHINY_MAT);
    m.castShadow = true;
    g.add(m);
    g.visible = false;
    root.add(g);
    cageStages.push(g);
  }

  // Stage 3: Locked roof grille + golden padlock!
  {
    const g = new THREE.Group();
    const f = new Forge();
    for (const u of [-0.55, 0, 0.55]) {
      f.rod(0x334155, [u, h + 0.02, -half], [u, h + 0.02, half], 0.042, 0.042, 6);
    }
    f.box(0xfacc15, [0, h * 0.52, half + 0.08], [0.24, 0.28, 0.12]);
    f.hoop(0xfef08a, [0, h * 0.68, half + 0.08], 0.09, 0.03, [1, 1, 1], [0, 0, 0], 8);
    const m = new THREE.Mesh(f.build(), SHINY_MAT);
    m.castShadow = true;
    g.add(m);
    g.visible = false;
    root.add(g);
    cageStages.push(g);
  }

  return { root, body, head, legs, tail, shadow, cageStages };
}

// ============================================================================
// DISTINCT 3D COLLECTIBLE PRODUCTS
// ============================================================================

export function createProductMesh(id: ProductId): THREE.Group {
  let geo = productCache.get(id);
  if (!geo) {
    const spec = PRODUCTS[id];
    const f = new Forge();
    switch (id) {
      case 'egg':
      case 'duckEgg':
        f.oval(spec.hex, [0, 0.3, 0], [0.22, 0.29, 0.22], undefined, 10);
        f.oval(spec.accentHex, [0.16, 0.22, 0.1], [0.16, 0.21, 0.16], [0, 0, -0.35], 8);
        break;
      case 'wool':
      case 'silkFleece':
      case 'camelWool':
        f.oval(spec.hex, [0, 0.34, 0], [0.34, 0.28, 0.34], undefined, 10);
        f.oval(spec.accentHex, [0.16, 0.44, 0.12], [0.2, 0.18, 0.2], undefined, 8);
        f.oval(0xffffff, [-0.15, 0.42, -0.1], [0.2, 0.18, 0.2], undefined, 8);
        break;
      case 'milk':
      case 'goatMilk':
        f.rod(spec.hex, [0, 0.02, 0], [0, 0.52, 0], 0.22, 0.19, 10);
        f.rod(spec.accentHex, [0, 0.52, 0], [0, 0.68, 0], 0.14, 0.11, 10);
        f.box(0xffffff, [0, 0.28, 0.2], [0.22, 0.18, 0.04]);
        break;
      case 'honey':
        f.oval(0xfacc15, [0, 0.3, 0], [0.28, 0.32, 0.28], undefined, 10);
        f.rod(0x92400e, [0, 0.56, 0], [0, 0.66, 0], 0.2, 0.2, 10);
        break;
      case 'saddle':
        f.box(0x92400e, [0, 0.28, 0], [0.56, 0.22, 0.46]);
        f.box(0xfacc15, [0, 0.4, 0], [0.38, 0.08, 0.32]);
        break;
      case 'truffle':
        f.oval(0x5c361e, [0, 0.26, 0], [0.3, 0.24, 0.26], undefined, 9);
        f.oval(0x7c4a32, [0.16, 0.3, 0.12], [0.18, 0.16, 0.18], undefined, 8);
        f.oval(0xf4a896, [-0.14, 0.24, 0.14], [0.16, 0.14, 0.16], undefined, 8);
        break;
      case 'feather':
        f.rod(0xfef3c7, [-0.25, 0.1, 0], [0.32, 0.68, 0], 0.03, 0.015, 6);
        f.oval(0xfacc15, [0.06, 0.42, 0], [0.18, 0.4, 0.06], [0, 0, -0.7], 8);
        f.oval(0xf97316, [0.18, 0.56, 0], [0.14, 0.22, 0.06], [0, 0, -0.7], 8);
        break;
      case 'caviar':
      case 'caviarTin':
        f.rod(0x0891b2, [0, 0.02, 0], [0, 0.28, 0], 0.34, 0.34, 12);
        f.rod(0xfacc15, [0, 0.28, 0], [0, 0.34, 0], 0.36, 0.36, 12);
        f.oval(0x0f172a, [0, 0.34, 0], [0.26, 0.08, 0.26], undefined, 8);
        break;
      case 'eggPowder':
      case 'flour':
      case 'spice':
        f.oval(spec.hex, [0, 0.32, 0], [0.28, 0.34, 0.24], undefined, 10);
        f.rod(spec.accentHex, [0, 0.56, 0], [0, 0.66, 0], 0.18, 0.22, 8);
        break;
      case 'butter':
        f.box(0xfde047, [0, 0.2, 0], [0.5, 0.28, 0.34]);
        f.box(0xfef9c3, [0, 0.35, 0], [0.42, 0.06, 0.26]);
        break;
      case 'cheese':
        f.rod(0xf59e0b, [0, 0.02, 0], [0, 0.34, 0], 0.36, 0.36, 12);
        f.rod(0xfef08a, [0, 0.34, 0], [0, 0.38, 0], 0.32, 0.32, 12);
        break;
      case 'yarn':
        f.oval(0x38bdf8, [0, 0.32, 0], [0.3, 0.3, 0.3], undefined, 10);
        f.hoop(0x0284c7, [0, 0.32, 0], 0.3, 0.04, [1, 1, 1], [0.6, 0.4, 0], 10);
        break;
      case 'cloth':
        f.rod(0x4f46e5, [-0.34, 0.24, 0], [0.34, 0.24, 0], 0.2, 0.2, 10);
        f.rod(0xfacc15, [-0.36, 0.24, 0], [0.36, 0.24, 0], 0.08, 0.08, 8);
        break;
      case 'cupcake':
        f.rod(0xb45309, [0, 0.02, 0], [0, 0.26, 0], 0.2, 0.27, 10);
        f.oval(0xf472b6, [0, 0.36, 0], [0.28, 0.22, 0.28], undefined, 10);
        f.oval(0xef4444, [0, 0.56, 0], [0.08, 0.08, 0.08], undefined, 8); // Cherry on top!
        break;
      case 'feastCake':
        f.rod(0xfff1f2, [0, 0.02, 0], [0, 0.28, 0], 0.4, 0.4, 12);
        f.rod(0xfb7185, [0, 0.28, 0], [0, 0.48, 0], 0.28, 0.28, 12);
        f.oval(0xfacc15, [0, 0.56, 0], [0.12, 0.12, 0.12], undefined, 8);
        break;
      case 'banquetPlatter':
        f.rod(0xfacc15, [0, 0.02, 0], [0, 0.09, 0], 0.52, 0.48, 12);
        f.oval(0xb45309, [0, 0.26, 0], [0.32, 0.2, 0.24], undefined, 10);
        f.oval(0x22c55e, [0.26, 0.18, 0.2], [0.14, 0.1, 0.14], undefined, 7);
        f.oval(0xf59e0b, [-0.24, 0.2, 0.18], [0.14, 0.12, 0.14], undefined, 7);
        break;
      case 'smokedHam':
        f.oval(0x991b1b, [0, 0.28, 0], [0.36, 0.24, 0.24], undefined, 10);
        f.rod(0xfef3c7, [0.26, 0.28, 0], [0.54, 0.28, 0], 0.07, 0.06, 7);
        break;
      case 'royalGarment':
        f.box(0x9333ea, [0, 0.36, 0], [0.46, 0.52, 0.22]);
        f.box(0xfacc15, [0, 0.36, 0.12], [0.12, 0.52, 0.04]);
        f.box(0x9333ea, [-0.34, 0.46, 0], [0.24, 0.18, 0.18], [0, 0, 0.35]);
        f.box(0x9333ea, [0.34, 0.46, 0], [0.24, 0.18, 0.18], [0, 0, -0.35]);
        break;
      case 'cagedBear':
      case 'cagedLion':
      case 'cagedMole':
      case 'cagedWolf':
      case 'cagedBoar':
      case 'cagedFox':
        f.box(0x78350f, [0, 0.38, 0], [0.74, 0.68, 0.74]);
        f.box(spec.hex, [0, 0.38, 0], [0.56, 0.5, 0.56]);
        f.box(0xfacc15, [0, 0.42, 0.39], [0.16, 0.2, 0.06]);
        break;
    }
    geo = f.build();
    productCache.set(id, geo);
  }

  const group = new THREE.Group();
  const mesh = new THREE.Mesh(geo, SHINY_MAT);
  mesh.castShadow = true;
  group.add(mesh);

  // Subtle golden sparkle halo ring under collectibles
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.54, 16),
    new THREE.MeshBasicMaterial({
      color: PRODUCTS[id].hex,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.04;
  group.add(halo);

  return group;
}

// ============================================================================
// 3D STONE WELL, FACTORIES, WAREHOUSE, TRUCK, AIRSHIP & GRASS
// ============================================================================

export function createWellRig(): WellRig {
  const root = new THREE.Group();
  const f = new Forge();
  // Stone circular wall
  f.rod(0x94a3b8, [0, 0, 0], [0, 1.15, 0], 1.32, 1.25, 14);
  f.rod(0x64748b, [0, 1.05, 0], [0, 1.28, 0], 1.38, 1.36, 14);
  // Roof posts & pitched tiled canopy
  for (const s of [-1, 1]) {
    f.rod(0x78350f, [s * 1.08, 1.15, 0], [s * 1.08, 3.05, 0], 0.12, 0.11, 6);
  }
  f.box(0xb45309, [0, 3.35, -0.58], [2.7, 0.14, 1.45], [0.52, 0, 0]);
  f.box(0xb45309, [0, 3.35, 0.58], [2.7, 0.14, 1.45], [-0.52, 0, 0]);
  f.box(0x92400e, [0, 3.74, 0], [2.75, 0.16, 0.24]);
  const stoneMesh = new THREE.Mesh(f.build(), FARM_MAT);
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  root.add(stoneMesh);

  // Shimmering water disc inside well
  const waterDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.06, 0.1, 16),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.2,
    }),
  );
  waterDisc.position.y = 0.95;
  root.add(waterDisc);

  // Rotating crank axle
  const crank = new THREE.Group();
  crank.position.set(0, 2.55, 0);
  const cf = new Forge();
  cf.rod(0x78350f, [-1.15, 0, 0], [1.35, 0, 0], 0.08, 0.08, 8);
  cf.rod(0x475569, [1.35, 0, 0], [1.35, 0.45, 0], 0.05, 0.05, 6);
  cf.rod(0xfacc15, [1.35, 0.45, 0], [1.62, 0.45, 0], 0.05, 0.05, 6);
  crank.add(new THREE.Mesh(cf.build(), SHINY_MAT));
  root.add(crank);

  // Wooden bucket hanging on rope
  const bucket = new THREE.Group();
  bucket.position.set(0, 1.5, 0);
  const bf = new Forge();
  bf.rod(0xd97706, [0, 0, 0], [0, 0.55, 0], 0.26, 0.34, 10);
  bf.hoop(0x334155, [0, 0.42, 0], 0.33, 0.03, [1, 1, 1], [Math.PI / 2, 0, 0], 10);
  bf.rod(0xfde68a, [0, 0.55, 0], [0, 1.25, 0], 0.025, 0.025, 5);
  bucket.add(new THREE.Mesh(bf.build(), FARM_MAT));
  root.add(bucket);

  // Lv.4+ Auto-Sprinkler brass spinner on top
  const sprinklerArm = new THREE.Group();
  sprinklerArm.position.set(0, 3.92, 0);
  const sf = new Forge();
  sf.rod(0xfacc15, [0, -0.1, 0], [0, 0.35, 0], 0.07, 0.07, 8);
  sf.rod(0x38bdf8, [-0.8, 0.25, 0], [0.8, 0.25, 0], 0.05, 0.05, 8);
  sprinklerArm.add(new THREE.Mesh(sf.build(), SHINY_MAT));
  sprinklerArm.visible = false;
  root.add(sprinklerArm);

  return { root, crank, bucket, waterDisc, sprinklerArm };
}

export function createFactoryRig(id: FactoryId): FactoryRig {
  const spec = FACTORIES[id];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const f = new Forge();
  // Stone foundation pad
  f.box(0x64748b, [0, 0.16, 0], [3.6, 0.32, 3.2]);
  // Main building walls
  f.box(spec.wallHex, [0, 1.35, 0], [3.1, 2.1, 2.7]);
  // Timber corner beams
  for (const sx of [-1.52, 1.52]) {
    for (const sz of [-1.32, 1.32]) {
      f.box(0x78350f, [sx, 1.35, sz], [0.22, 2.18, 0.22]);
    }
  }
  // Pitched colorful roof
  f.box(spec.roofHex, [0, 2.95, -0.78], [3.55, 0.22, 1.85], [0.55, 0, 0]);
  f.box(spec.roofHex, [0, 2.95, 0.78], [3.55, 0.22, 1.85], [-0.55, 0, 0]);
  f.box(0xfacc15, [0, 3.42, 0], [3.6, 0.18, 0.26]);
  // Door & glowing warm windows
  f.box(0x78350f, [0, 0.85, 1.38], [0.86, 1.3, 0.12]);
  f.box(0xfef08a, [-0.92, 1.5, 1.38], [0.58, 0.58, 0.08]);
  f.box(0xfef08a, [0.92, 1.5, 1.38], [0.58, 0.58, 0.08]);
  // Brick chimney
  f.box(0x991b1b, [1.0, 3.4, -0.7], [0.62, 1.9, 0.62]);
  f.box(0x475569, [1.0, 4.38, -0.7], [0.76, 0.16, 0.76]);

  // Unique architectural silhouette per factory!
  if (id === 'bakery') {
    // Round brick oven dome sticking out side
    f.oval(0xb91c1c, [-1.75, 1.0, 0.2], [0.75, 0.78, 0.75], undefined, 10);
    f.box(0xf97316, [-1.75, 0.7, 0.86], [0.46, 0.44, 0.12]);
  } else if (id === 'creamery') {
    // Giant wooden milk churn barrel outside
    f.rod(0xe0f2fe, [-1.85, 0.2, 0.3], [-1.85, 1.55, 0.3], 0.5, 0.42, 10);
    f.hoop(0x0284c7, [-1.85, 0.75, 0.3], 0.48, 0.05, [1, 1, 1], [Math.PI / 2, 0, 0], 10);
  } else if (id === 'tailor') {
    // Draped royal purple & gold banners on front!
    f.box(0x9333ea, [-1.45, 1.6, 1.44], [0.42, 1.25, 0.06]);
    f.box(0xfacc15, [1.45, 1.6, 1.44], [0.42, 1.25, 0.06]);
  } else if (id === 'smokehouse') {
    // Extra smoker vent pipes
    f.rod(0x334155, [-0.85, 3.0, -0.6], [-0.85, 4.25, -0.6], 0.22, 0.26, 8);
  }

  const mainMesh = new THREE.Mesh(f.build(), FARM_MAT);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  body.add(mainMesh);

  // Animated spinner (windmill blades, waterwheel, gear, or loom wheel)
  let spinner: THREE.Object3D | null = null;
  const spGroup = new THREE.Group();
  const sf = new Forge();
  if (id === 'eggMill') {
    spGroup.position.set(0, 2.55, 1.52);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      sf.box(0xfef3c7, [Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0], [1.45, 0.32, 0.06], [0, 0, a]);
    }
    sf.oval(0x78350f, [0, 0, 0.04], [0.22, 0.22, 0.16], undefined, 8);
    spGroup.add(new THREE.Mesh(sf.build(), FARM_MAT));
    body.add(spGroup);
    spinner = spGroup;
  } else {
    spGroup.position.set(-1.66, 1.65, 0);
    sf.hoop(0xfacc15, [0, 0, 0], 0.68, 0.08, [1, 1, 1], [0, Math.PI / 2, 0], 10);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      sf.box(0x94a3b8, [0, Math.sin(a) * 0.68, Math.cos(a) * 0.68], [0.16, 0.18, 0.18]);
    }
    spGroup.add(new THREE.Mesh(sf.build(), SHINY_MAT));
    body.add(spGroup);
    spinner = spGroup;
  }

  // Ground progress ring around factory
  const progressRing = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.48, 28),
    new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    }),
  );
  progressRing.rotation.x = -Math.PI / 2;
  progressRing.position.y = 0.07;
  progressRing.visible = false;
  root.add(progressRing);

  const glowLight = new THREE.PointLight(0xffb703, 0, 8);
  glowLight.position.set(0, 1.8, 1.9);
  root.add(glowLight);

  // Floating golden star badges showing factory level 1..5
  const levelBadges: THREE.Mesh[] = [];
  const starGeo = new THREE.OctahedronGeometry(0.18, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.6,
  });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(starGeo, starMat);
    m.position.set(-0.92 + i * 0.46, 3.95, 1.15);
    m.visible = false;
    root.add(m);
    levelBadges.push(m);
  }

  return {
    root,
    body,
    spinner,
    progressRing,
    glowLight,
    smokeOrigin: new THREE.Vector3(1.0, 4.5, -0.7),
    levelBadges,
  };
}

export function createWarehouseRig(): WarehouseRig {
  const root = new THREE.Group();
  const f = new Forge();
  f.box(0x64748b, [0, 0.16, 0], [5.4, 0.32, 3.8]);
  f.box(0xb91c1c, [0, 1.65, 0], [4.9, 2.7, 3.3]);
  // White barn trim & double doors
  f.box(0xf8fafc, [0, 1.15, 1.68], [2.1, 2.0, 0.12]);
  f.box(0x991b1b, [-0.52, 1.15, 1.72], [0.9, 1.85, 0.08]);
  f.box(0x991b1b, [0.52, 1.15, 1.72], [0.9, 1.85, 0.08]);
  // Gambrel barn roof
  f.box(0x475569, [0, 3.45, -1.0], [5.4, 0.22, 2.2], [0.58, 0, 0]);
  f.box(0x475569, [0, 3.45, 1.0], [5.4, 0.22, 2.2], [-0.58, 0, 0]);
  f.box(0xfacc15, [0, 4.1, 0], [5.45, 0.2, 0.3]);

  const mesh = new THREE.Mesh(f.build(), FARM_MAT);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);

  // Dynamic visual crate pile outside the barn showing how full it is!
  const crates: THREE.Mesh[] = [];
  const crateGeo = new THREE.BoxGeometry(0.68, 0.58, 0.68);
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 });
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Mesh(crateGeo, crateMat);
    const col = i % 4;
    const row = Math.floor(i / 4);
    c.position.set(-1.2 + col * 0.8, 0.45 + row * 0.6, 2.25);
    c.castShadow = true;
    c.visible = false;
    root.add(c);
    crates.push(c);
  }

  return { root, crates };
}

export function createTruckRig(): TruckRig {
  const root = new THREE.Group();
  const f = new Forge();
  // Royal blue & brass merchant steam-wagon / truck
  f.box(0x1d4ed8, [0, 0.95, 1.05], [1.7, 1.15, 1.3]); // Cab
  f.box(0x93c5fd, [0, 1.18, 1.72], [1.38, 0.56, 0.08]); // Windshield
  f.box(0xfacc15, [0, 1.58, 1.05], [1.78, 0.14, 1.38]); // Brass roof
  f.box(0x92400e, [0, 0.82, -0.75], [1.85, 0.82, 2.3]); // Cargo bed
  f.box(0xfef3c7, [0, 1.28, -0.75], [1.9, 0.14, 2.35]); // Side rail trim
  // Headlights
  for (const s of [-0.55, 0.55]) {
    f.oval(0xfef08a, [s, 0.76, 1.72], [0.16, 0.16, 0.1], undefined, 8);
  }
  const mesh = new THREE.Mesh(f.build(), SHINY_MAT);
  mesh.castShadow = true;
  root.add(mesh);

  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12);
  wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  for (const [wx, wz] of [
    [-0.96, 1.05],
    [0.96, 1.05],
    [-0.96, -1.1],
    [0.96, -1.1],
  ]) {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.42, wz);
    w.castShadow = true;
    root.add(w);
    wheels.push(w);
  }

  const cargo = new THREE.Group();
  const cf = new Forge();
  cf.box(0xf59e0b, [-0.35, 1.45, -0.5], [0.7, 0.6, 0.7]);
  cf.box(0x22c55e, [0.4, 1.45, -0.95], [0.65, 0.55, 0.65]);
  cf.oval(0xfacc15, [0.15, 1.85, -0.65], [0.42, 0.3, 0.42], undefined, 8);
  cargo.add(new THREE.Mesh(cf.build(), FARM_MAT));
  cargo.visible = false;
  root.add(cargo);

  return { root, wheels, cargo };
}

export function createAirshipRig(): AirshipRig {
  const root = new THREE.Group();
  const f = new Forge();
  // Royal golden-and-crimson dirigible balloon!
  f.oval(0xf59e0b, [0, 1.6, 0], [1.45, 1.35, 3.4], undefined, 16);
  f.oval(0x2563eb, [0, 1.6, 0], [1.48, 0.32, 3.42], undefined, 14);
  // Tail fins
  f.box(0xdc2626, [0, 2.25, -2.75], [0.14, 1.35, 1.15]);
  f.box(0xdc2626, [0, 1.6, -2.75], [2.4, 0.14, 1.0]);
  // Hanging gondola
  f.box(0x78350f, [0, 0, 0.2], [0.9, 0.65, 1.6]);
  for (const sx of [-0.45, 0.45]) {
    for (const sz of [-0.45, 0.75]) {
      f.rod(0x475569, [sx, 0.3, sz], [sx * 1.4, 1.15, sz], 0.03, 0.03, 5);
    }
  }
  const mesh = new THREE.Mesh(f.build(), SHINY_MAT);
  mesh.castShadow = true;
  root.add(mesh);

  const propeller = new THREE.Group();
  propeller.position.set(0, 0.05, -0.72);
  const pf = new Forge();
  pf.box(0xfef3c7, [0, 0, 0], [1.3, 0.14, 0.06]);
  pf.box(0xfef3c7, [0, 0, 0], [0.14, 1.3, 0.06]);
  propeller.add(new THREE.Mesh(pf.build(), SHINY_MAT));
  root.add(propeller);

  return { root, propeller };
}

export function createGrassPatchMesh(biome: BiomeSpec): THREE.Group {
  const group = new THREE.Group();
  const f = new Forge();
  // Lush soft ground turf disc
  f.rod(biome.grassHex, [0, 0, 0], [0, 0.07, 0], 1.15, 1.08, 12);
  // 11 swaying 3D grass tufts + tiny golden/white meadow wildflowers!
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + (i % 3) * 0.25;
    const rad = i === 0 ? 0.05 : 0.32 + (i % 4) * 0.19;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const h = 0.42 + (i % 3) * 0.16;
    f.rod(i % 2 === 0 ? biome.grassTipHex : biome.grassHex, [x, 0.05, z], [x * 1.18, h, z * 1.18], 0.09, 0.015, 4);
    if (i % 4 === 1) {
      f.oval(i % 8 === 1 ? 0xfef08a : 0xfda4af, [x * 1.15, h + 0.04, z * 1.15], [0.08, 0.06, 0.08], undefined, 6);
    }
  }
  const mesh = new THREE.Mesh(f.build(), FARM_MAT);
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

export function createParachuteRig(): THREE.Group {
  const g = new THREE.Group();
  const f = new Forge();
  // Striped silk dome canopy
  const canopyGeo = new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  f.geometry(canopyGeo, 0xfef3c7, [0, 1.55, 0]);
  f.hoop(0xf59e0b, [0, 1.48, 0], 0.94, 0.055, [1, 1, 1], [Math.PI / 2, 0, 0], 14);
  // 4 rigging lines down to the supply crate
  for (const [cx, cz] of [
    [-0.72, -0.52],
    [0.72, -0.52],
    [-0.72, 0.52],
    [0.72, 0.52],
  ]) {
    f.rod(0xd6d3d1, [0, 0.45, 0], [cx, 1.48, cz], 0.018, 0.018, 4);
  }
  const mesh = new THREE.Mesh(f.build(), FARM_MAT);
  mesh.castShadow = true;
  g.add(mesh);
  return g;
}

export function createTreasureChestMesh(): THREE.Group {
  const g = new THREE.Group();
  const f = new Forge();
  f.box(0x78350f, [0, 0.34, 0], [1.1, 0.62, 0.76]);
  f.box(0x92400e, [0, 0.72, 0], [1.14, 0.24, 0.78]);
  // Forged golden bands & lock
  for (const sx of [-0.42, 0.42]) {
    f.box(0xfacc15, [sx, 0.48, 0], [0.1, 0.88, 0.82]);
  }
  f.box(0xfde047, [0, 0.52, 0.42], [0.22, 0.26, 0.08]);
  const mesh = new THREE.Mesh(f.build(), SHINY_MAT);
  mesh.castShadow = true;
  g.add(mesh);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.05, 22),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  const glow = new THREE.PointLight(0xfacc15, 2.0, 7);
  glow.position.y = 1.2;
  g.add(glow);
  return g;
}

export function createVillagerRig(role: VillagerRole): VillagerRig {
  const spec = VILLAGERS[role];
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(SHADOW_GEO, SHADOW_MAT);
  shadow.scale.setScalar(0.5);
  shadow.position.y = 0.03;
  root.add(shadow);

  // Articulated torso + head + role-specific hat!
  const bf = new Forge();
  bf.box(spec.tunicHex, [0, 0.92, 0], [0.46, 0.62, 0.3]); // Tunic
  bf.box(0x451a03, [0, 0.66, 0], [0.48, 0.1, 0.32]); // Belt
  bf.oval(0xfed7aa, [0, 1.44, 0], [0.22, 0.23, 0.22], undefined, 10); // Head
  addEyes(bf, 0.08, 1.46, 0.18, 0.032);

  if (role === 'waterboy') {
    // Wide straw sun hat
    bf.rod(spec.hatHex, [0, 1.62, 0], [0, 1.68, 0], 0.42, 0.42, 12);
    bf.rod(spec.hatHex, [0, 1.68, 0], [0, 1.84, 0], 0.24, 0.2, 10);
  } else if (role === 'artisan') {
    // Puffy chef/miller toque hat
    bf.rod(0xffffff, [0, 1.6, 0], [0, 1.76, 0], 0.24, 0.28, 10);
    bf.oval(0xffffff, [0, 1.84, 0], [0.28, 0.18, 0.28], undefined, 9);
  } else if (role === 'merchant') {
    // Royal feathered cap
    bf.oval(spec.tunicHex, [0, 1.66, 0], [0.28, 0.14, 0.28], undefined, 10);
    bf.rod(0xfacc15, [0.16, 1.72, 0], [0.34, 2.02, -0.06], 0.04, 0.015, 6);
  } else if (role === 'guard') {
    // Forged steel helmet
    bf.oval(0x94a3b8, [0, 1.56, 0], [0.25, 0.2, 0.25], undefined, 10);
    bf.box(0xef4444, [0, 1.78, 0], [0.06, 0.18, 0.34]); // Crest
  } else {
    // Harvester wide cap
    bf.rod(spec.hatHex, [0, 1.62, 0], [0, 1.78, 0], 0.32, 0.22, 10);
  }

  const body = new THREE.Mesh(bf.build(), FARM_MAT);
  body.castShadow = true;
  root.add(body);

  // Legs
  const lf = new Forge();
  lf.box(0x334155, [0, -0.28, 0], [0.16, 0.56, 0.18]);
  const legGeo = lf.build();
  const leftLeg = new THREE.Mesh(legGeo, FARM_MAT);
  leftLeg.position.set(-0.12, 0.58, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, FARM_MAT);
  rightLeg.position.set(0.12, 0.58, 0);
  rightLeg.castShadow = true;
  root.add(leftLeg, rightLeg);

  // Arms + Role tool prop in right hand!
  const af = new Forge();
  af.box(spec.tunicHex, [0, -0.22, 0], [0.14, 0.46, 0.15]);
  const leftArm = new THREE.Mesh(af.build(), FARM_MAT);
  leftArm.position.set(-0.31, 1.15, 0);
  leftArm.castShadow = true;

  const raf = new Forge();
  raf.box(spec.tunicHex, [0, -0.22, 0], [0.14, 0.46, 0.15]);
  if (role === 'waterboy') {
    raf.rod(0x38bdf8, [0, -0.48, 0.16], [0, -0.22, 0.16], 0.14, 0.18, 8); // Water bucket
  } else if (role === 'harvester') {
    raf.rod(0xd97706, [0, -0.45, 0.18], [0, -0.22, 0.18], 0.18, 0.22, 8); // Harvest basket
  } else if (role === 'guard') {
    raf.rod(0x78350f, [0, -0.5, 0.18], [0, 1.1, 0.18], 0.035, 0.035, 6); // Spear shaft
    raf.rod(0xe2e8f0, [0, 1.1, 0.18], [0, 1.48, 0.18], 0.075, 0.008, 6); // Spear blade
  } else if (role === 'merchant') {
    raf.oval(0xfacc15, [0, -0.42, 0.16], [0.15, 0.18, 0.15], undefined, 8); // Gold pouch
  }
  const rightArm = new THREE.Mesh(raf.build(), SHINY_MAT);
  rightArm.position.set(0.31, 1.15, 0);
  rightArm.castShadow = true;
  root.add(leftArm, rightArm);

  return { root, body, leftLeg, rightLeg, leftArm, rightArm };
}

export function createPastureFenceAndSoil(halfX: number, halfZ: number, biome: BiomeSpec): THREE.Group {
  const g = new THREE.Group();
  const tex = getBiomeTextures(biome);

  // Playable tilled soil pasture scaled to current Farm Tier!
  const fieldGeo = new THREE.PlaneGeometry(halfX * 2 + 1.0, halfZ * 2 + 1.0);
  fieldGeo.rotateX(-Math.PI / 2);
  const field = new THREE.Mesh(
    fieldGeo,
    new THREE.MeshStandardMaterial({ map: tex.soil, roughness: 0.95, metalness: 0 }),
  );
  field.position.y = 0.015;
  field.receiveShadow = true;
  field.name = 'farm-soil';
  g.add(field);

  // Perimeter wooden pasture fence matching exact tier size
  const f = new Forge();
  const fx = halfX + 0.8;
  const fz = halfZ + 0.8;
  const stepX = (fx * 2) / Math.max(8, Math.round(fx));
  const stepZ = (fz * 2) / Math.max(6, Math.round(fz));

  for (let x = -fx; x <= fx + 0.05; x += stepX) {
    // North fence (gap around well)
    if (Math.abs(x) > 2.3) {
      f.rod(0x78350f, [x, 0, -fz], [x, 1.05, -fz], 0.09, 0.08, 6);
      if (x + stepX <= fx + 0.05 && Math.abs(x + stepX * 0.5) > 2.3) {
        f.rod(0x92400e, [x, 0.42, -fz], [x + stepX, 0.42, -fz], 0.055, 0.055, 5);
        f.rod(0x92400e, [x, 0.82, -fz], [x + stepX, 0.82, -fz], 0.055, 0.055, 5);
      }
    }
    // South fence (gap around warehouse)
    if (x < fx - 8.2) {
      f.rod(0x78350f, [x, 0, fz], [x, 1.05, fz], 0.09, 0.08, 6);
      if (x + stepX < fx - 8.2) {
        f.rod(0x92400e, [x, 0.42, fz], [x + stepX, 0.42, fz], 0.055, 0.055, 5);
        f.rod(0x92400e, [x, 0.82, fz], [x + stepX, 0.82, fz], 0.055, 0.055, 5);
      }
    }
  }
  for (let z = -fz; z <= fz + 0.05; z += stepZ) {
    for (const sx of [-fx, fx]) {
      f.rod(0x78350f, [sx, 0, z], [sx, 1.05, z], 0.09, 0.08, 6);
      if (z + stepZ <= fz + 0.05) {
        f.rod(0x92400e, [sx, 0.42, z], [sx, 0.42, z + stepZ], 0.055, 0.055, 5);
        f.rod(0x92400e, [sx, 0.82, z], [sx, 0.82, z + stepZ], 0.055, 0.055, 5);
      }
    }
  }
  const fenceMesh = new THREE.Mesh(f.build(), FARM_MAT);
  fenceMesh.castShadow = true;
  fenceMesh.receiveShadow = true;
  g.add(fenceMesh);
  return g;
}

export function createButterflyRig(colorHex: number): ButterflyRig {
  const root = new THREE.Group();
  const wingGeo = new THREE.PlaneGeometry(0.26, 0.2);
  wingGeo.translate(0.13, 0, 0);
  const wingMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
  });
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.scale.x = -1;
  root.add(leftWing, rightWing);
  return { root, leftWing, rightWing };
}

export function createFarmEnvironment(biome: BiomeSpec): {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  waterTex: THREE.CanvasTexture;
  clouds: THREE.Group;
} {
  const group = new THREE.Group();
  const tex = getBiomeTextures(biome);

  // Full atmospheric sky dome gradient + glowing sunlit orb!
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false }),
  );
  group.add(skyDome);

  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff7c2, fog: false }),
  );
  sunOrb.position.set(42, 46, -54);
  group.add(sunOrb);

  // Wide surrounding rolling countryside terrain with painterly meadow texture
  const outerGeo = new THREE.PlaneGeometry(185, 185, 20, 20);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshStandardMaterial({
    map: tex.meadow,
    roughness: 0.92,
    metalness: 0.02,
  });
  const outerGround = new THREE.Mesh(outerGeo, outerMat);
  outerGround.position.y = -0.06;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Cobblestone road leading from south gate to the Kingdom Trade Highway
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 46),
    new THREE.MeshStandardMaterial({ map: tex.road, roughness: 0.88 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(17.5, 0.02, 18.5);
  road.receiveShadow = true;
  group.add(road);

  // Sparkling side pond / river bay with scrolling caustic water texture
  const waterMesh = new THREE.Mesh(
    new THREE.CircleGeometry(8.2, 28),
    new THREE.MeshStandardMaterial({
      map: tex.water,
      roughness: 0.14,
      metalness: 0.22,
      emissive: biome.waterHex,
      emissiveIntensity: 0.14,
    }),
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-28.5, 0.03, -8.5);
  group.add(waterMesh);

  // Picturesque perimeter trees & rolling horizon hills (pushed wide so Tier 4 farm never clips!)
  const f = new Forge();
  const treeSpots: Array<[number, number, number]> = [
    [-28, -22, 1.4],
    [-18, -24, 1.25],
    [-8, -25, 1.3],
    [9, -25, 1.35],
    [19, -24, 1.25],
    [29, -21, 1.45],
    [-31, 4, 1.3],
    [-29, 17, 1.4],
    [30, -5, 1.3],
    [31, 10, 1.25],
    [-20, 23, 1.2],
    [-8, 24, 1.15],
    [32, -16, 1.35],
    [-32, -15, 1.3],
  ];
  for (const [tx, tz, sc] of treeSpots) {
    f.rod(0x6b4423, [tx, 0, tz], [tx, 2.8 * sc, tz], 0.34 * sc, 0.22 * sc, 7);
    f.oval(biome.treeLeafHex, [tx, 3.6 * sc, tz], [1.7 * sc, 1.5 * sc, 1.7 * sc], undefined, 9);
    f.oval(biome.grassTipHex, [tx + 0.55 * sc, 4.3 * sc, tz + 0.3 * sc], [1.05 * sc, 0.95 * sc, 1.05 * sc], undefined, 8);
  }

  // Distant rolling hills for lush horizon depth
  const hills: Array<[number, number, number, number]> = [
    [-35, -34, 16, 5.5],
    [0, -38, 22, 6.8],
    [36, -32, 18, 5.2],
    [-42, 4, 15, 4.5],
    [42, 2, 16, 4.8],
  ];
  for (const [hx, hz, hr, hh] of hills) {
    f.oval(biome.groundHex, [hx, -0.5, hz], [hr, hh, hr * 0.72], undefined, 10);
  }

  const sceneryMesh = new THREE.Mesh(f.build(), FARM_MAT);
  sceneryMesh.castShadow = true;
  sceneryMesh.receiveShadow = true;
  group.add(sceneryMesh);

  // Drifting stylized puffy clouds overhead
  const clouds = new THREE.Group();
  const cf = new Forge();
  const cloudCenters: Array<[number, number, number]> = [
    [-26, 17, -26],
    [4, 19, -30],
    [28, 16, -24],
    [-14, 18, -14],
    [22, 17, -12],
  ];
  for (const [cx, cy, cz] of cloudCenters) {
    cf.oval(0xffffff, [cx, cy, cz], [3.6, 1.2, 2.0], undefined, 8);
    cf.oval(0xf8fafc, [cx + 2.2, cy - 0.2, cz + 0.4], [2.4, 0.95, 1.6], undefined, 8);
    cf.oval(0xf8fafc, [cx - 2.3, cy - 0.25, cz - 0.3], [2.2, 0.9, 1.5], undefined, 8);
  }
  clouds.add(
    new THREE.Mesh(
      cf.build(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78 }),
    ),
  );
  group.add(clouds);

  return { group, waterMesh, waterTex: tex.water, clouds };
}
