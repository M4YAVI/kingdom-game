import * as THREE from 'three';
import { Forge, gold, iron, type V3 } from './forge';
import type { KingdomDef, KingdomFort } from './earthKingdoms';
import type { EconomyBuildingId } from './realm';

/**
 * Forts are authored in local space (+Z = gate side) and yawed so the gate always faces
 * the battlefield. The same `solids` drive rendering proportions, unit collision,
 * walkable ramparts, projectile blocking and camera pull-in, so they can never disagree.
 */
export interface Solid {
  cx: number; cz: number; hx: number; hz: number;
  /** Top, relative to the fort floor. */
  h: number;
  /** Underside, for the walkway bridging the gate. */
  base?: number;
  kind: 'wall' | 'parapet' | 'gate' | 'ramp' | 'prop';
  /** Ramp only: |local x| at which the ramp starts and reaches full height. */
  from?: number;
  to?: number;
}

/** Ground set aside for one part of the village, in fort space. */
export interface Plot { kind: EconomyBuildingId; x: number; z: number }
export const PLOT_HALF = 6.5;
/** Nearest first: what a player sees when walking out of the gate. */
const PLOT_ORDER: readonly Plot['kind'][] = [
  'market', 'pasture', 'farm', 'fishery', 'cottages', 'smelter', 'lumber', 'mine', 'quarry', 'granary', 'apothecary', 'farm',
];

export interface FortLayout {
  id: string;
  name: string;
  x: number; y: number; z: number;
  yaw: number;
  cos: number; sin: number;
  capital: boolean;
  /** Outer half-extent of the square curtain wall. */
  R: number;
  /** Clear half-extent of the courtyard. */
  inner: number;
  wallT: number;
  wallH: number;
  gateHalf: number;
  /** Distance from the fort to the opposing camp along the gate axis. */
  fieldDist: number;
  solids: Solid[];
  gate: Solid;
  houses: Array<{ x: number; z: number; yaw: number; w: number; d: number }>;
  plots: Plot[];
  /** Distance (local) in front of the keep where the ruler stands. */
  throneZ: number;
  gateOpen: number;
  gateHp: number;
  gateMaxHp: number;
  gateBroken: boolean;
}

export interface LayoutTerrain {
  halfW: number;
  halfD: number;
  dry(x: number, z: number): boolean;
  nearestDry(x: number, z: number): { x: number; z: number };
  project(lon: number, lat: number): { x: number; z: number };
  /** Terrain height; at or below zero is open water. */
  elevation(x: number, z: number): number;
}

export const GATE_HEIGHT = 3.9;
const STEP_UP = 0.7;
const BODY = 1.8;
const FIELD_DISTANCES = [78, 70, 62] as const;

export function toLocal(l: FortLayout, x: number, z: number): { x: number; z: number } {
  const dx = x - l.x;
  const dz = z - l.z;
  return { x: dx * l.cos - dz * l.sin, z: dx * l.sin + dz * l.cos };
}

export function toWorld(l: FortLayout, x: number, z: number): { x: number; z: number } {
  return { x: l.x + x * l.cos + z * l.sin, z: l.z - x * l.sin + z * l.cos };
}

function buildSolids(l: Pick<FortLayout, 'R' | 'inner' | 'wallT' | 'wallH' | 'gateHalf' | 'capital'>, gate: Solid): Solid[] {
  const { R, inner, wallT: T, wallH: H, gateHalf: G, capital } = l;
  const s: Solid[] = [];
  const mid = R - T / 2;
  const flank = (R - G) / 2;
  s.push({ cx: 0, cz: -mid, hx: R, hz: T / 2, h: H, kind: 'wall' });
  for (const k of [-1, 1]) {
    s.push({ cx: k * mid, cz: 0, hx: T / 2, hz: inner, h: H, kind: 'wall' });
    s.push({ cx: k * (G + flank), cz: mid, hx: flank, hz: T / 2, h: H, kind: 'wall' });
    // Towers project outward so the wall-walk stays continuous behind them.
    for (const e of [-1, 1]) s.push({ cx: k * (R + 0.6), cz: e * (R + 0.6), hx: 1.9, hz: 1.9, h: H + 3.4, kind: 'wall' });
    s.push({ cx: k * (G + 1.65), cz: R + 0.5, hx: 1.6, hz: 1.6, h: H + 2.8, kind: 'wall' });
    s.push({ cx: k * (R - 0.18), cz: 0, hx: 0.18, hz: R, h: H + 1.05, kind: 'parapet' });
    // Stairs climb along the rear wall, away from the keep.
    const from = capital ? 5.4 : 4.1;
    const to = inner - 0.9;
    s.push({ cx: k * (from + inner) / 2, cz: -(inner - 0.8), hx: (inner - from) / 2, hz: 0.8, h: H, kind: 'ramp', from, to });
  }
  s.push({ cx: 0, cz: -(R - 0.18), hx: R, hz: 0.18, h: H + 1.05, kind: 'parapet' });
  s.push({ cx: 0, cz: R - 0.18, hx: R, hz: 0.18, h: H + 1.05, base: GATE_HEIGHT, kind: 'parapet' });
  s.push({ cx: 0, cz: mid, hx: G, hz: T / 2, h: H, base: GATE_HEIGHT, kind: 'wall' });
  s.push(gate);

  // Keep and courtyard buildings (mirrors drawCourtyard).
  if (capital) {
    s.push({ cx: 0, cz: -10, hx: 4.2, hz: 3.2, h: 12, kind: 'prop' });
    s.push({ cx: -11.2, cz: 11, hx: 3, hz: 2.6, h: 4.4, kind: 'prop' });
    s.push({ cx: 11.8, cz: 9.4, hx: 2.5, hz: 4, h: 4, kind: 'prop' });
    s.push({ cx: 6.2, cz: 11.6, hx: 0.9, hz: 0.9, h: 2.4, kind: 'prop' });
  } else {
    s.push({ cx: 0, cz: -7.2, hx: 3, hz: 2.4, h: 9, kind: 'prop' });
    s.push({ cx: -7.9, cz: 7.9, hx: 2.3, hz: 2, h: 3.9, kind: 'prop' });
    s.push({ cx: 8.2, cz: 7, hx: 1.9, hz: 2.9, h: 3.6, kind: 'prop' });
  }
  for (const d of dummyPosts(capital)) s.push({ cx: d.x, cz: d.z, hx: 0.24, hz: 0.24, h: 1.9, kind: 'prop' });
  for (const b of buttPosts(capital)) s.push({ cx: b.x, cz: b.z, hx: 0.7, hz: 0.25, h: 1.9, kind: 'prop' });
  return s;
}

/** Straw pells the swordsmen drill against (local space). */
export function dummyPosts(capital: boolean): Array<{ x: number; z: number }> {
  return capital
    ? [-3, -0.4, 2.2, 4.8].map((z) => ({ x: -11.8, z }))
    : [-2.4, 0.4, 3.2].map((z) => ({ x: -8.4, z }));
}

/** Archery butts (local space); archers shoot at them along -Z. */
export function buttPosts(capital: boolean): Array<{ x: number; z: number }> {
  return capital
    ? [7.2, 9.7, 12.2].map((x) => ({ x, z: -10.2 }))
    : [5.4, 7.8].map((x) => ({ x, z: -6.8 }));
}

/** Clear ground every fort needs around it for its village and battlefield. */
const FORT_SPACING = 96;

/**
 * Europe has more castles than a walkable world has room for, so crowded neighbours are
 * nudged apart. The war map still shows every fort at its true coordinates.
 */
export function spreadSites(sites: Array<{ x: number; z: number }>, t: LayoutTerrain) {
  const mx = t.halfW - 40;
  const mz = t.halfD - 40;
  const clampSite = (s: { x: number; z: number }) => {
    s.x = Math.max(-mx, Math.min(mx, s.x));
    s.z = Math.max(-mz, Math.min(mz, s.z));
  };
  sites.forEach(clampSite);
  for (let pass = 0; pass < 400; pass++) {
    let moved = false;
    for (let i = 0; i < sites.length; i++) {
      for (let j = i + 1; j < sites.length; j++) {
        const a = sites[i];
        const b = sites[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= FORT_SPACING) continue;
        if (d < 0.01) { dx = Math.cos(i * 2.4); dz = Math.sin(i * 2.4); d = 1; }
        const push = (FORT_SPACING + 1 - d) * 0.5;
        a.x -= (dx / d) * push; a.z -= (dz / d) * push;
        b.x += (dx / d) * push; b.z += (dz / d) * push;
        clampSite(a);
        clampSite(b);
        moved = true;
      }
    }
    if (!moved) break;
    // Drift back ashore while there is still time to settle.
    if (pass < 200 && pass % 25 === 0) for (const s of sites) {
      const dry = t.nearestDry(s.x, s.z);
      s.x += (dry.x - s.x) * 0.5;
      s.z += (dry.z - s.z) * 0.5;
    }
  }
}

export function planFortLayouts(forts: readonly KingdomFort[], t: LayoutTerrain): FortLayout[] {
  const sites = forts.map((f) => {
    const p = t.project(f.lon, f.lat);
    const dry = t.nearestDry(p.x, p.z);
    return { f, x: dry.x, z: dry.z, R: f.isCapital ? 17 : 13 };
  });
  spreadSites(sites, t);
  const layouts = sites.map(({ f, x, z, R }) => {
    // Pick the driest, flattest battlefield that does not run through a neighbouring fort.
    let best = { score: -Infinity, yaw: 0, dist: FIELD_DISTANCES[0] as number };
    const home = t.elevation(x, z);
    // The three field lengths cross the same ground, so sample each spot once.
    const ground = new Map<number, number>();
    const heightAt = (key: number, px: number, pz: number) => {
      let h = ground.get(key);
      if (h === undefined) ground.set(key, h = t.elevation(px, pz));
      return h;
    };
    const rivals = sites.filter((o) => o.f !== f && Math.hypot(o.x - x, o.z - z) < 140);
    for (const dist of FIELD_DISTANCES) {
      for (let i = 0; i < 16; i++) {
        const yaw = (i / 16) * Math.PI * 2;
        const dx = Math.sin(yaw);
        const dz = Math.cos(yaw);
        let score = (dist - 78) * 0.05;
        for (let d = R; d <= dist + 10; d += 8) {
          for (const w of [-8, 0, 8]) {
            const px = x + dx * d + dz * w;
            const pz = z + dz * d - dx * w;
            const out = Math.abs(px) > t.halfW - 12 || Math.abs(pz) > t.halfD - 12;
            const h = out ? -1 : heightAt(i * 10000 + d * 10 + w / 8 + 1, px, pz);
            if (out) score -= 30;
            else if (h <= 0) score -= w === 0 ? 9 : 3;
            else score -= Math.abs(h - home) * 0.08;
          }
        }
        for (const o of rivals) {
          const along = Math.max(0, Math.min(dist + 10, (o.x - x) * dx + (o.z - z) * dz));
          const gap = Math.hypot(o.x - x - dx * along, o.z - z - dz * along) - o.R;
          if (gap < 14) score -= 12 + (14 - gap) * 2;
        }
        if (score > best.score) best = { score, yaw, dist };
      }
    }
    const capital = f.isCapital;
    const wallT = 2.4;
    const gateHalf = 2.5;
    const base = {
      R, inner: R - wallT, wallT, wallH: capital ? 5.4 : 4.6, gateHalf, capital,
    };
    const gate: Solid = { cx: 0, cz: R - 0.9, hx: gateHalf, hz: 0.3, h: GATE_HEIGHT, kind: 'gate' };
    const layout: FortLayout = {
      ...base,
      id: f.id, name: f.name, x, z,
      y: Math.max(0.95, Math.min(6.2, home)),
      yaw: best.yaw, cos: Math.cos(best.yaw), sin: Math.sin(best.yaw),
      fieldDist: best.dist,
      gate,
      solids: buildSolids(base, gate),
      houses: [],
      plots: [],
      throneZ: capital ? -4.6 : -3,
      gateOpen: 0,
      gateHp: capital ? 1300 : 900,
      gateMaxHp: capital ? 1300 : 900,
      gateBroken: false,
    };
    return layout;
  });
  /** Village ground already spoken for, in world space. */
  const taken: Array<{ of: FortLayout; x: number; z: number }> = [];
  for (const layout of layouts) {
    const { R } = layout;
    // Nothing further off can touch this village.
    const around = layouts.filter((o) => Math.hypot(o.x - layout.x, o.z - layout.z) < 210);
    // Village on both flanks, wherever there is dry room clear of the neighbours and of every battlefield.
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const hx = k * (R + 9 + (i % 2) * 7.5);
        const hz = -R * 0.8 + Math.floor(i / 2) * 9.5;
        const w = toWorld(layout, hx, hz);
        if (Math.abs(w.x) > t.halfW - 8 || Math.abs(w.z) > t.halfD - 8) continue;
        if (![[-4, -4], [4, -4], [-4, 4], [4, 4]].every(([a, b]) => t.dry(w.x + a, w.z + b))) continue;
        if (around.some((o) => {
          const p = toLocal(o, w.x, w.z);
          return Math.abs(p.x) < 20 && p.z > 0 && p.z < o.fieldDist + 14;
        })) continue;
        if (around.some((o) => o !== layout && Math.hypot(o.x - w.x, o.z - w.z) < o.R * 1.42 + 8)) continue;
        if (taken.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < PLOT_HALF * 1.42 + 4)) continue;
        const house = { x: hx, z: hz, yaw: k * -Math.PI * 0.5 + (i - 2) * 0.09, w: 4.2 + (i % 3) * 0.5, d: 3.6 };
        layout.houses.push(house);
        layout.solids.push({ cx: hx, cz: hz, hx: 2.3, hz: 2.5, h: 60, base: -20, kind: 'prop' });
      }
    }
    const sites: Array<[number, number]> = [];
    for (const z of [8, -8, 24]) for (const col of [26, 42]) for (const k of [1, -1]) sites.push([k * (R + col), z]);
    for (const row of [13, 29]) for (const x of [-8.5, 8.5, -25, 25]) sites.push([x, -(R + row)]);
    // Cramped coasts get reclaimed land: a second pass accepts wet ground, which the terrain bake then raises.
    for (const [px, pz, wetOk] of [false, true].flatMap((wet) => sites.map(([a, b]) => [a, b, wet] as const))) {
      if (layout.plots.length === PLOT_ORDER.length || (wetOk && layout.plots.length >= (layout.name === 'FORT VALERION' ? 11 : 8))) break;
      if (layout.plots.some((p) => p.x === px && p.z === pz)) continue;
      const mid = toWorld(layout, px, pz);
      // Villages may be turned to any angle, so keep their corners apart.
      if (taken.some((o) => o.of !== layout && Math.hypot(o.x - mid.x, o.z - mid.z) < PLOT_HALF * 2.85)) continue;
      if (around.some((o) => o !== layout && o.houses.some((h) => {
        const w = toWorld(o, h.x, h.z);
        return Math.hypot(w.x - mid.x, w.z - mid.z) < PLOT_HALF * 1.42 + 4;
      }))) continue;
      const e = PLOT_HALF + 0.5;
      const fits = [[0, 0], [-e, -e], [e, -e], [-e, e], [e, e]].every(([a, b]) => {
        const w = toWorld(layout, px + a, pz + b);
        if (Math.abs(w.x) > t.halfW - 10 || Math.abs(w.z) > t.halfD - 10 || (!wetOk && !t.dry(w.x, w.z))) return false;
        if (!wetOk && Math.abs(t.elevation(w.x, w.z) - layout.y) > 7) return false;
        return !around.some((o) => {
          const p = toLocal(o, w.x, w.z);
          return (Math.abs(p.x) < 19 && p.z > 0 && p.z < o.fieldDist + 12) || (o !== layout && Math.hypot(p.x, p.z) < o.R * 1.42 + 20);
        });
      });
      if (fits && !layout.houses.some((h) => Math.abs(h.x - px) < 9.5 && Math.abs(h.z - pz) < 9.5)) {
        layout.plots.push({ kind: PLOT_ORDER[layout.plots.length], x: px, z: pz });
        taken.push({ of: layout, ...mid });
      }
    }
  }
  return layouts;
}

function solidTop(s: Solid, lx: number): number {
  if (s.kind !== 'ramp') return s.h;
  const u = (Math.abs(lx) - s.from!) / (s.to! - s.from!);
  return Math.max(0, Math.min(1, u)) * s.h;
}

function active(l: FortLayout, s: Solid): boolean {
  return s.kind !== 'gate' || (!l.gateBroken && l.gateOpen < 0.7);
}

function reach(l: FortLayout): number {
  return l.R * 1.42 + (l.plots.length ? 46 : l.houses.length ? 20 : 4);
}

/** Floor under a body at height `y`: terrain, or any wall-walk / stair it can step onto. */
export function supportHeight(layouts: readonly FortLayout[], x: number, z: number, y: number, terrain: number): number {
  let best = terrain;
  for (const l of layouts) {
    if (Math.abs(x - l.x) > reach(l) || Math.abs(z - l.z) > reach(l)) continue;
    const p = toLocal(l, x, z);
    for (const s of l.solids) {
      if (s.kind === 'gate' || s.kind === 'prop') continue;
      if (Math.abs(p.x - s.cx) > s.hx || Math.abs(p.z - s.cz) > s.hz) continue;
      const top = l.y + solidTop(s, p.x);
      if (top <= y + STEP_UP && top > best) best = top;
    }
  }
  return best;
}

/** Push a body out of walls, gates and buildings. Returns true if it touched something. */
export function collideFort(layouts: readonly FortLayout[], pos: THREE.Vector3, radius: number): boolean {
  let touched = false;
  for (const l of layouts) {
    if (Math.abs(pos.x - l.x) > reach(l) || Math.abs(pos.z - l.z) > reach(l)) continue;
    const p = toLocal(l, pos.x, pos.z);
    const feet = pos.y - l.y;
    let moved = false;
    for (const s of l.solids) {
      if (!active(l, s)) continue;
      const dx = p.x - s.cx;
      const dz = p.z - s.cz;
      const ox = s.hx + radius - Math.abs(dx);
      const oz = s.hz + radius - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (solidTop(s, p.x) <= feet + STEP_UP) continue;
      if (s.base !== undefined && feet + BODY < s.base) continue;
      if (ox < oz) p.x += dx < 0 ? -ox : ox;
      else p.z += dz < 0 ? -oz : oz;
      moved = true;
    }
    if (moved) {
      const w = toWorld(l, p.x, p.z);
      pos.x = w.x;
      pos.z = w.z;
      touched = true;
    }
  }
  return touched;
}

export interface FortHit { layout: FortLayout; solid: Solid; point: THREE.Vector3 }

/** First wall, tower, building or closed gate a segment passes through. */
export function segmentHitsFort(layouts: readonly FortLayout[], a: THREE.Vector3, b: THREE.Vector3, step = 0.4): FortHit | null {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.ceil(len / step));
  for (const l of layouts) {
    const r = reach(l);
    if (Math.max(a.x, b.x) < l.x - r || Math.min(a.x, b.x) > l.x + r || Math.max(a.z, b.z) < l.z - r || Math.min(a.z, b.z) > l.z + r) continue;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const x = a.x + (b.x - a.x) * u;
      const y = a.y + (b.y - a.y) * u - l.y;
      const z = a.z + (b.z - a.z) * u;
      const p = toLocal(l, x, z);
      for (const s of l.solids) {
        if (s.kind === 'parapet' || !active(l, s)) continue;
        if (Math.abs(p.x - s.cx) > s.hx || Math.abs(p.z - s.cz) > s.hz) continue;
        const top = s.h > 50 ? 5 : solidTop(s, p.x);
        if (y > top || (s.base !== undefined && y < s.base)) continue;
        return { layout: l, solid: s, point: new THREE.Vector3(x, y + l.y, z) };
      }
    }
  }
  return null;
}

export function insideCourt(l: FortLayout, x: number, z: number): boolean {
  const p = toLocal(l, x, z);
  return Math.abs(p.x) < l.inner + 0.2 && Math.abs(p.z) < l.inner + 0.2;
}

function crossesSquare(ax: number, az: number, bx: number, bz: number, r: number): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [p, d] of [[ax, bx - ax], [az, bz - az]]) {
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(p) >= r) return false;
      continue;
    }
    const u = (-r - p) / d;
    const v = (r - p) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 < t1;
}

/**
 * Next waypoint for a ground unit heading from `from` to `to`, or null when the straight
 * line is fine. Units go around the walls and only ever pass through the gate.
 */
export function routeAroundFort(l: FortLayout, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null {
  const a = toLocal(l, from.x, from.z);
  const b = toLocal(l, to.x, to.z);
  const { R, gateHalf: G, inner } = l;
  const point = (x: number, z: number) => {
    const w = toWorld(l, x, z);
    return new THREE.Vector3(w.x, from.y, w.z);
  };
  const court = (p: { x: number; z: number }) => Math.abs(p.x) < inner + 0.2 && Math.abs(p.z) < inner + 0.2;
  const inPassage = Math.abs(a.x) < G && a.z >= inner && a.z < R + 2.4;
  const lane = G - 0.7;
  const aIn = court(a);
  const bIn = court(b);
  const outer = R + 3.4;
  const hugging = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < R + 2.6;
  const around = (gx: number, gz: number) => {
    // Towers jut out from the wall, so step clear of them before travelling along it.
    if (hugging(a.x, a.z)) {
      if (Math.hypot(gx - a.x, gz - a.z) < 4 && !crossesSquare(a.x, a.z, gx, gz, R + 0.3)) return null;
      return Math.abs(a.x) > Math.abs(a.z) ? point(Math.sign(a.x) * outer, a.z) : point(a.x, Math.sign(a.z) * outer);
    }
    const r = hugging(gx, gz) ? R + 0.3 : R + 2.5;
    if (!crossesSquare(a.x, a.z, gx, gz, r)) return null;
    // Walk the perimeter corner by corner, whichever way round is shorter.
    const corners: Array<[number, number]> = [[-outer, outer], [outer, outer], [outer, -outer], [-outer, -outer]];
    let best: [number, number] | null = null;
    let cost = Infinity;
    for (const c of corners) {
      if (Math.hypot(c[0] - a.x, c[1] - a.z) < 1 || crossesSquare(a.x, a.z, c[0], c[1], R + 2.4)) continue;
      const onward = crossesSquare(c[0], c[1], gx, gz, R + 2.4) ? outer * 2 : 0;
      const d = Math.hypot(c[0] - a.x, c[1] - a.z) + Math.hypot(gx - c[0], gz - c[1]) + onward;
      if (d < cost) { cost = d; best = c; }
    }
    return best ? point(best[0], best[1]) : null;
  };

  if (inPassage) {
    if (bIn) return b.z > inner - 2.5 ? null : point(a.x * 0.6, inner - 2);
    return b.z > R + 3 && Math.abs(b.x) < G ? null : point(a.x * 0.6, R + 4);
  }
  if (aIn && bIn) return null;
  if (!aIn && !bIn) return around(b.x, b.z);
  if (!aIn) {
    if (Math.abs(a.x) < lane && a.z > R) return point(a.x * 0.6, inner - 2);
    return around(0, R + 4) ?? point(Math.max(-lane * 0.6, Math.min(lane * 0.6, a.x)), R + 3.2);
  }
  if (Math.abs(a.x) < lane && a.z > inner - 4) return point(a.x * 0.6, R + 4);
  return point(Math.max(-lane * 0.6, Math.min(lane * 0.6, a.x)), inner - 2);
}

// ---------------------------------------------------------------- geometry

interface Palette { wall: number; upper: number; trim: number; roof: number; wood: number }

function paletteFor(k: KingdomDef): Palette {
  switch (k.style) {
    case 'sandstone': return k.id === 'rajputana'
      ? { wall: 0xc96b55, upper: 0xe08068, trim: 0xf0e6d2, roof: 0xf4eee4, wood: 0x6b452c }
      : { wall: 0xd8bf8e, upper: 0xe4cb9a, trim: 0xf0e6d2, roof: 0xf4eee4, wood: 0x7a5534 };
    case 'timber': return { wall: 0x8b6244, upper: 0xa3764f, trim: 0x5c3c27, roof: 0x6b4a30, wood: 0x5c3c27 };
    case 'obsidian': return { wall: 0x3b3238, upper: 0x4a3f47, trim: 0x231b20, roof: 0x1e151a, wood: 0x2b1f22 };
    case 'alien': return { wall: 0x453b66, upper: 0x5a4d85, trim: 0xd946ef, roof: 0x46327a, wood: 0x2f2750 };
    case 'pagoda': return { wall: 0xa3a7ae, upper: 0xf2eee6, trim: 0x2a2430, roof: 0x262c38, wood: 0x7c2323 };
    default: return { wall: 0xaeb3ba, upper: 0xc8cdd4, trim: 0x7a808c, roof: 0x59616e, wood: 0x5f4128 };
  }
}

export interface FortForges { stone: Forge; trim: Forge; cloth: Forge }

function cone(f: Forge, c: number, x: number, y: number, z: number, r: number, h: number, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    f.tri(c, [x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x, y + h, z]);
  }
}

export function gable(f: Forge, c: number, x: number, y: number, z: number, w: number, d: number, h: number, yaw = 0) {
  const p = (lx: number, ly: number, lz: number): V3 => [
    x + lx * Math.cos(yaw) + lz * Math.sin(yaw), y + ly, z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
  ];
  const a = w / 2;
  const b = d / 2;
  f.quad(c, p(-a, 0, b), p(a, 0, b), p(a, h, 0), p(-a, h, 0));
  f.quad(c, p(a, 0, -b), p(-a, 0, -b), p(-a, h, 0), p(a, h, 0));
  f.tri(c, p(a, 0, b), p(a, 0, -b), p(a, h, 0));
  f.tri(c, p(-a, 0, -b), p(-a, 0, b), p(-a, h, 0));
}

function drawTower(f: FortForges, k: KingdomDef, p: Palette, x: number, z: number, r: number, h: number) {
  const { stone, trim, cloth } = f;
  const sink = 3;
  if (k.style === 'timber') stone.box(p.wall, [x, (h - sink) / 2, z], [r * 1.9, h + sink, r * 1.9]);
  else stone.rod(p.wall, [x, -sink, z], [x, h, z], r * 1.12, r, 12);
  trim.rod(p.trim, [x, h - 0.5, z], [x, h, z], r * 1.02, r * 1.22, 12);
  stone.rod(p.upper, [x, h, z], [x, h + 0.55, z], r * 1.22, r * 1.22, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    trim.box(p.upper, [x + Math.sin(a) * r * 1.1, h + 0.9, z + Math.cos(a) * r * 1.1], [0.62, 0.75, 0.34], [0, a, 0]);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    trim.box(0x15171c, [x + Math.sin(a) * r * 1.03, h * 0.62, z + Math.cos(a) * r * 1.03], [0.2, 1.15, 0.1], [0, a, 0]);
  }
  const top = h + 0.55;
  if (k.style === 'sandstone') {
    trim.rod(p.upper, [x, top, z], [x, top + 0.9, z], r * 0.8, r * 0.8, 12);
    trim.oval(p.roof, [x, top + 1.1, z], [r * 0.86, r * 0.95, r * 0.86], undefined, 14);
    trim.rod(gold, [x, top + 2.6, z], [x, top + 3.7, z], 0.08, 0.02, 5);
  } else if (k.style === 'pagoda') {
    trim.box(p.upper, [x, top + 0.8, z], [r * 1.4, 1.5, r * 1.4]);
    trim.box(p.roof, [x, top + 1.7, z], [r * 2.7, 0.28, r * 2.7]);
    cone(trim, p.roof, x, top + 1.84, z, r * 1.35, 1.5, 4);
  } else if (k.style === 'obsidian' || k.style === 'alien') {
    trim.gem(k.style === 'alien' ? 0xd946ef : 0xff551c, [x, top + 1.4, z], [0.55, 1.2, 0.55]);
  } else {
    trim.rod(p.wood, [x, top, z], [x, top + 1.2, z], r * 0.8, r * 0.8, 10);
    cone(cloth, 0xffffff, x, top + 1.1, z, r * 1.25, 2.9);
    trim.rod(gold, [x, top + 3.9, z], [x, top + 4.7, z], 0.06, 0.02, 5);
  }
}

function drawKeep(f: FortForges, k: KingdomDef, p: Palette, l: FortLayout) {
  const { stone, trim, cloth } = f;
  const cap = l.capital;
  const z = cap ? -10 : -7.2;
  const w = cap ? 8.4 : 6;
  const d = cap ? 6.4 : 4.8;
  const h = cap ? 9.5 : 7;
  const front = z + d / 2;
  if (k.id === 'pharaoh') {
    const a = w / 2 + 0.2;
    const b = d / 2 + 0.2;
    const tip: V3 = [0, h + 3, z];
    trim.tri(0xd4ad62, [-a, 0, z + b], [a, 0, z + b], tip);
    trim.tri(0xb89048, [a, 0, z + b], [a, 0, z - b], tip);
    trim.tri(0x967234, [a, 0, z - b], [-a, 0, z - b], tip);
    trim.tri(0xc29a50, [-a, 0, z - b], [-a, 0, z + b], tip);
    trim.gem(gold, [0, h + 2.9, z], [0.4, 0.5, 0.4]);
  } else if (k.style === 'pagoda') {
    let y = 0;
    let s = 1;
    for (let i = 0; i < (cap ? 4 : 3); i++) {
      const lh = i === 0 ? 3 : 2.1;
      (i === 0 ? stone : trim).box(i === 0 ? p.wall : p.upper, [0, y + lh / 2, z], [w * s, lh, d * s]);
      y += lh;
      trim.box(p.roof, [0, y + 0.12, z], [w * s + 1.7, 0.26, d * s + 1.7]);
      gable(trim, p.roof, 0, y + 0.25, z, w * s + 0.8, d * s + 0.8, 0.7);
      y += 0.35;
      s *= 0.76;
    }
    trim.rod(gold, [0, y, z], [0, y + 1.6, z], 0.12, 0.03, 6);
  } else {
    stone.box(p.wall, [0, h / 2 - 1, z], [w, h + 2, d]);
    trim.box(p.trim, [0, h * 0.52, z], [w + 0.24, 0.26, d + 0.24]);
    trim.box(p.trim, [0, h + 0.12, z], [w + 0.5, 0.36, d + 0.5]);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      trim.box(p.upper, [-w / 2 + 0.6 + (i * (w - 1.2)) / 5, h + 0.65, z + s * (d / 2)], [0.75, 0.75, 0.4]);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      stone.rod(p.upper, [sx * (w / 2), h * 0.45, z + sz * (d / 2)], [sx * (w / 2), h + 1.9, z + sz * (d / 2)], 0.75, 0.85, 8);
      if (k.style === 'sandstone') trim.oval(p.roof, [sx * (w / 2), h + 2.1, z + sz * (d / 2)], [0.85, 0.95, 0.85], undefined, 10);
      else cone(cloth, 0xffffff, sx * (w / 2), h + 1.9, z + sz * (d / 2), 1.05, 1.9, 8);
    }
    if (k.style === 'sandstone') trim.oval(p.roof, [0, h + 0.4, z], [w * 0.28, w * 0.3, w * 0.28], undefined, 16);
    else gable(cloth, 0xffffff, 0, h + 0.3, z, w * 0.8, d * 0.78, 2.6);
    for (const s of [-1, 1]) for (const y of [h * 0.36, h * 0.72]) {
      trim.box(p.trim, [s * w * 0.29, y, front + 0.02], [0.86, 1.36, 0.1]);
      trim.box(0xffcf74, [s * w * 0.29, y, front + 0.06], [0.56, 1.05, 0.1]);
    }
  }
  // Great door, dais, throne and long kingdom banners.
  trim.box(p.trim, [0, 1.6, front + 0.05], [2.5, 3.2, 0.24]);
  trim.box(p.wood, [0, 1.4, front + 0.16], [1.9, 2.8, 0.18]);
  const dais = l.throneZ - 0.4;
  trim.box(p.upper, [0, 0.07, dais], [5.4, 0.16, 3]);
  cloth.box(0xffffff, [0, 0.17, dais + 0.3], [1.5, 0.03, 3.4]);
  const throne = front + 0.75;
  trim.box(gold, [0, 0.62, throne], [1.1, 0.3, 0.8]);
  trim.box(gold, [0, 1.35, throne - 0.34], [1.1, 1.7, 0.16]);
  cloth.box(0xffffff, [0, 1.3, throne - 0.24], [0.8, 1.3, 0.08]);
  for (const s of [-1, 1]) {
    cloth.box(0xffffff, [s * (w / 2 - 0.75), h * 0.55, front + 0.16], [0.95, h * 0.5, 0.05]);
    drawBrazier(trim, s * 2.4, dais + 1);
  }
}

function drawBrazier(f: Forge, x: number, z: number, y = 0) {
  f.rod(iron, [x, y, z], [x, y + 1.05, z], 0.1, 0.07, 6);
  f.rod(iron, [x, y + 1.05, z], [x, y + 1.35, z], 0.14, 0.32, 8);
}

function drawHouse(f: FortForges, x: number, y: number, z: number, yaw: number, w: number, d: number, i: number, p: Palette) {
  const wall = [0xe6d9bd, 0xd9c7a3, 0xcfd2cf][i % 3];
  f.trim.box(0x7d7a74, [x, y - 0.6, z], [w + 0.2, 2.2, d + 0.2], [0, yaw, 0]);
  f.trim.box(wall, [x, y + 1.6, z], [w, 2.4, d], [0, yaw, 0]);
  gable(f.trim, [0x8a4b32, 0x74503a, 0x9a6b3a][i % 3], x, y + 2.75, z, w + 0.7, d + 0.9, 1.9, yaw);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  f.trim.box(p.wood, at(-w * 0.2, 1.3, d / 2 + 0.03), [0.95, 1.9, 0.08], [0, yaw, 0]);
  f.trim.box(0xffd98a, at(w * 0.24, 1.7, d / 2 + 0.03), [0.7, 0.7, 0.08], [0, yaw, 0]);
  for (const e of [-1, 1]) f.trim.box(p.wood, at(e * (w / 2 - 0.08), 1.6, d / 2 + 0.03), [0.16, 2.4, 0.08], [0, yaw, 0]);
  f.trim.box(0x77736d, at(w * 0.3, 4.1, -d * 0.22), [0.55, 1.7, 0.55], [0, yaw, 0]);
}

function drawCourtyard(f: FortForges, p: Palette, l: FortLayout) {
  const { trim, cloth } = f;
  const cap = l.capital;
  // Paved road and sand training pad.
  trim.box(0x9a9184, [0, -0.03, 0], [l.inner * 2, 0.1, l.inner * 2]);
  trim.box(0xb5ac9c, [0, 0.0, (l.R + 6 + l.throneZ) / 2], [4.4, 0.12, l.R + 6 - l.throneZ]);
  const dummies = dummyPosts(cap);
  const zs = dummies.map((d) => d.z);
  const midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  trim.box(0xcfb27c, [dummies[0].x + 2.6, 0.0, midZ], [7, 0.12, Math.max(...zs) - Math.min(...zs) + 3.4]);
  for (const d of dummies) {
    trim.rod(p.wood, [d.x, 0, d.z], [d.x, 1.9, d.z], 0.09, 0.08, 6);
    trim.rod(p.wood, [d.x, 1.35, d.z - 0.55], [d.x, 1.35, d.z + 0.55], 0.06, 0.06, 6);
    trim.rod(0xd9b765, [d.x, 0.75, d.z], [d.x, 1.55, d.z], 0.24, 0.29, 9);
    trim.oval(0xe3c67c, [d.x, 1.82, d.z], [0.18, 0.21, 0.18]);
    cloth.box(0xffffff, [d.x + 0.27, 1.2, d.z], [0.05, 0.42, 0.34]);
  }
  for (const b of buttPosts(cap)) {
    trim.rod(p.wood, [b.x - 0.5, 0, b.z - 0.3], [b.x - 0.3, 1.9, b.z - 0.05], 0.06, 0.05, 5);
    trim.rod(p.wood, [b.x + 0.5, 0, b.z - 0.3], [b.x + 0.3, 1.9, b.z - 0.05], 0.06, 0.05, 5);
    for (const [r, c, e] of [[0.72, 0xe3c67c, 0], [0.52, 0xf5f0e4, 0.05], [0.34, 0x2f6fc0, 0.09], [0.16, 0xc8262c, 0.13]] as const) {
      trim.rod(c, [b.x, 1.25, b.z + e], [b.x, 1.25, b.z + e + 0.1], r, r, 14);
    }
  }
  // Barracks (left) and stables (right).
  const bar = cap ? { x: -11.2, z: 11, w: 6, d: 5.2 } : { x: -7.9, z: 7.9, w: 4.6, d: 4 };
  trim.box(p.upper, [bar.x, 1.4, bar.z], [bar.w, 2.8, bar.d]);
  gable(cloth, 0xffffff, bar.x, 2.8, bar.z, bar.w + 0.6, bar.d + 0.7, 1.7);
  trim.box(p.wood, [bar.x + bar.w / 2 + 0.03, 1.05, bar.z], [0.1, 2.1, 1.3]);
  const st = cap ? { x: 11.8, z: 9.4, w: 5, d: 8 } : { x: 8.2, z: 7, w: 3.8, d: 5.8 };
  for (const s of [-1, 1]) for (const e of [-1, 0, 1]) trim.box(p.wood, [st.x + s * (st.w / 2 - 0.1), 1.3, st.z + e * (st.d / 2 - 0.1)], [0.2, 2.6, 0.2]);
  trim.box(p.wood, [st.x + st.w / 2 - 0.1, 1.1, st.z], [0.12, 2.2, st.d]);
  gable(trim, 0x9a7a3f, st.x, 2.6, st.z, st.d + 0.6, st.w + 0.6, 1.3, Math.PI / 2);
  for (let i = 0; i < 3; i++) trim.box(0xd8b957, [st.x + 0.5, 0.42, st.z - st.d / 3 + (i * st.d) / 3], [1.3, 0.8, 0.9], [0, i * 0.3, 0]);
  // Weapon racks beside the pad.
  for (const e of [-1, 1]) {
    const rz = midZ + e * (cap ? 5.9 : 4.4);
    const rx = dummies[0].x + 2.4;
    trim.rod(p.wood, [rx - 1, 1, rz], [rx + 1, 1, rz], 0.05, 0.05, 5);
    for (let i = 0; i < 5; i++) trim.rod(i % 2 ? 0xc9d4e2 : p.wood, [rx - 0.9 + i * 0.45, 0, rz + 0.25], [rx - 0.9 + i * 0.45, 2, rz - 0.1], 0.035, 0.02, 5);
  }
  if (cap) {
    trim.rod(p.trim, [6.2, 0, 11.6], [6.2, 0.85, 11.6], 0.9, 0.85, 12);
    trim.rod(0x2c5f7a, [6.2, 0.8, 11.6], [6.2, 0.88, 11.6], 0.68, 0.68, 12);
    for (const s of [-1, 1]) trim.rod(p.wood, [6.2 + s * 0.8, 0.6, 11.6], [6.2 + s * 0.8, 2.2, 11.6], 0.07, 0.07, 5);
    gable(cloth, 0xffffff, 6.2, 2.1, 11.6, 2.2, 1.7, 0.7);
  }
}

/** Draw the complete fort in local space (floor at y = 0). `groundAt` gives terrain relative to it. */
export function drawFortress(f: FortForges, k: KingdomDef, l: FortLayout, groundAt: (lx: number, lz: number) => number) {
  const { stone, trim, cloth } = f;
  const p = paletteFor(k);
  const { R, wallT: T, wallH: H, gateHalf: G, inner } = l;
  const sink = 3;
  const mid = R - T / 2;

  const wall = (cx: number, cz: number, lx: number, lz: number) => {
    stone.box(p.wall, [cx, (H - sink) / 2, cz], [lx, H + sink, lz]);
    trim.box(p.trim, [cx, H - 0.02, cz], [lx + 0.02, 0.1, lz + 0.02]);
  };
  wall(0, -mid, R * 2, T);
  for (const s of [-1, 1]) {
    wall(s * mid, 0, T, inner * 2);
    wall(s * (G + (R - G) / 2), mid, R - G, T);
  }
  // Parapet with proper merlons and arrow loops on every outward face.
  const count = Math.round(R / 0.85);
  for (let side = 0; side < 4; side++) {
    const yaw = (side * Math.PI) / 2;
    const at = (u: number, out: number): [number, number] => [
      u * Math.cos(yaw) + out * Math.sin(yaw), -u * Math.sin(yaw) + out * Math.cos(yaw),
    ];
    const [px, pz] = at(0, R - 0.18);
    trim.box(p.upper, [px, H + 0.5, pz], [R * 2, 0.95, 0.36], [0, yaw, 0]);
    for (let i = 0; i < count; i++) {
      const u = -R + 0.85 + (i * (R * 2 - 1.7)) / (count - 1);
      const [mx, mz] = at(u, R - 0.18);
      trim.box(p.upper, [mx, H + 1.28, mz], [0.95, 0.68, 0.38], [0, yaw, 0]);
      trim.box(p.trim, [mx, H + 1.66, mz], [1.05, 0.1, 0.5], [0, yaw, 0]);
      if (i % 3 === 1 && (side !== 0 || Math.abs(u) > G + 3.6)) {
        const [sx, sz] = at(u, R + 0.01);
        trim.box(0x15171c, [sx, H * 0.55, sz], [0.16, 1.1, 0.06], [0, yaw, 0]);
        trim.box(0x15171c, [sx, H * 0.58, sz], [0.5, 0.14, 0.06], [0, yaw, 0]);
      }
    }
    // Stepped plinth reads as real mass at the foot of the wall.
    if (side !== 0) {
      const [bx, bz] = at(0, R + 0.16);
      stone.box(p.trim, [bx, -1.05, bz], [R * 2, 3.2, 0.5], [0, yaw, 0]);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) drawTower(f, k, p, sx * (R + 0.6), sz * (R + 0.6), 2, H + 2.8);

  // Gatehouse: twin towers, arch, bridge and heraldry.
  for (const s of [-1, 1]) {
    drawTower(f, k, p, s * (G + 1.65), R + 0.5, 1.6, H + 2.2);
    cloth.box(0xffffff, [s * (G + 1.65), H * 0.62, R + 2.24], [1.15, 2.9, 0.05]);
    trim.box(gold, [s * (G + 1.65), H * 0.62 + 1.5, R + 2.24], [1.4, 0.1, 0.12]);
    drawBrazier(trim, s * (G + 1.5), R + 3.3);
    // Arch haunches.
    trim.box(p.trim, [s * (G - 0.28), GATE_HEIGHT - 0.35, mid], [0.62, 0.72, T + 0.1], [0, 0, s * 0.6]);
  }
  stone.box(p.upper, [0, (GATE_HEIGHT + H) / 2, mid], [G * 2, H - GATE_HEIGHT, T]);
  trim.box(p.trim, [0, GATE_HEIGHT + 0.06, R + 0.04], [G * 2, 0.24, 0.2]);
  cloth.box(0xffffff, [0, H + 0.35, R + 0.08], [2, 1.3, 0.06]);
  trim.gem(gold, [0, H + 0.4, R + 0.13], [0.34, 0.42, 0.08]);
  trim.box(p.trim, [0, 0.0, R + 0.6], [G * 2, 0.14, 4.4]);

  // Stairs to the wall-walk.
  for (const s of l.solids) {
    if (s.kind !== 'ramp') continue;
    const dir = Math.sign(s.cx);
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const u0 = s.from! + ((s.to! - s.from!) * i) / steps;
      const w = (s.to! - s.from!) / steps;
      const h = ((i + 1) / steps) * H;
      stone.box(p.upper, [dir * (u0 + w / 2), h / 2, s.cz], [w, h, s.hz * 2]);
    }
    const w = inner - s.to!;
    stone.box(p.upper, [dir * (s.to! + w / 2), H / 2, s.cz], [w, H, s.hz * 2]);
  }

  drawKeep(f, k, p, l);
  drawCourtyard(f, p, l);
  l.houses.forEach((h, i) => drawHouse(f, h.x, groundAt(h.x, h.z), h.z, h.yaw, h.w, h.d, i, p));
}

/** Iron-bound oak gate; origin at the lintel so it rises like a portcullis. */
export function buildGateGeometry(l: FortLayout): THREE.BufferGeometry {
  const f = new Forge();
  const G = l.gateHalf;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const w = (G * 2) / n;
    f.box(i % 2 ? 0x5d3f26 : 0x6b4a2d, [-G + w * (i + 0.5), -GATE_HEIGHT / 2, 0], [w - 0.03, GATE_HEIGHT, 0.32]);
  }
  for (const y of [-0.5, -1.9, -3.3]) f.box(0x3a4049, [0, y, 0], [G * 2, 0.2, 0.42]);
  for (let i = 0; i <= n; i++) f.gem(0x8b949f, [-G + 0.15 + (i * (G * 2 - 0.3)) / n, -1.9, 0.24], [0.07, 0.07, 0.07]);
  return f.build();
}
