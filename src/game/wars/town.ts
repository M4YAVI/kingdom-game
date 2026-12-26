import * as THREE from 'three';
import { Forge, type V3 } from './forge';
import { gable, PLOT_HALF, toLocal, toWorld, type FortLayout, type Plot, type Solid } from './fortress';
import type { KingdomFort } from './earthKingdoms';
import { clamp } from '../util';

/** Living village beside a fort: crops that ripen, grazing animals, market, workshops, cottages. */

type Species = 'chicken' | 'sheep' | 'cow' | 'pig' | 'horse';
interface Breed {
  hip: number; leg: number; legs: V3[]; neck: V3; speed: number;
  body(f: Forge): void; head(f: Forge): void; limb(f: Forge): void;
}

const quad = (x: number, z: number, y: number): V3[] => [[-x, y, z], [x, y, z], [-x, y, -z], [x, y, -z]];

const BREEDS: Record<Species, Breed> = {
  cow: {
    hip: 0.78, leg: 0.78, legs: quad(0.27, 0.58, 0.78), neck: [0, 1.32, 0.86], speed: 0.6,
    body(f) {
      f.oval(0xf1ece2, [0, 1.12, 0], [0.44, 0.43, 0.95], undefined, 12);
      f.oval(0x3a2a22, [0.2, 1.26, 0.28], [0.29, 0.3, 0.36]);
      f.oval(0x3a2a22, [-0.2, 1.2, -0.42], [0.28, 0.31, 0.34]);
      f.oval(0xe2a4a0, [0, 0.76, -0.45], [0.17, 0.12, 0.2]);
      f.rod(0x3a2a22, [0, 1.36, -0.92], [0, 0.72, -1.04], 0.03, 0.02, 5);
    },
    head(f) {
      f.rod(0xf1ece2, [0, -0.12, -0.16], [0, 0.12, 0.2], 0.23, 0.18, 8);
      f.oval(0x3a2a22, [0, 0.14, 0.34], [0.17, 0.18, 0.27]);
      f.oval(0xd9a9a0, [0, 0.05, 0.57], [0.14, 0.11, 0.1]);
      for (const s of [-1, 1]) {
        f.rod(0xe8dcc0, [s * 0.12, 0.27, 0.24], [s * 0.28, 0.42, 0.26], 0.035, 0.01, 5);
        f.oval(0x3a2a22, [s * 0.26, 0.2, 0.2], [0.11, 0.05, 0.05]);
      }
    },
    limb(f) { f.rod(0xe8e0d2, [0, 0, 0], [0, -0.68, 0], 0.1, 0.065, 6); f.rod(0x2b211d, [0, -0.68, 0], [0, -0.78, 0], 0.075, 0.08, 6); },
  },
  horse: {
    hip: 0.98, leg: 0.98, legs: quad(0.21, 0.56, 0.98), neck: [0, 1.52, 0.72], speed: 1,
    body(f) {
      f.oval(0x7a4a2b, [0, 1.3, 0], [0.34, 0.36, 0.88], undefined, 12);
      f.rod(0x2a1a12, [0, 1.46, -0.8], [0, 0.72, -1.02], 0.09, 0.03, 6);
    },
    head(f) {
      f.rod(0x7a4a2b, [0, -0.2, -0.1], [0, 0.46, 0.28], 0.21, 0.12, 8);
      f.box(0x2a1a12, [0, 0.2, -0.03], [0.06, 0.62, 0.13], [0.5, 0, 0]);
      f.oval(0x7a4a2b, [0, 0.46, 0.47], [0.12, 0.13, 0.29]);
      for (const s of [-1, 1]) f.rod(0x7a4a2b, [s * 0.07, 0.56, 0.3], [s * 0.08, 0.72, 0.3], 0.04, 0.01, 4);
    },
    limb(f) { f.rod(0x6b3f24, [0, 0, 0], [0, -0.86, 0], 0.1, 0.05, 6); f.rod(0x1d1512, [0, -0.86, 0], [0, -0.98, 0], 0.07, 0.08, 6); },
  },
  sheep: {
    hip: 0.4, leg: 0.4, legs: quad(0.15, 0.25, 0.4), neck: [0, 0.76, 0.4], speed: 0.6,
    body(f) {
      f.oval(0xf3efe6, [0, 0.62, 0], [0.3, 0.29, 0.47], undefined, 10);
      for (let i = 0; i < 9; i++) f.gem(i % 2 ? 0xfaf7f0 : 0xe9e4d8, [Math.sin(i * 2.4) * 0.2, 0.68 + Math.cos(i * 1.7) * 0.14, -0.36 + i * 0.09], [0.15, 0.14, 0.15]);
    },
    head(f) {
      f.oval(0x2c2624, [0, 0.03, 0.12], [0.1, 0.12, 0.18]);
      f.gem(0xfaf7f0, [0, 0.12, 0], [0.13, 0.1, 0.12]);
      for (const s of [-1, 1]) f.oval(0x2c2624, [s * 0.14, 0.06, 0.04], [0.07, 0.03, 0.03]);
    },
    limb(f) { f.rod(0x2c2624, [0, 0, 0], [0, -0.4, 0], 0.045, 0.035, 5); },
  },
  pig: {
    hip: 0.3, leg: 0.3, legs: quad(0.15, 0.27, 0.3), neck: [0, 0.52, 0.42], speed: 0.7,
    body(f) { f.oval(0xe8a59a, [0, 0.5, 0], [0.27, 0.26, 0.5], undefined, 10); f.hoop(0xd98d84, [0, 0.6, -0.52], 0.05, 0.014); },
    head(f) {
      f.oval(0xe8a59a, [0, 0, 0.1], [0.18, 0.18, 0.2]);
      f.rod(0xd98d84, [0, -0.04, 0.24], [0, -0.04, 0.36], 0.08, 0.08, 8);
      for (const s of [-1, 1]) f.gem(0xd98d84, [s * 0.11, 0.16, 0.08], [0.06, 0.08, 0.03]);
    },
    limb(f) { f.rod(0xdb968b, [0, 0, 0], [0, -0.3, 0], 0.06, 0.045, 5); },
  },
  chicken: {
    hip: 0.17, leg: 0.17, legs: [[-0.05, 0.17, 0], [0.05, 0.17, 0]], neck: [0, 0.36, 0.12], speed: 0.8,
    body(f) { f.oval(0xf6f0e2, [0, 0.27, 0], [0.12, 0.12, 0.18]); f.gem(0xb9572c, [0, 0.38, -0.2], [0.04, 0.12, 0.08]); },
    head(f) {
      f.oval(0xf6f0e2, [0, 0.06, 0.02], [0.055, 0.09, 0.06]);
      f.gem(0xd1242a, [0, 0.16, 0.02], [0.02, 0.05, 0.05]);
      f.rod(0xe8a22c, [0, 0.07, 0.06], [0, 0.06, 0.13], 0.025, 0.004, 4);
    },
    limb(f) { f.rod(0xe8a22c, [0, 0, 0], [0, -0.17, 0], 0.014, 0.012, 4); },
  },
};

/** What each pasture level adds. */
const HERD: ReadonlyArray<Partial<Record<Species, number>>> = [
  {}, { sheep: 3, chicken: 4 }, { sheep: 4, chicken: 5, cow: 2 }, { sheep: 4, chicken: 6, cow: 3, pig: 3 }, { sheep: 5, chicken: 7, cow: 4, pig: 4, horse: 2 },
];

interface Animal { x: number; z: number; gx: number; gz: number; yaw: number; wait: number; phase: number; graze: number; fright: number }
interface Herd { breed: Breed; animals: Animal[]; body: THREE.InstancedMesh; head: THREE.InstancedMesh; limb: THREE.InstancedMesh; home: Plot }

const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide });
const breedGeo = new Map<Species, [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]>();
let wheat: THREE.BufferGeometry | null = null;

function geometryFor(s: Species) {
  let g = breedGeo.get(s);
  if (!g) {
    const make = (draw: (f: Forge) => void) => { const f = new Forge(); draw(f); return f.build(); };
    g = [make(BREEDS[s].body), make(BREEDS[s].head), make(BREEDS[s].limb)];
    breedGeo.set(s, g);
  }
  return g;
}

function wheatClump() {
  if (wheat) return wheat;
  const f = new Forge();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const x = Math.sin(a) * 0.15;
    const z = Math.cos(a) * 0.15;
    const top: V3 = [x * 2, 0.86 + (i % 3) * 0.07, z * 2];
    const c = Math.cos(a) * 0.028;
    const s = Math.sin(a) * 0.028;
    f.tri(0xb8b8b8, [x - c, 0, z + s], [x + c, 0, z - s], top);
    f.gem(0xffffff, top, [0.04, 0.13, 0.04]);
  }
  return (wheat = f.build());
}

const M = new THREE.Matrix4();
const N = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const young = new THREE.Color(0x4f8f2d);
const ripe = new THREE.Color(0xe3b448);
const parched = new THREE.Color(0x7c5a2d);

const signature = (f: KingdomFort) => Object.values(f.town).join();

export class TownView {
  private readonly group = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly solids: Solid[] = [];
  private readonly herds: Herd[] = [];
  private crops: THREE.InstancedMesh | null = null;
  private cropSpots: Array<{ x: number; y: number; z: number; s: number; yaw: number }> = [];
  private cropMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  private shownCrop = -1;
  readonly key: string;

  constructor(private scene: THREE.Scene, readonly layout: FortLayout, fort: KingdomFort, private heightAt: (x: number, z: number) => number) {
    this.key = signature(fort);
    this.group.position.set(layout.x, layout.y, layout.z);
    this.group.rotation.y = layout.yaw;
    const f = new Forge();
    let field = 0;
    for (const plot of layout.plots) {
      const level = fort.town[plot.kind];
      switch (plot.kind) {
        case 'farm':
          if (++field <= Math.min(3, level)) this.drawField(f, plot);
          break;
        case 'pasture': if (level) this.drawPasture(f, plot, level); break;
        case 'fishery': if (level) this.drawFishery(f, plot, level); break;
        case 'market': if (level) this.drawMarket(f, plot, level); break;
        case 'lumber': if (level) this.drawLumber(f, plot, level); break;
        case 'mine': if (level) this.drawMine(f, plot, level); break;
        case 'smelter': if (level) this.drawSmelter(f, plot, level); break;
        case 'quarry': if (level) this.drawQuarry(f, plot, level); break;
        case 'granary': if (level) this.drawGranary(f, plot, level); break;
        case 'apothecary': if (level) this.drawApothecary(f, plot, level); break;
        case 'cottages': for (let i = 0; i < Math.min(4, level); i++) this.drawCottage(f, plot, i); break;
      }
    }
    const geo = f.build();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    this.geos.push(geo);
    this.group.add(mesh);
    if (this.cropSpots.length) {
      this.crops = new THREE.InstancedMesh(wheatClump(), this.cropMat, this.cropSpots.length);
      this.crops.receiveShadow = true;
      this.crops.frustumCulled = false;
      this.group.add(this.crops);
    }
    layout.solids.push(...this.solids);
    scene.add(this.group);
  }

  static matches(v: TownView, fort: KingdomFort) { return v.layout.id === fort.id && v.key === signature(fort); }

  /** Terrain height relative to the fort floor. */
  private ground(x: number, z: number) {
    const w = toWorld(this.layout, x, z);
    return this.heightAt(w.x, w.z) - this.layout.y;
  }

  private block(x: number, z: number, hx: number, hz: number) {
    this.solids.push({ cx: x, cz: z, hx, hz, h: 60, base: -20, kind: 'prop' });
  }

  private fence(f: Forge, p: Plot, half: number) {
    const n = 7;
    for (let side = 0; side < 4; side++) {
      const a = (side * Math.PI) / 2;
      const at = (i: number): V3 => {
        const u = -half + (i * half * 2) / n;
        const x = p.x + u * Math.cos(a) + half * Math.sin(a);
        const z = p.z - u * Math.sin(a) + half * Math.cos(a);
        return [x, this.ground(x, z), z];
      };
      for (let i = 0; i < n; i++) {
        const [x, y, z] = at(i);
        f.rod(0x6b4a2f, [x, y - 0.3, z], [x, y + 1.05, z], 0.07, 0.06, 5);
        if (side === 0 && i === 3) continue; // gateway
        const b = at(i + 1);
        for (const h of [0.45, 0.86]) f.rod(0x87623f, [x, y + h, z], [b[0], b[1] + h, b[2]], 0.04, 0.04, 4);
      }
    }
  }

  private drawField(f: Forge, p: Plot) {
    const half = PLOT_HALF - 0.4;
    const rows = 14;
    const cols = 6;
    const pt = (i: number, j: number): V3 => {
      const x = p.x - half + (i * half * 2) / rows;
      const z = p.z - half + (j * half * 2) / cols;
      return [x, this.ground(x, z) + (i % 2 ? 0.14 : 0.03), z];
    };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      f.quad(i % 2 ? 0x5a3d26 : 0x6d4b30, pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j));
    }
    for (let i = 1; i < rows; i += 1) for (let j = 0; j < 20; j++) {
      const seed = Math.sin(i * 91.7 + j * 37.3 + p.x) * 43758.5;
      const r = seed - Math.floor(seed);
      const x = p.x - half + (i * half * 2) / rows + (r - 0.5) * 0.24;
      const z = p.z - half + 0.35 + (j * (half * 2 - 0.7)) / 19;
      this.cropSpots.push({ x, y: this.ground(x, z) + 0.04, z, s: 0.85 + r * 0.35, yaw: r * 6 });
    }
    // Scarecrow
    const y = this.ground(p.x, p.z);
    f.rod(0x6b4a2f, [p.x, y, p.z], [p.x, y + 1.9, p.z], 0.05, 0.05, 5);
    f.rod(0x6b4a2f, [p.x - 0.7, y + 1.4, p.z], [p.x + 0.7, y + 1.4, p.z], 0.04, 0.04, 5);
    f.box(0x9c3b2e, [p.x, y + 1.25, p.z], [0.55, 0.7, 0.22]);
    f.oval(0xe3c67c, [p.x, y + 1.95, p.z], [0.17, 0.2, 0.17]);
    f.rod(0xb98d3e, [p.x, y + 2.05, p.z], [p.x, y + 2.35, p.z], 0.32, 0.06, 8);
  }

  private house(f: Forge, x: number, z: number, w: number, d: number, h: number, wall: number, roof: number, yaw = 0) {
    const y = this.ground(x, z);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const at = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    f.box(0x7d7a74, [x, y - 0.35, z], [w + 0.2, 1.3, d + 0.2], [0, yaw, 0]);
    f.box(wall, [x, y + h / 2 + 0.25, z], [w, h, d], [0, yaw, 0]);
    gable(f, roof, x, y + h + 0.2, z, w + 0.7, d + 0.9, d * 0.46, yaw);
    f.box(0x4c3422, at(0, 1.15, d / 2 + 0.03), [1, 1.9, 0.08], [0, yaw, 0]);
    for (const e of [-1, 1]) {
      f.box(0x5f4128, at(e * (w / 2 - 0.08), h / 2 + 0.3, d / 2 + 0.03), [0.16, h, 0.08], [0, yaw, 0]);
      f.box(0xffd98a, at(e * w * 0.3, 1.55, d / 2 + 0.03), [0.55, 0.55, 0.08], [0, yaw, 0]);
    }
    this.block(x, z, Math.abs(c) * w / 2 + Math.abs(s) * d / 2, Math.abs(s) * w / 2 + Math.abs(c) * d / 2);
  }

  private drawPasture(f: Forge, p: Plot, level: number) {
    this.fence(f, p, PLOT_HALF);
    this.house(f, p.x - 3.4, p.z - 4, 4, 3, 2.3, 0x9a3f32, 0x5c4632);
    const y = this.ground(p.x + 3.4, p.z - 4.6);
    f.box(0x6b4a2f, [p.x + 3.4, y + 0.25, p.z - 4.6], [2.2, 0.5, 0.7]);
    f.box(0x3b7f9c, [p.x + 3.4, y + 0.47, p.z - 4.6], [2, 0.08, 0.5]);
    for (let i = 0; i < 3; i++) {
      const hx = p.x + 0.4 + i * 0.95;
      f.rod(0xd8b957, [hx, this.ground(hx, p.z - 5.6) + 0.42, p.z - 6], [hx, this.ground(hx, p.z - 5.6) + 0.42, p.z - 5.1], 0.42, 0.42, 10);
    }
    for (const [name, n] of Object.entries(HERD[level]) as Array<[Species, number]>) {
      const breed = BREEDS[name];
      const animals = Array.from({ length: n }, (): Animal => {
        const x = p.x + (Math.random() - 0.5) * 10;
        const z = p.z + Math.random() * 5;
        return { x, z, gx: x, gz: z, yaw: Math.random() * 6, wait: Math.random() * 5, phase: Math.random() * 6, graze: 0, fright: 0 };
      });
      const [body, head, limb] = geometryFor(name);
      const mk = (g: THREE.BufferGeometry, k: number) => {
        const im = new THREE.InstancedMesh(g, mat, k);
        im.castShadow = true;
        im.frustumCulled = false;
        this.group.add(im);
        return im;
      };
      this.herds.push({ breed, animals, home: p, body: mk(body, n), head: mk(head, n), limb: mk(limb, n * breed.legs.length) });
    }
  }

  private drawMarket(f: Forge, p: Plot, level: number) {
    // Cobbled square with a well at its centre and stalls around it.
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = p.x - 5 + i * 2;
      const z = p.z - 5 + j * 2;
      f.box((i + j) % 2 ? 0x9a9184 : 0x8c8478, [x, this.ground(x, z) - 0.04, z], [2.02, 0.14, 2.02]);
    }
    const y = this.ground(p.x, p.z);
    f.rod(0x8b857b, [p.x, y - 0.2, p.z], [p.x, y + 0.85, p.z], 0.95, 0.9, 12);
    f.rod(0x2c5f7a, [p.x, y + 0.8, p.z], [p.x, y + 0.88, p.z], 0.7, 0.7, 12);
    for (const s of [-1, 1]) f.rod(0x6b4a2f, [p.x + s * 0.8, y, p.z], [p.x + s * 0.8, y + 2.2, p.z], 0.07, 0.07, 5);
    gable(f, 0x8a4b32, p.x, y + 2.1, p.z, 2.3, 1.7, 0.7);
    this.block(p.x, p.z, 0.8, 0.8);
    const spots: Array<[number, number]> = [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2], [0, -4.8], [0, 4.8]];
    const cloth = [0xc8323a, 0x2f6fc0, 0xd99a2b, 0x3f8f4c, 0x8d4bb0, 0xc8323a];
    const goods = [0xd9482f, 0xe8c04a, 0x6fae3c, 0xb5713a, 0xf0e6d2, 0xa03a58];
    spots.slice(0, level + 2).forEach(([dx, dz], i) => {
      const x = p.x + dx;
      const z = p.z + dz;
      const g = this.ground(x, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.rod(0x6b4a2f, [x + sx * 1.25, g, z + sz * 0.8], [x + sx * 1.25, g + (sz > 0 ? 2 : 2.4), z + sz * 0.8], 0.05, 0.05, 5);
      for (let k = 0; k < 6; k++) {
        const a = x - 1.45 + k * 0.483;
        f.quad(k % 2 ? 0xf3ead8 : cloth[i], [a, g + 1.92, z + 1.1], [a + 0.483, g + 1.92, z + 1.1], [a + 0.483, g + 2.5, z - 0.95], [a, g + 2.5, z - 0.95]);
      }
      f.box(0x87623f, [x, g + 0.5, z], [2.5, 0.95, 0.9]);
      for (let k = 0; k < 4; k++) {
        const cx = x - 0.9 + k * 0.6;
        f.box(0x5f4128, [cx, g + 1.05, z + 0.05], [0.52, 0.16, 0.6]);
        for (let q = 0; q < 5; q++) f.gem(goods[(i + k) % 6], [cx - 0.16 + (q % 3) * 0.16, g + 1.18, z - 0.1 + Math.floor(q / 3) * 0.25], [0.09, 0.09, 0.09]);
      }
      f.rod(0x7a5534, [x + 1.6, g, z + 0.4], [x + 1.6, g + 0.75, z + 0.4], 0.28, 0.28, 9);
      this.block(x, z, 1.25, 0.5);
    });
  }

  private drawLumber(f: Forge, p: Plot, level: number) {
    this.house(f, p.x - 2.5, p.z - 3.4, 4.6, 3, 2.2, 0x8b6244, 0x5c4632);
    for (let s = 0; s < level; s++) {
      const x = p.x - 4 + s * 2.7;
      const g = this.ground(x, p.z + 3);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) {
        const lx = x + (i - (2 - row) / 2) * 0.52;
        f.rod(0x7a5534, [lx, g + 0.26 + row * 0.45, p.z + 1.4], [lx, g + 0.26 + row * 0.45, p.z + 4.8], 0.26, 0.24, 8);
        f.rod(0xe0bf87, [lx, g + 0.26 + row * 0.45, p.z + 4.79], [lx, g + 0.26 + row * 0.45, p.z + 4.83], 0.2, 0.2, 8);
      }
      this.block(x, p.z + 3.1, 0.8, 1.7);
    }
    const g = this.ground(p.x + 3.4, p.z - 2.6);
    f.rod(0x7a5534, [p.x + 3.4, g, p.z - 2.6], [p.x + 3.4, g + 0.55, p.z - 2.6], 0.42, 0.38, 10);
    f.rod(0x5f4128, [p.x + 3.4, g + 0.6, p.z - 2.6], [p.x + 3.9, g + 1.2, p.z - 2.3], 0.03, 0.03, 5);
    f.box(0xaab4c0, [p.x + 3.42, g + 0.62, p.z - 2.58], [0.3, 0.2, 0.05]);
  }

  private drawMine(f: Forge, p: Plot, level: number) {
    const g = this.ground(p.x, p.z - 2.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 7) * Math.PI;
      f.gem(i % 2 ? 0x6f6c6a : 0x5d5a59, [p.x + Math.cos(a) * 3, g + 0.6 + Math.sin(a) * 1.5, p.z - 3.6], [1.7, 1.5, 1.8], [i, i * 2, 0]);
    }
    f.box(0x0d0c0d, [p.x, g + 1, p.z - 2], [1.9, 2.1, 0.5]);
    for (const s of [-1, 1]) f.box(0x6b4a2f, [p.x + s * 1.05, g + 1.1, p.z - 1.75], [0.28, 2.3, 0.3]);
    f.box(0x6b4a2f, [p.x, g + 2.3, p.z - 1.75], [2.6, 0.3, 0.34]);
    this.block(p.x, p.z - 3.6, 3.8, 1.8);
    for (const s of [-1, 1]) f.box(0x59616e, [p.x + s * 0.4, g + 0.05, p.z + 1.4], [0.09, 0.09, 6]);
    for (let i = 0; i < level; i++) {
      const cx = p.x + (i % 2 ? 2.6 : 0) * (i > 2 ? -1 : 1);
      const cz = p.z + 0.6 + i * 1.3;
      const cy = this.ground(cx, cz);
      f.box(0x4a505a, [cx, cy + 0.6, cz], [0.95, 0.6, 1.2]);
      for (let k = 0; k < 5; k++) f.gem(k % 2 ? 0xa5532f : 0x7d7f86, [cx - 0.24 + (k % 3) * 0.24, cy + 0.95, cz - 0.3 + Math.floor(k / 3) * 0.45], [0.2, 0.17, 0.2]);
      this.block(cx, cz, 0.5, 0.6);
    }
  }

  private drawCottage(f: Forge, p: Plot, i: number) {
    const x = p.x + (i % 2 ? 3.3 : -3.3);
    const z = p.z + (i < 2 ? -3 : 3.4);
    this.house(f, x, z, 4, 3.2, 2.2, [0xe6d9bd, 0xd9c7a3, 0xcfd2cf, 0xe0cda8][i], [0x8a4b32, 0x74503a, 0x9a6b3a, 0x7a4a34][i], i % 2 ? -0.12 : 0.12);
  }

  /** Procedural 3D Fishing Dock: fish pond basin, timber pier, rowboat & drying racks. */
  private drawFishery(f: Forge, p: Plot, level: number) {
    const g = this.ground(p.x, p.z);
    // Stone-rimmed fish pond
    f.box(0x6e6a62, [p.x, g + 0.08, p.z + 1.2], [9.4, 0.35, 6.2]);
    f.box(0x1f7a9c, [p.x, g + 0.24, p.z + 1.2], [8.6, 0.12, 5.4]);
    // Wooden fishing pier jutting over the water
    f.box(0x7c5534, [p.x, g + 0.52, p.z - 0.8], [2.2, 0.16, 4.4]);
    for (const sx of [-0.9, 0.9]) {
      for (const sz of [-2.4, 0.2, 1.1]) {
        f.rod(0x523722, [p.x + sx, g - 0.1, p.z + sz], [p.x + sx, g + 0.9, p.z + sz], 0.08, 0.07, 5);
      }
    }
    // Moored wooden fishing boat
    f.box(0x8c5a32, [p.x + 2.4, g + 0.42, p.z + 1.6], [1.1, 0.35, 2.6], [0, 0.25, 0]);
    f.box(0x5c3a1f, [p.x + 2.4, g + 0.56, p.z + 1.6], [0.85, 0.12, 2.1], [0, 0.25, 0]);
    // Fish drying racks & smokehouse shack
    this.house(f, p.x - 3.6, p.z - 3.4, 3.4, 2.6, 2.0, 0x8b6a4e, 0x4b5d67);
    for (let i = 0; i < Math.min(4, level + 1); i++) {
      const rx = p.x + 1.2 + i * 1.1;
      const rz = p.z - 3.6;
      const ry = this.ground(rx, rz);
      f.rod(0x6b4a2f, [rx - 0.35, ry, rz], [rx - 0.35, ry + 1.4, rz], 0.04, 0.04, 4);
      f.rod(0x6b4a2f, [rx + 0.35, ry, rz], [rx + 0.35, ry + 1.4, rz], 0.04, 0.04, 4);
      f.rod(0x6b4a2f, [rx - 0.4, ry + 1.35, rz], [rx + 0.4, ry + 1.35, rz], 0.03, 0.03, 4);
      for (const fx of [-0.18, 0.18]) {
        f.oval(0x94a3b8, [rx + fx, ry + 1.0, rz], [0.07, 0.22, 0.05]);
      }
    }
  }

  /** Procedural 3D Forge & Smelter: stone furnace, glowing embers, chimney, anvil & ingots. */
  private drawSmelter(f: Forge, p: Plot, level: number) {
    const g = this.ground(p.x, p.z);
    // Stone furnace body + tall chimney
    f.box(0x57534e, [p.x - 1.6, g + 1.3, p.z - 2.4], [3.6, 2.6, 3.0]);
    f.rod(0x44403c, [p.x - 2.2, g + 2.5, p.z - 2.8], [p.x - 2.2, g + 5.6 + level * 0.3, p.z - 2.8], 0.65, 0.42, 8);
    // Glowing molten furnace hearth
    f.box(0xff5500, [p.x - 1.6, g + 0.85, p.z - 0.88], [1.4, 1.1, 0.14]);
    f.box(0xffb703, [p.x - 1.6, g + 0.65, p.z - 0.84], [0.95, 0.55, 0.12]);
    this.block(p.x - 1.6, p.z - 2.4, 2.0, 1.7);
    // Iron anvil on oak stump
    const ay = this.ground(p.x + 2.2, p.z + 0.8);
    f.rod(0x6b4a2f, [p.x + 2.2, ay, p.z + 0.8], [p.x + 2.2, ay + 0.65, p.z + 0.8], 0.36, 0.34, 8);
    f.box(0x334155, [p.x + 2.2, ay + 0.9, p.z + 0.8], [0.85, 0.38, 0.42]);
    // Stacks of forged steel ingots
    for (let i = 0; i < Math.min(5, level + 1); i++) {
      const ix = p.x - 3.2 + i * 1.1;
      const iy = this.ground(ix, p.z + 2.8);
      f.box(0x94a3b8, [ix, iy + 0.16, p.z + 2.8], [0.68, 0.24, 0.36]);
      f.box(0xcbd5e1, [ix, iy + 0.38, p.z + 2.8], [0.56, 0.2, 0.3]);
    }
  }

  /** Procedural 3D Stone Quarry: stepped limestone pit, cut ashlar blocks & timber crane. */
  private drawQuarry(f: Forge, p: Plot, level: number) {
    const g = this.ground(p.x, p.z);
    // Stepped rock terraces
    f.box(0x78716c, [p.x, g + 0.4, p.z - 2.8], [7.8, 1.1, 3.6]);
    f.box(0x949088, [p.x + 0.4, g + 1.25, p.z - 3.6], [5.8, 1.0, 2.4]);
    this.block(p.x, p.z - 3.0, 3.9, 1.9);
    // Timber quarry crane
    f.rod(0x6b4a2f, [p.x - 2.8, g, p.z + 1.4], [p.x - 2.8, g + 4.4, p.z + 1.4], 0.14, 0.11, 6);
    f.rod(0x6b4a2f, [p.x - 2.8, g + 4.2, p.z + 1.4], [p.x + 0.8, g + 3.4, p.z + 0.2], 0.1, 0.08, 6);
    f.rod(0xd6d3d1, [p.x + 0.4, g + 3.45, p.z + 0.3], [p.x + 0.4, g + 1.4, p.z + 0.3], 0.025, 0.025, 4);
    f.box(0xa8a29e, [p.x + 0.4, g + 1.0, p.z + 0.3], [1.1, 0.9, 1.0]);
    // Cut masonry stone stacks
    for (let i = 0; i < Math.min(4, level + 1); i++) {
      const sx = p.x + 2.6;
      const sz = p.z + 0.4 + i * 1.15;
      const sy = this.ground(sx, sz);
      f.box(0xb8b2a6, [sx, sy + 0.45, sz], [1.2, 0.85, 0.95]);
    }
  }

  /** Procedural 3D Royal Granary: tall stone-and-timber grain silo + wheat sacks. */
  private drawGranary(f: Forge, p: Plot, level: number) {
    const g = this.ground(p.x, p.z);
    const h = 3.4 + level * 0.45;
    f.rod(0xd6c7a1, [p.x, g, p.z - 1.2], [p.x, g + h, p.z - 1.2], 2.4, 2.35, 12);
    f.rod(0x8a5a32, [p.x, g + h, p.z - 1.2], [p.x, g + h + 2.1, p.z - 1.2], 2.75, 0.15, 12);
    this.block(p.x, p.z - 1.2, 2.4, 2.4);
    for (let i = 0; i < 4; i++) {
      const sx = p.x - 2.4 + i * 1.6;
      const sy = this.ground(sx, p.z + 2.6);
      f.oval(0xcab27a, [sx, sy + 0.42, p.z + 2.6], [0.42, 0.48, 0.38]);
    }
  }

  /** Procedural 3D Apothecary Guild: timber clinic, emerald herb beds & lantern post. */
  private drawApothecary(f: Forge, p: Plot, level: number) {
    this.house(f, p.x - 1.8, p.z - 2.0, 4.4, 3.4, 2.4, 0xded9cf, 0x2d6a4f);
    // Raised medicinal herb beds
    for (let i = 0; i < Math.min(3, level + 1); i++) {
      const hx = p.x + 2.6;
      const hz = p.z - 2.6 + i * 2.2;
      const hy = this.ground(hx, hz);
      f.box(0x6b4a2f, [hx, hy + 0.2, hz], [2.4, 0.35, 1.4]);
      f.box(0x22c55e, [hx, hy + 0.42, hz], [2.1, 0.16, 1.1]);
    }
    const ly = this.ground(p.x - 3.6, p.z + 2.2);
    f.rod(0x3f3f46, [p.x - 3.6, ly, p.z + 2.2], [p.x - 3.6, ly + 2.6, p.z + 2.2], 0.06, 0.05, 5);
    f.gem(0x4ade80, [p.x - 3.6, ly + 2.7, p.z + 2.2], [0.18, 0.24, 0.18]);
  }

  /** World positions where villagers work. */
  workSpots(): Array<{ x: number; z: number; kind: Plot['kind'] }> {
    const out: Array<{ x: number; z: number; kind: Plot['kind'] }> = [];
    const order = ['farm', 'pasture', 'fishery', 'lumber', 'mine', 'smelter', 'quarry', 'market', 'cottages', 'granary', 'apothecary', 'walls'];
    const vals = this.key.split(',');
    for (const p of this.layout.plots) {
      if (Number(vals[order.indexOf(p.kind)] ?? 0) < 1) continue;
      const pts: Array<[number, number]> = p.kind === 'market' ? [[-2, 2.4], [2.2, -2.2], [2.6, 1.6]] : p.kind === 'mine' ? [[-1.8, 2]] : [[2.4, 0.8], [-2.6, 1]];
      for (const [a, b] of pts) out.push({ ...toWorld(this.layout, p.x + a, p.z + b), kind: p.kind });
    }
    return out;
  }

  /** The plot the player is standing in or beside. */
  plotAt(x: number, z: number): Plot['kind'] | null {
    const l = toLocal(this.layout, x, z);
    const hit = this.layout.plots.find((p) => Math.abs(p.x - l.x) < PLOT_HALF + 1.5 && Math.abs(p.z - l.z) < PLOT_HALF + 1.5);
    return hit?.kind ?? null;
  }

  update(dt: number, crop: number, px: number, pz: number, drought = false) {
    if (this.crops && Math.abs(crop - this.shownCrop) > 0.015) {
      this.shownCrop = crop;
      this.cropSpots.forEach((c, i) => {
        const h = 0.12 + crop * 0.95;
        M.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E.set(0, c.yaw, 0)), new THREE.Vector3(c.s * (0.5 + crop * 0.5), c.s * h, c.s * (0.5 + crop * 0.5)));
        this.crops!.setMatrixAt(i, M);
      });
      this.crops.instanceMatrix.needsUpdate = true;
      if (drought) this.cropMat.color.copy(parched);
      else this.cropMat.color.copy(young).lerp(ripe, clamp((crop - 0.55) / 0.45, 0, 1));
    } else if (this.crops && drought) {
      this.cropMat.color.copy(parched);
    }
    const me = toLocal(this.layout, px, pz);
    for (const h of this.herds) {
      h.animals.forEach((a, i) => {
        const scare = Math.hypot(a.x - me.x, a.z - me.z);
        a.fright = Math.max(0, a.fright - dt);
        if (scare < 1.9 && a.fright <= 0) {
          a.fright = 1.4;
          a.gx = h.home.x + clamp(a.x - h.home.x + ((a.x - me.x) / (scare + 0.01)) * 4, -5.4, 5.4);
          a.gz = h.home.z + clamp(a.z - h.home.z + ((a.z - me.z) / (scare + 0.01)) * 4, -1.6, 5.4);
          a.wait = 0;
        }
        const dx = a.gx - a.x;
        const dz = a.gz - a.z;
        const d = Math.hypot(dx, dz);
        let stride = 0;
        if (d > 0.15) {
          const v = h.breed.speed * (a.fright > 0 ? 3.2 : 1);
          const turn = Math.atan2(dx, dz) - a.yaw;
          a.yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -dt * 4, dt * 4);
          a.x += (dx / d) * Math.min(d, v * dt);
          a.z += (dz / d) * Math.min(d, v * dt);
          a.phase += (dt * v * 5) / Math.max(0.35, h.breed.leg);
          stride = a.fright > 0 ? 0.75 : 0.45;
          a.graze += (0 - a.graze) * Math.min(1, dt * 4);
        } else {
          a.wait -= dt;
          a.phase += dt;
          a.graze += ((Math.sin(a.phase * 0.35 + i) > -0.2 ? 1 : 0) - a.graze) * Math.min(1, dt * 2);
          if (a.wait <= 0) {
            a.wait = 3 + Math.random() * 7;
            a.gx = h.home.x + (Math.random() - 0.5) * 10.4;
            a.gz = h.home.z - 1.6 + Math.random() * 7;
          }
        }
        M.compose(P.set(a.x, this.ground(a.x, a.z), a.z), Q.setFromEuler(E.set(0, a.yaw, 0)), ONE);
        h.body.setMatrixAt(i, M);
        const [nx, ny, nz] = h.breed.neck;
        N.compose(P.set(nx, ny, nz), Q.setFromEuler(E.set(a.graze * 1.25 + Math.sin(a.phase * 2.2) * 0.06, 0, 0)), ONE);
        h.head.setMatrixAt(i, N.premultiply(M));
        h.breed.legs.forEach((l, k) => {
          const swing = Math.sin(a.phase + (k === 0 || k === 3 ? 0 : Math.PI)) * stride;
          N.compose(P.set(...l), Q.setFromEuler(E.set(swing, 0, 0)), ONE);
          h.limb.setMatrixAt(i * h.breed.legs.length + k, N.premultiply(M));
        });
      });
      h.body.instanceMatrix.needsUpdate = h.head.instanceMatrix.needsUpdate = h.limb.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const g of this.geos) g.dispose();
    for (const h of this.herds) for (const m of [h.body, h.head, h.limb]) m.dispose();
    this.crops?.dispose();
    this.cropMat.dispose();
    const mine = new Set(this.solids);
    this.layout.solids = this.layout.solids.filter((s) => !mine.has(s));
  }
}
