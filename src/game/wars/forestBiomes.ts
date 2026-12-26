import * as THREE from 'three';
import { Forge } from './forge';
import type { KingdomId } from './earthKingdoms';

export type ForestStyle = 'oak' | 'pine' | 'sakura' | 'palm' | 'acacia';

export function forestStyleForKingdom(id: KingdomId): ForestStyle {
  if (id === 'shogunate' || id === 'celestial' || id === 'joseon') return 'sakura';
  if (id === 'nordheim' || id === 'blackhorde' || id === 'ashenheim' || id === 'caledonia') return 'pine';
  if (id === 'amazon' || id === 'khmer' || id === 'aztec' || id === 'vijayanagara' || id === 'mali' || id === 'zulu') return 'palm';
  if (id === 'pharaoh' || id === 'persia' || id === 'ottoman' || id === 'ethiopia') return 'acacia';
  return 'oak';
}

const TREE_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  metalness: 0.04,
  side: THREE.DoubleSide,
});

function buildBiomeTreeGeo(style: ForestStyle): THREE.BufferGeometry {
  const f = new Forge();
  if (style === 'sakura') {
    // Gnarled dark cherry trunk + luminous pink sakura blossom canopy
    f.rod(0x4a3129, [0, 0, 0], [0.25, 3.1, 0.1], 0.34, 0.18, 7);
    f.rod(0x4a3129, [0.15, 2.2, 0.05], [-1.3, 3.6, 0.4], 0.15, 0.07, 5);
    f.rod(0x4a3129, [0.15, 2.4, 0.05], [1.4, 3.8, -0.35], 0.15, 0.07, 5);
    f.gem(0xf9a8d4, [0.2, 4.1, 0], [2.2, 1.35, 2.1], undefined, 1);
    f.gem(0xfbcfe8, [-1.3, 3.8, 0.45], [1.45, 1.0, 1.45], undefined, 1);
    f.gem(0xf472b6, [1.4, 4.0, -0.35], [1.5, 1.05, 1.5], undefined, 1);
  } else if (style === 'pine') {
    // Tall frost-dusted Nordic spruce/pine
    f.rod(0x422d20, [0, 0, 0], [0, 6.2, 0], 0.32, 0.08, 6);
    f.rod(0x1f4733, [0, 1.8, 0], [0, 4.4, 0], 2.1, 0.25, 7);
    f.rod(0x285940, [0, 3.4, 0], [0, 5.9, 0], 1.65, 0.18, 7);
    f.rod(0xdbeafe, [0, 5.2, 0], [0, 6.9, 0], 1.0, 0.05, 7); // Snow-dusted crown
  } else if (style === 'palm') {
    // Curved tropical jungle palm with lush radiating fronds
    f.rod(0x7c5433, [0, 0, 0], [0.55, 2.8, 0.2], 0.26, 0.2, 6);
    f.rod(0x7c5433, [0.55, 2.8, 0.2], [0.95, 5.6, 0.35], 0.2, 0.13, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      f.rod(0x15803d, [0.95, 5.55, 0.35], [0.95 + Math.cos(a) * 2.5, 4.6, 0.35 + Math.sin(a) * 2.5], 0.24, 0.04, 4);
      f.rod(0x22c55e, [0.95, 5.65, 0.35], [0.95 + Math.cos(a + 0.45) * 2.1, 5.9, 0.35 + Math.sin(a + 0.45) * 2.1], 0.2, 0.04, 4);
    }
  } else if (style === 'acacia') {
    // Flat-topped golden savanna / desert oasis acacia
    f.rod(0x6b4c32, [0, 0, 0], [0, 3.4, 0], 0.28, 0.16, 6);
    f.rod(0x6b4c32, [0, 2.6, 0], [-1.5, 4.1, 0.6], 0.12, 0.06, 5);
    f.rod(0x6b4c32, [0, 2.6, 0], [1.6, 4.2, -0.5], 0.12, 0.06, 5);
    f.box(0x4d7c0f, [0, 4.35, 0], [5.4, 0.75, 4.6]);
    f.box(0x65a30d, [0.4, 4.7, -0.2], [3.8, 0.55, 3.4]);
  } else {
    // Rich temperate Royal Oak
    f.rod(0x523722, [0, 0, 0], [0, 3.2, 0], 0.38, 0.22, 7);
    f.gem(0x2f6a28, [0, 4.4, 0], [2.4, 1.8, 2.3], undefined, 1);
    f.gem(0x3f8232, [-1.2, 3.9, 0.9], [1.5, 1.3, 1.5], undefined, 1);
    f.gem(0x245520, [1.25, 4.0, -0.8], [1.5, 1.35, 1.5], undefined, 1);
  }
  return f.build();
}

const MAX_TREES = 220;
const DUMMY = new THREE.Object3D();

/**
 * Renders biome-authentic 3D forests (Sakura, Nordic Pine, Tropical Palm, Acacia, Royal Oak)
 * surrounding the active fort & kingdom in a single GPU-instanced draw call!
 */
export class BiomeForest {
  private readonly geoCache = new Map<ForestStyle, THREE.BufferGeometry>();
  private mesh: THREE.InstancedMesh | null = null;
  private currentStyle: ForestStyle | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  populate(
    kingdom: KingdomId,
    centerX: number,
    centerZ: number,
    battleCorridorA: THREE.Vector3,
    battleCorridorB: THREE.Vector3,
    heightAt: (x: number, z: number) => number,
  ) {
    const style = forestStyleForKingdom(kingdom);
    let geo = this.geoCache.get(style);
    if (!geo) {
      geo = buildBiomeTreeGeo(style);
      this.geoCache.set(style, geo);
    }
    if (this.mesh && this.currentStyle !== style) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    if (!this.mesh) {
      this.mesh = new THREE.InstancedMesh(geo, TREE_MAT, MAX_TREES);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false;
      this.scene.add(this.mesh);
      this.currentStyle = style;
    }

    let placed = 0;
    const midX = (battleCorridorA.x + battleCorridorB.x) * 0.5;
    const midZ = (battleCorridorA.z + battleCorridorB.z) * 0.5;

    for (let i = 0; i < MAX_TREES * 2 && placed < MAX_TREES; i++) {
      const seed = Math.sin(i * 127.1 + centerX * 0.37 + centerZ * 0.19) * 43758.5453;
      const r1 = seed - Math.floor(seed);
      const seed2 = Math.sin(i * 311.7 + centerZ * 0.41) * 23421.631;
      const r2 = seed2 - Math.floor(seed2);

      const ang = r1 * Math.PI * 2;
      const dist = 44 + r2 * 96;
      const x = centerX + Math.cos(ang) * dist;
      const z = centerZ + Math.sin(ang) * dist;
      // Keep the battle valley & fort clear!
      if (Math.hypot(x - midX, z - midZ) < 34) continue;
      if (Math.hypot(x - battleCorridorB.x, z - battleCorridorB.z) < 28) continue;
      const y = heightAt(x, z);
      if (y < 0.35) continue;

      const s = 0.8 + ((i * 17) % 10) * 0.065;
      DUMMY.position.set(x, y - 0.15, z);
      DUMMY.rotation.set(0, r2 * Math.PI * 2, 0);
      DUMMY.scale.set(s, s, s);
      DUMMY.updateMatrix();
      this.mesh.setMatrixAt(placed++, DUMMY.matrix);
    }

    this.mesh.count = placed;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
    for (const g of this.geoCache.values()) g.dispose();
  }
}
