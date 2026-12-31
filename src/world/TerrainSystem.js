import * as THREE from 'three';
import { WORLD, PALETTE } from '../config/GameConstants.js';

// Deterministic sculpted valley terrain, winding river channel, dirt roads,
// and footprint exclusion masks so grass/trees never clip roads, river, or buildings.

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.48;
  }
  return sum;
}

// Road polyline segments in world XZ
export const ROAD_SEGMENTS = [
  // Main western road into Millbrook square and across the stone bridge
  [[-66, 36], [-42, 28], [-22, 20], [-6, 12], [11, 7], [26, 4], [44, 0], [58, -14], [64, -34]],
  // Spur north along village cottages
  [[-12, 16], [-18, -2], [-24, -22], [-30, -40]],
  // Spur south to the quarry / ore outcrops
  [[26, 4], [32, 24], [30, 44], [22, 58]],
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return Math.hypot(dx, dz);
}

export class TerrainSystem {
  constructor(textures) {
    this.textures = textures;
    this.exclusions = []; // { x, z, rx, rz, rot? }
    this.bridgeBox = { x: 11, z: 7, halfLen: 10.5, halfWid: 3.1, deckY: 3.35 };
    this.castlePlateau = { x: 74, z: -80, y: 31.5 };

    this.mesh = null;
    this.waterMesh = null;
    this._waterBasePos = null;
  }

  // Winding river centerline X for any world Z
  riverCenterX(z) {
    return 11.5 + Math.sin(z * 0.032 + 0.25) * 9.5 + Math.cos(z * 0.015 - 0.8) * 4.5;
  }

  riverHalfWidth(z) {
    return 5.4 + Math.sin(z * 0.06 + 1.2) * 0.9;
  }

  distToRoad(x, z) {
    let minD = 9999;
    for (const poly of ROAD_SEGMENTS) {
      for (let i = 0; i < poly.length - 1; i++) {
        const d = distToSegment(x, z, poly[i][0], poly[i][1], poly[i + 1][0], poly[i + 1][1]);
        if (d < minD) minD = d;
      }
    }
    return minD;
  }

  // Pure heightfield query (does NOT include bridge deck)
  getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    // Gentle valley rolling base
    let h = 2.6 + (fbm(x * 0.016 + 10, z * 0.016 + 5, 4) - 0.45) * 4.2;
    h += (fbm(x * 0.055 - 3, z * 0.055 + 8, 2) - 0.5) * 0.9;

    // Flatten Millbrook village meadow gently on the west side of the river
    const villageDist = Math.hypot((x + 14) * 0.95, (z - 4) * 0.85);
    const villageFlat = 1 - smoothstep(14, 38, villageDist);
    h = THREE.MathUtils.lerp(h, 3.1 + (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 1.15, villageFlat * 0.78);

    // Slight flat bench around smithy yard
    const smithyDist = Math.hypot(x + 6, z - 24);
    h = THREE.MathUtils.lerp(h, 3.15, (1 - smoothstep(5, 13, smithyDist)) * 0.85);

    // Eastern quarry terrace for mining outcrops
    const quarryDist = Math.hypot(x - 36, z - 44);
    h = THREE.MathUtils.lerp(h, 5.2 + (fbm(x * 0.06, z * 0.06, 2) - 0.5) * 1.6, (1 - smoothstep(12, 28, quarryDist)) * 0.65);

    // Surrounding valley rim hills so the horizon feels enclosed and grounded
    const rimFactor = smoothstep(75, 195, r);
    h += rimFactor * (22 + fbm(x * 0.012 + 21, z * 0.012 + 13, 3) * 32);

    // Prominent rocky bluff for Aurelia Castle (northeast ridge, visible from spawn)
    const cx = this.castlePlateau.x;
    const cz = this.castlePlateau.z;
    const castleD = Math.hypot((x - cx) * 0.9, (z - cz) * 1.0);
    const castleMask = 1 - smoothstep(20, 56, castleD);
    const castleTopFlat = 1 - smoothstep(12, 22, castleD);
    const bluffNoise = (fbm(x * 0.045, z * 0.045, 3) - 0.5) * 4.5;
    const bluffHeight = this.castlePlateau.y + bluffNoise * (1 - castleTopFlat);
    h = THREE.MathUtils.lerp(h, Math.max(h, bluffHeight), castleMask);

    // Western ridge shoulder for balance
    const westHillD = Math.hypot((x + 92) * 0.85, (z + 62) * 0.9);
    const westHill = (1 - smoothstep(18, 66, westHillD)) * 22;
    h += westHill;

    // Carve winding river channel down below waterLevel (0.0), tapering gently into distant valley hills
    const rx = this.riverCenterX(z);
    const halfW = this.riverHalfWidth(z);
    const rd = Math.abs(x - rx);
    const farTaper = 1 - smoothstep(95, 165, Math.abs(z));
    const bankMask = (1 - smoothstep(halfW - 1.2, halfW + 7.5, rd)) * farTaper;
    const bedMask = (1 - smoothstep(0, halfW + 0.3, rd)) * farTaper;
    const riverBed = -1.65 + (valueNoise(x * 0.14, z * 0.14) - 0.5) * 0.35;
    h = THREE.MathUtils.lerp(h, Math.min(h, 2.3), bankMask * 0.72);
    h = THREE.MathUtils.lerp(h, riverBed, bedMask);

    // Slight gentle road leveling (skip over water so bridge handles crossing)
    if (rd > halfW + 2.5) {
      const roadD = this.distToRoad(x, z);
      const roadFlatten = 1 - smoothstep(2.2, 5.2, roadD);
      const targetRoadY = Math.max(2.6, h - 0.18);
      h = THREE.MathUtils.lerp(h, targetRoadY, roadFlatten * 0.35);
    }

    return h;
  }

  // Walkable surface height including the arched stone bridge deck
  getWalkHeight(x, z) {
    const tY = this.getTerrainHeight(x, z);
    const b = this.bridgeBox;
    const dx = x - b.x;
    const dz = z - b.z;
    // Slight angle matching road across river
    const angle = 0.19;
    const lx = dx * Math.cos(angle) - dz * Math.sin(angle);
    const lz = dx * Math.sin(angle) + dz * Math.cos(angle);
    if (Math.abs(lx) <= b.halfLen && Math.abs(lz) <= b.halfWid) {
      const arch = Math.cos((lx / b.halfLen) * Math.PI * 0.5) * 0.9;
      const deckY = b.deckY - 0.55 + arch;
      return Math.max(tY, deckY);
    }
    return tY;
  }

  getTerrainNormal(x, z) {
    const e = 0.8;
    const hL = this.getTerrainHeight(x - e, z);
    const hR = this.getTerrainHeight(x + e, z);
    const hD = this.getTerrainHeight(x, z - e);
    const hU = this.getTerrainHeight(x, z + e);
    return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
  }

  isInWater(x, z) {
    const rx = this.riverCenterX(z);
    const halfW = this.riverHalfWidth(z);
    return Math.abs(x - rx) < halfW + 0.6;
  }

  isOnRoad(x, z, pad = 2.6) {
    return this.distToRoad(x, z) < pad;
  }

  addExclusion(x, z, rx, rz = rx) {
    this.exclusions.push({ x, z, rx, rz });
  }

  isExcludedForFoliage(x, z, margin = 0) {
    if (this.isInWater(x, z)) return true;
    const rx = this.riverCenterX(z);
    if (Math.abs(x - rx) < this.riverHalfWidth(z) + 2.4 + margin) return true;
    if (this.isOnRoad(x, z, 2.7 + margin)) return true;
    // Keep castle plateau top clear
    if (Math.hypot(x - this.castlePlateau.x, z - this.castlePlateau.z) < 25 + margin) return true;

    for (const ex of this.exclusions) {
      if (Math.abs(x - ex.x) < ex.rx + margin && Math.abs(z - ex.z) < ex.rz + margin) {
        return true;
      }
    }
    return false;
  }

  getSurfaceType(x, z) {
    const b = this.bridgeBox;
    const dx = x - b.x;
    const dz = z - b.z;
    if (Math.abs(dx) < b.halfLen && Math.abs(dz) < b.halfWid && this.getWalkHeight(x, z) > 2.0) {
      return 'stone';
    }
    const y = this.getTerrainHeight(x, z);
    if (y < WORLD.waterLevel + 0.15) return 'water';
    if (this.isOnRoad(x, z, 2.7)) return 'dirt';
    const n = this.getTerrainNormal(x, z);
    if (n.y < 0.8 || y > 22) return 'stone';
    return 'grass';
  }

  build(parent) {
    // 1. Sculpted terrain mesh with grounded vertex colors + subtle matte detail texture
    const geom = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cGrassLow = new THREE.Color(PALETTE.grassLow);
    const cGrassMid = new THREE.Color(PALETTE.grassMid);
    const cGrassDry = new THREE.Color(PALETTE.grassDry);
    const cRoad = new THREE.Color(PALETTE.dirtRoad);
    const cMud = new THREE.Color(PALETTE.mudBank);
    const cRock = new THREE.Color(PALETTE.rockCliff);
    const cRockDark = new THREE.Color(PALETTE.rockDark);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getTerrainHeight(x, z);
      pos.setY(i, y);
    }
    geom.computeVertexNormals();
    const norm = geom.attributes.normal;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const ny = norm.getY(i);

      // Base meadow blend
      const dryNoise = fbm(x * 0.03 + 4, z * 0.03 - 9, 2);
      tmp.copy(cGrassLow).lerp(cGrassMid, smoothstep(0.25, 0.72, dryNoise));
      tmp.lerp(cGrassDry, smoothstep(0.58, 0.9, dryNoise) * 0.65);

      // Slope rock blending (steep cliffs & castle bluff)
      const rockSlope = 1 - smoothstep(0.72, 0.9, ny);
      const highScree = smoothstep(17, 30, y);
      const rockMix = Math.max(rockSlope, highScree * 0.55);
      if (rockMix > 0.01) {
        const darkRock = smoothstep(0.4, 0.8, valueNoise(x * 0.08, z * 0.08));
        const rCol = tmp.clone().copy(cRock).lerp(cRockDark, darkRock * 0.55);
        tmp.lerp(rCol, rockMix);
      }

      // Riverbank pebble / mud near water
      const bankMix = 1 - smoothstep(-0.3, 1.55, y);
      tmp.lerp(cMud, bankMix * 0.92);

      // Dirt road tint (exclude riverbed)
      const rx = this.riverCenterX(z);
      const riverDist = Math.abs(x - rx);
      if (riverDist > this.riverHalfWidth(z) + 1.0) {
        const roadD = this.distToRoad(x, z);
        const roadMask = 1 - smoothstep(1.6, 3.2, roadD);
        tmp.lerp(cRoad, roadMask * 0.92);
      }

      // Slight darkening under village footprints for subtle groundedness
      const dVar = 0.93 + (valueNoise(x * 0.12, z * 0.12) - 0.5) * 0.1;
      tmp.multiplyScalar(dVar);

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures?.terrainDetail || null,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: false,
    });

    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'valley_terrain';
    parent.add(this.mesh);

    // 2. Winding river water surface following the channel
    this._buildRiverWater(parent);
  }

  _buildRiverWater(parent) {
    const segZ = 72;
    const segX = 6;
    const length = WORLD.size;
    const positions = [];
    const indices = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const t = iz / segZ;
      const z = -WORLD.halfSize + t * length;
      const cx = this.riverCenterX(z);
      const hw = this.riverHalfWidth(z) + 2.8;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const x = cx + (u - 0.5) * hw * 2;
        positions.push(x, WORLD.waterLevel, z);
      }
    }

    const row = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * row + ix;
        const b = a + 1;
        const c = (iz + 1) * row + ix;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const wGeom = new THREE.BufferGeometry();
    wGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    wGeom.setIndex(indices);
    wGeom.computeVertexNormals();

    this._waterBasePos = new Float32Array(positions);

    const wMat = new THREE.MeshStandardMaterial({
      color: PALETTE.riverWater,
      roughness: 0.2,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });

    this.waterMesh = new THREE.Mesh(wGeom, wMat);
    this.waterMesh.receiveShadow = true;
    this.waterMesh.name = 'millbrook_river';
    parent.add(this.waterMesh);
  }

  update(time) {
    if (!this.waterMesh || !this._waterBasePos) return;
    const attr = this.waterMesh.geometry.attributes.position;
    const arr = attr.array;
    const base = this._waterBasePos;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i];
      const bz = base[i + 2];
      arr[i + 1] =
        WORLD.waterLevel +
        Math.sin(bz * 0.22 - time * 1.6 + bx * 0.15) * 0.045 +
        Math.cos(bx * 0.35 - time * 1.1) * 0.02;
    }
    attr.needsUpdate = true;
  }
}
