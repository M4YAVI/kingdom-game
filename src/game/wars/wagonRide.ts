import * as THREE from 'three';
import { Forge } from './forge';
import { clamp } from './contact';

const MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.48,
  metalness: 0.24,
  envMapIntensity: 1.25,
  side: THREE.DoubleSide,
});

function buildCarriageBodyGeo(): THREE.BufferGeometry {
  const f = new Forge();
  // Reinforced oak chassis & gilded iron undercarriage
  f.box(0x4a2f18, [0, 0.85, -0.2], [2.1, 0.26, 3.6]);
  f.box(0xffc93c, [0, 0.99, -0.2], [2.16, 0.08, 3.66]);
  // Royal Blue armored coach walls with gold trim
  f.box(0x1e3a8a, [-1.0, 1.55, -0.5], [0.14, 1.15, 2.85]);
  f.box(0x1e3a8a, [1.0, 1.55, -0.5], [0.14, 1.15, 2.85]);
  f.box(0x1e3a8a, [0, 1.55, -1.9], [2.12, 1.15, 0.16]);
  // Driver's elevated leather bench at front
  f.box(0x6b3a1f, [0, 1.38, 1.05], [1.75, 0.24, 0.65]);
  f.box(0x522a14, [0, 1.72, 0.78], [1.75, 0.45, 0.14]);
  // Arched Royal Blue silk canopy & gold corner posts
  for (const sx of [-0.95, 0.95]) {
    for (const sz of [-1.8, 0.85]) {
      f.rod(0xd4a024, [sx, 1.9, sz], [sx, 2.82, sz], 0.055, 0.05, 6);
    }
  }
  f.box(0x2563eb, [0, 2.88, -0.45], [2.15, 0.28, 3.0]);
  f.box(0xffc93c, [0, 3.04, -0.45], [2.2, 0.08, 3.05]);
  // Twin glowing brass coach lanterns at front corners
  for (const sx of [-1.02, 1.02]) {
    f.box(0xffd166, [sx, 2.25, 1.42], [0.22, 0.34, 0.22]);
  }
  // Timber harness shafts extending forward to the two war-horses (+Z)
  for (const sx of [-0.62, 0.62]) {
    f.rod(0x5c3a1e, [sx, 0.92, 1.4], [sx, 1.15, 4.15], 0.06, 0.05, 6);
  }
  f.rod(0x3f2612, [-0.95, 1.02, 2.5], [0.95, 1.02, 2.5], 0.06, 0.06, 6);
  // Leather reins from driver bench to horse bridles
  for (const sx of [-0.62, 0.62]) {
    f.rod(0x2b1b12, [sx * 0.45, 1.75, 1.2], [sx, 1.82, 4.35], 0.018, 0.018, 4);
  }
  return f.build();
}

function buildWheelGeo(): THREE.BufferGeometry {
  const f = new Forge();
  const r = 0.66;
  // Iron-rimmed wooden wheel hub & 8 spokes
  f.rod(0x334155, [-0.08, 0, 0], [0.08, 0, 0], 0.14, 0.14, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const a2 = ((i + 1) / 8) * Math.PI * 2;
    f.rod(0x6b4423, [0, 0, 0], [0, Math.sin(a) * r, Math.cos(a) * r], 0.035, 0.03, 5);
    f.rod(
      0x4a2f18,
      [0, Math.sin(a) * r, Math.cos(a) * r],
      [0, Math.sin(a2) * r, Math.cos(a2) * r],
      0.06,
      0.06,
      5,
    );
  }
  return f.build();
}

function buildHorseBodyGeo(coatHex: number): THREE.BufferGeometry {
  const f = new Forge();
  f.oval(coatHex, [0, 1.25, 0], [0.36, 0.38, 0.92], undefined, 10);
  // Royal Blue & gold war caparison saddlecloth
  f.box(0x2563eb, [0, 1.32, -0.05], [0.76, 0.42, 0.88]);
  f.box(0xffc93c, [0, 1.12, -0.05], [0.78, 0.06, 0.9]);
  // Flowing tail
  f.rod(0x1f1410, [0, 1.38, -0.85], [0, 0.68, -1.16], 0.085, 0.03, 6);
  return f.build();
}

function buildHorseHeadGeo(coatHex: number): THREE.BufferGeometry {
  const f = new Forge();
  f.rod(coatHex, [0, 0, 0], [0, 0.52, 0.34], 0.2, 0.13, 8);
  f.box(0x1f1410, [0, 0.26, 0.06], [0.07, 0.56, 0.14], [0.55, 0, 0]);
  f.oval(coatHex, [0, 0.52, 0.52], [0.13, 0.14, 0.31], undefined, 8);
  for (const s of [-1, 1]) {
    f.rod(coatHex, [s * 0.08, 0.64, 0.34], [s * 0.09, 0.8, 0.34], 0.04, 0.01, 4);
  }
  // Golden bridle
  f.box(0xffc93c, [0, 0.5, 0.62], [0.27, 0.05, 0.08]);
  return f.build();
}

function buildHorseLegGeo(coatHex: number): THREE.BufferGeometry {
  const f = new Forge();
  f.rod(coatHex, [0, 0, 0], [0, -0.84, 0], 0.1, 0.055, 6);
  f.rod(0x1c1412, [0, -0.84, 0], [0, -0.98, 0], 0.075, 0.085, 6);
  return f.build();
}

interface HorseRig {
  group: THREE.Group;
  head: THREE.Mesh;
  legs: THREE.Mesh[];
}

/**
 * Drivable, ultra-fast Royal Two-Horse Travel & War Wagon (press V to mount/dismount).
 * Drives anywhere across the 3D world at up to 44 m/s with galloping horses, spinning wheels, and slope alignment!
 */
export class RoyalHorseWagon {
  readonly root = new THREE.Group();
  readonly seatOffset = new THREE.Vector3(0, 1.56, 1.05);
  mounted = false;
  speed = 0;
  yaw = 0;
  private boostT = 0;
  private stride = 0;

  private readonly wheels: THREE.Mesh[] = [];
  private readonly horses: HorseRig[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];

  constructor(private readonly scene: THREE.Scene) {
    const bodyGeo = buildCarriageBodyGeo();
    const wheelGeo = buildWheelGeo();
    this.geos.push(bodyGeo, wheelGeo);

    const body = new THREE.Mesh(bodyGeo, MAT);
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);

    const wheelPos: Array<[number, number, number]> = [
      [-1.12, 0.66, -1.25],
      [1.12, 0.66, -1.25],
      [-1.12, 0.66, 1.05],
      [1.12, 0.66, 1.05],
    ];
    for (const [wx, wy, wz] of wheelPos) {
      const w = new THREE.Mesh(wheelGeo, MAT);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      this.root.add(w);
      this.wheels.push(w);
    }

    // Twin galloping Royal Steeds (one pure white stallion, one chestnut warhorse!)
    const coats = [0xf4f1ea, 0x7c4424];
    const xOffsets = [-0.66, 0.66];
    for (let h = 0; h < 2; h++) {
      const hg = new THREE.Group();
      hg.position.set(xOffsets[h], 0, 3.6);
      const bGeo = buildHorseBodyGeo(coats[h]);
      const hGeo = buildHorseHeadGeo(coats[h]);
      const lGeo = buildHorseLegGeo(coats[h]);
      this.geos.push(bGeo, hGeo, lGeo);

      const hBody = new THREE.Mesh(bGeo, MAT);
      hBody.castShadow = true;
      hg.add(hBody);

      const head = new THREE.Mesh(hGeo, MAT);
      head.position.set(0, 1.44, 0.68);
      head.castShadow = true;
      hg.add(head);

      const legs: THREE.Mesh[] = [];
      const legOffsets: Array<[number, number, number]> = [
        [-0.22, 0.98, 0.56],
        [0.22, 0.98, 0.56],
        [-0.22, 0.98, -0.56],
        [0.22, 0.98, -0.56],
      ];
      for (const [lx, ly, lz] of legOffsets) {
        const leg = new THREE.Mesh(lGeo, MAT);
        leg.position.set(lx, ly, lz);
        leg.castShadow = true;
        hg.add(leg);
        legs.push(leg);
      }

      this.root.add(hg);
      this.horses.push({ group: hg, head, legs });
    }

    this.root.visible = false;
    this.scene.add(this.root);
  }

  spawnNear(x: number, z: number, yaw: number, heightAt: (x: number, z: number) => number) {
    this.yaw = yaw;
    this.speed = 0;
    this.root.position.set(x, heightAt(x, z), z);
    this.root.rotation.set(0, yaw, 0);
    this.root.visible = true;
  }

  /** Seat world position so the player visibly rides on the driver's bench. */
  seatWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return out.copy(this.seatOffset).applyMatrix4(this.root.matrixWorld);
  }

  whipBoost() {
    if (this.boostT <= 0) this.boostT = 2.4;
  }

  update(
    dt: number,
    keys: Set<string>,
    heightAt: (x: number, z: number) => number,
    halfW: number,
    halfD: number,
  ): { moved: boolean; dustPos: THREE.Vector3 | null } {
    if (!this.root.visible) return { moved: false, dustPos: null };

    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);

    if (this.mounted) {
      const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const steer = (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const maxSpeed = this.boostT > 0 ? 44 : sprint ? 34 : 21;

      if (fwd > 0) {
        this.speed = Math.min(maxSpeed, this.speed + (sprint || this.boostT > 0 ? 28 : 19) * dt);
      } else if (fwd < 0) {
        this.speed = Math.max(-9, this.speed - 26 * dt);
      } else {
        this.speed *= Math.exp(-dt * 3.4);
        if (Math.abs(this.speed) < 0.15) this.speed = 0;
      }

      const turnRate = (Math.abs(this.speed) > 1.5 ? 1.85 : 1.15) * (this.speed < -0.5 ? -1 : 1);
      this.yaw += steer * turnRate * dt;
    } else {
      this.speed *= Math.exp(-dt * 5.0);
      if (Math.abs(this.speed) < 0.1) this.speed = 0;
    }

    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const nx = clamp(this.root.position.x + fx * this.speed * dt, -halfW + 8, halfW - 8);
    const nz = clamp(this.root.position.z + fz * this.speed * dt, -halfD + 8, halfD - 8);
    const gy = heightAt(nx, nz);

    // Prevent driving into deep ocean
    if (gy > -0.15) {
      this.root.position.set(nx, gy, nz);
    } else {
      this.speed *= 0.25;
    }

    // Align carriage pitch to terrain slope!
    const aheadY = heightAt(this.root.position.x + fx * 2.5, this.root.position.z + fz * 2.5);
    const behindY = heightAt(this.root.position.x - fx * 2.0, this.root.position.z - fz * 2.0);
    const slopePitch = clamp(Math.atan2(behindY - aheadY, 4.5), -0.35, 0.35);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = this.yaw;
    this.root.rotation.x += (slopePitch - this.root.rotation.x) * Math.min(1, dt * 10);

    // Spin wheels proportionally to speed
    const wheelSpin = (this.speed * dt) / 0.66;
    for (const w of this.wheels) w.rotation.x += wheelSpin;

    // Animate galloping twin warhorses
    const absSpd = Math.abs(this.speed);
    this.stride += dt * (absSpd > 0.5 ? 2.4 + absSpd * 0.42 : 1.5);
    this.horses.forEach((h, idx) => {
      const ph = this.stride + idx * 0.9;
      const swing = absSpd > 0.5 ? clamp(absSpd / 18, 0.35, 0.95) : 0.04;
      h.legs[0].rotation.x = Math.sin(ph) * swing;
      h.legs[1].rotation.x = Math.sin(ph + 0.55) * swing;
      h.legs[2].rotation.x = Math.sin(ph + Math.PI) * swing;
      h.legs[3].rotation.x = Math.sin(ph + Math.PI + 0.55) * swing;
      h.head.rotation.x = Math.sin(ph * 1.1) * (absSpd > 0.5 ? 0.18 : 0.05);
      h.group.position.y = absSpd > 1 ? Math.abs(Math.sin(ph)) * 0.14 : 0;
    });

    const dustPos = absSpd > 10 && Math.random() < dt * 16 ? this.root.position.clone() : null;
    return { moved: absSpd > 0.4, dustPos };
  }

  dispose() {
    this.scene.remove(this.root);
    for (const g of this.geos) g.dispose();
  }
}
