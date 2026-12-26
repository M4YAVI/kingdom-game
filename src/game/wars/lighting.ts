import * as THREE from 'three';
import type { ArenaId } from './units';

export function lightRig(scene: THREE.Scene, shadows = true, mapSize = 1024) {
  const sky = new THREE.HemisphereLight(0xe0f2ff, 0xbcafe9, 1.84);
  const sun = new THREE.DirectionalLight(0xffefd6, 2.81);
  sun.position.set(11, 17, 8);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight(0xfff3c6, 1.28);
  rim.position.set(-5, 5, -9);
  scene.add(sun, sky, rim, sun.target);

  let shadowWidth = 42;
  const sunOffset = new THREE.Vector3(36, 48, 28);

  return {
    sun,
    sky,
    rim,
    resize(width: number) {
      shadowWidth = width;
      const camera = sun.shadow.camera;
      camera.left = camera.bottom = -width;
      camera.right = camera.top = width;
      camera.near = 2;
      camera.far = 165;
      camera.updateProjectionMatrix();
      sun.shadow.normalBias = width > 10 ? 0.032 : 0.008;
    },
    /** Anchor directional sun & shadow frustum to follow the player (texel-snapped to kill shimmer). */
    follow(targetX: number, targetY: number, targetZ: number, dir?: THREE.Vector3) {
      const texelSize = (shadowWidth * 2) / mapSize;
      const sx = Math.round(targetX / texelSize) * texelSize;
      const sz = Math.round(targetZ / texelSize) * texelSize;
      if (dir) {
        sunOffset.copy(dir).normalize().multiplyScalar(68);
        if (sunOffset.y < 18) sunOffset.y = 18;
      }
      sun.target.position.set(sx, targetY, sz);
      sun.target.updateMatrixWorld();
      sun.position.set(sx + sunOffset.x, targetY + sunOffset.y, sz + sunOffset.z);
    },
    setMood(arena: ArenaId) {
      switch (arena) {
        case 'desert':
          sky.color.setHex(0xb8d9f8); sky.groundColor.setHex(0x8a6e4c); sky.intensity = 1.28;
          sun.color.setHex(0xffe6bd); sun.intensity = 3.2; sun.position.set(42, 40, 26);
          rim.color.setHex(0x9ec5f0); rim.intensity = 0.85;
          break;
        case 'snow':
          sky.color.setHex(0xd4eeff); sky.groundColor.setHex(0x88a8cc); sky.intensity = 1.6;
          sun.color.setHex(0xeaf6ff); sun.intensity = 2.6; sun.position.set(28, 46, 30);
          rim.color.setHex(0x9ed8ff); rim.intensity = 1.1;
          break;
        case 'volcano':
          sky.color.setHex(0x3a4a6e); sky.groundColor.setHex(0x281c28); sky.intensity = 0.95;
          sun.color.setHex(0x88a8e0); sun.intensity = 1.35; sun.position.set(26, 42, 24);
          rim.color.setHex(0xff6b33); rim.intensity = 1.25;
          break;
        case 'trench':
          sky.color.setHex(0xb6c6cf); sky.groundColor.setHex(0x5e584e); sky.intensity = 1.45;
          sun.color.setHex(0xdee6e8); sun.intensity = 2.3; sun.position.set(26, 44, 22);
          rim.color.setHex(0xb3c2cc); rim.intensity = 0.95;
          break;
        case 'fortress':
          sky.color.setHex(0xc8e4ff); sky.groundColor.setHex(0x6d6962); sky.intensity = 1.05;
          sun.color.setHex(0xfff0d4); sun.intensity = 2.35; sun.position.set(36, 48, 28);
          rim.color.setHex(0xffdfa8); rim.intensity = 0.58;
          break;
        default:
          sky.color.setHex(0xd0e8ff); sky.groundColor.setHex(0x7c748a); sky.intensity = 1.1;
          sun.color.setHex(0xffefd6); sun.intensity = 2.3; sun.position.set(32, 46, 24);
          rim.color.setHex(0xfff3c6); rim.intensity = 0.6;
          break;
      }
    },
  };
}