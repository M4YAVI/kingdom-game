import * as THREE from 'three';
import { Forge } from './forge';
import { clamp } from './contact';

export type WildSpecies = 'stag' | 'boar' | 'wolf' | 'bear' | 'fox';

interface SpeciesSpec {
  name: string;
  hp: number;
  speed: number;
  runSpeed: number;
  food: number;
  gold: number;
  hostile: boolean;
  raidsCrops: boolean;
  scale: number;
  coat: number;
  accent: number;
}

export const WILD_SPECS: Record<WildSpecies, SpeciesSpec> = {
  stag: { name: 'Forest Stag', hp: 85, speed: 3.0, runSpeed: 10.5, food: 60, gold: 95, hostile: false, raidsCrops: false, scale: 1.12, coat: 0x8c5a32, accent: 0xf4efe4 },
  boar: { name: 'Wild Boar', hp: 95, speed: 2.8, runSpeed: 8.2, food: 50, gold: 70, hostile: false, raidsCrops: true, scale: 0.92, coat: 0x3b2f2a, accent: 0xe8dfc8 },
  wolf: { name: 'Timber Wolf', hp: 105, speed: 4.2, runSpeed: 10.8, food: 35, gold: 90, hostile: true, raidsCrops: false, scale: 0.95, coat: 0x646b73, accent: 0xd4d8de },
  bear: { name: 'Grizzly Bear', hp: 230, speed: 3.1, runSpeed: 8.8, food: 105, gold: 175, hostile: true, raidsCrops: false, scale: 1.38, coat: 0x4f3320, accent: 0x2c1b10 },
  fox: { name: 'Red Fox', hp: 48, speed: 3.8, runSpeed: 11.4, food: 24, gold: 80, hostile: false, raidsCrops: false, scale: 0.68, coat: 0xc9521e, accent: 0xf8fafc },
};

const MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.72,
  metalness: 0.06,
  envMapIntensity: 1.0,
  side: THREE.DoubleSide,
});

function makeWildGeo(species: WildSpecies): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; leg: THREE.BufferGeometry } {
  const sp = WILD_SPECS[species];
  const bf = new Forge();
  const hf = new Forge();
  const lf = new Forge();

  if (species === 'stag') {
    bf.oval(sp.coat, [0, 1.08, 0], [0.3, 0.34, 0.78], undefined, 10);
    bf.oval(sp.accent, [0, 1.06, -0.78], [0.16, 0.16, 0.14], undefined, 6); // White tail
    hf.rod(sp.coat, [0, 0, 0], [0, 0.48, 0.25], 0.14, 0.1, 7);
    hf.oval(sp.coat, [0, 0.52, 0.42], [0.1, 0.11, 0.24], undefined, 7);
    // Branching ivory antlers!
    for (const s of [-1, 1]) {
      hf.rod(0xe8dec5, [s * 0.08, 0.6, 0.3], [s * 0.28, 0.98, 0.22], 0.025, 0.012, 5);
      hf.rod(0xe8dec5, [s * 0.18, 0.78, 0.26], [s * 0.34, 0.88, 0.42], 0.018, 0.008, 4);
      hf.rod(0xe8dec5, [s * 0.24, 0.88, 0.24], [s * 0.15, 1.08, 0.18], 0.016, 0.008, 4);
    }
    lf.rod(sp.coat, [0, 0, 0], [0, -0.82, 0], 0.065, 0.04, 6);
    lf.rod(0x1f1916, [0, -0.82, 0], [0, -0.92, 0], 0.045, 0.05, 5);
  } else if (species === 'boar') {
    bf.oval(sp.coat, [0, 0.62, 0], [0.36, 0.34, 0.62], undefined, 10);
    bf.box(0x271e1a, [0, 0.94, 0.05], [0.1, 0.12, 0.95]); // Bristle ridge
    hf.oval(sp.coat, [0, 0.04, 0.18], [0.22, 0.22, 0.28], undefined, 8);
    hf.rod(0x6b4a44, [0, -0.02, 0.38], [0, -0.04, 0.54], 0.1, 0.09, 8);
    // Curved ivory tusks!
    for (const s of [-1, 1]) {
      hf.rod(sp.accent, [s * 0.14, -0.02, 0.38], [s * 0.24, 0.16, 0.52], 0.032, 0.008, 5);
    }
    lf.rod(sp.coat, [0, 0, 0], [0, -0.45, 0], 0.075, 0.05, 6);
  } else if (species === 'wolf' || species === 'fox') {
    bf.oval(sp.coat, [0, 0.72, 0], [0.24, 0.25, 0.64], undefined, 10);
    bf.rod(sp.coat, [0, 0.76, -0.58], [0, 0.42, -1.08], 0.08, 0.045, 6);
    bf.oval(sp.accent, [0, 0.4, -1.1], [0.06, 0.06, 0.12], undefined, 6);
    hf.rod(sp.coat, [0, 0, 0], [0, 0.2, 0.24], 0.14, 0.11, 7);
    hf.oval(sp.coat, [0, 0.2, 0.38], [0.11, 0.11, 0.24], undefined, 7);
    hf.oval(sp.accent, [0, 0.14, 0.5], [0.07, 0.07, 0.12], undefined, 6);
    for (const s of [-1, 1]) {
      hf.rod(sp.coat, [s * 0.09, 0.28, 0.22], [s * 0.11, 0.44, 0.24], 0.045, 0.008, 4);
    }
    lf.rod(sp.coat, [0, 0, 0], [0, -0.58, 0], 0.06, 0.042, 6);
  } else {
    // Grizzly Bear
    bf.oval(sp.coat, [0, 0.96, 0], [0.46, 0.45, 0.85], undefined, 10);
    bf.oval(sp.coat, [0, 1.24, 0.45], [0.36, 0.32, 0.36], undefined, 8); // Shoulder hump
    hf.oval(sp.coat, [0, 0.1, 0.2], [0.25, 0.24, 0.28], undefined, 8);
    hf.oval(0x7c563a, [0, 0.04, 0.44], [0.14, 0.12, 0.16], undefined, 7);
    for (const s of [-1, 1]) hf.oval(sp.coat, [s * 0.19, 0.28, 0.16], [0.08, 0.08, 0.05], undefined, 6);
    lf.rod(sp.coat, [0, 0, 0], [0, -0.72, 0], 0.14, 0.11, 7);
  }

  return { body: bf.build(), head: hf.build(), leg: lf.build() };
}

export interface WildAnimal {
  id: number;
  species: WildSpecies;
  root: THREE.Group;
  head: THREE.Mesh;
  legs: THREE.Mesh[];
  hp: number;
  maxHp: number;
  dead: boolean;
  deathT: number;
  yaw: number;
  goalX: number;
  goalZ: number;
  state: 'wander' | 'raid' | 'flee' | 'chase';
  wait: number;
  phase: number;
  biteCD: number;
}

export interface WildHuntResult {
  killed: boolean;
  species: WildSpecies;
  name: string;
  food: number;
  gold: number;
  pos: THREE.Vector3;
}

/**
 * Realistic Forest Wildlife Ecosystem & Hunting System:
 * - Articulated 3D Stags, Wild Boars, Timber Wolves, Grizzly Bears & Red Foxes roam forests around forts.
 * - Boars raid village farms & eat crops; Wolves & Bears prowl toward the kingdom.
 * - Players can hunt them with swords, bows, or guns for Food & Gold!
 */
export class WildlifeSystem {
  readonly animals: WildAnimal[] = [];
  private readonly group = new THREE.Group();
  private readonly geoCache = new Map<WildSpecies, { body: THREE.BufferGeometry; head: THREE.BufferGeometry; leg: THREE.BufferGeometry }>();
  private nextId = 1;
  private center = new THREE.Vector3();
  private raidAlertAt = -Infinity;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.group);
  }

  private getGeo(species: WildSpecies) {
    let g = this.geoCache.get(species);
    if (!g) {
      g = makeWildGeo(species);
      this.geoCache.set(species, g);
    }
    return g;
  }

  populateAround(centerX: number, centerZ: number, heightAt: (x: number, z: number) => number) {
    this.clear();
    this.center.set(centerX, 0, centerZ);
    const roster: WildSpecies[] = [
      'stag', 'stag', 'stag', 'boar', 'boar', 'boar', 'wolf', 'wolf', 'wolf', 'bear', 'bear', 'fox', 'fox',
    ];
    for (let i = 0; i < roster.length; i++) {
      const sp = roster[i];
      const ang = (i / roster.length) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 42 + Math.random() * 58;
      const x = centerX + Math.cos(ang) * dist;
      const z = centerZ + Math.sin(ang) * dist;
      const y = heightAt(x, z);
      if (y < 0.25) continue;
      this.spawnOne(sp, x, y, z);
    }
  }

  private spawnOne(species: WildSpecies, x: number, y: number, z: number) {
    const spec = WILD_SPECS[species];
    const g = this.getGeo(species);
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.scale.setScalar(spec.scale);

    const body = new THREE.Mesh(g.body, MAT);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Mesh(g.head, MAT);
    const headPos: Record<WildSpecies, [number, number, number]> = {
      stag: [0, 1.18, 0.56],
      boar: [0, 0.66, 0.5],
      wolf: [0, 0.78, 0.52],
      bear: [0, 1.06, 0.66],
      fox: [0, 0.74, 0.5],
    };
    head.position.set(...headPos[species]);
    head.castShadow = true;
    root.add(head);

    const hipY = species === 'stag' ? 0.9 : species === 'bear' ? 0.74 : species === 'boar' ? 0.45 : 0.58;
    const legCoords: Array<[number, number, number]> = [
      [-0.2, hipY, 0.42],
      [0.2, hipY, 0.42],
      [-0.2, hipY, -0.42],
      [0.2, hipY, -0.42],
    ];
    const legs: THREE.Mesh[] = [];
    for (const [lx, ly, lz] of legCoords) {
      const m = new THREE.Mesh(g.leg, MAT);
      m.position.set(lx, ly, lz);
      m.castShadow = true;
      root.add(m);
      legs.push(m);
    }

    this.group.add(root);
    this.animals.push({
      id: this.nextId++,
      species,
      root,
      head,
      legs,
      hp: spec.hp,
      maxHp: spec.hp,
      dead: false,
      deathT: 0,
      yaw: Math.random() * Math.PI * 2,
      goalX: x,
      goalZ: z,
      state: 'wander',
      wait: Math.random() * 4,
      phase: Math.random() * 6,
      biteCD: 0,
    });
  }

  /** Middle of an animal's body and how wide a target it is. */
  private hitSphere(a: WildAnimal): THREE.Sphere {
    const s = WILD_SPECS[a.species].scale;
    return new THREE.Sphere(a.root.position.clone().add(new THREE.Vector3(0, 0.8 * s, 0)), 0.8 * s);
  }

  private hurt(a: WildAnimal, damage: number): WildHuntResult {
    const sp = WILD_SPECS[a.species];
    a.hp -= damage;
    const killed = a.hp <= 0;
    if (killed) {
      a.dead = true;
      a.hp = 0;
      a.root.rotation.z = Math.PI * 0.48;
    } else {
      // Wounded prey flees; wounded predators counter-charge!
      a.state = sp.hostile ? 'chase' : 'flee';
      a.wait = 0;
    }
    return {
      killed,
      species: a.species,
      name: sp.name,
      food: killed ? sp.food : 0,
      gold: killed ? sp.gold : 0,
      pos: a.root.position.clone(),
    };
  }

  /**
   * Melee swing: hits up to three animals within reach. Anything right on top of the hunter
   * counts from any side; farther ones must be in front of one of the given headings.
   */
  strike(origin: THREE.Vector3, yaws: number[], reach: number, damage: number): WildHuntResult[] {
    const inReach: Array<{ a: WildAnimal; d: number }> = [];
    for (const a of this.animals) {
      if (a.dead) continue;
      const dx = a.root.position.x - origin.x;
      const dz = a.root.position.z - origin.z;
      const body = WILD_SPECS[a.species].scale;
      const d = Math.hypot(dx, dz) - body;
      if (d > reach || Math.abs(a.root.position.y - origin.y) > 3) continue;
      const l = Math.hypot(dx, dz) || 1;
      if (d > 1.4 && !yaws.some((y) => (dx * Math.sin(y) + dz * Math.cos(y)) / l > 0.35)) continue;
      inReach.push({ a, d });
    }
    return inReach.sort((p, q) => p.d - q.d).slice(0, 3).map((p) => this.hurt(p.a, damage));
  }

  /** Arrow or bullet flying from one point to the next this frame. */
  hitSegment(from: THREE.Vector3, to: THREE.Vector3, damage: number): WildHuntResult | null {
    const line = new THREE.Line3(from, to);
    const closest = new THREE.Vector3();
    for (const a of this.animals) {
      if (a.dead) continue;
      const ball = this.hitSphere(a);
      if (line.closestPointToPoint(ball.center, true, closest).distanceTo(ball.center) <= ball.radius) {
        return this.hurt(a, damage);
      }
    }
    return null;
  }

  /** Explosion: everything inside the radius takes damage. */
  hitBlast(point: THREE.Vector3, radius: number, damage: number): WildHuntResult[] {
    return this.animals
      .filter((a) => !a.dead && a.root.position.distanceTo(point) <= radius + 1)
      .map((a) => this.hurt(a, damage));
  }

  /** Nearest animal under a ray, so the crosshair aims at its body and not the ground behind it. */
  rayDistance(ray: THREE.Ray, maxDist: number): number | null {
    let best: number | null = null;
    const at = new THREE.Vector3();
    for (const a of this.animals) {
      if (a.dead || !ray.intersectSphere(this.hitSphere(a), at)) continue;
      const d = at.distanceTo(ray.origin);
      if (d >= 1.2 && d < (best ?? maxDist)) best = d;
    }
    return best;
  }

  update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    farmPos: { x: number; z: number } | null,
    heightAt: (x: number, z: number) => number,
    onCropBite: () => void,
    onPlayerBite: (dmg: number, name: string) => void,
    onAlert: (msg: string) => void,
  ) {
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      if (a.dead) {
        a.deathT += dt;
        if (a.deathT > 18) {
          this.group.remove(a.root);
          this.animals.splice(i, 1);
        }
        continue;
      }

      const sp = WILD_SPECS[a.species];
      if (a.biteCD > 0) a.biteCD -= dt;
      const distPlayer = Math.hypot(a.root.position.x - playerPos.x, a.root.position.z - playerPos.z);

      // AI State Machine: Wander -> Raid Crops / Chase Player / Flee Hunter
      if (!sp.hostile && distPlayer < 13) {
        a.state = 'flee';
        const dx = a.root.position.x - playerPos.x;
        const dz = a.root.position.z - playerPos.z;
        const l = Math.max(0.1, Math.hypot(dx, dz));
        a.goalX = a.root.position.x + (dx / l) * 24;
        a.goalZ = a.root.position.z + (dz / l) * 24;
      } else if (sp.hostile && distPlayer < 16) {
        a.state = 'chase';
        a.goalX = playerPos.x;
        a.goalZ = playerPos.z;
        if (distPlayer < 2.2 && a.biteCD <= 0) {
          a.biteCD = 1.6;
          onPlayerBite(a.species === 'bear' ? 24 : 13, sp.name);
        }
      } else if (sp.raidsCrops && farmPos && a.state !== 'raid' && Math.random() < dt * 0.045) {
        a.state = 'raid';
        a.goalX = farmPos.x + (Math.random() - 0.5) * 8;
        a.goalZ = farmPos.z + (Math.random() - 0.5) * 8;
        if (time > this.raidAlertAt) {
          this.raidAlertAt = time + 35;
          onAlert('WILD BOARS ARE RAIDING YOUR CROPS! HUNT THEM FOR MEAT & GOLD!');
        }
      } else if (a.state === 'chase' && distPlayer > 26) {
        a.state = 'wander';
      } else if (a.state === 'flee' && distPlayer > 28) {
        a.state = 'wander';
      }

      const dx = a.goalX - a.root.position.x;
      const dz = a.goalZ - a.root.position.z;
      const d = Math.hypot(dx, dz);

      if (d > 1.2) {
        const moveSpd = a.state === 'flee' || a.state === 'chase' ? sp.runSpeed : sp.speed;
        const targetYaw = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(targetYaw - a.yaw), Math.cos(targetYaw - a.yaw));
        a.yaw += clamp(diff, -dt * 5.2, dt * 5.2);
        const nx = a.root.position.x + (dx / d) * Math.min(d, moveSpd * dt);
        const nz = a.root.position.z + (dz / d) * Math.min(d, moveSpd * dt);
        const ny = heightAt(nx, nz);
        if (ny > 0.1) a.root.position.set(nx, ny, nz);
        else {
          a.goalX = this.center.x + (Math.random() - 0.5) * 85;
          a.goalZ = this.center.z + (Math.random() - 0.5) * 85;
        }
        a.root.rotation.y = a.yaw;
        a.phase += dt * (2.5 + moveSpd * 1.15);
        const amp = a.state === 'flee' || a.state === 'chase' ? 0.78 : 0.42;
        a.legs[0].rotation.x = Math.sin(a.phase) * amp;
        a.legs[1].rotation.x = Math.sin(a.phase + Math.PI) * amp;
        a.legs[2].rotation.x = Math.sin(a.phase + Math.PI) * amp;
        a.legs[3].rotation.x = Math.sin(a.phase) * amp;
        a.head.rotation.x = Math.sin(a.phase) * 0.12;
      } else {
        // Reached farm raid spot: munch crops!
        if (a.state === 'raid' && a.biteCD <= 0) {
          a.biteCD = 3.5;
          onCropBite();
        }
        a.wait -= dt;
        a.head.rotation.x = 0.45 + Math.sin(time * 2.4 + a.id) * 0.14;
        if (a.wait <= 0) {
          a.wait = 3 + Math.random() * 6;
          a.state = 'wander';
          const ang = Math.random() * Math.PI * 2;
          const r = 38 + Math.random() * 62;
          a.goalX = this.center.x + Math.cos(ang) * r;
          a.goalZ = this.center.z + Math.sin(ang) * r;
        }
      }
    }
  }

  clear() {
    for (const a of this.animals) this.group.remove(a.root);
    this.animals.length = 0;
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
    for (const g of this.geoCache.values()) {
      g.body.dispose();
      g.head.dispose();
      g.leg.dispose();
    }
  }
}
