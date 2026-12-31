import * as THREE from 'three';

// Seamlessly tileable 512x512 procedural PBR canvas textures (albedo, normal, roughness)
// for lush grass, warm ochre dirt paths, cool slate cliffs, and damp riverbank pebbles.
// Automatically overridden if matching keys are placed in public/assets/textures/manifest.json.

const SIZE = 512;

function periodicHash(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function periodicNoise(u, v, period, seed) {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = periodicHash(ix, iy, period, seed);
  const b = periodicHash(ix + 1, iy, period, seed);
  const c = periodicHash(ix, iy + 1, period, seed);
  const d = periodicHash(ix + 1, iy + 1, period, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function makeSeamlessFbm(size, octaves, seed) {
  const out = new Float32Array(size * size);
  const inv = 1 / size;
  for (let y = 0; y < size; y++) {
    const v = y * inv;
    for (let x = 0; x < size; x++) {
      const u = x * inv;
      let val = 0;
      let amp = 0.5;
      let norm = 0;
      for (let o = 0; o < octaves.length; o++) {
        val += periodicNoise(u, v, octaves[o], seed + o * 31) * amp;
        norm += amp;
        amp *= 0.5;
      }
      out[y * size + x] = val / norm;
    }
  }
  return out;
}

function makeCanvas() {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  return c;
}

function buildNormalFromHeight(heightField, strength) {
  const c = makeCanvas();
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(SIZE, SIZE);
  const d = img.data;
  const mask = SIZE - 1;

  for (let y = 0; y < SIZE; y++) {
    const ym = (y - 1) & mask;
    const yp = (y + 1) & mask;
    for (let x = 0; x < SIZE; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const hL = heightField[y * SIZE + xm];
      const hR = heightField[y * SIZE + xp];
      const hD = heightField[ym * SIZE + x];
      const hU = heightField[yp * SIZE + x];
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * SIZE + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function buildAlbedoTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function stampSeamless(ctx, drawFn) {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      ctx.save();
      ctx.translate(ox * SIZE, oy * SIZE);
      drawFn();
      ctx.restore();
    }
  }
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clampByte(v) {
  return v < 0 ? 0 : (v > 255 ? 255 : Math.round(v));
}

export function createTerrainPBRSet(assetLoader) {
  const override = (key) => assetLoader?.getTexture(key) || null;
  const roughGrass = new Uint8Array(SIZE * SIZE);
  const roughDirt = new Uint8Array(SIZE * SIZE);
  const roughCliff = new Uint8Array(SIZE * SIZE);
  const roughPebble = new Uint8Array(SIZE * SIZE);

  // ── 1. Lush natural grass (512x512, matte 0.85–0.96) ─────────────────────
  const gHeight = makeSeamlessFbm(SIZE, [6, 12, 24, 48], 11);
  const grassCanvas = makeCanvas();
  const gCtx = grassCanvas.getContext('2d');
  const gImg = gCtx.createImageData(SIZE, SIZE);
  const gd = gImg.data;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const h = gHeight[i];
    // Natural varied meadow olive-emerald with warm dry-blade undertones
    const idx = i * 4;
    gd[idx] = clampByte(60 + h * 46);
    gd[idx + 1] = clampByte(82 + h * 54);
    gd[idx + 2] = clampByte(40 + h * 26);
    gd[idx + 3] = 255;
    roughGrass[i] = clampByte((0.95 - h * 0.1) * 255);
  }
  gCtx.putImageData(gImg, 0, 0);
  // Subtle seamless grass blade strokes & clover flecks
  const gRand = seededRand(9011);
  gCtx.lineWidth = 1.1;
  for (let i = 0; i < 2400; i++) {
    const x = gRand() * SIZE;
    const y = gRand() * SIZE;
    const len = 4 + gRand() * 9;
    const ang = -Math.PI * 0.5 + (gRand() - 0.5) * 1.15;
    const tone = gRand();
    gCtx.strokeStyle =
      tone > 0.72
        ? 'rgba(132, 134, 72, 0.28)'
        : (tone > 0.35 ? 'rgba(66, 98, 44, 0.3)' : 'rgba(42, 62, 30, 0.28)');
    const drawBlade = () => {
      gCtx.beginPath();
      gCtx.moveTo(x, y);
      gCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      gCtx.stroke();
    };
    if (x < 12 || x > SIZE - 12 || y < 12 || y > SIZE - 12) stampSeamless(gCtx, drawBlade);
    else drawBlade();
  }
  const grassAlbedo = override('grass') || buildAlbedoTexture(grassCanvas);
  const grassNormal = override('grass_normal') || buildNormalFromHeight(gHeight, 2.2);

  // ── 2. Warm ochre dirt paths (512x512, matte 0.87–0.96) ──────────────────
  const dHeight = makeSeamlessFbm(SIZE, [5, 11, 22, 44], 29);
  const dirtCanvas = makeCanvas();
  const dCtx = dirtCanvas.getContext('2d');
  const dImg = dCtx.createImageData(SIZE, SIZE);
  const dd = dImg.data;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const h = dHeight[i];
    const idx = i * 4;
    dd[idx] = clampByte(116 + h * 50);
    dd[idx + 1] = clampByte(90 + h * 40);
    dd[idx + 2] = clampByte(58 + h * 26);
    dd[idx + 3] = 255;
    roughDirt[i] = clampByte((0.96 - h * 0.08) * 255);
  }
  dCtx.putImageData(dImg, 0, 0);
  // Embedded tiny grit & pale ochre sand flecks
  const dRand = seededRand(4419);
  for (let i = 0; i < 1600; i++) {
    const x = dRand() * SIZE;
    const y = dRand() * SIZE;
    const r = 0.9 + dRand() * 2.8;
    const light = dRand() > 0.45;
    dCtx.fillStyle = light ? 'rgba(182, 152, 108, 0.28)' : 'rgba(72, 54, 34, 0.3)';
    const drawGrit = () => {
      dCtx.beginPath();
      dCtx.ellipse(x, y, r, r * 0.72, dRand() * 3.14, 0, Math.PI * 2);
      dCtx.fill();
    };
    if (x < 6 || x > SIZE - 6 || y < 6 || y > SIZE - 6) stampSeamless(dCtx, drawGrit);
    else drawGrit();
  }
  const dirtAlbedo = override('dirt') || buildAlbedoTexture(dirtCanvas);
  const dirtNormal = override('dirt_normal') || buildNormalFromHeight(dHeight, 2.8);

  // ── 3. Cool slate cliff rock (512x512, matte 0.85–0.95, organic fractures) ─
  const cBase = makeSeamlessFbm(SIZE, [4, 8, 16, 32], 53);
  const cMid = makeSeamlessFbm(SIZE, [6, 14, 28, 56], 67);
  const cFine = makeSeamlessFbm(SIZE, [16, 32, 64], 71);
  const cHeight = new Float32Array(SIZE * SIZE);
  const cliffCanvas = makeCanvas();
  const cCtx = cliffCanvas.getContext('2d');
  const cImg = cCtx.createImageData(SIZE, SIZE);
  const cd = cImg.data;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      // Organic angular slate facets (ridged noise, NO regular sine stripes)
      const ridge = 1.0 - Math.abs(cMid[i] * 2.0 - 1.0);
      const h = cBase[i] * 0.48 + ridge * ridge * 0.34 + cFine[i] * 0.18;
      cHeight[i] = h;
      const lichen = cFine[i] > 0.74 && cBase[i] > 0.42 ? (cFine[i] - 0.74) * 1.9 : 0;
      const idx = i * 4;
      cd[idx] = clampByte(72 + h * 54 + lichen * 16);
      cd[idx + 1] = clampByte(84 + h * 56 + lichen * 24);
      cd[idx + 2] = clampByte(98 + h * 58 - lichen * 12);
      cd[idx + 3] = 255;
      roughCliff[i] = clampByte((0.95 - h * 0.09) * 255);
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  // Subtle irregular rock fissures
  cCtx.strokeStyle = 'rgba(30, 38, 48, 0.28)';
  cCtx.lineWidth = 1.25;
  const cRand = seededRand(7123);
  for (let i = 0; i < 64; i++) {
    const y0 = cRand() * SIZE;
    const x0 = cRand() * SIZE;
    const len = 24 + cRand() * 78;
    const ang = (cRand() - 0.5) * 0.9;
    const drawCrack = () => {
      cCtx.beginPath();
      cCtx.moveTo(x0, y0);
      cCtx.lineTo(x0 + Math.cos(ang) * len * 0.5, y0 + Math.sin(ang) * len * 0.5 + (cRand() - 0.5) * 10);
      cCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len + (cRand() - 0.5) * 10);
      cCtx.stroke();
    };
    if (x0 + len > SIZE || x0 - len < 0 || y0 < 18 || y0 > SIZE - 18) stampSeamless(cCtx, drawCrack);
    else drawCrack();
  }
  const cliffAlbedo = override('cliff') || buildAlbedoTexture(cliffCanvas);
  const cliffNormal = override('cliff_normal') || buildNormalFromHeight(cHeight, 4.0);

  // ── 4. Damp riverbank cobbles & silt (512x512, roughness 0.52–0.78) ─────
  const pBase = makeSeamlessFbm(SIZE, [8, 16, 32, 64], 97);
  const pHeight = new Float32Array(SIZE * SIZE);
  const pebbleCanvas = makeCanvas();
  const pCtx = pebbleCanvas.getContext('2d');
  const pImg = pCtx.createImageData(SIZE, SIZE);
  const pd = pImg.data;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const h = pBase[i];
    pHeight[i] = h * 0.45;
    const idx = i * 4;
    pd[idx] = clampByte(72 + h * 38);
    pd[idx + 1] = clampByte(74 + h * 36);
    pd[idx + 2] = clampByte(66 + h * 30);
    pd[idx + 3] = 255;
    roughPebble[i] = clampByte((0.82 - h * 0.16) * 255);
  }
  pCtx.putImageData(pImg, 0, 0);

  // Dense, tight organic gravel & river cobbles blended softly into silt
  const pRand = seededRand(3301);
  for (let i = 0; i < 1100; i++) {
    const cx = pRand() * SIZE;
    const cy = pRand() * SIZE;
    const rx = 2.6 + pRand() * 6.8;
    const ry = rx * (0.62 + pRand() * 0.34);
    const rot = pRand() * Math.PI;
    const tint = pRand();
    const rCol = tint > 0.65 ? [112, 114, 112] : (tint > 0.3 ? [96, 92, 82] : [76, 82, 84]);
    const drawStone = () => {
      const grad = pCtx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.2, rx * 0.1, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, `rgba(${rCol[0] + 18}, ${rCol[1] + 16}, ${rCol[2] + 14}, 0.85)`);
      grad.addColorStop(0.76, `rgba(${rCol[0]}, ${rCol[1]}, ${rCol[2]}, 0.72)`);
      grad.addColorStop(1, 'rgba(42, 44, 42, 0.3)');
      pCtx.fillStyle = grad;
      pCtx.beginPath();
      pCtx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      pCtx.fill();
    };
    if (cx < 10 || cx > SIZE - 10 || cy < 10 || cy > SIZE - 10) stampSeamless(pCtx, drawStone);
    else drawStone();

    const xMin = Math.floor(cx - rx - 1);
    const xMax = Math.ceil(cx + rx + 1);
    const yMin = Math.floor(cy - ry - 1);
    const yMax = Math.ceil(cy + ry + 1);
    const cosR = Math.cos(-rot);
    const sinR = Math.sin(-rot);
    for (let y = yMin; y <= yMax; y++) {
      const wy = ((y % SIZE) + SIZE) % SIZE;
      for (let x = xMin; x <= xMax; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const lx = (dx * cosR - dy * sinR) / rx;
        const ly = (dx * sinR + dy * cosR) / ry;
        const dist2 = lx * lx + ly * ly;
        if (dist2 < 1.0) {
          const wx = ((x % SIZE) + SIZE) % SIZE;
          const bump = Math.sqrt(1.0 - dist2) * 0.65 + 0.35;
          const idx = wy * SIZE + wx;
          if (bump > pHeight[idx]) {
            pHeight[idx] = bump;
            roughPebble[idx] = clampByte((0.56 + dist2 * 0.18) * 255);
          }
        }
      }
    }
  }
  const pebbleAlbedo = override('pebble') || buildAlbedoTexture(pebbleCanvas);
  const pebbleNormal = override('pebble_normal') || buildNormalFromHeight(pHeight, 3.2);

  // ── 5. Packed RGBA Roughness Atlas (1 sampler for all 4 terrain layers!) ─
  // R = grass, G = dirt, B = cliff, A = pebble
  const roughAtlasCanvas = makeCanvas();
  const rCtx = roughAtlasCanvas.getContext('2d');
  const rImg = rCtx.createImageData(SIZE, SIZE);
  const rd = rImg.data;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const idx = i * 4;
    rd[idx] = roughGrass[i];
    rd[idx + 1] = roughDirt[i];
    rd[idx + 2] = roughCliff[i];
    rd[idx + 3] = roughPebble[i];
  }
  rCtx.putImageData(rImg, 0, 0);
  const roughnessAtlas = new THREE.CanvasTexture(roughAtlasCanvas);
  roughnessAtlas.wrapS = THREE.RepeatWrapping;
  roughnessAtlas.wrapT = THREE.RepeatWrapping;
  roughnessAtlas.colorSpace = THREE.NoColorSpace;
  roughnessAtlas.anisotropy = 2;
  roughnessAtlas.needsUpdate = true;

  return {
    grassAlbedo,
    grassNormal,
    dirtAlbedo,
    dirtNormal,
    cliffAlbedo,
    cliffNormal,
    pebbleAlbedo,
    pebbleNormal,
    roughnessAtlas,
    dispose() {
      const seen = new Set();
      for (const v of Object.values(this)) {
        if (v && v.isTexture && !seen.has(v)) {
          seen.add(v);
          v.dispose();
        }
      }
    },
  };
}
