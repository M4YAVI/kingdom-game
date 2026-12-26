import * as THREE from 'three';
import type { WeatherKind } from './empireSystems';
import type { CrisisKind } from './earthKingdoms';

const COUNT = 800;
const BOX_XZ = 46;
const BOX_Y = 26;

/**
 * Dynamic 3D Weather & Atmospheric Particle System (zero external textures):
 * - Snowfall in Winter
 * - Rain streaks & periodic lightning flashes in Rain / Storm
 * - Rising glowing embers & ash during Zombie Outbreaks or active Siege battles
 */
export class WeatherFX {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly pos: Float32Array;
  private readonly seeds: Float32Array;
  private readonly flash: THREE.PointLight;
  private flashT = 0;
  private nextBolt = 4;

  constructor(private readonly scene: THREE.Scene) {
    this.pos = new Float32Array(COUNT * 3);
    this.seeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * BOX_XZ;
      this.pos[i * 3 + 1] = Math.random() * BOX_Y;
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * BOX_XZ;
      this.seeds[i] = Math.random() * Math.PI * 2;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.18,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.scene.add(this.points);

    this.flash = new THREE.PointLight(0xcbe8ff, 0, 140, 1.2);
    this.scene.add(this.flash);
  }

  update(
    dt: number,
    time: number,
    center: THREE.Vector3,
    weather: WeatherKind,
    crisis: CrisisKind,
    inBattle: boolean,
  ) {
    const mode: 'off' | 'snow' | 'rain' | 'storm' | 'embers' =
      crisis === 'zombie' || inBattle
        ? 'embers'
        : weather === 'snow'
          ? 'snow'
          : weather === 'storm'
            ? 'storm'
            : weather === 'rain'
              ? 'rain'
              : 'off';

    if (mode === 'off') {
      this.points.visible = false;
      this.flash.intensity = 0;
      return;
    }

    this.points.visible = true;
    this.points.position.set(center.x, center.y, center.z);

    if (mode === 'snow') {
      this.mat.color.setHex(0xf1f5f9);
      this.mat.size = 0.22;
      this.mat.opacity = 0.85;
    } else if (mode === 'rain' || mode === 'storm') {
      this.mat.color.setHex(0xbcd8f5);
      this.mat.size = 0.14;
      this.mat.opacity = mode === 'storm' ? 0.72 : 0.55;
    } else {
      this.mat.color.setHex(crisis === 'zombie' ? 0x4ade80 : 0xff7b29);
      this.mat.size = 0.19;
      this.mat.opacity = 0.82;
    }

    const fallSpeed = mode === 'snow' ? -2.8 : mode === 'embers' ? 2.4 : mode === 'storm' ? -22 : -15;
    const windX = mode === 'storm' ? 4.8 : mode === 'snow' ? 1.2 : 0.7;

    for (let i = 0; i < COUNT; i++) {
      const ix = i * 3;
      const ph = this.seeds[i];
      this.pos[ix] += (windX + Math.sin(time * 1.6 + ph) * (mode === 'snow' ? 0.9 : 0.35)) * dt;
      this.pos[ix + 1] += fallSpeed * dt;
      this.pos[ix + 2] += Math.cos(time * 1.3 + ph) * (mode === 'snow' ? 0.7 : 0.25) * dt;

      if (this.pos[ix + 1] < -2) this.pos[ix + 1] = BOX_Y;
      else if (this.pos[ix + 1] > BOX_Y) this.pos[ix + 1] = 0;

      if (this.pos[ix] > BOX_XZ * 0.5) this.pos[ix] -= BOX_XZ;
      else if (this.pos[ix] < -BOX_XZ * 0.5) this.pos[ix] += BOX_XZ;

      if (this.pos[ix + 2] > BOX_XZ * 0.5) this.pos[ix + 2] -= BOX_XZ;
      else if (this.pos[ix + 2] < -BOX_XZ * 0.5) this.pos[ix + 2] += BOX_XZ;
    }
    this.geo.attributes.position.needsUpdate = true;

    // Storm lightning flash
    if (mode === 'storm') {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 5 + Math.random() * 9;
        this.flashT = 0.22;
        this.flash.position.set(center.x + (Math.random() - 0.5) * 40, center.y + 34, center.z + (Math.random() - 0.5) * 40);
      }
      if (this.flashT > 0) {
        this.flashT -= dt;
        this.flash.intensity = this.flashT > 0.12 ? 95 : 35;
      } else {
        this.flash.intensity = 0;
      }
    } else {
      this.flash.intensity = 0;
    }
  }

  dispose() {
    this.scene.remove(this.points);
    this.scene.remove(this.flash);
    this.geo.dispose();
    this.mat.dispose();
  }
}
