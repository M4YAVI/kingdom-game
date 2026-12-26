import * as THREE from 'three';
import { Forge, ink, ivory, matte, part, wetGore } from './forge';
import { random, vec } from './contact';
import type { BloodTone, World } from './Soldier';

export type SeverCapKind = 'waist' | 'head' | 'arm' | 'fore' | 'leg' | 'shin';

interface ToneColors {
  meat: number;
  deep: number;
  artery: number;
  organ: number;
  bone: number;
  boneShade: number;
}

const TONES: Record<BloodTone, ToneColors> = {
  red: { meat: 0x6b080e, deep: 0x3b0205, artery: 0xaa0b14, organ: 0x7c1c28, bone: 0xf0e6cf, boneShade: 0xd4c5a8 },
  green: { meat: 0x166e24, deep: 0x0b3b13, artery: 0x2ec746, organ: 0x1d5225, bone: 0xdbe6c8, boneShade: 0xb4c29f },
  zombie: { meat: 0x364d1c, deep: 0x1e2c0f, artery: 0x5c7d2b, organ: 0x454f25, bone: 0xc9c2a5, boneShade: 0x999278 },
  demon: { meat: 0x8c1208, deep: 0x3d0502, artery: 0xff4b14, organ: 0xb8240c, bone: 0x3a2626, boneShade: 0x241616 },
};

function toneOf(tone: BloodTone | 'none'): ToneColors {
  return tone === 'none' ? TONES.red : (TONES[tone] ?? TONES.red);
}

/**
 * Attaches an anatomical 3D cross-section stump cap to a severed limb, neck, or bisected waist:
 * - Glistening wet torn muscle tissue & dark arterial core
 * - Protruding fractured white bones (single humerus/femur, paired radius+ulna / tibia+fibula,
 *   cervical spine + trachea on decapitated neck, full lumbar spine + ribcage arches + hanging viscera on waist cut)
 */
export function attachSeverCap(
  piece: THREE.Object3D,
  kind: SeverCapKind,
  tone: BloodTone | 'none',
  radius: number,
  end: 1 | -1,
  goreEnabled: boolean,
): THREE.Mesh {
  const red = goreEnabled && tone !== 'none';
  const c = toneOf(tone);
  const key = `goreCapV2:${red}:${tone}:${kind}:${radius.toFixed(3)}:${end}`;
  const capObj = part(piece, 'cap', key, (f: Forge) => {
    // 1. Glistening wet crimson cross-section & jagged torn flesh rim
    f.rod(red ? c.meat : ink, [0, -0.028, 0], [0, 0.028, 0], radius * 1.08, radius * 1.06, 10);
    if (!red) return;

    f.rod(c.deep, [0, 0.008 * end, 0], [0, 0.036 * end, 0], radius * 0.84, radius * 0.78, 9);
    // Jagged torn muscle flaps around perimeter
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (end > 0 ? 0.3 : 0);
      const rr = radius * 0.92;
      f.gem(i % 2 ? c.meat : c.artery, [Math.cos(a) * rr, 0.032 * end, Math.sin(a) * rr], [radius * 0.24, 0.038, radius * 0.22]);
    }

    if (kind === 'waist') {
      // Exposed lumbar spine vertebrae column
      for (let v = 0; v < 4; v++) {
        const y = (0.035 + v * 0.044) * end;
        f.box(c.bone, [0, y, -radius * 0.34], [0.082, 0.03, 0.072]);
        f.box(c.boneShade, [0, y, -radius * 0.56], [0.026, 0.024, 0.045]);
      }
      // Curved 3D ribcage arches emerging from open torso
      for (const s of [-1, 1]) {
        for (let r = 0; r < 3; r++) {
          const y0 = (0.03 + r * 0.052) * end;
          const y1 = (0.07 + r * 0.054) * end;
          f.rod(c.bone, [s * 0.032, y0, -radius * 0.32], [s * radius * 0.84, y1, radius * 0.04], 0.019, 0.015, 6);
          f.rod(c.bone, [s * radius * 0.84, y1, radius * 0.04], [s * radius * 0.44, y1 + 0.014 * end, radius * 0.48], 0.015, 0.012, 5);
        }
      }
      // Glossy wet visceral organs & dangling intestine coils
      f.oval(c.organ, [-0.04, 0.065 * end, 0.03], [0.068, 0.058, 0.052], undefined, 7);
      f.oval(c.artery, [0.055, 0.058 * end, 0.04], [0.058, 0.052, 0.048], undefined, 7);
      f.path(c.organ, [
        [-0.05, 0.02 * end, 0.06],
        [0.04, 0.095 * end, 0.08],
        [-0.03, 0.165 * end, 0.05],
        [0.03, 0.22 * end, 0.07],
      ], 0.026, 6);
    } else if (kind === 'head') {
      // Exposed cervical vertebrae + ribbed trachea + twin carotid arterial stumps
      for (let v = 0; v < 3; v++) {
        f.box(c.bone, [0, (0.028 + v * 0.032) * end, -0.022], [0.048, 0.022, 0.046]);
      }
      f.rod(0xc99ca2, [0, 0.01 * end, 0.026], [0, 0.088 * end, 0.028], 0.022, 0.019, 7);
      for (const s of [-1, 1]) {
        f.rod(c.artery, [s * 0.036, 0.01 * end, 0.008], [s * 0.038, 0.072 * end, 0.01], 0.013, 0.011, 5);
      }
    } else if (kind === 'fore' || kind === 'shin') {
      // Dual anatomical forearm (radius+ulna) or shin (tibia+fibula) fractured white bones!
      const sep = radius * 0.34;
      f.rod(c.bone, [-sep, 0, 0], [-sep * 0.9, 0.135 * end, 0.006], radius * 0.26, radius * 0.18, 7);
      f.rod(c.bone, [sep, 0, 0.005], [sep * 0.95, 0.115 * end, -0.006], radius * 0.21, radius * 0.15, 7);
      f.rod(c.artery, [-sep * 0.9, 0.125 * end, 0.006], [-sep * 0.9, 0.14 * end, 0.006], radius * 0.12, radius * 0.1, 5);
    } else {
      // Single thick humerus (arm) or femur (thigh) fractured ivory shaft with bloody marrow core
      f.rod(c.bone, [0, 0, 0], [0, 0.145 * end, 0], radius * 0.38, radius * 0.29, 8);
      f.rod(c.boneShade, [0, 0.11 * end, 0], [0.014, 0.165 * end, 0.008], radius * 0.18, radius * 0.07, 5);
      f.rod(c.artery, [0, 0.13 * end, 0], [0, 0.148 * end, 0], radius * 0.18, radius * 0.16, 6);
    }
  }, wetGore);

  if (kind === 'waist') capObj.scale.z = 0.78;
  return capObj;
}

/**
 * Tears open a bloody chest cavity on a badly wounded/slain soldier, exposing 3D ivory ribcage,
 * sternum, and glistening dark crimson organs right on their torso!
 */
export function attachExposedRibs(spine: THREE.Object3D, tone: BloodTone | 'none'): THREE.Mesh | null {
  if (tone === 'none') return null;
  const c = toneOf(tone);
  const mesh = part(spine, 'exposedRibs', `goreRibs:${tone}`, (f: Forge) => {
    // Deep recessed crimson wound cavity across chest front
    f.oval(c.deep, [0, 0.29, 0.148], [0.165, 0.185, 0.042], undefined, 10);
    f.oval(c.meat, [0, 0.29, 0.155], [0.142, 0.158, 0.036], undefined, 10);
    // Visible heart & torn lungs inside ribcage
    f.oval(c.organ, [0.035, 0.32, 0.168], [0.052, 0.062, 0.032], undefined, 7);
    f.oval(c.artery, [-0.045, 0.28, 0.165], [0.048, 0.055, 0.028], undefined, 7);
    // Central white sternum plate
    f.box(c.bone, [0, 0.32, 0.184], [0.042, 0.19, 0.02]);
    // 4 pairs of bright white curved ribs spanning across the bloody chest opening
    for (let i = 0; i < 4; i++) {
      const y = 0.21 + i * 0.054;
      const w = 0.135 + (i === 2 ? 0.02 : i === 0 ? -0.02 : 0.008);
      for (const s of [-1, 1]) {
        f.rod(c.bone, [s * 0.018, y + 0.012, 0.186], [s * w, y - 0.008, 0.156], 0.015, 0.012, 6);
      }
    }
    // Dripping arterial blood streaks down lower belly
    f.gem(c.artery, [-0.04, 0.14, 0.164], [0.024, 0.085, 0.014]);
    f.gem(c.meat, [0.05, 0.13, 0.162], [0.022, 0.095, 0.014]);
  }, wetGore);
  mesh.castShadow = false;
  return mesh;
}

/**
 * Exposes a blood-streaked 3D cracked skull with hollow dark eye sockets and exposed teeth/jaw
 * when a warrior suffers a devastating headshot or skull crush!
 */
export function attachCrushedSkull(head: THREE.Object3D, tone: BloodTone | 'none'): THREE.Mesh | null {
  if (tone === 'none') return null;
  const c = toneOf(tone);
  const mesh = part(head, 'crushedSkull', `goreSkull:${tone}`, (f: Forge) => {
    // Cracked ivory cranium overlaid on damaged head
    f.oval(c.bone, [0, 0.14, 0.01], [0.152, 0.158, 0.162], undefined, 12);
    // Deep crimson fracture gash across forehead & temple
    f.box(c.deep, [0.03, 0.21, 0.135], [0.12, 0.032, 0.045], [0, 0.25, -0.45]);
    f.oval(c.artery, [0.05, 0.22, 0.138], [0.058, 0.044, 0.034], undefined, 7);
    // Hollow dark eye sockets & nasal cavity
    for (const s of [-1, 1]) {
      f.oval(0x120608, [s * 0.056, 0.145, 0.148], [0.038, 0.036, 0.024], undefined, 8);
    }
    f.tri(0x120608, [0, 0.125, 0.166], [-0.018, 0.085, 0.164], [0.018, 0.085, 0.164]);
    // Cheekbones & exposed grinning teeth/jaw
    f.box(c.boneShade, [0, 0.045, 0.122], [0.115, 0.058, 0.085]);
    for (let t = -2; t <= 2; t++) {
      f.box(ivory, [t * 0.021, 0.052, 0.166], [0.014, 0.032, 0.014]);
    }
    // Blood streaming from sockets & jaw
    f.gem(c.artery, [-0.055, 0.085, 0.156], [0.018, 0.062, 0.012]);
    f.gem(c.meat, [0.03, 0.02, 0.158], [0.032, 0.052, 0.015]);
  }, wetGore);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Spawns tumbling 3D physics bone shards, ribs, flesh chunks, and optional skull fragments
 * on heavy impacts, dismemberments, head crushes, and explosions!
 */
export function spawnGoreGibs(
  world: World,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  count: number,
  tone: BloodTone | 'none',
  includeBones = true,
  includeSkull = false,
) {
  if (world.goreMul <= 0 || tone === 'none') return;
  const c = toneOf(tone);
  const total = Math.min(8, Math.max(1, Math.round(count * Math.min(1.5, world.goreMul))));

  for (let i = 0; i < total; i++) {
    const grp = new THREE.Group();
    grp.position.copy(origin).add(vec(random(-0.14, 0.14), random(-0.08, 0.16), random(-0.14, 0.14)));

    const isSkullPiece = includeSkull && i === 0;
    const isBone = includeBones && (isSkullPiece || i % 2 === 0);

    if (isSkullPiece) {
      part(grp, 'gibSkull', `gib:skull:${tone}`, (f: Forge) => {
        f.oval(c.bone, [0, 0, 0], [0.1, 0.085, 0.11], undefined, 8);
        f.oval(c.artery, [0, -0.03, -0.02], [0.085, 0.05, 0.085], undefined, 6);
        f.oval(0x120608, [0.032, 0.01, 0.092], [0.025, 0.024, 0.018], undefined, 6);
      }, wetGore);
    } else if (isBone) {
      const rib = i % 4 === 0;
      part(grp, 'gibBone', `gib:${rib ? 'rib' : 'bone'}:${tone}`, (f: Forge) => {
        if (rib) {
          f.rod(c.bone, [-0.09, 0, 0], [0, 0.04, 0.03], 0.016, 0.015, 6);
          f.rod(c.bone, [0, 0.04, 0.03], [0.09, 0.01, 0], 0.015, 0.012, 6);
          f.gem(c.artery, [-0.08, 0, 0], [0.022, 0.022, 0.022]);
        } else {
          f.rod(c.bone, [0, -0.095, 0], [0, 0.095, 0], 0.022, 0.018, 6);
          f.oval(c.boneShade, [0, -0.1, 0], [0.036, 0.026, 0.032], undefined, 6);
          f.gem(c.artery, [0, 0.095, 0], [0.024, 0.024, 0.024]);
        }
      }, matte);
    } else {
      part(grp, 'gibFlesh', `gib:flesh:${tone}:${i % 3}`, (f: Forge) => {
        const sx = 0.055 + (i % 3) * 0.014;
        const sy = 0.042 + ((i + 1) % 3) * 0.012;
        f.gem(i % 2 ? c.meat : c.organ, [0, 0, 0], [sx, sy, sx * 0.85]);
        f.gem(c.artery, [sx * 0.35, sy * 0.25, 0], [sx * 0.45, sy * 0.45, sx * 0.4]);
      }, wetGore);
    }

    const fling = dir.clone().add(vec(random(-0.75, 0.75), random(0.35, 1.05), random(-0.75, 0.75))).normalize();
    world.drop(grp, fling, true, random(2.1, 5.4));
  }
}
