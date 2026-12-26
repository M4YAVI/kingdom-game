import * as THREE from 'three';
import type { BiomeSpec } from './farmTypes';

export interface BiomeTexturePack {
  meadow: THREE.CanvasTexture;
  soil: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
}

const packCache = new Map<string, BiomeTexturePack>();

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a < 1 ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finishRepeatTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildMeadowTex(biome: BiomeSpec): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [r, g, b] = hexToRgb(biome.groundHex);
  const [tr, tg, tb] = hexToRgb(biome.grassTipHex);

  ctx.fillStyle = rgbCss(r, g, b);
  ctx.fillRect(0, 0, size, size);

  // Painterly sunlit patches
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 14 + Math.random() * 44;
    const shift = (Math.random() - 0.45) * 28;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
    grad.addColorStop(0, rgbCss(r + shift, g + shift * 1.15, b + shift * 0.7, 0.32));
    grad.addColorStop(1, rgbCss(r, g, b, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp stylized grass tufts & meadow clover
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 4 + Math.random() * 9;
    const bright = Math.random() > 0.45;
    ctx.strokeStyle = bright
      ? rgbCss(tr, tg, tb, 0.48)
      : rgbCss(r * 0.75, g * 0.78, b * 0.75, 0.42);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, y - h);
    ctx.stroke();
  }

  // Subtle wildflower specks
  const flowerColors =
    biome.id === 'arctic'
      ? ['#e0f2fe', '#ffffff', '#bae6fd']
      : ['#fef08a', '#ffffff', '#fbcfe8', '#fde68a'];
  for (let i = 0; i < 95; i++) {
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 1.8 + Math.random() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return finishRepeatTex(c, 9, 9);
}

function buildSoilTex(biome: BiomeSpec): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size);
  const [r, g, b] = hexToRgb(biome.soilHex);

  ctx.fillStyle = rgbCss(r, g, b);
  ctx.fillRect(0, 0, size, size);

  // Soft horizontal tilled farm rows
  for (let y = 0; y < size; y += 32) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 32);
    grad.addColorStop(0, rgbCss(r * 0.82, g * 0.82, b * 0.82, 0.42));
    grad.addColorStop(0.45, rgbCss(r * 1.12, g * 1.1, b * 1.08, 0.35));
    grad.addColorStop(1, rgbCss(r * 0.82, g * 0.82, b * 0.82, 0.42));
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, size, 32);
  }

  // Rich earthy soil clods & tiny warm pebbles
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 1 + Math.random() * 3.2;
    const delta = (Math.random() - 0.5) * 46;
    ctx.fillStyle = rgbCss(r + delta, g + delta * 0.9, b + delta * 0.8, 0.5);
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return finishRepeatTex(c, 4, 3);
}

function buildRoadTex(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  ctx.fillStyle = '#5c5346';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rw = size / cols;
  const rh = size / rows;
  for (let row = 0; row < rows; row++) {
    const xOff = (row % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * rw + xOff + 3;
      const y = row * rh + 3;
      const shade = 148 + ((row * 37 + col * 71) % 34);
      ctx.fillStyle = rgbCss(shade, shade - 8, shade - 18);
      ctx.beginPath();
      ctx.roundRect(x, y, rw - 6, rh - 6, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,250,235,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  return finishRepeatTex(c, 1.5, 12);
}

function buildWaterTex(biome: BiomeSpec): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const [r, g, b] = hexToRgb(biome.waterHex);

  ctx.fillStyle = rgbCss(r * 0.85, g * 0.9, b);
  ctx.fillRect(0, 0, size, size);

  // Shimmering caustic rings & ripple streaks
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = 10 + Math.random() * 26;
    const ry = 4 + Math.random() * 10;
    ctx.strokeStyle = rgbCss(r + 80, g + 80, b + 80, 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  return finishRepeatTex(c, 2.5, 2.5);
}

function buildSkyTex(biome: BiomeSpec): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  const [tr, tg, tb] = hexToRgb(biome.skyTop);
  const [hr, hg, hb] = hexToRgb(biome.skyHorizon);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, rgbCss(tr * 0.8, tg * 0.85, tb));
  grad.addColorStop(0.42, rgbCss(tr, tg, tb));
  grad.addColorStop(0.68, rgbCss(hr, hg, hb));
  grad.addColorStop(1.0, rgbCss(hr, hg, hb));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getBiomeTextures(biome: BiomeSpec): BiomeTexturePack {
  const existing = packCache.get(biome.id);
  if (existing) return existing;
  const pack: BiomeTexturePack = {
    meadow: buildMeadowTex(biome),
    soil: buildSoilTex(biome),
    road: buildRoadTex(),
    water: buildWaterTex(biome),
    sky: buildSkyTex(biome),
  };
  packCache.set(biome.id, pack);
  return pack;
}
