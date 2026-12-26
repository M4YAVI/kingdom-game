import * as THREE from 'three';
import { Forge, gold, iron, type V3 } from './forge';
import { gable, toWorld, type FortLayout, type Solid } from './fortress';
import { KINGDOMS, type KingdomFort } from './earthKingdoms';
import type { Projectile, Team } from './units';
import type { Soldier } from './Soldier';

export interface DefenseCallbacks {
  shootProjectile(
    team: Team,
    kind: Projectile,
    origin: THREE.Vector3,
    aim: THREE.Vector3,
    damage: number,
    penetration: number,
    splash?: number,
  ): void;
  burnArea(point: THREE.Vector3, radius: number, team: Team, dps: number, life: number): void;
  emitEffect(kind: 'fire' | 'smoke' | 'spark' | 'blood' | 'dust', point: THREE.Vector3, strength?: number): void;
  playSound(kind: 'bow' | 'ballista' | 'cannon' | 'fireRoar' | 'woodBreak' | 'flesh', gain?: number): void;
}

interface WatchtowerNode {
  worldPos: THREE.Vector3;
  cd: number;
  kind: 'archer' | 'ballista';
}

interface SpikeZone {
  worldPos: THREE.Vector3;
  radius: number;
}

const mat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.84,
  metalness: 0.08,
  side: THREE.DoubleSide,
});

function defenseKey(fort: KingdomFort): string {
  const t = fort.town;
  return `${fort.kingdom}:${t.walls},${t.watchtower},${t.spikes},${t.oil},${t.ballista},${t.militiaHall}`;
}

/**
 * Physical 3D outer village walls, archer watchtowers, sharpened spike barricades,
 * gatehouse boiling oil cauldrons, and bastion ballistas built around a fort.
 * All structures register real collision solids and actively fight invaders in battle.
 */
export class FortDefenseView {
  private readonly group = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly solids: Solid[] = [];
  private readonly towers: WatchtowerNode[] = [];
  private readonly spikes: SpikeZone[] = [];
  private readonly oilSpots: THREE.Vector3[] = [];
  private oilCd = 1.5;
  private spikeTick = 0;
  readonly key: string;

  constructor(
    private readonly scene: THREE.Scene,
    readonly layout: FortLayout,
    private readonly fort: KingdomFort,
    private readonly heightAt: (x: number, z: number) => number,
  ) {
    this.key = defenseKey(fort);
    this.group.position.set(layout.x, layout.y, layout.z);
    this.group.rotation.y = layout.yaw;

    const f = new Forge();
    const kColor = KINGDOMS[fort.kingdom].colorHex;
    const t = fort.town;

    if (t.walls > 0) this.buildOuterWalls(f, t.walls, kColor);
    if (t.watchtower > 0) this.buildWatchtowers(f, t.watchtower, kColor);
    if (t.spikes > 0) this.buildSpikes(f, t.spikes);
    if (t.oil > 0) this.buildBoilingOil(f, t.oil);
    if (t.ballista > 0) this.buildBallistas(f, t.ballista);

    const geo = f.build();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    this.geos.push(geo);
    this.group.add(mesh);

    layout.solids.push(...this.solids);
    scene.add(this.group);
  }

  static matches(view: FortDefenseView, fort: KingdomFort): boolean {
    return view.layout.id === fort.id && view.key === defenseKey(fort);
  }

  private ground(lx: number, lz: number): number {
    const w = toWorld(this.layout, lx, lz);
    return this.heightAt(w.x, w.z) - this.layout.y;
  }

  private worldPoint(lx: number, ly: number, lz: number): THREE.Vector3 {
    const w = toWorld(this.layout, lx, lz);
    return new THREE.Vector3(w.x, this.layout.y + ly, w.z);
  }

  /** Build physical outer wing walls shielding the village flanks & gate approaches. */
  private buildOuterWalls(f: Forge, level: number, bannerHex: number) {
    const { R } = this.layout;
    const isStone = level >= 2;
    const wallH = isStone ? 3.2 + level * 0.42 : 2.6;
    const wallColor = level >= 4 ? 0x8f96a2 : isStone ? 0xa39e93 : 0x7b5434;
    const trimColor = level >= 4 ? 0x525864 : isStone ? 0x7a756c : 0x54361f;

    // Wing walls extend outward left and right of the main fort to shield the village plots!
    const wingLen = 10 + level * 3.2;
    const wallZ = R + 2.4;

    for (const side of [-1, 1]) {
      const startX = side * (R + 2.2);
      const endX = side * (R + 2.2 + wingLen);
      const midX = (startX + endX) * 0.5;
      const g = this.ground(midX, wallZ);

      if (!isStone) {
        // Sharpened log palisade posts
        const posts = Math.max(8, Math.round(wingLen * 1.4));
        for (let i = 0; i <= posts; i++) {
          const px = startX + ((endX - startX) * i) / posts;
          const pg = this.ground(px, wallZ);
          const h = wallH + ((i % 3) - 1) * 0.16;
          f.rod(i % 2 ? wallColor : trimColor, [px, pg - 0.5, wallZ], [px, pg + h, wallZ], 0.24, 0.12, 6);
        }
        // Horizontal timber crossbeam
        f.box(trimColor, [midX, g + wallH * 0.55, wallZ], [wingLen, 0.26, 0.55]);
      } else {
        // Heavy ashlar stone bastion wing wall with crenellated parapet
        f.box(wallColor, [midX, g + wallH * 0.5 - 0.4, wallZ], [wingLen, wallH + 0.8, 1.3]);
        f.box(trimColor, [midX, g + wallH + 0.1, wallZ], [wingLen + 0.2, 0.26, 1.5]);
        const merlons = Math.max(4, Math.floor(wingLen / 2.2));
        for (let i = 0; i < merlons; i++) {
          const mx = startX + ((endX - startX) * (i + 0.5)) / merlons;
          const mg = this.ground(mx, wallZ);
          f.box(wallColor, [mx, mg + wallH + 0.58, wallZ + 0.45], [0.95, 0.72, 0.42]);
        }
      }

      // End bastion post / turret with kingdom pennant
      const endG = this.ground(endX, wallZ);
      f.rod(trimColor, [endX, endG - 0.6, wallZ], [endX, endG + wallH + 1.2, wallZ], 1.15, 1.05, 8);
      f.rod(iron, [endX, endG + wallH + 1.2, wallZ], [endX, endG + wallH + 3.4, wallZ], 0.06, 0.04, 5);
      f.box(bannerHex, [endX + side * 0.55, endG + wallH + 2.6, wallZ], [1.1, 0.65, 0.08]);

      // Register real collision solid for the wing wall!
      this.solids.push({
        cx: midX,
        cz: wallZ,
        hx: wingLen * 0.5,
        hz: 0.75,
        h: wallH + 1.2,
        kind: 'wall',
      });

      // Return flank wall at Lv 3+ protecting the outer village sides
      if (level >= 3) {
        const flankLen = 14 + (level - 3) * 4;
        const flankZ = wallZ - flankLen * 0.5;
        const fg = this.ground(endX, flankZ);
        f.box(wallColor, [endX, fg + wallH * 0.45 - 0.4, flankZ], [1.2, wallH * 0.9 + 0.8, flankLen]);
        this.solids.push({
          cx: endX,
          cz: flankZ,
          hx: 0.7,
          hz: flankLen * 0.5,
          h: wallH + 0.8,
          kind: 'wall',
        });
      }
    }
  }

  /** Build 3D Archer Watchtowers flanking the gate approach and village plots. */
  private buildWatchtowers(f: Forge, level: number, bannerHex: number) {
    const { R, gateHalf } = this.layout;
    const spots: Array<[number, number]> = [
      [-(gateHalf + 7.5), R + 6.5],
      [gateHalf + 7.5, R + 6.5],
      [-(R + 17), R + 5.5],
      [R + 17, R + 5.5],
    ];
    const count = Math.min(spots.length, level >= 2 ? 4 : 2);
    const h = 5.6 + level * 0.7;
    const isStone = level >= 3;

    for (let i = 0; i < count; i++) {
      const [x, z] = spots[i];
      const g = this.ground(x, z);
      if (isStone) {
        f.rod(0x8e9199, [x, g - 0.8, z], [x, g + h, z], 1.65, 1.4, 8);
        f.box(0x6e737d, [x, g + h + 0.15, z], [3.4, 0.45, 3.4]);
      } else {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            f.rod(0x6b472b, [x + sx * 1.05, g - 0.6, z + sz * 1.05], [x + sx * 0.9, g + h, z + sz * 0.9], 0.18, 0.15, 6);
          }
        }
        f.box(0x825a37, [x, g + h * 0.5, z], [2.2, 0.2, 2.2]);
        f.box(0x744d2e, [x, g + h, z], [3.0, 0.32, 3.0]);
      }
      // Parapet railing + roof
      for (const sx of [-1.35, 1.35]) f.box(isStone ? 0x9ca1aa : 0x6b472b, [x + sx, g + h + 0.65, z], [0.22, 0.95, 2.9]);
      for (const sz of [-1.35, 1.35]) f.box(isStone ? 0x9ca1aa : 0x6b472b, [x, g + h + 0.65, z + sz], [2.9, 0.95, 0.22]);
      gable(f, isStone ? 0x3b4252 : 0x6e3a28, x, g + h + 1.8, z, 3.4, 3.4, 1.4);
      // Kingdom banner & torch
      f.box(bannerHex, [x, g + h - 0.4, z + 1.58], [1.1, 1.4, 0.08]);
      f.gem(0xffaa33, [x, g + h + 1.15, z + 1.3], [0.22, 0.3, 0.22]);

      this.solids.push({ cx: x, cz: z, hx: 1.55, hz: 1.55, h: h + 2, kind: 'prop' });
      this.towers.push({
        worldPos: this.worldPoint(x, g + h + 1.2, z),
        cd: 0.8 + i * 0.35,
        kind: 'archer',
      });
    }
  }

  /** Place rows of sharpened wooden spike barricades across gate and village approaches. */
  private buildSpikes(f: Forge, level: number) {
    const { R, gateHalf } = this.layout;
    const rows: Array<[number, number]> = [
      [-(gateHalf + 3.2), R + 10.5],
      [gateHalf + 3.2, R + 10.5],
      [0, R + 12.2],
      [-(R + 11), R + 9.2],
      [R + 11, R + 9.2],
    ];
    const count = Math.min(rows.length, 2 + level);
    for (let i = 0; i < count; i++) {
      const [cx, cz] = rows[i];
      const g = this.ground(cx, cz);
      // Horizontal anchor log
      f.rod(0x5c3c22, [cx - 2.3, g + 0.25, cz], [cx + 2.3, g + 0.25, cz], 0.18, 0.18, 6);
      // 7 angled sharpened iron-tipped stakes jutting forward toward attackers (+Z)
      for (let k = -3; k <= 3; k++) {
        const sx = cx + k * 0.68;
        const sg = this.ground(sx, cz);
        const tip: V3 = [sx, sg + 1.35 + (level >= 3 ? 0.25 : 0), cz + 1.15];
        f.rod(0x785032, [sx, sg - 0.1, cz - 0.45], tip, 0.1, 0.03, 5);
        if (level >= 2) {
          f.gem(iron, tip, [0.06, 0.14, 0.06]);
        }
      }
      this.spikes.push({
        worldPos: this.worldPoint(cx, g + 0.5, cz + 0.4),
        radius: 2.55,
      });
    }
  }

  /** Mount glowing iron boiling oil cauldrons over the gatehouse arch. */
  private buildBoilingOil(f: Forge, level: number) {
    const { R, wallH } = this.layout;
    const count = level >= 3 ? 3 : 1;
    const xs = count === 3 ? [-1.5, 0, 1.5] : [0];
    for (const x of xs) {
      const cz = R + 0.45;
      const y = wallH + 0.55;
      // Iron cauldron + glowing bubbling oil surface
      f.rod(iron, [x, y, cz], [x, y + 0.72, cz], 0.42, 0.52, 10);
      f.rod(0xff6b00, [x, y + 0.68, cz], [x, y + 0.76, cz], 0.44, 0.44, 10);
      f.gem(0xffd166, [x, y + 0.82, cz], [0.22, 0.12, 0.22]);
      this.oilSpots.push(this.worldPoint(x, y, cz + 1.2));
    }
  }

  /** Mount heavy siege ballistas (or cannons at Lv 4+) atop the gatehouse bastion towers. */
  private buildBallistas(f: Forge, level: number) {
    const { R, gateHalf, wallH } = this.layout;
    const towerY = wallH + 2.85;
    const cannon = level >= 4;
    for (const side of [-1, 1]) {
      const x = side * (gateHalf + 1.65);
      const z = R + 0.5;
      // Heavy timber base
      f.box(0x5c3c22, [x, towerY + 0.25, z], [1.1, 0.45, 1.5]);
      if (cannon) {
        f.rod(0x27272a, [x, towerY + 0.65, z - 0.5], [x, towerY + 0.78, z + 1.45], 0.28, 0.2, 10);
        f.hoop(gold, [x, towerY + 0.72, z + 0.4], 0.24, 0.05);
      } else {
        // Ballista stock + bow arms
        f.box(0x6b472b, [x, towerY + 0.62, z + 0.2], [0.3, 0.24, 2.2]);
        f.rod(0x4a301a, [x - 1.45, towerY + 0.65, z + 0.7], [x + 1.45, towerY + 0.65, z + 0.7], 0.1, 0.08, 6);
        f.rod(iron, [x, towerY + 0.78, z - 0.4], [x, towerY + 0.78, z + 1.6], 0.04, 0.02, 5);
      }
      this.towers.push({
        worldPos: this.worldPoint(x, towerY + 0.85, z + 0.8),
        cd: 1.5 + (side > 0 ? 1.1 : 0),
        kind: 'ballista',
      });
    }
  }

  /** Step active combat defenses: watchtower volleys, ballista shots, spike impales, boiling oil pours! */
  update(
    dt: number,
    fortTeam: Team,
    enemies: readonly Soldier[],
    cb: DefenseCallbacks,
    inBattle: boolean,
  ) {
    if (!inBattle || !enemies.length) return;
    const t = this.fort.town;

    // 1. Archer Watchtowers & Bastion Ballistas fire at approaching enemies!
    for (const tw of this.towers) {
      tw.cd -= dt;
      if (tw.cd > 0) continue;

      const isBallista = tw.kind === 'ballista';
      const maxRange = isBallista ? 54 + t.ballista * 4 : 32 + t.watchtower * 4;
      const maxR2 = maxRange * maxRange;

      let target: Soldier | null = null;
      let bestScore = -Infinity;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead) continue;
        const d2 = tw.worldPos.distanceToSquared(e.root.position);
        if (d2 > maxR2 || d2 < 9) continue;
        // Ballistas prioritize siege rams, elephants, giants & high-HP elites; watchtowers pick closest!
        const priority = isBallista
          ? (e.spec.siege ? 40 : e.spec.hp > 220 ? 18 : 0) - Math.sqrt(d2) * 0.4
          : -Math.sqrt(d2);
        if (priority > bestScore) {
          bestScore = priority;
          target = e;
        }
      }

      if (!target) {
        tw.cd = 0.45;
        continue;
      }

      const aim = target.root.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      if (isBallista) {
        const useCannon = t.ballista >= 4;
        const dmg = (useCannon ? 135 : 92) + t.ballista * 20;
        cb.shootProjectile(fortTeam, useCannon ? 'cannonball' : 'harpoon', tw.worldPos, aim, dmg, 0.92, useCannon ? 2.6 : undefined);
        cb.playSound(useCannon ? 'cannon' : 'ballista', 0.55);
        if (useCannon) cb.emitEffect('smoke', tw.worldPos, 1.1);
        tw.cd = Math.max(2.1, 4.4 - t.ballista * 0.42);
      } else {
        const dmg = 26 + t.watchtower * 7;
        cb.shootProjectile(fortTeam, 'arrow', tw.worldPos, aim, dmg, 0.65);
        cb.playSound('bow', 0.25);
        tw.cd = Math.max(0.75, 1.85 - t.watchtower * 0.2);
      }
    }

    // 2. Sharpened Spikes impale and slow enemies crossing the barricades!
    if (this.spikes.length > 0) {
      this.spikeTick -= dt;
      if (this.spikeTick <= 0) {
        this.spikeTick = 0.65;
        const baseDmg = 14 + t.spikes * 6;
        for (const sp of this.spikes) {
          const r2 = sp.radius * sp.radius;
          for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (e.dead || e.isDragon) continue;
            const dx = e.root.position.x - sp.worldPos.x;
            const dz = e.root.position.z - sp.worldPos.z;
            if (dx * dx + dz * dz > r2) continue;
            if (e.evade(false)) continue;
            const speed = Math.hypot(e.velocity.x, e.velocity.z);
            const cavMul = e.activeMount ? 1.85 : 1;
            const dmg = baseDmg * cavMul * (speed > 1.5 ? 1.35 : 0.75);
            e.hp -= dmg;
            e.velocity.multiplyScalar(0.35);
            cb.emitEffect('blood', e.root.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 0.7);
            if (e.hp <= 0) e.die();
          }
        }
      }
    }

    // 3. Boiling Oil Cauldrons pour liquid fire over gate attackers and battering rams!
    if (this.oilSpots.length > 0 && !this.layout.gateBroken) {
      this.oilCd -= dt;
      if (this.oilCd <= 0) {
        const gateWorld = toWorld(this.layout, 0, this.layout.R + 1.8);
        const hitEnemies = enemies.filter(
          (e) => !e.dead && Math.hypot(e.root.position.x - gateWorld.x, e.root.position.z - gateWorld.z) < 6.4,
        );
        if (hitEnemies.length > 0) {
          const dropPt = new THREE.Vector3(gateWorld.x, this.layout.y + 0.3, gateWorld.z);
          for (const spot of this.oilSpots) {
            cb.emitEffect('fire', spot, 1.3);
          }
          cb.emitEffect('fire', dropPt, 2.2);
          cb.emitEffect('smoke', dropPt.clone().add(new THREE.Vector3(0, 1.2, 0)), 1.6);
          cb.burnArea(dropPt, 4.2, fortTeam, 20 + t.oil * 6, 4.5);
          cb.playSound('fireRoar', 0.6);
          for (const e of hitEnemies) {
            if (e.evade()) continue;
            const oilDmg = (28 + t.oil * 11) * (e.type === 'batteringRam' ? 1.6 : 1);
            e.hp -= oilDmg;
            e.burnTimer = Math.max(e.burnTimer, 3.2);
            if (e.hp <= 0) e.die();
          }
          this.oilCd = Math.max(2.6, 5.4 - t.oil * 0.55);
        } else {
          this.oilCd = 0.6;
        }
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const g of this.geos) g.dispose();
    const mine = new Set(this.solids);
    this.layout.solids = this.layout.solids.filter((s) => !mine.has(s));
  }
}
