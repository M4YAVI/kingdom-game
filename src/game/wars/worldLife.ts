import * as THREE from 'three';
import { Forge } from './forge';

const MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.62,
  metalness: 0.18,
  side: THREE.DoubleSide,
});

function buildWagonGeo(): THREE.BufferGeometry {
  const f = new Forge();
  // Wooden wagon bed & side rails
  f.box(0x6b4423, [0, 0.78, 0], [1.65, 0.22, 2.7]);
  f.box(0x7c512c, [-0.78, 1.12, 0], [0.12, 0.55, 2.6]);
  f.box(0x7c512c, [0.78, 1.12, 0], [0.12, 0.55, 2.6]);
  // Arched linen trade canopy
  f.box(0xf3ead8, [0, 1.72, -0.1], [1.55, 0.85, 2.25]);
  // Gold & food cargo crates inside
  f.box(0xd99a2b, [-0.3, 1.1, 0.7], [0.55, 0.45, 0.55]);
  f.box(0x8c5a32, [0.32, 1.1, 0.7], [0.5, 0.4, 0.5]);
  // Four wooden wheels
  for (const sx of [-0.92, 0.92]) {
    for (const sz of [-0.85, 0.85]) {
      f.rod(0x4a2f18, [sx - 0.08, 0.46, sz], [sx + 0.08, 0.46, sz], 0.46, 0.46, 10);
    }
  }
  // Draft horse pulling ahead (+Z)
  f.oval(0x7a4a2b, [0, 1.18, 2.35], [0.34, 0.36, 0.82], undefined, 8);
  f.rod(0x7a4a2b, [0, 1.32, 2.9], [0, 1.78, 3.25], 0.18, 0.11, 7);
  for (const sx of [-0.18, 0.18]) {
    for (const sz of [1.85, 2.85]) {
      f.rod(0x5c361d, [sx, 0, sz], [sx, 0.9, sz], 0.08, 0.06, 5);
    }
  }
  return f.build();
}

function buildWarshipGeo(): THREE.BufferGeometry {
  const f = new Forge();
  // Deep timber hull + prow
  f.box(0x5c3a21, [0, 1.1, 0], [4.2, 2.1, 11.5]);
  f.box(0x472b17, [0, 2.25, -4.4], [3.8, 1.2, 2.8]); // Quarterdeck
  f.rod(0x3a2414, [0, 1.6, 5.4], [0, 2.6, 8.6], 0.24, 0.08, 6); // Bowsprit
  // Tall masts
  f.rod(0x6b4a2f, [0, 2.0, 0.6], [0, 10.2, 0.6], 0.2, 0.12, 6);
  f.rod(0x6b4a2f, [0, 2.0, -3.2], [0, 8.4, -3.2], 0.17, 0.1, 6);
  // Billowing canvas sails
  f.box(0xf5efe0, [0, 6.4, 0.9], [5.4, 4.4, 0.16]);
  f.box(0xf5efe0, [0, 5.6, -2.9], [4.0, 3.3, 0.14]);
  // Royal Blue banner at masthead
  f.box(0x2563eb, [0.95, 9.8, 0.6], [1.9, 0.9, 0.08]);
  // Brass broadside cannons
  for (const sx of [-2.15, 2.15]) {
    for (const sz of [-1.5, 0.5, 2.5]) {
      f.box(0x27272a, [sx, 1.7, sz], [0.65, 0.24, 0.24]);
    }
  }
  return f.build();
}

/**
 * Living 3D Trade Caravans & Naval Warships patrolling the player's kingdom & nearby seas.
 */
export class WorldLife {
  private readonly group = new THREE.Group();
  private readonly wagonGeo = buildWagonGeo();
  private readonly shipGeo = buildWarshipGeo();
  private wagons: Array<{ mesh: THREE.Mesh; angle: number; radius: number; speed: number }> = [];
  private ships: Array<{ mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; radius: number }> = [];
  private anchor = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.group);
  }

  sync(
    anchorX: number,
    anchorZ: number,
    wagonCount: number,
    shipCount: number,
    heightAt: (x: number, z: number) => number,
  ) {
    this.anchor.set(anchorX, 0, anchorZ);

    // Sync trade caravans
    const wantWagons = Math.min(4, Math.max(1, wagonCount));
    while (this.wagons.length < wantWagons) {
      const mesh = new THREE.Mesh(this.wagonGeo, MAT);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      const i = this.wagons.length;
      this.wagons.push({
        mesh,
        angle: (i / wantWagons) * Math.PI * 2,
        radius: 26 + i * 5.5,
        speed: 0.14 + (i % 2) * 0.04,
      });
    }
    while (this.wagons.length > wantWagons) {
      const w = this.wagons.pop()!;
      this.group.remove(w.mesh);
    }

    // Sync naval warships on nearby open water (y <= 0)
    const wantShips = Math.min(5, shipCount);
    while (this.ships.length < wantShips) {
      // Search outward from fort for open water to float the warship
      let sx = anchorX + 95;
      let sz = anchorZ + 75;
      let found = false;
      for (let r = 45; r <= 190 && !found; r += 16) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2 + this.ships.length * 0.6;
          const tx = anchorX + Math.cos(ang) * r;
          const tz = anchorZ + Math.sin(ang) * r;
          if (heightAt(tx, tz) < -0.5) {
            sx = tx;
            sz = tz;
            found = true;
            break;
          }
        }
      }
      const mesh = new THREE.Mesh(this.shipGeo, MAT);
      mesh.castShadow = true;
      mesh.visible = found;
      this.group.add(mesh);
      this.ships.push({ mesh, baseX: sx, baseZ: sz, phase: this.ships.length * 1.7, radius: 18 + this.ships.length * 5 });
    }
    while (this.ships.length > wantShips) {
      const s = this.ships.pop()!;
      this.group.remove(s.mesh);
    }
  }

  update(dt: number, time: number, heightAt: (x: number, z: number) => number, active: boolean) {
    this.group.visible = active;
    if (!active) return;

    for (const w of this.wagons) {
      w.angle += w.speed * dt;
      const x = this.anchor.x + Math.cos(w.angle) * w.radius;
      const z = this.anchor.z + Math.sin(w.angle) * w.radius;
      const y = heightAt(x, z);
      w.mesh.visible = y > 0.1;
      w.mesh.position.set(x, y, z);
      w.mesh.rotation.y = -w.angle;
    }

    for (const s of this.ships) {
      if (!s.mesh.visible) continue;
      const ang = time * 0.12 + s.phase;
      const x = s.baseX + Math.cos(ang) * s.radius;
      const z = s.baseZ + Math.sin(ang) * s.radius;
      s.mesh.position.set(x, 0.05 + Math.sin(time * 1.9 + s.phase) * 0.18, z);
      s.mesh.rotation.set(
        Math.sin(time * 1.5 + s.phase) * 0.04,
        -ang,
        Math.cos(time * 1.8 + s.phase) * 0.05,
      );
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.wagonGeo.dispose();
    this.shipGeo.dispose();
  }
}
