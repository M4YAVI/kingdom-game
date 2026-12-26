import * as THREE from 'three';
import { Forge } from './forge';

const MAX_PER_SIDE = 720;
const DUMMY = new THREE.Object3D();

interface RankSlot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  hasBanner: boolean;
}

interface LegionSide {
  bodyMesh: THREE.InstancedMesh;
  bannerMesh: THREE.InstancedMesh;
  bodyMat: THREE.MeshStandardMaterial;
  bannerMat: THREE.MeshStandardMaterial;
  slots: RankSlot[];
}

function buildSoldierGeo(): THREE.BufferGeometry {
  const f = new Forge();
  // Armored torso + cloak
  f.box(0xd4d4d8, [0, 1.05, 0], [0.46, 0.72, 0.28]);
  // Legs
  f.box(0x3f3f46, [-0.12, 0.36, 0], [0.16, 0.72, 0.18]);
  f.box(0x3f3f46, [0.12, 0.36, 0], [0.16, 0.72, 0.18]);
  // Helmeted head
  f.oval(0xe4e4e7, [0, 1.62, 0], [0.17, 0.2, 0.17], undefined, 8);
  // Tower shield on left
  f.box(0xffffff, [-0.3, 1.02, 0.18], [0.1, 0.78, 0.44]);
  // Tall steel pike on right
  f.rod(0x5c4028, [0.3, 0.2, 0.12], [0.3, 2.85, 0.12], 0.028, 0.022, 5);
  f.rod(0xe2e8f0, [0.3, 2.85, 0.12], [0.3, 3.28, 0.12], 0.045, 0.005, 4);
  return f.build();
}

function buildBannerGeo(): THREE.BufferGeometry {
  const f = new Forge();
  f.rod(0x3f2a1d, [0.32, 0.2, 0.1], [0.32, 4.4, 0.1], 0.04, 0.032, 5);
  f.box(0xffffff, [0.95, 3.75, 0.1], [1.22, 0.85, 0.04]);
  return f.build();
}

/**
 * Renders massive GPU-instanced reserve armies behind both forts (up to 1,440 animated procedural
 * soldiers & banners at 60 FPS) so 1 Lakh+ (100,000+) empire battles look truly epic without Blender.
 */
export class InstancedLegions {
  private readonly group = new THREE.Group();
  private readonly soldierGeo = buildSoldierGeo();
  private readonly bannerGeo = buildBannerGeo();
  private blue: LegionSide;
  private red: LegionSide;

  constructor(private readonly scene: THREE.Scene) {
    this.blue = this.makeSide(0x2563eb);
    this.red = this.makeSide(0xdc2626);
    this.scene.add(this.group);
  }

  private makeSide(colorHex: number): LegionSide {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.32,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.18,
      roughness: 0.55,
      metalness: 0.15,
    });
    const bodyMesh = new THREE.InstancedMesh(this.soldierGeo, bodyMat, MAX_PER_SIDE);
    const bannerMesh = new THREE.InstancedMesh(this.bannerGeo, bannerMat, Math.ceil(MAX_PER_SIDE / 12));
    bodyMesh.castShadow = false;
    bodyMesh.receiveShadow = true;
    bodyMesh.frustumCulled = false;
    bannerMesh.frustumCulled = false;
    bodyMesh.count = 0;
    bannerMesh.count = 0;
    this.group.add(bodyMesh, bannerMesh);
    return { bodyMesh, bannerMesh, bodyMat, bannerMat, slots: [] };
  }

  /**
   * Lay out both reserve legions behind their bases in crisp phalanx blocks.
   * Visible rank count scales logarithmically/smoothly with real troop counts (from 600 up to 2 Lakh+!).
   */
  stage(opts: {
    blueAnchor: THREE.Vector3;
    blueYaw: number;
    blueColorHex: number;
    blueTroops: number;
    redAnchor: THREE.Vector3;
    redYaw: number;
    redColorHex: number;
    redTroops: number;
    heightAt: (x: number, z: number) => number;
    show: boolean;
  }) {
    if (!opts.show) {
      this.blue.bodyMesh.count = 0;
      this.blue.bannerMesh.count = 0;
      this.red.bodyMesh.count = 0;
      this.red.bannerMesh.count = 0;
      this.blue.slots = [];
      this.red.slots = [];
      return;
    }
    this.layoutSide(this.blue, opts.blueAnchor, opts.blueYaw, opts.blueColorHex, opts.blueTroops, opts.heightAt);
    this.layoutSide(this.red, opts.redAnchor, opts.redYaw, opts.redColorHex, opts.redTroops, opts.heightAt);
  }

  private layoutSide(
    side: LegionSide,
    anchor: THREE.Vector3,
    yaw: number,
    colorHex: number,
    troops: number,
    heightAt: (x: number, z: number) => number,
  ) {
    side.bodyMat.color.setHex(colorHex);
    side.bannerMat.color.setHex(colorHex);
    side.bannerMat.emissive.setHex(colorHex);

    // Map real strategic troop count (e.g. 600 -> 36; 15,000 -> 240; 1,00,000+ -> 720)
    const count = Math.min(MAX_PER_SIDE, Math.max(18, Math.round(Math.pow(Math.max(100, troops), 0.54) * 1.45)));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const slots: RankSlot[] = [];
    const colsPerWing = Math.min(24, Math.max(6, Math.ceil(Math.sqrt(count * 1.6) / 2)));
    let placed = 0;
    let bIdx = 0;

    for (let i = 0; i < count; i++) {
      const wing = i % 2 === 0 ? -1 : 1;
      const wi = Math.floor(i / 2);
      const col = wi % colsPerWing;
      const row = Math.floor(wi / colsPerWing);

      // Array in two grand flanking phalanxes behind the fort/camp so they never block the gate!
      const lateral = wing * (18 + col * 1.55);
      const depth = -14 - row * 1.85;
      const x = anchor.x + rx * lateral + fx * depth;
      const z = anchor.z + rz * lateral + fz * depth;
      const y = heightAt(x, z);
      if (y < 0.15) continue; // Keep dry

      const hasBanner = col === Math.floor(colsPerWing / 2) && row % 3 === 0 && bIdx < Math.ceil(MAX_PER_SIDE / 12);
      const slot: RankSlot = { x, y, z, yaw, phase: (i * 0.73) % (Math.PI * 2), hasBanner };
      slots.push(slot);

      DUMMY.position.set(x, y, z);
      DUMMY.rotation.set(0, yaw, 0);
      DUMMY.scale.setScalar(1);
      DUMMY.updateMatrix();
      side.bodyMesh.setMatrixAt(placed++, DUMMY.matrix);

      if (hasBanner) {
        side.bannerMesh.setMatrixAt(bIdx++, DUMMY.matrix);
      }
    }

    side.slots = slots;
    side.bodyMesh.count = placed;
    side.bannerMesh.count = bIdx;
    side.bodyMesh.instanceMatrix.needsUpdate = true;
    side.bannerMesh.instanceMatrix.needsUpdate = true;
  }

  /** Subtle GPU-friendly marching & cheering pike sway during battle. */
  update(time: number, inBattle: boolean) {
    this.animateSide(this.blue, time, inBattle);
    this.animateSide(this.red, time, inBattle);
  }

  private animateSide(side: LegionSide, time: number, inBattle: boolean) {
    const n = side.slots.length;
    if (!n) return;
    const amp = inBattle ? 0.12 : 0.035;
    const freq = inBattle ? 5.2 : 2.1;
    let bIdx = 0;
    for (let i = 0; i < n; i++) {
      const s = side.slots[i];
      const bob = Math.abs(Math.sin(time * freq + s.phase)) * amp;
      DUMMY.position.set(s.x, s.y + bob, s.z);
      DUMMY.rotation.set(0, s.yaw + Math.sin(time * 1.4 + s.phase) * 0.04, 0);
      DUMMY.scale.setScalar(1);
      DUMMY.updateMatrix();
      side.bodyMesh.setMatrixAt(i, DUMMY.matrix);
      if (s.hasBanner) {
        DUMMY.rotation.set(Math.sin(time * 2.5 + s.phase) * 0.06, s.yaw, Math.cos(time * 2.1 + s.phase) * 0.05);
        DUMMY.updateMatrix();
        side.bannerMesh.setMatrixAt(bIdx++, DUMMY.matrix);
      }
    }
    side.bodyMesh.instanceMatrix.needsUpdate = true;
    if (bIdx > 0) side.bannerMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.group);
    this.soldierGeo.dispose();
    this.bannerGeo.dispose();
    this.blue.bodyMat.dispose();
    this.blue.bannerMat.dispose();
    this.red.bodyMat.dispose();
    this.red.bannerMat.dispose();
    this.blue.bodyMesh.dispose();
    this.blue.bannerMesh.dispose();
    this.red.bodyMesh.dispose();
    this.red.bannerMesh.dispose();
  }
}
