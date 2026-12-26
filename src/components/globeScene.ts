import * as THREE from 'three';
import dayUrl from '../assets/world/earth_day.jpg';
import heightUrl from '../assets/world/earth_height.jpg';
import cloudsUrl from '../assets/world/earth_clouds.jpg';
import { arcDegrees, countries, countryAt, type Country, type Ring } from '../game/countries';
import { KINGDOMS, nearestFort, type KingdomFort } from '../game/wars/earthKingdoms';

const W = 4096;
const H = 2048;
const RAD = Math.PI / 180;
const FOV = 38;
export const NEAREST = 1.16;
export const FARTHEST = 3.5;

/** Matches the texture layout of THREE.SphereGeometry. */
export function onSphere(lon: number, lat: number, r = 1, out = new THREE.Vector3()) {
  const c = Math.cos(lat * RAD) * r;
  const a = (lon + 180) * RAD;
  return out.set(-Math.cos(a) * c, Math.sin(lat * RAD) * r, Math.sin(a) * c);
}

// ---- Political map, painted over the satellite picture

interface Land { country: Country; path: Path2D; forts: number[] }
let lands: Land[] | null = null;

const px = (lon: number) => ((lon + 180) / 360) * W;
const py = (lat: number) => ((90 - lat) / 180) * H;

/** Shapes that cross the date line are drawn again on the far side of the map. */
function trace(p: Path2D, r: Ring) {
  for (const turn of [-360, 0, 360]) {
    if (!r.some(([x]) => x + turn > -180 && x + turn < 180)) continue;
    r.forEach(([x, y], i) => (i ? p.lineTo(px(x + turn), py(y)) : p.moveTo(px(x + turn), py(y))));
    p.closePath();
  }
}

/** Which forts rule each country: its own, or else the nearest one abroad. */
function landsFor(forts: readonly KingdomFort[]): Land[] {
  return (lands ??= countries().filter((c) => c.name !== 'Antarctica').map((country) => {
    const path = new Path2D();
    for (const poly of country.polys) for (const r of poly) trace(path, r);
    const own = forts.flatMap((f, i) => (f.country === country.name ? [i] : []));
    return { country, path, forts: own.length ? own : [forts.indexOf(nearestFort(forts, country.lon, country.lat)!)] };
  }));
}

/** The part of a country closer to `at` than to its sister forts, in unwrapped longitudes. */
function fortCell(at: KingdomFort, others: KingdomFort[], midLon: number, midLat: number): Ring {
  let cell: Ring = [[midLon - 180, -90], [midLon + 180, -90], [midLon + 180, 90], [midLon - 180, 90]];
  // A degree of longitude shrinks towards the poles. One factor per country, so its cells meet exactly.
  const k = Math.cos(midLat * RAD) ** 2;
  for (const o of others) {
    const nx = (o.lon - at.lon) * k, ny = o.lat - at.lat;
    const lim = nx * (o.lon + at.lon) / 2 + ny * (o.lat + at.lat) / 2;
    const side = (p: Ring[number]) => p[0] * nx + p[1] * ny - lim;
    const next: Ring = [];
    cell.forEach((b, i) => {
      const a = cell[(i || cell.length) - 1];
      const sa = side(a), sb = side(b);
      if (sa <= 0 !== sb <= 0) { const t = sa / (sa - sb); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      if (sb <= 0) next.push(b);
    });
    cell = next;
  }
  return cell;
}

function paintPolitics(ctx: CanvasRenderingContext2D, forts: readonly KingdomFort[]) {
  const all = landsFor(forts);
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round';
  const tint = (i: number) => {
    const k = KINGDOMS[forts[i].kingdom];
    ctx.fillStyle = k.color;
    const isDark = k.color === '#18181b' || k.color === '#3f3f46';
    ctx.globalAlpha = k.allied ? 0.68 : isDark ? 0.72 : 0.48;
  };
  for (const { path, forts: own } of all) {
    if (own.length === 1) { tint(own[0]); ctx.fill(path, 'evenodd'); continue; }
    ctx.save();
    ctx.clip(path, 'evenodd');
    const mid = own.reduce((n, i) => n + forts[i].lon, 0) / own.length;
    const midLat = own.reduce((n, i) => n + forts[i].lat, 0) / own.length;
    for (const i of own) {
      const cell = new Path2D();
      const ring = fortCell(forts[i], own.filter((o) => o !== i).map((o) => forts[o]), mid, midLat);
      trace(cell, ring);
      tint(i);
      ctx.fill(cell);
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.stroke(cell);
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#05080f';
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3.2;
  for (const l of all) ctx.stroke(l.path);
  ctx.strokeStyle = '#fff6dc';
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 1.1;
  for (const l of all) ctx.stroke(l.path);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { country: c } of all) {
    if (c.area < 14) continue;
    const size = Math.min(40, 9 + Math.sqrt(c.area) * 0.85);
    ctx.save();
    ctx.translate(px(c.lon), py(c.lat));
    ctx.scale(1 / Math.cos(c.lat * RAD), 1); // undo the stretching of the map near the poles
    ctx.font = `600 ${size}px Rajdhani, "Segoe UI", sans-serif`;
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(4,8,16,.85)';
    ctx.lineWidth = size * 0.24;
    const name = (c.name === 'United States of America' ? 'United States' : c.name).toUpperCase();
    ctx.strokeText(name, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- Shaders

const earthVert = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() { vUv = uv; vN = normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const earthFrag = /* glsl */ `
  uniform sampler2D uDay, uHeight, uMap, uClouds; uniform vec3 uSun; uniform float uCloud, uDrift;
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  float hgt(vec2 p) { return texture2D(uHeight, p).r; }
  void main() {
    vec3 n = normalize(vN);
    vec3 view = normalize(cameraPosition - vP);
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5, 0.0, 0.0));
    vec3 north = cross(n, east);
    vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    vec2 slope = vec2(hgt(vUv + vec2(e.x, 0.0)) - hgt(vUv - vec2(e.x, 0.0)), hgt(vUv + vec2(0.0, e.y)) - hgt(vUv - vec2(0.0, e.y)));
    vec3 day = texture2D(uDay, vUv).rgb;
    float water = smoothstep(0.004, 0.03, day.b - day.r * 1.25);
    vec3 nb = normalize(n - (east * slope.x + north * slope.y) * 3.2 * (1.0 - water));
    vec4 pol = texture2D(uMap, vUv);
    vec3 base = mix(day * 1.45 / (1.0 + day * 0.9) + 0.004, vec3(0.006, 0.035, 0.09) + day * 0.95, water * 0.7);
    base = mix(base, pol.rgb * (0.45 + 1.9 * min(dot(day, vec3(0.3, 0.55, 0.15)), 0.3)), pol.a * 0.78);
    float lit = dot(nb, uSun);
    float sun = smoothstep(-0.25, 0.9, lit);
    float shade = 1.0 - texture2D(uClouds, vUv + vec2(uDrift + 0.002, 0.001)).r * 0.35 * uCloud;
    vec3 col = base * (0.16 + 1.25 * sun * shade);
    float spec = pow(max(dot(reflect(-uSun, n), view), 0.0), 42.0) * water;
    col += vec3(1.0, 0.86, 0.66) * spec * 0.4;
    float rim = pow(1.0 - max(dot(n, view), 0.0), 3.2);
    col = mix(col, vec3(0.2, 0.5, 1.0) * (0.25 + sun), rim * 0.55);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const cloudFrag = /* glsl */ `
  uniform sampler2D uClouds; uniform vec3 uSun; uniform float uCloud, uDrift;
  varying vec2 vUv; varying vec3 vN;
  void main() {
    float c = smoothstep(0.12, 0.85, texture2D(uClouds, vUv + vec2(uDrift, 0.0)).r);
    float sun = smoothstep(-0.2, 0.8, dot(normalize(vN), uSun));
    gl_FragColor = vec4(vec3(0.12 + 0.88 * sun), c * uCloud);
    #include <colorspace_fragment>
  }`;

const airFrag = /* glsl */ `
  uniform vec3 uSun; varying vec3 vN; varying vec3 vP;
  void main() {
    vec3 view = normalize(vP - cameraPosition);
    float d = max(dot(normalize(vN), view), 0.0);
    float glow = pow(smoothstep(0.0, 0.4, d), 2.2) * 0.75;
    float sun = smoothstep(-0.5, 0.7, dot(normalize(vP), uSun));
    gl_FragColor = vec4(vec3(0.28, 0.58, 1.0) * glow * (0.15 + sun), 1.0);
    #include <colorspace_fragment>
  }`;

export interface GlobePoint { lon: number; lat: number }

export interface GlobeWarArc {
  id: string;
  from: GlobePoint;
  to: GlobePoint;
  colorHex: number;
  progress: number;
  phase: 'marching' | 'fighting' | 'looting';
  isThreatToPlayer: boolean;
}

/** Point along the great circle between two globe coordinates (t in 0..1). */
export function greatCirclePoint(from: GlobePoint, to: GlobePoint, t: number): GlobePoint {
  const a = onSphere(from.lon, from.lat, 1, new THREE.Vector3());
  const b = onSphere(to.lon, to.lat, 1, new THREE.Vector3());
  const angle = a.angleTo(b);
  if (angle < 1e-4) return to;
  const p = a.multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle)).normalize();
  const lon = Math.atan2(p.z, -p.x) / RAD - 180;
  return { lon: lon < -180 ? lon + 360 : lon, lat: Math.asin(Math.max(-1, Math.min(1, p.y))) / RAD };
}

export class GlobeScene {
  /** Called after every frame with a projector for the HTML markers. */
  onFrame: (() => void) | null = null;
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 60);
  private ctx: CanvasRenderingContext2D;
  private mapTex: THREE.CanvasTexture;
  private uniforms: Record<string, THREE.IUniform>;
  private route: THREE.Mesh | null = null;
  private routeMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95 });
  private warGroup = new THREE.Group();
  private warClashes: Array<{ mesh: THREE.Mesh; phase: number; baseScale: number }> = [];
  private warKey = '';
  private view = { lon: 0, lat: 0, dist: 2.7 };
  private spin = { lon: 0, lat: 0 };
  private goal: { lon: number; lat: number; dist: number } | null = null;
  private raf = 0;
  private last = 0;
  private size = { w: 1, h: 1 };
  private ray = new THREE.Raycaster();
  private tmp = new THREE.Vector3();
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene.background = new THREE.Color(0x03060d);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing';
    host.prepend(this.canvas);

    const load = (url: string, srgb: boolean) => {
      const t = new THREE.TextureLoader().load(url);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return t;
    };
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    this.ctx = cv.getContext('2d')!;
    this.mapTex = new THREE.CanvasTexture(cv);
    this.mapTex.colorSpace = THREE.SRGBColorSpace;
    this.mapTex.wrapS = THREE.RepeatWrapping;
    this.mapTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.uniforms = {
      uDay: { value: load(dayUrl, true) }, uHeight: { value: load(heightUrl, false) }, uClouds: { value: load(cloudsUrl, false) },
      uMap: { value: this.mapTex }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uCloud: { value: 0.5 }, uDrift: { value: 0 },
    };
    const mat = (fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: earthVert, fragmentShader, ...more });
    this.scene.add(
      new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), mat(earthFrag)),
      new THREE.Mesh(new THREE.SphereGeometry(1.008, 96, 64), mat(cloudFrag, { transparent: true, depthWrite: false })),
      new THREE.Mesh(new THREE.SphereGeometry(1.075, 128, 80), mat(airFrag, {
        transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      })),
      this.warGroup,
      this.stars(),
    );
    this.raf = requestAnimationFrame(this.frame);
  }

  private stars() {
    const n = 1400;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.tmp.randomDirection().multiplyScalar(30).toArray(pos, i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.6 }));
  }

  paint(forts: readonly KingdomFort[]) {
    paintPolitics(this.ctx, forts);
    this.mapTex.needsUpdate = true;
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Draw the route a marching army would take, or clear it. */
  march(from: GlobePoint | null, to: GlobePoint | null) {
    if (this.route) { this.scene.remove(this.route); this.route.geometry.dispose(); this.route = null; }
    if (!from || !to) return;
    const a = onSphere(from.lon, from.lat), b = onSphere(to.lon, to.lat);
    const angle = a.angleTo(b);
    if (angle < 1e-3) return;
    const pts = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32;
      return a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle))
        .normalize().multiplyScalar(1.003 + Math.sin(t * Math.PI) * angle * 0.16);
    });
    const thick = Math.min(0.004, angle * 0.03);
    this.route = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, thick, 6), this.routeMat);
    this.scene.add(this.route);
  }

  /** Render live AI-vs-AI war arcs, moving marching army orbs, and pulsing clash rings on the 3D globe. */
  setWars(wars: readonly GlobeWarArc[]) {
    const key = wars.map((w) => `${w.id}:${w.phase}:${Math.round(w.progress * 40)}:${w.colorHex}`).join('|');
    if (key === this.warKey) return;
    this.warKey = key;

    // Clear previous war meshes cleanly
    while (this.warGroup.children.length > 0) {
      const child = this.warGroup.children.pop()!;
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    this.warClashes.length = 0;

    for (let idx = 0; idx < wars.length; idx++) {
      const w = wars[idx];
      const a = onSphere(w.from.lon, w.from.lat);
      const b = onSphere(w.to.lon, w.to.lat);
      const angle = a.angleTo(b);
      if (angle < 1e-4) continue;

      const color = w.isThreatToPlayer ? 0xff2e43 : w.colorHex;
      const arcHeight = Math.min(0.14, angle * 0.14);
      const pts = Array.from({ length: 25 }, (_, i) => {
        const t = i / 24;
        return a
          .clone()
          .multiplyScalar(Math.sin((1 - t) * angle))
          .addScaledVector(b, Math.sin(t * angle))
          .normalize()
          .multiplyScalar(1.004 + Math.sin(t * Math.PI) * arcHeight);
      });

      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, w.isThreatToPlayer ? 0.0036 : 0.0024, 5),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: w.phase === 'marching' ? 0.78 : 0.45,
        }),
      );
      this.warGroup.add(tube);

      if (w.phase === 'marching') {
        const t = Math.max(0.04, Math.min(0.96, w.progress));
        const pos = a
          .clone()
          .multiplyScalar(Math.sin((1 - t) * angle))
          .addScaledVector(b, Math.sin(t * angle))
          .normalize()
          .multiplyScalar(1.007 + Math.sin(t * Math.PI) * arcHeight);
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(w.isThreatToPlayer ? 0.015 : 0.011, 10, 8),
          new THREE.MeshBasicMaterial({ color: w.isThreatToPlayer ? 0xff4d5e : 0xfff3c4 }),
        );
        orb.position.copy(pos);
        this.warGroup.add(orb);
        this.warClashes.push({ mesh: orb, phase: idx * 1.4, baseScale: 1 });
      } else {
        // Pulsing clash shockwave ring right over the contested fortress
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.012, 0.025, 24),
          new THREE.MeshBasicMaterial({
            color: w.phase === 'looting' ? 0xff8c00 : w.isThreatToPlayer ? 0xff2e43 : 0xfacc15,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
          }),
        );
        const surface = b.clone().normalize().multiplyScalar(1.008);
        ring.position.copy(surface);
        ring.lookAt(surface.clone().multiplyScalar(2));
        this.warGroup.add(ring);
        this.warClashes.push({ mesh: ring, phase: idx * 1.7, baseScale: 1.15 });
      }
    }
  }

  flyTo(p: GlobePoint, dist = Math.min(this.view.dist, 2), instant = this.still) {
    this.spin.lon = this.spin.lat = 0;
    this.goal = { ...p, dist };
    if (instant) { Object.assign(this.view, this.goal); this.goal = null; }
  }

  zoom(factor: number) {
    const from = this.goal?.dist ?? this.view.dist;
    const dist = Math.min(FARTHEST, Math.max(NEAREST, 1 + (from - 1) * factor));
    this.goal = { lon: this.goal?.lon ?? this.view.lon, lat: this.goal?.lat ?? this.view.lat, dist };
  }

  /** Drag by screen pixels so the ground stays under the pointer. */
  drag(dx: number, dy: number) {
    this.goal = null;
    const deg = ((this.view.dist - 1) * 2 * Math.tan((FOV * RAD) / 2)) / this.size.h / RAD;
    const lon = (-dx * deg) / Math.max(0.3, Math.cos(this.view.lat * RAD));
    this.spin = { lon, lat: dy * deg };
    this.turn(lon, dy * deg);
  }

  halt() { this.spin = { lon: 0, lat: 0 }; }

  private turn(lon: number, lat: number) {
    this.view.lon = ((this.view.lon + lon + 540) % 360) - 180;
    this.view.lat = Math.max(-85, Math.min(85, this.view.lat + lat));
  }

  get distance() { return this.view.dist; }

  /** Screen position of a place, or null when it is round the back. */
  project(p: GlobePoint): { x: number; y: number } | null {
    const v = onSphere(p.lon, p.lat, 1, this.tmp);
    if (v.dot(this.camera.position) < 1.02) return null;
    v.project(this.camera);
    if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
    return { x: (v.x * 0.5 + 0.5) * this.size.w, y: (0.5 - v.y * 0.5) * this.size.h };
  }

  /** The place under a point of the canvas. */
  pick(x: number, y: number): GlobePoint | null {
    this.ray.setFromCamera(new THREE.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera);
    const hit = this.ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3());
    if (!hit) return null;
    const lon = Math.atan2(hit.z, -hit.x) / RAD - 180;
    return { lon: lon < -180 ? lon + 360 : lon, lat: Math.asin(Math.max(-1, Math.min(1, hit.y))) / RAD };
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const v = this.view;
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 6);
      const dLon = ((this.goal.lon - v.lon + 540) % 360) - 180;
      this.turn(dLon * k, (this.goal.lat - v.lat) * k);
      v.dist += (this.goal.dist - v.dist) * k;
      if (Math.abs(dLon) + Math.abs(this.goal.lat - v.lat) < 0.02 && Math.abs(this.goal.dist - v.dist) < 0.001) this.goal = null;
    } else if (Math.abs(this.spin.lon) + Math.abs(this.spin.lat) > 0.0005) {
      const k = Math.exp(-dt * 5);
      this.spin.lon *= k;
      this.spin.lat *= k;
      if (!this.held) this.turn(this.spin.lon, this.spin.lat);
    }
    onSphere(v.lon, v.lat, v.dist, this.camera.position);
    this.camera.lookAt(0, 0, 0);
    // The sun rides over the viewer's shoulder, so whatever you look at is in daylight.
    onSphere(v.lon - 38, Math.max(-60, Math.min(60, v.lat + 22)), 1, this.uniforms.uSun.value as THREE.Vector3);
    // Clouds part as you descend.
    this.uniforms.uCloud.value = 0.55 * Math.max(0, Math.min(1, (v.dist - 1.5) / 1.2));
    if (!this.still) this.uniforms.uDrift.value = (now * 0.0000012) % 1;
    for (const c of this.warClashes) {
      const pulse = c.baseScale * (0.85 + Math.sin(now * 0.006 + c.phase) * 0.35);
      c.mesh.scale.setScalar(pulse);
    }
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
  };

  held = false;

  dispose() {
    cancelAnimationFrame(this.raf);
    this.onFrame = null;
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    for (const u of Object.values(this.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
    this.routeMat.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

/** The country at a place and the fort that rules that spot. */
export function rulerAt(forts: readonly KingdomFort[], p: GlobePoint): { country: string; fort: KingdomFort } | null {
  const c = countryAt(countries(), p.lon, p.lat);
  const land = c && landsFor(forts).find((l) => l.country === c);
  if (!c || !land) return null;
  const far = (i: number) => arcDegrees(forts[i].lon, forts[i].lat, p.lon, p.lat);
  return { country: c.name, fort: forts[land.forts.reduce((a, b) => (far(b) < far(a) ? b : a))] };
}
