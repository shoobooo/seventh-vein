import * as THREE from 'three';
import { createTerrainPBRSet } from './ProceduralPBR.js';

// Subtle procedural matte canvas textures as lightweight fallbacks when public/assets/textures/ is empty.
// Keeps dirt, stone, plaster, bark, and thatch authentically grounded without heavy shader cost.

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

export function createSurfaceTextures(assetLoader) {
  const override = (key) => assetLoader?.getTexture(key) || null;

  // 1. Stone masonry
  const stoneTex = override('stone') || (() => {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const rand = seededRand(101);
    ctx.fillStyle = '#5c5850';
    ctx.fillRect(0, 0, 128, 128);
    const rows = 6;
    const rh = 128 / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 === 0 ? 0 : -14;
      while (x < 128) {
        const w = 22 + Math.floor(rand() * 18);
        const v = Math.floor(110 + (rand() - 0.5) * 32);
        const warm = Math.floor((rand() - 0.45) * 10);
        ctx.fillStyle = `rgb(${v + warm}, ${v + warm - 3}, ${v - 7})`;
        ctx.fillRect(x + 2, r * rh + 2, w - 3, rh - 3);
        ctx.fillStyle = `rgba(30,28,24,${0.12 + rand() * 0.14})`;
        ctx.fillRect(x + 2, r * rh + rh - 4, w - 3, 2);
        x += w;
      }
    }
    return finalizeTexture(c, 1, 1);
  })();

  // 2. Timber / weathered wood grain
  const timberTex = override('timber') || (() => {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const rand = seededRand(202);
    ctx.fillStyle = '#58412c';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 64; i++) {
      const y = rand() * 128;
      const alpha = 0.08 + rand() * 0.14;
      ctx.fillStyle = rand() > 0.5 ? `rgba(28,18,10,${alpha})` : `rgba(120,94,64,${alpha * 0.7})`;
      ctx.fillRect(0, y, 128, 1 + rand() * 2.2);
    }
    for (let p = 0; p < 4; p++) {
      ctx.fillStyle = 'rgba(24,16,10,0.3)';
      ctx.fillRect(0, p * 32, 128, 1.5);
    }
    return finalizeTexture(c, 1, 1);
  })();

  // 3. Lime plaster / wattle-and-daub
  const plasterTex = override('plaster') || (() => {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const rand = seededRand(303);
    ctx.fillStyle = '#c4baa5';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 320; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const r = 2 + rand() * 7;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(155,142,120,0.12)' : 'rgba(220,210,190,0.14)';
      ctx.fillRect(x, y, r, r * 0.8);
    }
    return finalizeTexture(c, 1, 1);
  })();

  // 4. Weathered thatch
  const thatchTex = override('thatch') || (() => {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const rand = seededRand(404);
    ctx.fillStyle = '#756442';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 240; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const h = 10 + rand() * 18;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(154,132,82,0.35)' : 'rgba(56,46,28,0.35)';
      ctx.fillRect(x, y, 1.5 + rand() * 1.4, h);
    }
    for (let row = 0; row < 5; row++) {
      ctx.fillStyle = 'rgba(40,32,20,0.28)';
      ctx.fillRect(0, row * 26 + 22, 128, 3);
    }
    return finalizeTexture(c, 2, 2);
  })();

  // 5. Slate roof tiles
  const slateTex = override('slate') || (() => {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const rand = seededRand(505);
    ctx.fillStyle = '#3a4048';
    ctx.fillRect(0, 0, 128, 128);
    const rows = 8;
    const rh = 128 / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : 8;
      for (let x = -8; x < 128; x += 16) {
        const v = Math.floor(62 + (rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v - 2}, ${v + 1}, ${v + 7})`;
        ctx.fillRect(x + off + 1, r * rh + 1, 14, rh - 2);
      }
    }
    return finalizeTexture(c, 2, 2);
  })();

  // 6. Ground micro-grain (multiplied subtly onto vertex-colored terrain)
  const terrainDetailTex = override('terrain_detail') || (() => {
    const c = makeCanvas(256);
    const ctx = c.getContext('2d');
    const rand = seededRand(606);
    ctx.fillStyle = '#f0ede7';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 4 + rand() * 14;
      const light = rand() > 0.5;
      ctx.fillStyle = light ? 'rgba(255,252,242,0.08)' : 'rgba(92,86,72,0.06)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return finalizeTexture(c, 34, 34);
  })();

  // 7. Soft contact AO disc (no sharp circles)
  const contactShadowTex = (() => {
    const c = makeCanvas(64);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0, 'rgba(18, 20, 15, 0.48)');
    grad.addColorStop(0.55, 'rgba(18, 20, 15, 0.22)');
    grad.addColorStop(1, 'rgba(18, 20, 15, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    return finalizeTexture(c, 1, 1);
  })();

  // 8. Bark texture
  const barkTex = override('bark') || (() => {
    const c = makeCanvas(64);
    const ctx = c.getContext('2d');
    const rand = seededRand(707);
    ctx.fillStyle = '#47392b';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 70; i++) {
      const x = rand() * 64;
      const y = rand() * 64;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(26,20,14,0.45)' : 'rgba(98,80,60,0.3)';
      ctx.fillRect(x, y, 2, 10 + rand() * 16);
    }
    return finalizeTexture(c, 1, 2);
  })();

  // 9. 512px seamlessly tileable terrain PBR maps (grass, ochre dirt, slate cliff, river pebbles)
  const terrainPBR = createTerrainPBRSet(assetLoader);

  return {
    stone: stoneTex,
    timber: timberTex,
    plaster: plasterTex,
    thatch: thatchTex,
    slate: slateTex,
    terrainDetail: terrainDetailTex,
    contactShadow: contactShadowTex,
    bark: barkTex,
    terrainPBR,
    dispose() {
      const seen = new Set();
      for (const v of Object.values(this)) {
        if (v && v.isTexture && !seen.has(v)) {
          seen.add(v);
          v.dispose();
        }
      }
      terrainPBR?.dispose();
    },
  };
}
