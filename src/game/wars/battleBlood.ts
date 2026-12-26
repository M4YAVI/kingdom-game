import * as THREE from 'three';

/**
 * AAA PBR Wet Arterial Blood VFX System for Terra Nova:
 * - Lit `MeshStandardMaterial` decals with dark oxblood-to-arterial gradient + live wetness roughness map
 *   (fresh blood glistens glossy wet at roughness ~0.06; dried blood turns dark matte rust ~0.82!)
 * - Subtle organic feathered splatters & creeping capillary pools (never hides the terrain in neon paint!)
 * - Tiny razor-sharp velocity-stretched droplet needles + soft radial vapor mist in 1 draw call each
 * - 1024x1024 canvas uploaded at ~6Hz
 * - Soaked ground is tracked per square metre so boots carry blood away as footprints
 */
export type BattleBloodKind = 'red' | 'yellow' | 'purple' | 'green';

interface BloodDrop3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  life: number;
  maxLife: number;
  mist: boolean;
  fresh: number;
  kind: BattleBloodKind;
}

interface BloodLobe {
  ox: number;
  oz: number;
  r: number;
  max: number;
  rate: number;
}

interface BloodPool3D {
  x: number;
  z: number;
  lobes: BloodLobe[];
  timer: number;
  rivs: number;
  age: number;
  kind: BattleBloodKind;
}

interface BloodRivulet3D {
  x: number;
  z: number;
  ang: number;
  speed: number;
  r: number;
  life: number;
  max: number;
  acc: number;
  kind: BattleBloodKind;
}

const CANVAS_SIZE = 1024;
const WORLD_SPAN = 128;
const PX_PER_M = CANVAS_SIZE / WORLD_SPAN;
const MAX_AIR_DROPS = 760;
const MAX_MIST = 150;
const GRAV = 16.5;
const TAU = Math.PI * 2;

// Rich realistic dark oxblood -> glossy arterial crimson
const DEEP_COL: Record<BattleBloodKind, [number, number, number]> = {
  red: [56, 3, 6],
  yellow: [96, 70, 6],
  purple: [48, 8, 72],
  green: [14, 62, 20],
};

const EDGE_COL: Record<BattleBloodKind, [number, number, number]> = {
  red: [142, 10, 15],
  yellow: [176, 134, 14],
  purple: [106, 24, 148],
  green: [32, 126, 42],
};

const DRY_COL: Record<BattleBloodKind, [number, number, number]> = {
  red: [44, 8, 8],
  yellow: [74, 58, 14],
  purple: [38, 12, 54],
  green: [18, 46, 22],
};

const DROP_HEX: Record<BattleBloodKind, number> = {
  red: 0x6e060b,
  yellow: 0xb38810,
  purple: 0x6c1899,
  green: 0x1b7a2a,
};

const MIST_HEX: Record<BattleBloodKind, number> = {
  red: 0x7d0a10,
  yellow: 0x99740c,
  purple: 0x541278,
  green: 0x165e22,
};

function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function toneToBattleBlood(
  tone?: 'red' | 'green' | 'zombie' | 'demon' | 'yellow' | 'purple',
): BattleBloodKind {
  if (tone === 'green' || tone === 'zombie') return 'green';
  if (tone === 'yellow') return 'yellow';
  if (tone === 'purple') return 'purple';
  return 'red';
}

function makeSoftMistTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class BattleBlood3D {
  private dryCanvas: HTMLCanvasElement;
  private dryCtx: CanvasRenderingContext2D;
  private wetCanvas: HTMLCanvasElement;
  private wetCtx: CanvasRenderingContext2D;
  private compCanvas: HTMLCanvasElement;
  private compCtx: CanvasRenderingContext2D;
  private roughCanvas: HTMLCanvasElement;
  private roughCtx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private roughTex: THREE.CanvasTexture;
  private mistTex: THREE.CanvasTexture;
  private mesh: THREE.Mesh;

  private centerX = 0;
  private centerZ = 0;
  private dirty = false;
  private fadeTimer = 0;
  private uploadTimer = 0;

  private drops: BloodDrop3D[] = [];
  private pools: BloodPool3D[] = [];
  private rivs: BloodRivulet3D[] = [];

  private dropMesh: THREE.InstancedMesh;
  private mistPoints: THREE.Points;
  private mistPos: Float32Array;
  private mistCol: Float32Array;
  private dummy = new THREE.Object3D();
  private tmpCol = new THREE.Color();
  private heightFn: ((x: number, z: number) => number) | null = null;

  litres = 0;
  amount = 0.85;
  /** How wet each square metre is, so feet can pick blood up and carry it. */
  private soaked = new Float32Array(WORLD_SPAN * WORLD_SPAN);

  private cell(wx: number, wz: number): number {
    const cx = Math.floor(wx - this.centerX + WORLD_SPAN / 2);
    const cz = Math.floor(wz - this.centerZ + WORLD_SPAN / 2);
    return cx < 0 || cz < 0 || cx >= WORLD_SPAN || cz >= WORLD_SPAN ? -1 : cz * WORLD_SPAN + cx;
  }

  wetness(wx: number, wz: number): number {
    const c = this.cell(wx, wz);
    return c < 0 ? 0 : this.soaked[c];
  }

  /** One smeared boot print. */
  footprint(wx: number, wz: number, yaw: number, side: number, strength: number) {
    const ang = Math.PI / 2 - yaw;
    const ox = Math.cos(yaw) * side * 0.12;
    const oz = -Math.sin(yaw) * side * 0.12;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    this.stamp(wx + ox + fx * 0.07, wz + oz + fz * 0.07, 0.2, 0.17, ang, 0.8, strength, 'red', false);
    this.stamp(wx + ox - fx * 0.13, wz + oz - fz * 0.13, 0.17, 0.15, ang, 0.8, strength * 0.8, 'red', false);
  }

  setHeightFn(fn: (x: number, z: number) => number) {
    this.heightFn = fn;
  }

  constructor(private scene: THREE.Scene) {
    this.dryCanvas = document.createElement('canvas');
    this.dryCanvas.width = this.dryCanvas.height = CANVAS_SIZE;
    this.dryCtx = this.dryCanvas.getContext('2d')!;

    this.wetCanvas = document.createElement('canvas');
    this.wetCanvas.width = this.wetCanvas.height = CANVAS_SIZE;
    this.wetCtx = this.wetCanvas.getContext('2d')!;

    this.compCanvas = document.createElement('canvas');
    this.compCanvas.width = this.compCanvas.height = CANVAS_SIZE;
    this.compCtx = this.compCanvas.getContext('2d')!;

    this.roughCanvas = document.createElement('canvas');
    this.roughCanvas.width = this.roughCanvas.height = CANVAS_SIZE;
    this.roughCtx = this.roughCanvas.getContext('2d')!;
    this.roughCtx.fillStyle = '#cfcfcf';
    this.roughCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    this.tex = new THREE.CanvasTexture(this.compCanvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;

    this.roughTex = new THREE.CanvasTexture(this.roughCanvas);
    this.roughTex.minFilter = THREE.LinearFilter;
    this.roughTex.magFilter = THREE.LinearFilter;

    // Lit PBR MeshStandardMaterial: blends naturally under shadows & gleams wetly at glancing angles!
    const geo = new THREE.PlaneGeometry(WORLD_SPAN, WORLD_SPAN, 32, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: this.tex,
      roughnessMap: this.roughTex,
      roughness: 1.0,
      metalness: 0.06,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.position.y = 0.036;
    this.mesh.renderOrder = 2;
    this.scene.add(this.mesh);

    // Fine velocity-stretched wet arterial droplets
    this.dropMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.028, 5, 4),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.06,
      }),
      MAX_AIR_DROPS,
    );
    this.dropMesh.frustumCulled = false;
    this.dropMesh.count = 0;
    this.scene.add(this.dropMesh);

    // Soft feathered billboarded crimson aerosol vapor mist (1 fast Points draw call!)
    this.mistTex = makeSoftMistTexture();
    this.mistPos = new Float32Array(MAX_MIST * 3);
    this.mistCol = new Float32Array(MAX_MIST * 3);
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPos, 3));
    mistGeo.setAttribute('color', new THREE.BufferAttribute(this.mistCol, 3));
    mistGeo.setDrawRange(0, 0);
    this.mistPoints = new THREE.Points(
      mistGeo,
      new THREE.PointsMaterial({
        map: this.mistTex,
        vertexColors: true,
        size: 0.65,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    this.mistPoints.frustumCulled = false;
    this.scene.add(this.mistPoints);
  }

  /** Re-center the persistent blood canvas on the active battlefield and conform to terrain heights. */
  reset(centerX: number, centerZ: number) {
    this.centerX = centerX;
    this.centerZ = centerZ;
    this.mesh.position.set(centerX, 0, centerZ);
    const pos = this.mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const gy = this.heightFn ? this.heightFn(wx, wz) : 0;
      pos.setY(i, gy + 0.042);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();

    this.dryCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.wetCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.compCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.roughCtx.fillStyle = '#cfcfcf';
    this.roughCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.soaked.fill(0);
    this.drops.length = 0;
    this.pools.length = 0;
    this.rivs.length = 0;
    this.dropMesh.count = 0;
    this.mistPoints.geometry.setDrawRange(0, 0);
    this.tex.needsUpdate = true;
    this.roughTex.needsUpdate = true;
    this.dirty = false;
  }

  private toPX(wx: number, wz: number): [number, number] | null {
    const u = (wx - (this.centerX - WORLD_SPAN * 0.5)) * PX_PER_M;
    const v = (wz - (this.centerZ - WORLD_SPAN * 0.5)) * PX_PER_M;
    if (u < -16 || v < -16 || u > CANVAS_SIZE + 16 || v > CANVAS_SIZE + 16) return null;
    return [u, v];
  }

  private stamp(
    wx: number,
    wz: number,
    rxM: number,
    rzM: number,
    ang: number,
    fresh: number,
    ga = 1,
    kind: BattleBloodKind = 'red',
    soak = true,
  ) {
    const pt = this.toPX(wx, wz);
    if (!pt) return;
    const [px, py] = pt;
    const cell = this.cell(wx, wz);
    if (soak && cell >= 0) this.soaked[cell] = Math.min(3, this.soaked[cell] + rxM * rzM * ga * 6);
    const rx = clamp(rxM * PX_PER_M, 0.9, 26);
    const ry = clamp(rzM * PX_PER_M, 0.8, 22);

    // 1. Subtle dark matte dried stain underneath
    const dCol = DRY_COL[kind];
    const g = this.dryCtx;
    g.save();
    g.translate(px, py);
    g.rotate(ang);
    g.scale(1, ry / Math.max(0.5, rx));
    const dg = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    dg.addColorStop(0, `rgba(${dCol[0]},${dCol[1]},${dCol[2]},${(0.68 * ga).toFixed(2)})`);
    dg.addColorStop(0.65, `rgba(${dCol[0]},${dCol[1]},${dCol[2]},${(0.38 * ga).toFixed(2)})`);
    dg.addColorStop(1, `rgba(${dCol[0]},${dCol[1]},${dCol[2]},0)`);
    g.fillStyle = dg;
    g.beginPath();
    g.arc(0, 0, rx, 0, TAU);
    g.fill();
    g.restore();

    // 2. Feathered organic wet arterial layer: thick dark oxblood center, oxygenated thin rim
    const cDeep = DEEP_COL[kind];
    const cEdge = EDGE_COL[kind];
    const w = this.wetCtx;
    w.save();
    w.translate(px, py);
    w.rotate(ang);
    w.scale(1, ry / Math.max(0.5, rx));
    const wg = w.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    const alpha = clamp(0.76 * fresh * ga, 0.18, 0.8);
    wg.addColorStop(0, `rgba(${cDeep[0]},${cDeep[1]},${cDeep[2]},${alpha.toFixed(2)})`);
    wg.addColorStop(0.58, `rgba(${cEdge[0]},${cEdge[1]},${cEdge[2]},${(alpha * 0.72).toFixed(2)})`);
    wg.addColorStop(0.88, `rgba(${cEdge[0]},${cEdge[1]},${cEdge[2]},${(alpha * 0.25).toFixed(2)})`);
    wg.addColorStop(1, `rgba(${cEdge[0]},${cEdge[1]},${cEdge[2]},0)`);
    w.fillStyle = wg;
    w.beginPath();
    w.arc(0, 0, rx, 0, TAU);
    w.fill();
    w.restore();

    // 3. Paint glossy low-roughness wetness dot (0.06..0.12 = real glistening wet fluid specular!)
    const r = this.roughCtx;
    const rv = Math.round(16 + (1 - fresh) * 140);
    r.save();
    r.translate(px, py);
    r.rotate(ang);
    r.scale(1, ry / Math.max(0.5, rx));
    r.fillStyle = `rgba(${rv},${rv},${rv},0.7)`;
    r.beginPath();
    r.arc(0, 0, rx * 0.82, 0, TAU);
    r.fill();
    r.restore();

    this.dirty = true;
  }

  /** Crisp directional arterial burst: coherent parabolic blood jets + fine velocity-stretched needles + soft vapor mist. */
  spray(pos: THREE.Vector3, dir: THREE.Vector3, strength = 1, kind: BattleBloodKind = 'red') {
    const scale = clamp(this.amount, 0.5, 1.85);
    const n = Math.min(44, Math.round(20 * strength * scale));
    const baseAng = Math.atan2(dir.z, dir.x);
    for (let i = 0; i < n && this.drops.length < MAX_AIR_DROPS; i++) {
      // First 40% form a tight coherent arterial jet arc; remainder fan out into fine mist-like splatter needles
      const jet = i < n * 0.4;
      const spread = jet ? rand(-0.18, 0.18) : (Math.random() + Math.random() - 1) * 0.65;
      const a = baseAng + spread;
      const k = Math.pow(Math.random(), jet ? 1.2 : 1.7);
      const r = (jet ? 0.03 : 0.022) + k * 0.052;
      const spd = (jet ? rand(3.6, 7.6) : rand(2.2, 6.4)) * (0.76 + strength * 0.3);
      const vy = (jet ? rand(2.2, 5.4) : rand(1.3, 4.4)) * (0.7 + strength * 0.28);
      this.drops.push({
        x: pos.x + rand(-0.07, 0.07),
        y: Math.max(0.2, pos.y + rand(-0.08, 0.15)),
        z: pos.z + rand(-0.07, 0.07),
        vx: Math.cos(a) * spd,
        vy,
        vz: Math.sin(a) * spd,
        r,
        life: 1.35,
        maxLife: 1.35,
        mist: false,
        fresh: rand(0.78, 1),
        kind,
      });
      this.litres += r * r * 1.45;
    }

    const mc = Math.min(8, Math.round(4 * strength * scale));
    for (let i = 0; i < mc && this.drops.length < MAX_AIR_DROPS + MAX_MIST; i++) {
      const a = baseAng + rand(-0.85, 0.85);
      const spd = rand(0.65, 2.4);
      this.drops.push({
        x: pos.x + rand(-0.1, 0.1),
        y: Math.max(0.25, pos.y + rand(-0.08, 0.14)),
        z: pos.z + rand(-0.1, 0.1),
        vx: Math.cos(a) * spd,
        vy: rand(0.35, 1.7),
        vz: Math.sin(a) * spd,
        r: rand(0.42, 0.86),
        life: rand(0.26, 0.48),
        maxLife: 0.48,
        mist: true,
        fresh: 1,
        kind,
      });
    }
  }

  /** Focused directional ground splatter streaks (never blankets the whole field). */
  groundSplat(pos: THREE.Vector3, dir: THREE.Vector3, size = 1, kind: BattleBloodKind = 'red') {
    const ang = Math.atan2(dir.z, dir.x);
    const scale = clamp(this.amount, 0.35, 1.2);
    const n = Math.min(6, Math.round((2 + size * 2) * scale));
    for (let i = 0; i < n; i++) {
      const d = rand(0.05, 0.9 * size);
      const px = pos.x + Math.cos(ang) * d + rand(-0.22, 0.22);
      const pz = pos.z + Math.sin(ang) * d + rand(-0.22, 0.22);
      const r = rand(0.12, 0.28) * Math.sqrt(Math.max(0.35, size));
      this.stamp(px, pz, r * rand(1.3, 2.2), r * rand(0.55, 0.9), ang + rand(-0.32, 0.32), rand(0.75, 1), 0.75, kind);
      if (Math.random() < 0.5) {
        const dd = rand(0.35, 1.45) * size;
        this.stamp(
          px + Math.cos(ang) * dd,
          pz + Math.sin(ang) * dd,
          rand(0.05, 0.11),
          rand(0.035, 0.08),
          ang,
          0.9,
          0.7,
          kind,
        );
      }
    }
    this.litres += size * 0.06;
  }

  /** Expanding organic multi-lobe blood pool right under a fallen or dismembered warrior. */
  addPool(pos: THREE.Vector3, size = 1, kind: BattleBloodKind = 'red') {
    if (this.pools.length > 44) this.pools.shift();
    const lobes: BloodLobe[] = [];
    const n = 4 + Math.floor(Math.min(1.8, size) * 2.5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const d = Math.sqrt(Math.random()) * 0.58 * size;
      lobes.push({
        ox: Math.cos(a) * d,
        oz: Math.sin(a) * d,
        r: 0.11,
        max: rand(0.45, 0.88) * Math.sqrt(Math.max(0.45, Math.min(1.85, size))),
        rate: rand(0.32, 0.56),
      });
    }
    this.pools.push({ x: pos.x, z: pos.z, lobes, timer: 0, rivs: 0, age: 0, kind });
  }

  private addRivulet(x: number, z: number, ang: number, kind: BattleBloodKind) {
    if (this.rivs.length > 22) return;
    const life = rand(1.4, 2.8);
    this.rivs.push({ x, z, ang, speed: rand(0.32, 0.65), r: rand(0.04, 0.08), life, max: life, acc: 0, kind });
  }

  update(dt: number) {
    if (dt <= 0) return;

    // 1. Gradual coagulation: wet gloss layer slowly fades into dark matte dry stain
    this.fadeTimer += dt;
    if (this.fadeTimer > 0.6) {
      this.fadeTimer = 0;
      for (let i = 0; i < this.soaked.length; i++) this.soaked[i] *= 0.985;
      this.wetCtx.globalCompositeOperation = 'destination-out';
      this.wetCtx.fillStyle = 'rgba(0,0,0,0.032)';
      this.wetCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.wetCtx.globalCompositeOperation = 'source-over';
      this.roughCtx.fillStyle = 'rgba(208,208,208,0.04)';
      this.roughCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.dirty = true;
    }

    // 2. Step fine airborne droplet needles & soft vapor mist
    let dIdx = 0;
    let mIdx = 0;
    const ds = this.drops;
    for (let i = ds.length - 1; i >= 0; i--) {
      const d = ds[i];
      if (d.mist) {
        d.life -= dt;
        const drag = Math.exp(-3.8 * dt);
        d.vx *= drag;
        d.vz *= drag;
        d.vy *= Math.exp(-2.6 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        if (d.life <= 0) {
          ds[i] = ds[ds.length - 1];
          ds.pop();
          continue;
        }
        if (mIdx < MAX_MIST) {
          const i3 = mIdx * 3;
          this.mistPos[i3] = d.x;
          this.mistPos[i3 + 1] = d.y;
          this.mistPos[i3 + 2] = d.z;
          this.tmpCol.setHex(MIST_HEX[d.kind]);
          const fade = d.life / d.maxLife;
          this.mistCol[i3] = this.tmpCol.r * fade;
          this.mistCol[i3 + 1] = this.tmpCol.g * fade;
          this.mistCol[i3 + 2] = this.tmpCol.b * fade;
          mIdx++;
        }
      } else {
        d.vy -= GRAV * dt;
        const drag = Math.max(0, 1 - 0.6 * dt);
        d.vx *= drag;
        d.vz *= drag;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;

        const groundY = this.heightFn ? this.heightFn(d.x, d.z) : 0;
        if (d.y <= groundY + 0.04) {
          const sp = Math.hypot(d.vx, d.vz);
          const ang = Math.atan2(d.vz, d.vx);
          const stretch = 1 + Math.min(sp / 4.5, 2.2);
          const base = d.r * 1.95;
          this.stamp(d.x, d.z, base * Math.sqrt(stretch), base / Math.sqrt(stretch), ang, d.fresh, 0.72, d.kind);
          if (d.r > 0.05 && Math.random() < 0.14) this.addRivulet(d.x, d.z, ang + rand(-0.35, 0.35), d.kind);
          ds[i] = ds[ds.length - 1];
          ds.pop();
          continue;
        }

        if (dIdx < MAX_AIR_DROPS) {
          const sp = Math.hypot(d.vx, d.vy, d.vz);
          const s = clamp(d.r * 18, 0.45, 1.35);
          this.dummy.position.set(d.x, d.y, d.z);
          this.dummy.lookAt(d.x + d.vx, d.y + d.vy, d.z + d.vz);
          // Thin sharp velocity-aligned fluid streaks (not marbles!)
          this.dummy.scale.set(s * 0.42, s * 0.42, s * clamp(1.8 + sp * 0.45, 2.0, 5.2));
          this.dummy.updateMatrix();
          this.dropMesh.setMatrixAt(dIdx, this.dummy.matrix);
          this.dropMesh.setColorAt(dIdx, this.tmpCol.setHex(DROP_HEX[d.kind]));
          dIdx++;
        }
      }
    }
    this.dropMesh.count = dIdx;
    this.dropMesh.instanceMatrix.needsUpdate = true;
    if (this.dropMesh.instanceColor) this.dropMesh.instanceColor.needsUpdate = true;

    this.mistPoints.geometry.setDrawRange(0, mIdx);
    if (mIdx > 0) {
      (this.mistPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.mistPoints.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }

    // 3. Expand compact multi-lobe pools smoothly
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      p.age += dt;
      p.timer -= dt;
      if (p.timer > 0) continue;
      p.timer = 0.14;
      let grown = false;
      for (const l of p.lobes) {
        if (l.r < l.max) {
          l.r = Math.min(l.max, l.r + l.rate * 0.14 * (1 - (l.r / l.max) * 0.72) + 0.01);
          this.stamp(
            p.x + l.ox + rand(-0.03, 0.03),
            p.z + l.oz + rand(-0.03, 0.03),
            l.r * rand(0.92, 1.08),
            l.r * rand(0.88, 1.04),
            rand(0, TAU),
            0.82,
            0.65,
            p.kind,
          );
          grown = true;
        }
      }
      if (p.age > 0.7 && p.rivs < 2 && Math.random() < 0.12) {
        const l = p.lobes[Math.floor(Math.random() * p.lobes.length)];
        this.addRivulet(p.x + l.ox, p.z + l.oz, rand(0, TAU), p.kind);
        p.rivs++;
      }
      if (!grown) {
        this.pools[i] = this.pools[this.pools.length - 1];
        this.pools.pop();
      }
    }

    // 4. Step creeping blood rivulets
    for (let i = this.rivs.length - 1; i >= 0; i--) {
      const r = this.rivs[i];
      r.life -= dt;
      const k = Math.max(0, r.life / r.max);
      r.ang += (Math.random() - 0.5) * 2.4 * dt;
      const nx = r.x + Math.cos(r.ang) * r.speed * k * dt;
      const nz = r.z + Math.sin(r.ang) * r.speed * k * dt;
      r.acc += Math.hypot(nx - r.x, nz - r.z);
      r.x = nx;
      r.z = nz;
      if (r.life <= 0) {
        this.stamp(r.x, r.z, r.r * 1.35, r.r * 1.2, 0, 0.76, 0.6, r.kind);
        this.rivs[i] = this.rivs[this.rivs.length - 1];
        this.rivs.pop();
        continue;
      }
      if (r.acc > 0.11) {
        r.acc = 0;
        const rr = r.r * (0.5 + 0.5 * k);
        this.stamp(r.x, r.z, rr * 1.3, rr, r.ang, 0.72, 0.58, r.kind);
      }
    }

    // 5. Composite & upload at every 0.16 s (~12x less GPU texture upload stall!)
    this.uploadTimer += dt;
    if (this.dirty && this.uploadTimer >= 0.16) {
      this.uploadTimer = 0;
      this.dirty = false;
      this.compCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      this.compCtx.drawImage(this.dryCanvas, 0, 0);
      this.compCtx.drawImage(this.wetCanvas, 0, 0);
      this.tex.needsUpdate = true;
      this.roughTex.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.scene.remove(this.dropMesh);
    this.scene.remove(this.mistPoints);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
    this.roughTex.dispose();
    this.mistTex.dispose();
    this.dropMesh.geometry.dispose();
    (this.dropMesh.material as THREE.Material).dispose();
    this.mistPoints.geometry.dispose();
    (this.mistPoints.material as THREE.Material).dispose();
  }
}
