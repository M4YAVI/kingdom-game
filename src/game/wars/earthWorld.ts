import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Forge } from './forge';
import {
  buildGateGeometry, drawFortress, GATE_HEIGHT, planFortLayouts, PLOT_HALF, toLocal, toWorld, type FortLayout,
} from './fortress';
import { lightRig } from './lighting';
import {
  EARTH_CAUSEWAYS,
  EARTH_LANDMARKS,
  sampleEarthLonLat,
  type EarthContinent,
} from '../earthMap';
import {
  KINGDOMS,
  KINGDOM_ORDER,
  kingdomAtLonLat,
  type CrisisKind,
  type KingdomFort,
  type KingdomId,
} from './earthKingdoms';
import { clamp, smoothstep, vnoise } from '../util';
import type { CountryId } from '../types';

// Forts are human scale (up to 34m across), so the continents need room between them.
export const EARTH_HALF_W = 1560;
export const EARTH_HALF_D = 810;

// Keep the lattice near 2m so slopes and village plots stay crisp.
const HF_W = 1536;
const HF_H = 768;
// Continents are sampled on a coarser grid and interpolated: it is by far the costliest step.
const BASE_W = 1024;
const BASE_H = 512;
const HF_MIN_Y = -5.0;
const HF_MAX_Y = 30.0;
const HF_SPAN_Y = HF_MAX_Y - HF_MIN_Y;

export interface EarthLandmark3D {
  name: string;
  lon: number;
  lat: number;
  x: number;
  z: number;
  country: CountryId;
  col: string;
}

export function lonLatToEarthXZ(lon: number, lat: number): { x: number; z: number } {
  const x = (clamp(lon, -180, 180) / 180) * EARTH_HALF_W;
  const z = (-clamp(lat, -68, 68) / 68) * EARTH_HALF_D;
  return { x, z };
}

export function earthXZToLonLat(x: number, z: number): { lon: number; lat: number } {
  const lon = clamp(x / EARTH_HALF_W, -1, 1) * 180;
  const lat = -clamp(z / EARTH_HALF_D, -1, 1) * 68;
  return { lon, lat };
}

export function earthContinentAtXZ(x: number, z: number): EarthContinent {
  const { lon, lat } = earthXZToLonLat(x, z);
  return sampleEarthLonLat(lon, lat).continent;
}

export function earthKingdomAtXZ(x: number, z: number): KingdomId {
  const { lon, lat } = earthXZToLonLat(x, z);
  return kingdomAtLonLat(lon, lat);
}

export function isDryLandXZ(x: number, z: number): boolean {
  return landAt(x, z).isLand;
}

export function nearestDryLandXZ(x: number, z: number, maxRadius = 52): { x: number; z: number } {
  if (isDryLandXZ(x, z)) return { x, z };
  for (let r = 1.5; r <= maxRadius; r += 1.5) {
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const nx = clamp(x + Math.cos(a) * r, -EARTH_HALF_W + 4, EARTH_HALF_W - 4);
      const nz = clamp(z + Math.sin(a) * r, -EARTH_HALF_D + 4, EARTH_HALF_D - 4);
      if (isDryLandXZ(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

export const EARTH_LANDMARKS_3D: readonly EarthLandmark3D[] = EARTH_LANDMARKS.map((lm) => {
  const { x, z } = lonLatToEarthXZ(lm.lon, lm.lat);
  return { ...lm, x, z };
});

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

// ---------- DETERMINISTIC SHARED HEIGHTFIELD ----------
interface BakedHeightfield {
  heights: Float32Array;
  grassMask: Uint8Array;
  fortClearMask: Uint8Array;
  layouts: FortLayout[];
  dataTex: THREE.DataTexture;
}

let BAKED_HF: BakedHeightfield | null = null;
/** Globe samples from the height bake, reused by the ground texture (same grid) and then released. */
let BAKED_SAMPLES: Array<ReturnType<typeof sampleEarthLonLat>> | null = null;

function ridgedFbm(x: number, z: number): number {
  const n1 = 1 - Math.abs(vnoise(x * 0.045 + 11.3, z * 0.045 + 7.1, 41, 256) * 2 - 1);
  const n2 = 1 - Math.abs(vnoise(x * 0.095 + 3.7, z * 0.095 + 19.4, 73, 256) * 2 - 1);
  const n3 = vnoise(x * 0.21 + 8.9, z * 0.21 + 2.3, 127, 256);
  return n1 * n1 * 0.56 + n2 * n2 * 0.3 + n3 * 0.14;
}

function rollingHills(x: number, z: number): number {
  const h1 = (vnoise(x * 0.022 + 5.1, z * 0.022 + 2.9, 17, 256) - 0.38) * 3.1;
  const h2 = (vnoise(x * 0.068 + 13.7, z * 0.068 + 6.4, 59, 256) - 0.5) * 1.15;
  const h3 = (vnoise(x * 0.16 + 1.2, z * 0.16 + 15.8, 103, 256) - 0.5) * 0.35;
  return h1 + h2 + h3;
}

function sampleXZ(x: number, z: number) {
  const { lon, lat } = earthXZToLonLat(x, z);
  return sampleEarthLonLat(lon, lat);
}

type LandSample = Pick<ReturnType<typeof sampleEarthLonLat>, 'elev' | 'isLand' | 'biome'>;
let BASE_ELEV: Float32Array | null = null;
let BASE_BIOME: Array<LandSample['biome']> = [];
const landScratch: LandSample = { elev: 0, isLand: false, biome: 'ocean' };

function bakeBaseSamples() {
  if (BASE_ELEV) return;
  BASE_ELEV = new Float32Array(BASE_W * BASE_H);
  BASE_BIOME = new Array(BASE_W * BASE_H);
  BAKED_SAMPLES = new Array(BASE_W * BASE_H);
  for (let y = 0; y < BASE_H; y++) {
    for (let x = 0; x < BASE_W; x++) {
      const i = y * BASE_W + x;
      const s = sampleXZ((x / (BASE_W - 1) - 0.5) * EARTH_HALF_W * 2, (y / (BASE_H - 1) - 0.5) * EARTH_HALF_D * 2);
      BAKED_SAMPLES[i] = s;
      BASE_ELEV[i] = s.elev;
      BASE_BIOME[i] = s.biome;
    }
  }
}

const isSea = (b: LandSample['biome']) => b === 'ocean' || b === 'deep_ocean' || b === 'shelf';

/** Interpolated land sample. Returns a shared object: read it before calling again. */
function landAt(x: number, z: number): LandSample {
  bakeBaseSamples();
  const E = BASE_ELEV!;
  const fx = clamp((x / (EARTH_HALF_W * 2) + 0.5) * (BASE_W - 1), 0, BASE_W - 1.001);
  const fz = clamp((z / (EARTH_HALF_D * 2) + 0.5) * (BASE_H - 1), 0, BASE_H - 1.001);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = iz * BASE_W + ix;
  const top = E[i] + (E[i + 1] - E[i]) * tx;
  const bot = E[i + BASE_W] + (E[i + BASE_W + 1] - E[i + BASE_W]) * tx;
  landScratch.elev = top + (bot - top) * tz;
  landScratch.isLand = landScratch.elev >= 0;
  const biome = BASE_BIOME[i + (tx > 0.5 ? 1 : 0) + (tz > 0.5 ? BASE_W : 0)];
  // Right on the shoreline the nearest cell may be on the other side of it.
  landScratch.biome = landScratch.isLand && isSea(biome) ? 'beach' : biome;
  return landScratch;
}

function rawTerrainElevation(x: number, z: number, s = landAt(x, z)): number {
  if (!s.isLand) {
    // Smooth ocean bathymetry dropping below y = 0 sea level
    const depth = clamp(-s.elev, 0, 1);
    return -0.25 - Math.pow(depth, 0.7) * 4.4;
  }

  // Smooth coastal beach rise from sea level (s.elev 0 -> ~0.12)
  const coastRise = smoothstep(0.0, 0.16, s.elev);
  const ridge = ridgedFbm(x, z);
  const hills = rollingHills(x, z);

  // Biome-shaped topography
  let y = 0.22 + coastRise * 1.1;
  if (s.biome === 'beach') {
    y = 0.12 + coastRise * 0.45 + hills * 0.08;
  } else if (s.biome === 'mountain') {
    y += 2.6 + Math.pow(s.elev, 1.35) * 9.5 + ridge * 9.2;
  } else if (s.biome === 'snow') {
    y += s.elev > 0.65 ? 3.8 + ridge * 13.5 : 1.0 + Math.abs(hills) * 0.9 + ridge * 1.8;
  } else if (s.biome === 'desert') {
    // Sweeping wind-carved sand dunes
    const dune = Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2.1) * 0.5 + 0.5;
    y += 0.55 + dune * 1.85 + ridge * 1.45;
  } else if (s.biome === 'forest' || s.biome === 'jungle') {
    y += 0.75 + hills * 1.15 + ridge * 2.35;
  } else if (s.biome === 'tundra') {
    y += 0.6 + hills * 1.0 + ridge * 2.8;
  } else {
    y += 0.45 + hills * 0.88 + ridge * 1.55;
  }

  return clamp(y * smoothstep(0.0, 0.06, s.elev) + 0.08, 0.05, HF_MAX_Y - 1.5);
}

function ensureHeightfield(forts?: readonly KingdomFort[]): BakedHeightfield {
  if (BAKED_HF) return BAKED_HF;

  const heights = new Float32Array(HF_W * HF_H);
  const grassMask = new Uint8Array(HF_W * HF_H);
  const fortClearMask = new Uint8Array(HF_W * HF_H);

  const layouts = planFortLayouts(forts ?? [], {
    halfW: EARTH_HALF_W,
    halfD: EARTH_HALF_D,
    dry: isDryLandXZ,
    nearestDry: nearestDryLandXZ,
    project: lonLatToEarthXZ,
    elevation: rawTerrainElevation,
  });

  const rgba = new Uint8Array(HF_W * HF_H * 4);
  for (let py = 0; py < HF_H; py++) {
    // Match PlaneGeometry FlipY=false DataTexture convention: row 0 = -Z (North) -> use explicit UV lookup!
    const v = py / (HF_H - 1);
    const z = (v - 0.5) * EARTH_HALF_D * 2;
    const rowLayouts = layouts.filter((l) => Math.abs(z - l.z) <= 130);
    let near = rowLayouts;
    for (let px = 0; px < HF_W; px++) {
      const u = px / (HF_W - 1);
      const x = (u - 0.5) * EARTH_HALF_W * 2;
      const idx = py * HF_W + px;
      if (px % 32 === 0) near = rowLayouts.filter((l) => l.x > x - 131 && l.x < x + 200);

      const s = landAt(x, z);
      let h = rawTerrainElevation(x, z, s);
      let clearAmt = 0;
      // Tame hills and gullies along each battlefield so armies can form ranks on it.
      // On small islands this also raises a spit of land for them to fight over.
      for (const l of near) {
        const dx = x - l.x;
        const dz = z - l.z;
        if (Math.abs(dx) > 130 || Math.abs(dz) > 130) continue;
        const p = toLocal(l, x, z);
        const off = Math.max(Math.abs(p.x) - 16, p.z - l.fieldDist - 12, -p.z, 0);
        const w = 1 - smoothstep(0, 18, off);
        if (w > 0) h += (clamp(h, Math.max(0.6, l.y - 0.9), l.y + 0.9) - h) * w;
        for (const plot of l.plots) {
          const pd = Math.max(Math.abs(p.x - plot.x), Math.abs(p.z - plot.z));
          const pw = 1 - smoothstep(PLOT_HALF + 1, PLOT_HALF + 9, pd);
          if (pw > 0) h += (clamp(h, Math.max(0.6, l.y - 0.7), l.y + 0.7) - h) * pw;
          if (pd < PLOT_HALF + 1.5) clearAmt = 1;
        }
      }
      // Rational weights let neighbouring plateaus overlap yet stay dead flat at each fort.
      let sum = 1;
      let acc = h;
      for (const l of near) {
        if (Math.abs(x - l.x) > 60 || Math.abs(z - l.z) > 60) continue;
        const p = toLocal(l, x, z);
        const d = Math.max(Math.abs(p.x), Math.abs(p.z));
        const flat = l.R + 3.8;
        const blend = flat + 14;
        if (d >= blend) continue;
        const w = Math.min(0.9999, 1 - smoothstep(flat, blend, d));
        const k = w / (1 - w);
        sum += k;
        acc += k * l.y;
        clearAmt = Math.max(clearAmt, 1 - smoothstep(flat - 2, flat + 1.5, d));
      }
      h = acc / sum;
      heights[idx] = h;
      const lush =
        s.isLand && h > 0.35 && (s.biome === 'grass' || s.biome === 'forest' || s.biome === 'jungle')
          ? s.biome === 'jungle' ? 255 : s.biome === 'grass' ? 235 : 195
          : 0;
      grassMask[idx] = lush;
      fortClearMask[idx] = Math.round(clamp(clearAmt, 0, 1) * 255);

      const i4 = idx * 4;
      rgba[i4] = clamp(Math.round(((h - HF_MIN_Y) / HF_SPAN_Y) * 255), 0, 255);
      rgba[i4 + 1] = lush;
      rgba[i4 + 2] = fortClearMask[idx];
      rgba[i4 + 3] = s.isLand ? 255 : 0;
    }
  }

  // Slight box blur on raw heights across non-plateau land for silky smooth hill normals (no aliasing!)
  const smoothed = new Float32Array(heights);
  for (let py = 1; py < HF_H - 1; py++) {
    for (let px = 1; px < HF_W - 1; px++) {
      const idx = py * HF_W + px;
      if (fortClearMask[idx] > 220) continue;
      smoothed[idx] =
        (heights[idx] * 4 +
          heights[idx - 1] + heights[idx + 1] +
          heights[idx - HF_W] + heights[idx + HF_W]) / 8;
      rgba[idx * 4] = clamp(Math.round(((smoothed[idx] - HF_MIN_Y) / HF_SPAN_Y) * 255), 0, 255);
    }
  }

  const dataTex = new THREE.DataTexture(rgba, HF_W, HF_H, THREE.RGBAFormat, THREE.UnsignedByteType);
  dataTex.minFilter = THREE.LinearFilter;
  dataTex.magFilter = THREE.LinearFilter;
  dataTex.wrapS = THREE.ClampToEdgeWrapping;
  dataTex.wrapT = THREE.ClampToEdgeWrapping;
  dataTex.flipY = false;
  dataTex.needsUpdate = true;

  BAKED_HF = { heights: smoothed, grassMask, fortClearMask, layouts, dataTex };
  return BAKED_HF;
}

/** O(1) bilinearly interpolated terrain height — single source of truth for rendering, units & physics! */
export function earthTerrainHeightAt(x: number, z: number): number {
  const hf = ensureHeightfield();
  const fx = clamp((x / (EARTH_HALF_W * 2) + 0.5) * (HF_W - 1), 0, HF_W - 1.001);
  const fz = clamp((z / (EARTH_HALF_D * 2) + 0.5) * (HF_H - 1), 0, HF_H - 1.001);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const row0 = iz * HF_W;
  const row1 = (iz + 1) * HF_W;
  const h00 = hf.heights[row0 + ix];
  const h10 = hf.heights[row0 + ix + 1];
  const h01 = hf.heights[row1 + ix];
  const h11 = hf.heights[row1 + ix + 1];
  const top = h00 + (h10 - h00) * tx;
  const bot = h01 + (h11 - h01) * tx;
  return top + (bot - top) * tz;
}

export function earthTerrainNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const eps = 1.0;
  const hL = earthTerrainHeightAt(x - eps, z);
  const hR = earthTerrainHeightAt(x + eps, z);
  const hD = earthTerrainHeightAt(x, z - eps);
  const hU = earthTerrainHeightAt(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

// ---------- SEAMLESS PROCEDURAL PBR TEXTURES ----------
function makeDetailNoiseTexture(
  size: number,
  seed: number,
  mode: 'grass' | 'rock' | 'sand',
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Seamless periodic multi-octave noise
      const n1 = vnoise(u * 8, v * 8, seed, 8);
      const n2 = vnoise(u * 16, v * 16, seed + 17, 16);
      const n3 = vnoise(u * 32, v * 32, seed + 43, 32);
      const n4 = vnoise(u * 64, v * 64, seed + 91, 64);
      const f = n1 * 0.42 + n2 * 0.28 + n3 * 0.18 + n4 * 0.12;

      let r = 128;
      let g = 128;
      let b = 128;
      if (mode === 'grass') {
        const blade = Math.sin(u * Math.PI * 32 + n2 * 4.5) * 0.5 + 0.5;
        const tint = f * 0.72 + blade * 0.28;
        r = 68 + tint * 58;
        g = 104 + tint * 74;
        b = 34 + tint * 34;
      } else if (mode === 'rock') {
        // Stratified granite rock bands + fracture cracks
        const strata = Math.sin(v * Math.PI * 10 + n1 * 3.8 + n2 * 1.4) * 0.5 + 0.5;
        const crack = smoothstep(0.42, 0.58, Math.abs(n2 - 0.5) * 2.0 + n3 * 0.25);
        const shade = (0.36 + f * 0.34 + strata * 0.22) * (0.68 + crack * 0.32);
        r = shade * 168;
        g = shade * 158;
        b = shade * 146;
      } else {
        // Wind-rippled sand grains
        const ripple = Math.sin(v * Math.PI * 18 + n1 * 3.2) * 0.5 + 0.5;
        const grain = n4 * 0.18;
        const shade = 0.76 + ripple * 0.16 + f * 0.08 + grain * 0.14;
        r = shade * 230;
        g = shade * 204;
        b = shade * 148;
      }

      const i = (y * size + x) * 4;
      d[i] = clamp(Math.round(r), 0, 255);
      d[i + 1] = clamp(Math.round(g), 0, 255);
      d[i + 2] = clamp(Math.round(b), 0, 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Rich weathered ashlar stone masonry PBR maps (albedo + bump + roughness) for box-UV forts! */
function createStoneMasonryTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const S = 512;
  const alb = document.createElement('canvas');
  alb.width = alb.height = S;
  const actx = alb.getContext('2d')!;
  const bmp = document.createElement('canvas');
  bmp.width = bmp.height = S;
  const bctx = bmp.getContext('2d')!;
  const rgh = document.createElement('canvas');
  rgh.width = rgh.height = S;
  const rctx = rgh.getContext('2d')!;

  // Subtle weathered limestone mortar bed (NO harsh cartoon black brick outlines!)
  actx.fillStyle = '#c8c4bc';
  actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#6c6c6c';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#ececec';
  rctx.fillRect(0, 0, S, S);

  const rows = 6;
  const rowH = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 3 : 4;
    const colW = S / cols;
    const off = (r % 2) * (colW * 0.45);
    for (let c = -1; c <= cols; c++) {
      const gap = 2;
      const x = c * colW + off + gap;
      const y = r * rowH + gap;
      const w = colW - gap * 2;
      const h = rowH - gap * 2;
      const seed = Math.sin(r * 17.3 + c * 31.7) * 43758.5453;
      const rnd = seed - Math.floor(seed);

      // Gentle low-contrast ashlar limestone tones so vertex colors stay clean & stylized!
      const base = 222 + Math.round((rnd - 0.5) * 28);
      const warm = Math.round((rnd - 0.45) * 8);
      const grad = actx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, `rgb(${clamp(base + warm + 6, 175, 250)},${clamp(base + 4, 175, 250)},${clamp(base - warm + 2, 175, 250)})`);
      grad.addColorStop(1, `rgb(${clamp(base + warm - 10, 160, 240)},${clamp(base - 10, 160, 240)},${clamp(base - warm - 12, 160, 240)})`);
      actx.fillStyle = grad;
      actx.fillRect(x, y, w, h);

      // Soft stone surface grain
      for (let k = 0; k < 10; k++) {
        const sx = x + ((Math.sin(k * 71.1 + r * 9.3 + c * 3.1) * 0.5 + 0.5) * w);
        const sy = y + ((Math.cos(k * 43.7 + c * 5.9 + r * 2.7) * 0.5 + 0.5) * h);
        actx.fillStyle = k % 4 === 0 ? 'rgba(92,102,84,0.08)' : 'rgba(255,255,255,0.06)';
        actx.fillRect(sx, sy, 4 + (k % 6), 3 + (k % 5));
      }

      // Subtle beveled relief (not deep cartoon trenches)
      const bv = 190 + Math.round((rnd - 0.5) * 26);
      bctx.fillStyle = '#a8a8a8';
      bctx.fillRect(x, y, w, h);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 2, y + 2, w - 4, h - 4);

      const rv = 190 + Math.round((1 - rnd) * 42);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(alb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bmp);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 4;

  const rough = new THREE.CanvasTexture(rgh);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;

  return { map, bump, rough };
}

// ---------- AAA ATMOSPHERIC SKY DOME ----------
function createAtmosphereSky(): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uSunDir: { value: new THREE.Vector3(0.62, 0.42, 0.65).normalize() },
    uTopColor: { value: new THREE.Color(0x163d7a) },
    uMidColor: { value: new THREE.Color(0x4f92cf) },
    uHorizonColor: { value: new THREE.Color(0xf6d3ab) },
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float vnoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise2(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sunDir = normalize(uSunDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.22, h));
        col = mix(col, uTopColor, smoothstep(0.16, 0.72, h));

        // Subtle atmospheric horizon band below 0 so reflections/distant sea never go dark
        if (d.y < 0.0) col = mix(uHorizonColor, uMidColor * 0.45, smoothstep(0.0, -0.25, d.y));

        // Multi-octave backlit volumetric cumulus + high wispy cirrus clouds
        float sunAmt = max(dot(d, sunDir), 0.0);
        if (d.y > 0.03) {
          vec2 cuv = (d.xz / (d.y + 0.19)) * 0.85 + vec2(uTime * 0.006, uTime * 0.0025);
          float cl = fbm(cuv);
          float clLit = fbm(cuv + sunDir.xz * 0.12);
          float cMask = smoothstep(0.49, 0.78, cl) * smoothstep(0.03, 0.22, d.y) * (1.0 - uNightFactor * 0.76);
          float sunEdge = clamp((cl - clLit) * 3.0 + 0.5, 0.0, 1.0);
          vec3 cloudShadow = mix(vec3(0.48, 0.57, 0.72), vec3(0.09, 0.12, 0.22), uNightFactor);
          vec3 cloudBright = mix(vec3(1.0, 0.94, 0.86), vec3(0.24, 0.3, 0.44), uNightFactor);
          vec3 cloudCol = mix(cloudShadow, cloudBright, sunEdge);
          cloudCol += vec3(1.0, 0.82, 0.58) * pow(sunAmt, 5.0) * 0.45 * (1.0 - uNightFactor);
          col = mix(col, cloudCol, cMask * 0.72);
        }

        // Mie scattering solar halo + crisp bloom-triggering solar disk
        vec3 sunHue = mix(vec3(1.0, 0.9, 0.72), vec3(1.0, 0.48, 0.22), smoothstep(0.28, 0.04, sunDir.y));
        col += sunHue * pow(sunAmt, 7.0) * 0.42 * (1.0 - uNightFactor * 0.92);
        col += sunHue * pow(sunAmt, 48.0) * 0.65 * (1.0 - uNightFactor * 0.95);
        col += vec3(1.5, 1.38, 1.15) * smoothstep(0.9968, 0.9991, sunAmt) * (1.0 - uNightFactor);

        // Starfield & subtle Milky Way band at night
        if (uNightFactor > 0.08 && d.y > 0.04) {
          float s = hash(floor(d * 230.0));
          if (s > 0.9958) {
            float tw = 0.6 + 0.4 * sin(uTime * 2.4 + s * 410.0);
            col += vec3(0.86, 0.93, 1.0) * tw * uNightFactor * smoothstep(0.04, 0.26, d.y);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(820, 40, 26), mat), uniforms };
}

// ---------- REAL GERSTNER OCEAN WITH BEER-LAMBERT DEPTH & SHORELINE FOAM ----------
function createAnimatedOcean(heightTex: THREE.DataTexture): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0.0 },
    uSunDir: { value: new THREE.Vector3(0.62, 0.42, 0.65).normalize() },
    uHeightTex: { value: heightTex },
    uDeepColor: { value: new THREE.Color(0x072647) },
    uMidColor: { value: new THREE.Color(0x0d5d7a) },
    uShallowColor: { value: new THREE.Color(0x28a4ad) },
    uSkyColor: { value: new THREE.Color(0x9bcaf0) },
    uFogColor: { value: new THREE.Color(0xdfc4a4) },
    uFogDensity: { value: 0.0036 },
    uNightFactor: { value: 0.0 },
  };
  // Lightweight ocean plane (84x56 = ~9k tris vs 50k!)
  const geo = new THREE.PlaneGeometry(4400, 2900, 250, 166);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vCrest;

      // Gerstner trochoidal wave returning XYZ offset and accumulating tangent/binormal
      vec3 gerstner(vec2 dir, float steepness, float wavelength, vec3 p, inout vec3 tangent, inout vec3 binormal) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.8 / k);
        vec2 d = normalize(dir);
        float f = k * (dot(d, p.xz) - c * uTime * 0.62);
        float a = steepness / k;
        tangent += vec3(
          -d.x * d.x * (steepness * sin(f)),
          d.x * (steepness * cos(f)),
          -d.x * d.y * (steepness * sin(f))
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sin(f)),
          d.y * (steepness * cos(f)),
          -d.y * d.y * (steepness * sin(f))
        );
        return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
      }

      void main() {
        vec3 p = position;
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 disp = vec3(0.0);
        disp += gerstner(vec2(1.0, 0.35), 0.14, 18.0, p, tangent, binormal);
        disp += gerstner(vec2(0.45, 0.9), 0.10, 10.5, p, tangent, binormal);
        p += disp * 0.55;
        vCrest = clamp(disp.y * 1.15, 0.0, 1.0);
        vNormalW = normalize(cross(binormal, tangent));
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform sampler2D uHeightTex;
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uNightFactor;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vCrest;

      float waveRipple(vec2 p) {
        return sin(p.x * 1.85 + uTime * 1.9) * cos(p.y * 2.15 - uTime * 1.45)
             + sin((p.x - p.y) * 3.1 + uTime * 2.6) * 0.45
             + sin((p.x * 2.4 + p.y * 1.7) - uTime * 3.0) * 0.25;
      }

      void main() {
        vec2 hUv = vec2(
          (vWorldPos.x / ${(EARTH_HALF_W * 2).toFixed(1)}) + 0.5,
          (vWorldPos.z / ${(EARTH_HALF_D * 2).toFixed(1)}) + 0.5
        );
        float terrainY = -4.5;
        if (hUv.x >= 0.0 && hUv.x <= 1.0 && hUv.y >= 0.0 && hUv.y <= 1.0) {
          float hNorm = texture2D(uHeightTex, hUv).r;
          terrainY = hNorm * ${HF_SPAN_Y.toFixed(1)} + (${HF_MIN_Y.toFixed(1)});
        }
        // Physical water depth below sea level y = 0.08
        float depth = 0.08 - terrainY;
        if (depth < -0.06) discard;

        // Micro normal detail layered on top of analytic Gerstner normal
        float r1 = waveRipple(vWorldPos.xz * 0.62);
        float r2 = waveRipple(vWorldPos.xz * 1.38 + vec2(3.7, -5.2));
        vec3 N = normalize(vNormalW + vec3(r1 * 0.065 + r2 * 0.035, 0.0, r2 * 0.065 - r1 * 0.035));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Beer-Lambert color absorption from shallow turquoise to deep ocean sapphire
        float shallowMask = exp(-max(depth, 0.0) * 0.95);
        float midMask = exp(-max(depth, 0.0) * 0.34);
        vec3 waterCol = mix(uDeepColor, uMidColor, midMask);
        waterCol = mix(waterCol, uShallowColor, shallowMask * 0.9);

        // Subtle sunlit caustic shimmer on shallow sandy seafloors
        float caust = pow(0.5 + 0.5 * sin(vWorldPos.x * 2.2 + uTime * 2.1 + r1 * 1.8) * sin(vWorldPos.z * 2.0 - uTime * 1.7), 3.0);
        waterCol += vec3(0.32, 0.68, 0.72) * caust * shallowMask * 0.28 * (1.0 - uNightFactor * 0.8);

        // Subsurface crest glow when waves backlit by sun
        float sss = pow(clamp(dot(V, -L + N * 0.55), 0.0, 1.0), 3.0) * vCrest;
        waterCol += vec3(0.08, 0.42, 0.44) * sss * (1.0 - uNightFactor * 0.85);

        // Schlick Fresnel sky reflection
        float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
        vec3 skyRefl = mix(uSkyColor, vec3(0.08, 0.14, 0.28), uNightFactor);
        vec3 col = mix(waterCol, skyRefl, fresnel * 0.78);

        // Crisp sparkling golden sun glitter path
        float spec = pow(max(dot(N, H), 0.0), 160.0) * 2.4 * (1.0 - uNightFactor * 0.9);
        float specSoft = pow(max(dot(N, H), 0.0), 24.0) * 0.25 * (1.0 - uNightFactor * 0.85);
        col += vec3(1.0, 0.92, 0.76) * (spec + specSoft);

        // Two-layer rushing shoreline surf foam + wave crest whitecaps
        float surfBand = smoothstep(0.95, 0.02, max(depth, 0.0));
        float foamWave = sin(depth * 18.0 + uTime * 3.1 + r1 * 2.4) * 0.5 + 0.5;
        float foamShore = surfBand * (0.35 + 0.65 * smoothstep(0.55, 0.9, foamWave));
        foamShore = max(foamShore, smoothstep(0.24, 0.01, max(depth, 0.0)));
        float foamCrest = smoothstep(0.62, 0.96, vCrest + r2 * 0.14) * 0.45;
        float foam = clamp(foamShore + foamCrest, 0.0, 1.0);
        col = mix(col, vec3(0.92, 0.96, 1.0) * (1.0 - uNightFactor * 0.62), foam * 0.82);

        // Soft aerial perspective fog matching the terrain horizon
        float dist = length(vWorldPos - cameraPosition);
        float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 1.65));
        float sunAmt = max(dot(normalize(vWorldPos - cameraPosition), L), 0.0);
        vec3 fogTint = mix(uFogColor, vec3(1.0, 0.84, 0.62), pow(sunAmt, 4.0) * 0.45 * (1.0 - uNightFactor));
        col = mix(col, fogTint, clamp(fogAmt, 0.0, 0.96));

        float alpha = smoothstep(-0.04, 0.36, depth) * mix(0.8, 0.97, fresnel);
        alpha = max(alpha, foamShore * 0.75 * smoothstep(-0.04, 0.06, depth));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.08;
  return { mesh, uniforms };
}

// ---------- PLAYER-CENTERED GPU WIND-SWAYED GRASS CLUMPS + WILDFLOWERS ----------
function buildGrassClumpGeometry(bladesPerClump = 5, radius = 0.24, height = 0.68): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const segs = 3;

  for (let i = 0; i < bladesPerClump; i++) {
    const a = (i / bladesPerClump) * Math.PI * 2 + (i * 0.91);
    const ox = Math.cos(a) * radius * (0.3 + (i % 3) * 0.25);
    const oz = Math.sin(a) * radius * (0.3 + (i % 3) * 0.25);
    const bw = 0.042 + (i % 2) * 0.012;
    const bh = height * (0.62 + ((i * 37) % 10) * 0.048);
    const lean = 0.11 + ((i * 19) % 10) * 0.018;
    const cosA = Math.cos(a + 0.4);
    const sinA = Math.sin(a + 0.4);
    const tx = -sinA;
    const tz = cosA;

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const w0 = bw * (1 - t0 * 0.88);
      const w1 = bw * (1 - t1 * 0.96);
      const y0 = t0 * bh;
      const y1 = t1 * bh;
      const l0 = t0 * t0 * lean;
      const l1 = t1 * t1 * lean;

      const x0L = ox + cosA * l0 - tx * w0;
      const z0L = oz + sinA * l0 - tz * w0;
      const x0R = ox + cosA * l0 + tx * w0;
      const z0R = oz + sinA * l0 + tz * w0;
      const x1L = ox + cosA * l1 - tx * w1;
      const z1L = oz + sinA * l1 - tz * w1;
      const x1R = ox + cosA * l1 + tx * w1;
      const z1R = oz + sinA * l1 + tz * w1;

      if (s === segs - 1) {
        positions.push(x0L, y0, z0L, x0R, y0, z0R, ox + cosA * l1, y1, oz + sinA * l1);
        colors.push(t0, t0, t0, t0, t0, t0, 1, 1, 1);
      } else {
        positions.push(x0L, y0, z0L, x0R, y0, z0R, x1R, y1, z1R);
        colors.push(t0, t0, t0, t0, t0, t0, t1, t1, t1);
        positions.push(x0L, y0, z0L, x1R, y1, z1R, x1L, y1, z1L);
        colors.push(t0, t0, t0, t1, t1, t1, t1, t1, t1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createPlayerCenteredGrass(heightTex: THREE.DataTexture): {
  mesh: THREE.InstancedMesh;
  flowers: THREE.InstancedMesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  // Tighter, denser player-centered grid (~3.4x fewer verts, zero fragment discard stall!)
  const GRID = 38;
  const FIELD_SPAN = 42.0;
  const count = GRID * GRID;
  const clumpGeo = buildGrassClumpGeometry(4, 0.22, 0.56);
  clumpGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 45);

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0.0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uHeightTex: { value: heightTex },
    uSunDir: { value: new THREE.Vector3(0.62, 0.42, 0.65).normalize() },
    uNightFactor: { value: 0.0 },
    uFieldSpan: { value: FIELD_SPAN },
    uFogColor: { value: new THREE.Color(0xcfdff0) },
    uFogDensity: { value: 0.0028 },
  };

  const grassMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform sampler2D uHeightTex;
      uniform float uFieldSpan;
      attribute vec3 color;
      attribute vec2 aCellOffset;
      attribute float aSeed;
      varying float vH;
      varying float vSeed;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        float hF = color.r;
        vH = hF;

        vec2 halfSpan = vec2(uFieldSpan * 0.5);
        vec2 rel = aCellOffset - uPlayerPos.xz;
        vec2 wrapped = mod(rel + halfSpan, uFieldSpan) - halfSpan;
        vec2 cellWorld = uPlayerPos.xz + wrapped;
        vec2 cellId = floor(cellWorld * 0.9);
        float rnd = hash21(cellId + aSeed * 13.7);
        float rnd2 = hash21(cellId * 1.7 + aSeed * 7.3);
        vSeed = rnd;
        cellWorld += (vec2(rnd, rnd2) - 0.5) * 0.95;

        vec2 hUv = vec2(
          (cellWorld.x / ${(EARTH_HALF_W * 2).toFixed(1)}) + 0.5,
          (cellWorld.y / ${(EARTH_HALF_D * 2).toFixed(1)}) + 0.5
        );
        float insideMap = step(0.0, hUv.x) * step(hUv.x, 1.0) * step(0.0, hUv.y) * step(hUv.y, 1.0);
        vec4 tex = texture2D(uHeightTex, clamp(hUv, 0.0, 1.0));
        float terrainY = tex.r * ${HF_SPAN_Y.toFixed(1)} + (${HF_MIN_Y.toFixed(1)});
        float dist = length(cellWorld - uPlayerPos.xz);
        float distFade = 1.0 - smoothstep(uFieldSpan * 0.30, uFieldSpan * 0.48, dist);
        // Natural meadow patchiness so grass grows in organic clusters instead of uniform grid
        float patchMask = smoothstep(0.18, 0.62, sin(cellWorld.x * 0.22) * cos(cellWorld.y * 0.26) * 0.5 + 0.5);
        float mask = insideMap * tex.g * (1.0 - tex.b) * distFade * (0.45 + 0.55 * patchMask);

        // Collapse masked blades to ZERO area in vertex shader -> hardware-culled, NO fragment discard!
        float sc = (mask < 0.08) ? 0.0 : (0.62 + rnd2 * 0.65) * smoothstep(0.08, 0.42, mask);
        float ang = rnd * 6.28318;
        mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
        vec3 p = position * sc;
        p.xz = rot * p.xz;

        float gust = sin(uTime * 1.15 + cellWorld.x * 0.09 + cellWorld.y * 0.06) * 0.5 + 0.5;
        float wave = sin(uTime * 2.3 + cellWorld.x * 0.28 + cellWorld.y * 0.22 + rnd * 2.0);
        float sway = (wave * 0.1 + gust * 0.12) * hF * hF * sc;
        p.x += sway;
        p.z += sway * 0.5;

        vec2 toClump = cellWorld - uPlayerPos.xz;
        float pDist = length(toClump);
        if (pDist < 1.6 && pDist > 0.001) {
          float push = (1.0 - smoothstep(0.1, 1.6, pDist)) * hF * 0.55 * step(0.01, sc);
          p.xz += normalize(toClump) * push;
          p.y *= (1.0 - push * 0.35);
        }

        vec3 wp = vec3(cellWorld.x + p.x, terrainY - 0.03 + p.y, cellWorld.y + p.z);
        vWorldPos = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uNightFactor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying float vH;
      varying float vSeed;
      varying vec3 vWorldPos;

      void main() {
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Cohesive natural emerald-sage roots blending seamlessly into terrain -> warm olive tips
        vec3 root = mix(vec3(0.05, 0.13, 0.045), vec3(0.07, 0.16, 0.05), vSeed);
        vec3 tip = mix(vec3(0.19, 0.34, 0.11), vec3(0.29, 0.42, 0.13), vSeed);
        vec3 col = mix(root, tip, pow(vH, 0.85));

        float sunLit = 0.72 + 0.28 * max(dot(normalize(vec3(0.0, 1.0, 0.0)), L), 0.0);
        float sss = pow(max(dot(V, -L), 0.0), 3.0) * vH;
        col = col * sunLit + vec3(0.28, 0.34, 0.09) * sss * 0.38 * (1.0 - uNightFactor);
        col *= mix(0.58, 1.12, vH) * (1.0 - uNightFactor * 0.66);

        float dist = length(vWorldPos - cameraPosition);
        float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 1.6));
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 0.9));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const offsets = new Float32Array(count * 2);
  const seeds = new Float32Array(count);
  let k = 0;
  for (let gz = 0; gz < GRID; gz++) {
    for (let gx = 0; gx < GRID; gx++) {
      offsets[k * 2] = (gx / GRID - 0.5) * FIELD_SPAN;
      offsets[k * 2 + 1] = (gz / GRID - 0.5) * FIELD_SPAN;
      seeds[k] = (k * 0.6180339887) % 1;
      k++;
    }
  }
  clumpGeo.setAttribute('aCellOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  clumpGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

  const mesh = new THREE.InstancedMesh(clumpGeo, grassMat, count);
  mesh.frustumCulled = false;

  // Subtle grounded warm-gold meadow blossoms (NO floating white polyhedrons!)
  const fCount = 110;
  const fGeo = new THREE.IcosahedronGeometry(0.042, 0);
  fGeo.translate(0, 0.32, 0);
  fGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 45);
  const fOffsets = new Float32Array(fCount * 2);
  const fSeeds = new Float32Array(fCount);
  for (let i = 0; i < fCount; i++) {
    fOffsets[i * 2] = (((i * 0.75487766) % 1) - 0.5) * FIELD_SPAN;
    fOffsets[i * 2 + 1] = (((i * 0.56984029) % 1) - 0.5) * FIELD_SPAN;
    fSeeds[i] = (i * 0.381966) % 1;
  }
  fGeo.setAttribute('aCellOffset', new THREE.InstancedBufferAttribute(fOffsets, 2));
  fGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fSeeds, 1));
  const fMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform sampler2D uHeightTex;
      uniform float uFieldSpan;
      attribute vec2 aCellOffset;
      attribute float aSeed;
      varying float vSeed;
      void main() {
        vec2 halfSpan = vec2(uFieldSpan * 0.5);
        vec2 rel = aCellOffset - uPlayerPos.xz;
        vec2 wrapped = mod(rel + halfSpan, uFieldSpan) - halfSpan;
        vec2 cellWorld = uPlayerPos.xz + wrapped;
        vec2 hUv = vec2(
          (cellWorld.x / ${(EARTH_HALF_W * 2).toFixed(1)}) + 0.5,
          (cellWorld.y / ${(EARTH_HALF_D * 2).toFixed(1)}) + 0.5
        );
        float insideMap = step(0.0, hUv.x) * step(hUv.x, 1.0) * step(0.0, hUv.y) * step(hUv.y, 1.0);
        vec4 tex = texture2D(uHeightTex, clamp(hUv, 0.0, 1.0));
        float terrainY = tex.r * ${HF_SPAN_Y.toFixed(1)} + (${HF_MIN_Y.toFixed(1)});
        float dist = length(cellWorld - uPlayerPos.xz);
        float mask = insideMap * tex.g * (1.0 - tex.b) * (1.0 - smoothstep(uFieldSpan * 0.28, uFieldSpan * 0.44, dist));
        float sc = (mask < 0.2) ? 0.0 : mask;
        vSeed = aSeed;
        float sway = sin(uTime * 2.1 + cellWorld.x * 0.28 + cellWorld.y * 0.22) * 0.09 * sc;
        vec3 wp = vec3(cellWorld.x + position.x * sc + sway, terrainY + position.y * sc, cellWorld.y + position.z * sc + sway * 0.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightFactor;
      varying float vSeed;
      void main() {
        vec3 c = vSeed < 0.5 ? vec3(0.86, 0.72, 0.28) : vec3(0.76, 0.62, 0.84);
        gl_FragColor = vec4(c * (1.0 - uNightFactor * 0.65), 1.0);
      }
    `,
  });
  const flowers = new THREE.InstancedMesh(fGeo, fMat, fCount);
  flowers.frustumCulled = false;

  return { mesh, flowers, uniforms };
}

// ---------- SKY PMREM ENVIRONMENT ----------
function createSkyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vP;
        void main(){
          float y = vP.y;
          vec3 ground = vec3(0.16, 0.19, 0.13);
          vec3 horizon = vec3(0.96, 0.84, 0.68);
          vec3 zenith = vec3(0.16, 0.42, 0.84);
          vec3 col = y > 0.0 ? mix(horizon, zenith, smoothstep(0.0, 0.72, y)) : mix(horizon, ground, smoothstep(0.0, -0.42, y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  envScene.add(sky);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

function makeBanner(
  x: number,
  y: number,
  z: number,
  colorHex: string,
): { group: THREE.Group; mat: THREE.MeshStandardMaterial; wave: (t: number) => void } {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 4.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 }),
  );
  pole.position.y = 2.3;
  pole.castShadow = true;
  group.add(pole);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.68,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.PlaneGeometry(1.75, 0.95, 8, 3);
  geo.translate(0.88, 3.9, 0);
  const flag = new THREE.Mesh(geo, mat);
  flag.castShadow = true;
  group.add(flag);

  const pos = geo.getAttribute('position');
  const orig = pos.array.slice();
  return {
    group,
    mat,
    wave(t: number) {
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        pos.setZ(i, u * 0.16 * Math.sin(4.4 * u - 3.6 * t + x));
        pos.setY(i, orig[i * 3 + 1] - u * 0.04);
      }
      pos.needsUpdate = true;
    },
  };
}

interface FortVisual {
  layout: FortLayout;
  group: THREE.Group;
  gate: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  clothMat: THREE.MeshStandardMaterial;
  banners: Array<ReturnType<typeof makeBanner>>;
}

interface CachedEarthMaps {
  earthTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
  detailGrass: THREE.CanvasTexture;
  detailRock: THREE.CanvasTexture;
  detailSand: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
}
let CACHED_EARTH_MAPS: CachedEarthMaps | null = null;

function getCachedEarthMaps(): CachedEarthMaps {
  if (CACHED_EARTH_MAPS) return CACHED_EARTH_MAPS;

  const texW = BASE_W;
  const texH = BASE_H;
  const isLandGrid = new Uint8Array(texW * texH);
  const kidGrid = new Uint8Array(texW * texH);
  const rGrid = new Uint8Array(texW * texH);
  const gGrid = new Uint8Array(texW * texH);
  const bGrid = new Uint8Array(texW * texH);
  const roughGrid = new Uint8Array(texW * texH);

  const BIOME_RGB: Record<string, [number, number, number, number]> = {
    grass: [96, 146, 56, 222],
    forest: [46, 98, 42, 232],
    jungle: [28, 88, 38, 234],
    desert: [218, 184, 114, 240],
    beach: [226, 204, 148, 228],
    tundra: [112, 128, 96, 228],
    mountain: [122, 114, 106, 240],
    snow: [232, 240, 248, 140],
  };

  for (let py = 0; py < texH; py++) {
    const lat = (0.5 - (py + 0.5) / texH) * 2 * 68;
    for (let px = 0; px < texW; px++) {
      const lon = ((px + 0.5) / texW - 0.5) * 360;
      const idx = py * texW + px;
      const s = BAKED_SAMPLES?.[idx] ?? sampleEarthLonLat(lon, lat);
      if (!s.isLand && earthTerrainHeightAt((lon / 180) * EARTH_HALF_W, (-lat / 68) * EARTH_HALF_D) > 0.15) {
        s.isLand = true;
        s.biome = 'beach';
        s.elev = 0.05;
      }
      const kid = kingdomAtLonLat(lon, lat, s);
      kidGrid[idx] = Math.max(0, KINGDOM_ORDER.indexOf(kid));
      isLandGrid[idx] = s.isLand ? 1 : 0;

      const n1 = Math.sin(px * 0.41 + py * 0.27) * Math.cos(py * 0.33 - px * 0.19);
      const n2 = Math.sin(px * 1.9 + py * 1.1) * Math.cos(py * 2.1 - px * 1.3);
      const shade = 0.92 + n1 * 0.08 + n2 * 0.04;

      if (s.isLand) {
        const pal = BIOME_RGB[s.biome] ?? BIOME_RGB.grass;
        const [kr, kg, kb] = hexToRgb(KINGDOMS[kid].colorHex);
        const wash = 0.05;
        const elevShade = 0.92 + s.elev * 0.18;
        rGrid[idx] = clamp(Math.round((pal[0] * (1 - wash) + kr * wash) * shade * elevShade), 0, 255);
        gGrid[idx] = clamp(Math.round((pal[1] * (1 - wash) + kg * wash) * shade * elevShade), 0, 255);
        bGrid[idx] = clamp(Math.round((pal[2] * (1 - wash) + kb * wash) * shade * elevShade), 0, 255);
        roughGrid[idx] = pal[3];
      } else {
        // Sandy coastal seabed tinted beneath transparent water!
        rGrid[idx] = 186;
        gGrid[idx] = 174;
        bGrid[idx] = 132;
        roughGrid[idx] = 220;
      }
    }
  }

  BAKED_SAMPLES = null;

  const mapCv = document.createElement('canvas');
  mapCv.width = texW;
  mapCv.height = texH;
  const mctx = mapCv.getContext('2d')!;
  const img = mctx.createImageData(texW, texH);

  const roughCv = document.createElement('canvas');
  roughCv.width = texW;
  roughCv.height = texH;
  const rctx = roughCv.getContext('2d')!;
  const rimg = rctx.createImageData(texW, texH);

  for (let py = 0; py < texH; py++) {
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      const k = kidGrid[idx];
      let r = rGrid[idx];
      let g = gGrid[idx];
      let b = bGrid[idx];
      if (isLandGrid[idx] === 1) {
        const isBorder =
          kidGrid[py * texW + Math.max(0, px - 1)] !== k ||
          kidGrid[py * texW + Math.min(texW - 1, px + 1)] !== k ||
          kidGrid[Math.max(0, py - 1) * texW + px] !== k ||
          kidGrid[Math.min(texH - 1, py + 1) * texW + px] !== k;
        if (isBorder) {
          const [kr, kg, kb] = hexToRgb(KINGDOMS[KINGDOM_ORDER[k]].colorHex);
          r = clamp(Math.round(kr * 0.78 + 44), 0, 255);
          g = clamp(Math.round(kg * 0.78 + 42), 0, 255);
          b = clamp(Math.round(kb * 0.78 + 28), 0, 255);
        }
      }
      const i = idx * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = roughGrid[idx]; rimg.data[i + 3] = 255;
    }
  }
  mctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // Subtle paved stone causeways across continents
  mctx.strokeStyle = 'rgba(176,168,152,0.75)';
  mctx.lineWidth = 2.5;
  mctx.lineCap = 'round';
  for (const cw of EARTH_CAUSEWAYS) {
    if (Math.abs(cw.a[0] - cw.b[0]) > 180) continue;
    mctx.beginPath();
    mctx.moveTo(((cw.a[0] + 180) / 360) * texW, ((68 - cw.a[1]) / 136) * texH);
    mctx.lineTo(((cw.b[0] + 180) / 360) * texW, ((68 - cw.b[1]) / 136) * texH);
    mctx.stroke();
  }

  const earthTex = new THREE.CanvasTexture(mapCv);
  earthTex.colorSpace = THREE.SRGBColorSpace;
  earthTex.anisotropy = 4;
  const roughTex = new THREE.CanvasTexture(roughCv);
  const detailGrass = makeDetailNoiseTexture(256, 31, 'grass');
  const detailRock = makeDetailNoiseTexture(256, 77, 'rock');
  const detailSand = makeDetailNoiseTexture(256, 113, 'sand');
  const stoneTex = createStoneMasonryTextures();

  CACHED_EARTH_MAPS = {
    earthTex, roughTex, detailGrass, detailRock, detailSand,
    stoneMap: stoneTex.map, stoneBump: stoneTex.bump, stoneRough: stoneTex.rough,
  };
  return CACHED_EARTH_MAPS;
}

// ---------- DENSE INSTANCED REAL GLTF NATURE PROPS ----------
interface CorridorZone {
  ax: number; az: number; bx: number; bz: number; halfWidth: number;
}

function insideCorridor(x: number, z: number, c: CorridorZone): boolean {
  const abx = c.bx - c.ax;
  const abz = c.bz - c.az;
  const abLen2 = Math.max(1e-4, abx * abx + abz * abz);
  const t = clamp(((x - c.ax) * abx + (z - c.az) * abz) / abLen2, -0.22, 1.22);
  const cx = c.ax + abx * t;
  const cz = c.az + abz * t;
  return Math.hypot(x - cx, z - cz) <= c.halfWidth;
}

interface PropBatch {
  meshes: THREE.InstancedMesh[];
  transforms: Array<{ x: number; y: number; z: number; matrix: THREE.Matrix4 }>;
}

function populateInstancedNatureGltfs(
  root: THREE.Group,
  forts: readonly KingdomFort[],
  getCorridor: () => CorridorZone | null,
): { refresh: (x: number, z: number, force?: boolean) => void } {
  const loader = new GLTFLoader();
  const batches: PropBatch[] = [];

  const configs: ReadonlyArray<{
    url: string;
    count: number;
    scale: [number, number];
    biomes: string[];
    sink: number;
    alignNormal?: boolean;
    castShadow: boolean;
  }> = [
    { url: '/models/nature/CommonTree_1.gltf', count: 2200, scale: [0.85, 1.5], biomes: ['forest', 'grass', 'jungle'], sink: 0.22, castShadow: true },
    { url: '/models/nature/Pine_1.gltf', count: 1700, scale: [0.9, 1.6], biomes: ['forest', 'tundra', 'mountain'], sink: 0.24, castShadow: true },
    { url: '/models/nature/Rock_Medium_1.gltf', count: 1100, scale: [0.55, 1.65], biomes: ['mountain', 'desert', 'tundra', 'beach', 'grass'], sink: 0.28, alignNormal: true, castShadow: false },
    { url: '/models/nature/Bush_Common_Flowers.gltf', count: 1150, scale: [0.72, 1.25], biomes: ['grass', 'forest', 'jungle'], sink: 0.12, castShadow: false },
  ];

  // Fog hides everything past ~150m, so only nearby props are submitted to the GPU.
  const NEAR = 150;
  let cx = Infinity;
  let cz = Infinity;
  const fill = (batch: PropBatch) => {
    const corr = getCorridor();
    let n = 0;
    for (const tf of batch.transforms) {
      if (Math.hypot(tf.x - cx, tf.z - cz) > NEAR || (corr && insideCorridor(tf.x, tf.z, corr))) continue;
      for (const im of batch.meshes) im.setMatrixAt(n, tf.matrix);
      n++;
    }
    for (const im of batch.meshes) {
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
    }
  };
  const refresh = (x: number, z: number, force = false) => {
    if (!force && Math.hypot(x - cx, z - cz) < 18) return;
    cx = x;
    cz = z;
    batches.forEach(fill);
  };

  for (let cIdx = 0; cIdx < configs.length; cIdx++) {
    const cfg = configs[cIdx];
    loader.load(
      cfg.url,
      (gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const subMeshes: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const g = o.geometry.clone();
            g.applyMatrix4(o.matrixWorld);
            const mat = Array.isArray(o.material) ? o.material[0] : o.material;
            // Ensure crisp cutout leaves with zero muddy dark borders
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.side = THREE.DoubleSide;
              if (mat.alphaMap || mat.transparent) {
                mat.alphaTest = 0.4;
                mat.transparent = false;
              }
            }
            subMeshes.push({ geo: g, mat });
          }
        });
        if (subMeshes.length === 0) return;

        // Gather grounded placement transforms across real biomes + extra density near Fort Valerion
        const transforms: Array<{ x: number; y: number; z: number; matrix: THREE.Matrix4 }> = [];
        const dummy = new THREE.Object3D();
        const upVec = new THREE.Vector3(0, 1, 0);
        const norm = new THREE.Vector3();
        const qAlign = new THREE.Quaternion();
        const qYaw = new THREE.Quaternion();

        const fortPts = forts.map((ft) => {
          const l = ensureHeightfield().layouts.find((e) => e.id === ft.id)!;
          return { x: l.x, z: l.z, r: l.R + 21, plots: l.plots.map((p) => toWorld(l, p.x, p.z)) };
        });

        for (let i = 0; i < 48000 && transforms.length < cfg.count; i++) {
          const seed = i + cIdx * 1301;
          const h1 = Math.sin(seed * 12.9898) * 43758.5453;
          const h2 = Math.sin(seed * 78.233) * 24634.6345;
          const h3 = Math.sin(seed * 39.425) * 19582.1321;
          const u = h1 - Math.floor(h1);
          const v = h2 - Math.floor(h2);
          const w = h3 - Math.floor(h3);

          // Bias 30% of props into a scenic ring around the eastern NA & European battlegrounds!
          let x: number;
          let z: number;
          if (i % 3 === 0) {
            const anchor = fortPts[i % fortPts.length];
            const ang = u * Math.PI * 2;
            const rad = anchor.r + 1.5 + v * 42.0;
            x = clamp(anchor.x + Math.cos(ang) * rad, -EARTH_HALF_W + 6, EARTH_HALF_W - 6);
            z = clamp(anchor.z + Math.sin(ang) * rad, -EARTH_HALF_D + 6, EARTH_HALF_D - 6);
          } else {
            x = (u * 2 - 1) * (EARTH_HALF_W - 6);
            z = (v * 2 - 1) * (EARTH_HALF_D - 6);
          }

          const s = landAt(x, z);
          if (!s.isLand || !cfg.biomes.includes(s.biome)) continue;
          const y = earthTerrainHeightAt(x, z);
          if (y < 0.32) continue;
          earthTerrainNormalAt(x, z, norm);
          if (!cfg.alignNormal && norm.y < 0.72) continue; // Keep trees off vertical cliffs!
          if (fortPts.some((fp) => Math.hypot(fp.x - x, fp.z - z) < fp.r || fp.plots.some((p) => Math.hypot(p.x - x, p.z - z) < PLOT_HALF * 1.6))) continue;

          dummy.position.set(x, y - cfg.sink, z);
          const sc = cfg.scale[0] + w * (cfg.scale[1] - cfg.scale[0]);
          dummy.scale.set(sc, sc * (0.88 + v * 0.24), sc);
          qYaw.setFromAxisAngle(upVec, u * Math.PI * 2);
          if (cfg.alignNormal) {
            qAlign.setFromUnitVectors(upVec, norm);
            dummy.quaternion.multiplyQuaternions(qAlign, qYaw);
          } else {
            dummy.quaternion.copy(qYaw);
          }
          dummy.updateMatrix();
          transforms.push({ x, y, z, matrix: dummy.matrix.clone() });
        }

        if (transforms.length === 0) return;
        const meshes: THREE.InstancedMesh[] = [];
        for (const sub of subMeshes) {
          const im = new THREE.InstancedMesh(sub.geo, sub.mat, transforms.length);
          im.castShadow = cfg.castShadow;
          im.receiveShadow = true;
          im.frustumCulled = false; // Instances move as the player travels.
          root.add(im);
          meshes.push(im);
        }
        const batch = { meshes, transforms };
        batches.push(batch);
        fill(batch);
      },
      undefined,
      () => { /* optional asset missing */ },
    );
  }
  return { refresh };
}

export interface EarthWorldHandle {
  root: THREE.Group;
  lights: ReturnType<typeof lightRig>;
  flashlight: THREE.SpotLight;
  groundHeight(x: number, z: number): number;
  clearBattlefieldCorridor(a: THREE.Vector3, b: THREE.Vector3, halfWidth: number): void;
  readonly layouts: readonly FortLayout[];
  syncForts(forts: readonly KingdomFort[], t: number): void;
  update(t: number, dayHour: number, camPos: THREE.Vector3, playerPos: THREE.Vector3, playerYaw: number, flashOn: boolean, crisis?: CrisisKind): void;
  dispose(): void;
}

export function createWarsEarthWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  forts: readonly KingdomFort[],
): EarthWorldHandle {
  const root = new THREE.Group();
  scene.add(root);

  // Bake single-source-of-truth heightfield with flat fort plateaus!
  const hf = ensureHeightfield(forts);

  const envTex = createSkyEnvironment(renderer);
  scene.environment = envTex;

  const fog = new THREE.FogExp2(0xcfdff0, 0.0022);
  scene.fog = fog;
  scene.background = new THREE.Color(0xcfdff0);

  // Crisp 1536x1536 player-following shadow map covering ±56m so both armies cast grounded shadows.
  const lights = lightRig(scene, true, 1536);
  lights.resize(56);
  lights.setMood('fortress');

  const atmo = createAtmosphereSky();
  root.add(atmo.mesh);

  const {
    earthTex, roughTex, detailGrass, detailRock, detailSand,
    stoneMap, stoneBump, stoneRough,
  } = getCachedEarthMaps();

  // Terrain chunks share the heightfield's own lattice, so feet always meet the ground,
  // and off-screen chunks are frustum culled.
  const groundGeos: THREE.BufferGeometry[] = [];
  {
    const CX = 32;
    const CZ = 16;
    const step = { x: (EARTH_HALF_W * 2) / (HF_W - 1), z: (EARTH_HALF_D * 2) / (HF_H - 1) };
    const normal = new THREE.Vector3();
    for (let cz = 0; cz < CZ; cz++) {
      for (let cx = 0; cx < CX; cx++) {
        const x0 = Math.floor((cx * (HF_W - 1)) / CX);
        const x1 = Math.floor(((cx + 1) * (HF_W - 1)) / CX);
        const z0 = Math.floor((cz * (HF_H - 1)) / CZ);
        const z1 = Math.floor(((cz + 1) * (HF_H - 1)) / CZ);
        const nx = x1 - x0 + 1;
        const nz = z1 - z0 + 1;
        const pos = new Float32Array(nx * nz * 3);
        const nrm = new Float32Array(nx * nz * 3);
        const uv = new Float32Array(nx * nz * 2);
        const index: number[] = [];
        for (let iz = 0; iz < nz; iz++) {
          for (let ix = 0; ix < nx; ix++) {
            const o = iz * nx + ix;
            const x = (x0 + ix) * step.x - EARTH_HALF_W;
            const z = (z0 + iz) * step.z - EARTH_HALF_D;
            pos.set([x, hf.heights[(z0 + iz) * HF_W + x0 + ix], z], o * 3);
            earthTerrainNormalAt(x, z, normal);
            nrm.set([normal.x, normal.y, normal.z], o * 3);
            uv.set([(x0 + ix) / (HF_W - 1), 1 - (z0 + iz) / (HF_H - 1)], o * 2);
            if (ix < nx - 1 && iz < nz - 1) index.push(o, o + nx, o + 1, o + 1, o + nx, o + nx + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(index);
        geo.computeBoundingSphere();
        groundGeos.push(geo);
      }
    }
  }

  const terrainUniforms: Record<string, THREE.IUniform> = {
    uGrassDetail: { value: detailGrass },
    uRockDetail: { value: detailRock },
    uSandDetail: { value: detailSand },
    uSunDir: { value: new THREE.Vector3(0.62, 0.42, 0.65).normalize() },
    uAerialFogColor: { value: new THREE.Color(0xcfdff0) },
    uAerialFogDensity: { value: 0.0028 },
    uNightFactor: { value: 0.0 },
  };

  const groundMat = new THREE.MeshStandardMaterial({
    map: earthTex,
    roughnessMap: roughTex,
    metalness: 0.0,
    roughness: 0.98,
  });

  groundMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerrainWorldPos;
         varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vTerrainWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uGrassDetail;
         uniform sampler2D uRockDetail;
         uniform sampler2D uSandDetail;
         uniform vec3 uSunDir;
         uniform vec3 uAerialFogColor;
         uniform float uAerialFogDensity;
         uniform float uNightFactor;
         varying vec3 vTerrainWorldPos;
         varying vec3 vTerrainWorldNorm;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec3 wp = vTerrainWorldPos;
         vec3 wn = normalize(vTerrainWorldNorm);
         float distCam = length(wp - cameraPosition);

         // Fast 1-2 fetch micro-detail (no expensive 7-tap triplanar on flat grass!)
         float detailFade = 1.0 - smoothstep(32.0, 140.0, distCam);
         vec3 modulated = diffuseColor.rgb;
         if (detailFade > 0.01) {
           vec3 grassD = texture2D(uGrassDetail, wp.xz * 0.12).rgb;
           float greenness = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 0.72) * 3.5, 0.0, 1.0);
           modulated = mix(modulated, modulated * grassD * 1.65, greenness * 0.45 * detailFade);
         }

         // Only expose cool slate granite on genuinely steep cliffs (keeps hills lush green!)
         float cliffMask = smoothstep(0.66, 0.36, wn.y);
         if (cliffMask > 0.02) {
           vec2 rockUv = abs(wn.x) > abs(wn.z) ? wp.zy * 0.09 : wp.xy * 0.09;
           vec3 rockD = texture2D(uRockDetail, rockUv).rgb;
           modulated = mix(modulated, rockD * vec3(0.86, 0.90, 0.96), cliffMask * 0.85);
         }

         // Alpine snowline on tall peaks
         float snowLine = smoothstep(8.2, 14.0, wp.y) * smoothstep(0.42, 0.78, wn.y);
         modulated = mix(modulated, vec3(0.92, 0.95, 0.99), snowLine * 0.86);

         // Wet shoreline darkening
         float wetBand = smoothstep(0.65, 0.04, wp.y) * smoothstep(-0.35, 0.08, wp.y);
         modulated *= mix(1.0, 0.65, wetBand);

         diffuseColor.rgb = modulated;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float wetR = smoothstep(0.68, 0.05, vTerrainWorldPos.y) * smoothstep(-0.2, 0.05, vTerrainWorldPos.y);
         roughnessFactor = mix(roughnessFactor, 0.24, wetR);`,
      )
      .replace(
        '#include <fog_fragment>',
        `float aDist = length(vTerrainWorldPos - cameraPosition);
         float aHeight = exp(-max(vTerrainWorldPos.y, 0.0) * 0.065);
         float aFog = 1.0 - exp(-pow(aDist * uAerialFogDensity * mix(0.65, 1.1, aHeight), 1.5));
         float aSun = max(dot(normalize(vTerrainWorldPos - cameraPosition), normalize(uSunDir)), 0.0);
         vec3 aFogCol = mix(uAerialFogColor, vec3(1.0, 0.9, 0.76), pow(aSun, 5.0) * 0.3 * (1.0 - uNightFactor));
         gl_FragColor.rgb = mix(gl_FragColor.rgb, aFogCol, clamp(aFog, 0.0, 0.9));`,
      );
  };

  const chunks = groundGeos.map((geo) => {
    const mesh = new THREE.Mesh(geo, groundMat);
    mesh.receiveShadow = true; // Terrain never renders into the shadow map.
    root.add(mesh);
    return mesh;
  });

  // Real Gerstner Animated Ocean with Beer-Lambert absorption, caustics & shoreline surf!
  const ocean = createAnimatedOcean(hf.dataTex);
  root.add(ocean.mesh);

  // Player-Centered GPU Wind-Swayed Grass Clump Field (15,680 blades + 340 wildflowers!)
  const grass = createPlayerCenteredGrass(hf.dataTex);
  root.add(grass.mesh);
  root.add(grass.flowers);

  // Dense Real Textured GLTF Trees, Pines, Rocks & Flower Bushes (960 instanced props!)
  let activeCorridor: CorridorZone | null = null;
  const nature = populateInstancedNatureGltfs(root, forts, () => activeCorridor);

  // One group per fort: textured masonry, smooth trim, and kingdom-coloured cloth and roofs
  // that repaint when the fort changes hands. Distant forts are simply hidden.
  const fortVisuals = new Map<string, FortVisual>();
  const brazierMat = new THREE.MeshStandardMaterial({
    color: 0xffb347, emissive: 0xff6b12, emissiveIntensity: 2.1, roughness: 0.35,
  });
  const brazierGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const fortMat = new THREE.MeshStandardMaterial({
    map: stoneMap, bumpMap: stoneBump, bumpScale: 0.14, roughnessMap: stoneRough,
    vertexColors: true, roughness: 0.92, metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06, side: THREE.DoubleSide });
  const fortGeos: THREE.BufferGeometry[] = [];

  // Built when the player first comes near: most campaigns never see most of the world's forts.
  const buildFort = (i: number) => {
    const fort = forts[i];
    const layout = hf.layouts[i];
    const kdef = KINGDOMS[fort.originalKingdom];
    const group = new THREE.Group();
    group.position.set(layout.x, layout.y, layout.z);
    group.rotation.y = layout.yaw;
    root.add(group);

    const forges = { stone: new Forge(), trim: new Forge(), cloth: new Forge() };
    drawFortress(forges, kdef, layout, (lx, lz) => {
      const w = toWorld(layout, lx, lz);
      return earthTerrainHeightAt(w.x, w.z) - layout.y;
    });
    const clothMat = new THREE.MeshStandardMaterial({ color: kdef.colorHex, roughness: 0.78, metalness: 0.02, side: THREE.DoubleSide });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      fortGeos.push(geo);
      return mesh;
    };
    add(forges.stone.build(0.24), fortMat);
    add(forges.trim.build(), trimMat);
    add(forges.cloth.build(), clothMat);
    const gate = add(buildGateGeometry(layout), trimMat);
    gate.position.set(0, GATE_HEIGHT, layout.gate.cz);

    const flameAt = (x: number, y: number, z: number) => {
      const flame = new THREE.Mesh(brazierGeo, brazierMat);
      flame.position.set(x, y, z);
      flame.scale.y = 1.5;
      group.add(flame);
    };
    for (const s of [-1, 1]) {
      flameAt(s * (layout.gateHalf + 1.5), 1.5, layout.R + 3.3);
      flameAt(s * 2.4, 1.5, layout.throneZ + 0.6);
    }

    // Standards on the gatehouse and keep.
    const banners = [
      makeBanner(-(layout.gateHalf + 3.6), layout.wallH, layout.R - 0.6, kdef.color),
      makeBanner(layout.gateHalf + 3.6, layout.wallH, layout.R - 0.6, kdef.color),
      makeBanner(layout.capital ? 3 : 2.2, layout.capital ? 9.6 : 7.1, layout.capital ? -8.4 : -6, kdef.color),
    ];
    for (const b of banners) group.add(b.group);

    const ringRadius = layout.capital ? 4.6 : 3.6;
    const ringMat = new THREE.MeshBasicMaterial({ color: kdef.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.6 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(ringRadius - 0.18, ringRadius, 40).rotateX(-Math.PI / 2), ringMat);
    ring.position.set(0, 0.1, layout.capital ? 2.5 : 2);
    group.add(ring);

    fortVisuals.set(fort.id, { layout, group, gate, ringMat, clothMat, banners });
  };

  // Drifting golden sunlit dust motes / fireflies around Knight
  const moteCount = 160;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 36;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 36;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xffe8a8, size: 0.13, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  root.add(motes);

  const torchLight = new THREE.PointLight(0xff8a26, 20, 26, 1.35);
  scene.add(torchLight);

  const flashlight = new THREE.SpotLight(0xfff4d4, 0, 44, Math.PI / 5.0, 0.5, 1.05);
  scene.add(flashlight);
  scene.add(flashlight.target);

  let lastMood = '';
  let lastPX = 0;
  let lastPZ = 0;

  return {
    root,
    lights,
    flashlight,
    groundHeight: earthTerrainHeightAt,
    clearBattlefieldCorridor(a: THREE.Vector3, b: THREE.Vector3, halfWidth: number) {
      activeCorridor = { ax: a.x, az: a.z, bx: b.x, bz: b.z, halfWidth };
      nature.refresh(a.x, a.z, true);
    },
    layouts: hf.layouts,
    syncForts(liveForts: readonly KingdomFort[], t: number) {
      let next = -1;
      let nextD = 260;
      hf.layouts.forEach((l, i) => {
        const d = Math.hypot(l.x - lastPX, l.z - lastPZ);
        if (d < nextD && !fortVisuals.has(l.id)) { nextD = d; next = i; }
      });
      if (next >= 0) buildFort(next); // one per frame, nearest first
      for (const ft of liveForts) {
        const vis = fortVisuals.get(ft.id);
        if (!vis) continue;
        const d = Math.hypot(vis.layout.x - lastPX, vis.layout.z - lastPZ);
        vis.group.visible = d < 260;
        if (!vis.group.visible) continue;
        const hex = KINGDOMS[ft.kingdom].colorHex;
        if (d < 90) for (const b of vis.banners) b.wave(t);
        for (const b of vis.banners) b.mat.color.setHex(hex);
        vis.ringMat.color.setHex(hex);
        vis.clothMat.color.setHex(hex);
        vis.gate.visible = !vis.layout.gateBroken;
        vis.gate.scale.y = 1 - vis.layout.gateOpen * 0.9;
      }
    },
    update(t: number, dayHour: number, _camPos: THREE.Vector3, playerPos: THREE.Vector3, playerYaw: number, flashOn: boolean, crisis: CrisisKind = 'none') {
      lastPX = playerPos.x;
      lastPZ = playerPos.z;
      nature.refresh(playerPos.x, playerPos.z);
      // Fog has swallowed the land long before this distance.
      for (const c of chunks) {
        const s = c.geometry.boundingSphere!;
        c.visible = Math.hypot(s.center.x - playerPos.x, s.center.z - playerPos.z) < 620 + s.radius;
      }
      atmo.uniforms.uTime.value = t;
      ocean.uniforms.uTime.value = t;
      grass.uniforms.uTime.value = t;
      (grass.uniforms.uPlayerPos.value as THREE.Vector3).copy(playerPos);
      motes.position.set(playerPos.x, playerPos.y, playerPos.z);
      motes.rotation.y = t * 0.032;

      const h = ((dayHour % 24) + 24) % 24;
      const sunAngle = ((h - 5) / 14) * Math.PI;
      const sunDir = new THREE.Vector3(Math.cos(sunAngle) * 0.78, Math.max(0.14, Math.sin(sunAngle) * 0.7), 0.52).normalize();
      (atmo.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);
      (ocean.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);
      (grass.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);
      (terrainUniforms.uSunDir.value as THREE.Vector3).copy(sunDir);

      // Anchor directional sun & 2048x2048 shadow frustum to follow the player!
      lights.follow(playerPos.x, playerPos.y, playerPos.z, sunDir);

      let near: FortLayout | null = null;
      let nearD = 60;
      for (const l of hf.layouts) {
        const d = Math.hypot(l.x - playerPos.x, l.z - playerPos.z);
        if (d < nearD) { nearD = d; near = l; }
      }
      if (near) {
        const g = toWorld(near, 0, near.R + 3.2);
        torchLight.position.set(g.x, near.y + 2.6, g.z);
        torchLight.intensity = 9 + Math.sin(t * 9.5) * 2.0;
      } else {
        torchLight.intensity = 0;
      }

      const isNight = h >= 20 || h < 5;
      const isDusk = h >= 17 && h < 20;
      const mood = crisis !== 'none' ? `crisis:${crisis}` : isNight ? 'night' : isDusk ? 'dusk' : 'golden';
      if (mood !== lastMood) {
        lastMood = mood;
        if (crisis === 'zombie') {
          atmo.uniforms.uNightFactor.value = 0.85;
          ocean.uniforms.uNightFactor.value = 0.85;
          grass.uniforms.uNightFactor.value = 0.85;
          terrainUniforms.uNightFactor.value = 0.85;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x14040a);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x3a0c18);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0x6e1d2a);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0x280d14);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0x280d14);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0x280d14);
          (scene.background as THREE.Color).setHex(0x280d14);
          fog.color.setHex(0x280d14);
          fog.density = 0.0092;
          ocean.uniforms.uFogDensity.value = 0.0092;
          grass.uniforms.uFogDensity.value = 0.0092;
          terrainUniforms.uAerialFogDensity.value = 0.0092;
          lights.setMood('volcano');
        } else if (crisis === 'plague') {
          atmo.uniforms.uNightFactor.value = 0.35;
          ocean.uniforms.uNightFactor.value = 0.35;
          grass.uniforms.uNightFactor.value = 0.35;
          terrainUniforms.uNightFactor.value = 0.35;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x1f3024);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x465e41);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0x7c8f63);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0x556648);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0x556648);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0x556648);
          (scene.background as THREE.Color).setHex(0x556648);
          fog.color.setHex(0x556648);
          fog.density = 0.0078;
          ocean.uniforms.uFogDensity.value = 0.0078;
          grass.uniforms.uFogDensity.value = 0.0078;
          terrainUniforms.uAerialFogDensity.value = 0.0078;
          lights.setMood('trench');
        } else if (crisis === 'drought') {
          atmo.uniforms.uNightFactor.value = 0.0;
          ocean.uniforms.uNightFactor.value = 0.0;
          grass.uniforms.uNightFactor.value = 0.0;
          terrainUniforms.uNightFactor.value = 0.0;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x8c5a18);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0xd49a45);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0xf3d49b);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0xd8b272);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0xd8b272);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0xd8b272);
          (scene.background as THREE.Color).setHex(0xd8b272);
          fog.color.setHex(0xd8b272);
          fog.density = 0.0048;
          ocean.uniforms.uFogDensity.value = 0.0048;
          grass.uniforms.uFogDensity.value = 0.0048;
          terrainUniforms.uAerialFogDensity.value = 0.0048;
          lights.setMood('desert');
        } else if (isNight) {
          atmo.uniforms.uNightFactor.value = 1.0;
          ocean.uniforms.uNightFactor.value = 1.0;
          grass.uniforms.uNightFactor.value = 1.0;
          terrainUniforms.uNightFactor.value = 1.0;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x040712);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x0c152b);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0x162238);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0x0c1428);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0x0c1428);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0x0c1428);
          (scene.background as THREE.Color).setHex(0x0c1428);
          fog.color.setHex(0x0c1428);
          fog.density = 0.0085;
          ocean.uniforms.uFogDensity.value = 0.0085;
          grass.uniforms.uFogDensity.value = 0.0085;
          terrainUniforms.uAerialFogDensity.value = 0.0085;
          lights.setMood('volcano');
        } else if (isDusk) {
          atmo.uniforms.uNightFactor.value = 0.25;
          ocean.uniforms.uNightFactor.value = 0.25;
          grass.uniforms.uNightFactor.value = 0.25;
          terrainUniforms.uNightFactor.value = 0.25;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x282957);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0xb85842);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0xffb56e);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0xb8704e);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0xb8704e);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0xb8704e);
          (scene.background as THREE.Color).setHex(0xb8704e);
          fog.color.setHex(0xb8704e);
          fog.density = 0.0052;
          ocean.uniforms.uFogDensity.value = 0.0052;
          grass.uniforms.uFogDensity.value = 0.0052;
          terrainUniforms.uAerialFogDensity.value = 0.0052;
          lights.setMood('desert');
        } else {
          atmo.uniforms.uNightFactor.value = 0.0;
          ocean.uniforms.uNightFactor.value = 0.0;
          grass.uniforms.uNightFactor.value = 0.0;
          terrainUniforms.uNightFactor.value = 0.0;
          (atmo.uniforms.uTopColor.value as THREE.Color).setHex(0x1f5ca8);
          (atmo.uniforms.uMidColor.value as THREE.Color).setHex(0x5fa4e0);
          (atmo.uniforms.uHorizonColor.value as THREE.Color).setHex(0xdce8f4);
          (ocean.uniforms.uFogColor.value as THREE.Color).setHex(0xcfdff0);
          (grass.uniforms.uFogColor.value as THREE.Color).setHex(0xcfdff0);
          (terrainUniforms.uAerialFogColor.value as THREE.Color).setHex(0xcfdff0);
          (scene.background as THREE.Color).setHex(0xcfdff0);
          fog.color.setHex(0xcfdff0);
          fog.density = 0.0022;
          ocean.uniforms.uFogDensity.value = 0.0028;
          grass.uniforms.uFogDensity.value = 0.0028;
          terrainUniforms.uAerialFogDensity.value = 0.0028;
          lights.setMood('fortress');
        }
      }

      flashlight.intensity = flashOn ? (isNight ? 68 : isDusk ? 26 : 0) : 0;
      flashlight.position.set(playerPos.x, playerPos.y + 1.5, playerPos.z);
      flashlight.target.position.set(
        playerPos.x + Math.sin(playerYaw) * 16,
        playerPos.y + 0.5,
        playerPos.z + Math.cos(playerYaw) * 16,
      );
      flashlight.target.updateMatrixWorld();
    },
    dispose() {
      scene.remove(root);
      scene.remove(torchLight);
      scene.remove(flashlight);
      scene.remove(flashlight.target);
      scene.environment = null;
      envTex.dispose();
      for (const g of groundGeos) g.dispose();
      groundMat.dispose();
      ocean.mesh.geometry.dispose();
      (ocean.mesh.material as THREE.Material).dispose();
      grass.mesh.geometry.dispose();
      (grass.mesh.material as THREE.Material).dispose();
      grass.flowers.geometry.dispose();
      (grass.flowers.material as THREE.Material).dispose();
      for (const g of fortGeos) g.dispose();
      for (const v of fortVisuals.values()) { v.clothMat.dispose(); v.ringMat.dispose(); }
      fortMat.dispose();
      trimMat.dispose();
      brazierGeo.dispose();
      brazierMat.dispose();
      moteGeo.dispose();
    },
  };
}
