import * as THREE from 'three';
import { WORLD } from '../config/GameConstants.js';
import { createWaterMaterial } from './WaterShader.js';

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
    // 1. Sculpted terrain mesh with per-vertex road/bank/village mask + slope-blended 512px PBR shader
    const geom = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const weights = new Float32Array(pos.count * 4); // x: road, y: heightCliff, z: riverbank, w: dryGrass

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = this.getTerrainHeight(x, z);
      pos.setY(i, y);
    }
    geom.computeVertexNormals();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = pos.getY(i);

      const rx = this.riverCenterX(z);
      const halfW = this.riverHalfWidth(z);
      const riverDist = Math.abs(x - rx);

      // Road & village dirt lane mask (exclude wet riverbed)
      let roadMask = 0;
      if (riverDist > halfW + 0.8) {
        const roadD = this.distToRoad(x, z);
        roadMask = 1 - smoothstep(1.5, 3.35, roadD);
      }
      // Gentle packed earth wear right in Millbrook square
      const squareWear = (1 - smoothstep(4, 14, Math.hypot(x + 12, z - 12))) * 0.42;
      roadMask = Math.min(1, Math.max(roadMask, squareWear));

      // High-altitude cliff scree helper
      const heightCliff = smoothstep(18, 31, y) * 0.65;

      // Damp riverbank pebbles mask near/below water level
      const bankMask = 1 - smoothstep(-0.1, 1.85, y);

      // Subtle meadow dry-ochre macro patchiness
      const dryGrass = smoothstep(0.46, 0.82, fbm(x * 0.022 + 4, z * 0.022 - 9, 2));

      weights[i * 4] = roadMask;
      weights[i * 4 + 1] = heightCliff;
      weights[i * 4 + 2] = bankMask;
      weights[i * 4 + 3] = dryGrass;
    }

    geom.setAttribute('aWeights', new THREE.BufferAttribute(weights, 4));

    const pbr = this.textures?.terrainPBR;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: false,
    });

    if (pbr) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uGrassMap = { value: pbr.grassAlbedo };
        shader.uniforms.uDirtMap = { value: pbr.dirtAlbedo };
        shader.uniforms.uCliffMap = { value: pbr.cliffAlbedo };
        shader.uniforms.uPebbleMap = { value: pbr.pebbleAlbedo };
        shader.uniforms.uGrassNorm = { value: pbr.grassNormal };
        shader.uniforms.uDirtNorm = { value: pbr.dirtNormal };
        shader.uniforms.uCliffNorm = { value: pbr.cliffNormal };
        shader.uniforms.uPebbleNorm = { value: pbr.pebbleNormal };
        shader.uniforms.uRoughAtlas = { value: pbr.roughnessAtlas };

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec4 aWeights;
            varying vec3 vTerrainWorldPos;
            varying vec3 vTerrainWorldNormal;
            varying vec4 vTerrainWeights;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec4 twPos = modelMatrix * vec4(transformed, 1.0);
            vTerrainWorldPos = twPos.xyz;
            vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
            vTerrainWeights = aWeights;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform sampler2D uGrassMap;
            uniform sampler2D uDirtMap;
            uniform sampler2D uCliffMap;
            uniform sampler2D uPebbleMap;
            uniform sampler2D uGrassNorm;
            uniform sampler2D uDirtNorm;
            uniform sampler2D uCliffNorm;
            uniform sampler2D uPebbleNorm;
            uniform sampler2D uRoughAtlas;
            varying vec3 vTerrainWorldPos;
            varying vec3 vTerrainWorldNormal;
            varying vec4 vTerrainWeights;

            float tHash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }
            float tNoise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
                mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
                f.y
              );
            }
            vec3 sampleAntiTile(sampler2D tex, vec2 uvA, vec2 uvB, float macroMix) {
              return mix(texture2D(tex, uvA).rgb, texture2D(tex, uvB).rgb, macroMix);
            }`
          )
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            vec3 tWN = normalize(vTerrainWorldNormal);
            vec2 wp = vTerrainWorldPos.xz;
            // Dual-scale rotated UVs eliminate visible tiling across hills and overlooks
            vec2 uvA = wp * 0.115;
            vec2 uvB = mat2(0.82, 0.57, -0.57, 0.82) * (wp * 0.047) + vec2(3.1, 7.4);
            // Triplanar-friendly cliff UV scaled gently to vertical rock strata
            vec2 cliffUvA = (abs(tWN.x) > abs(tWN.z) ? vTerrainWorldPos.zy : vTerrainWorldPos.xy) * 0.095;
            vec2 cliffUvB = wp * 0.055 + vec2(1.7, 5.3);

            float macroNoise = tNoise(wp * 0.024);
            float microNoise = tNoise(wp * 0.09 + vec2(4.2, 1.9));
            float macroMix = smoothstep(0.28, 0.72, macroNoise) * 0.55;

            // Compute smooth blend weights from slope, road mask, river bank, and height
            float slopeCliff = 1.0 - smoothstep(0.68, 0.89, tWN.y);
            float wCliff = clamp(max(slopeCliff, vTerrainWeights.y * (0.45 + 0.55 * macroNoise)), 0.0, 1.0);
            float wPebble = clamp(vTerrainWeights.z * (1.0 - wCliff * 0.6), 0.0, 1.0);
            float wDirt = clamp(vTerrainWeights.x * (1.0 - wCliff * 0.85) * (1.0 - wPebble * 0.55), 0.0, 1.0);
            float wGrass = max(0.0, 1.0 - wCliff - wPebble - wDirt);
            float wSum = max(0.0001, wGrass + wDirt + wCliff + wPebble);
            wGrass /= wSum;
            wDirt /= wSum;
            wCliff /= wSum;
            wPebble /= wSum;

            vec3 colGrass = sampleAntiTile(uGrassMap, uvA, uvB, macroMix);
            // Warm meadow sun-cured variation (subtle Horizon-style richness)
            colGrass *= mix(vec3(0.86, 0.96, 0.82), vec3(1.12, 1.02, 0.78), vTerrainWeights.w * 0.72 + microNoise * 0.25);

            vec3 colDirt = sampleAntiTile(uDirtMap, uvA * 1.15, uvB * 1.1, macroMix * 0.8);
            colDirt *= mix(0.88, 1.08, microNoise);

            vec3 colCliff = sampleAntiTile(uCliffMap, cliffUvA, cliffUvB, 0.35 + macroMix * 0.4);
            // Cool slate shadow tint on cliff ledges
            colCliff *= mix(vec3(0.82, 0.88, 0.96), vec3(1.06, 1.04, 1.0), smoothstep(0.35, 0.8, macroNoise));

            vec3 colPebble = texture2D(uPebbleMap, uvA * 1.45).rgb;
            // Damp dark sheen right at the water contact edge
            float wetEdge = 1.0 - smoothstep(-0.08, 0.75, vTerrainWorldPos.y);
            colPebble *= mix(1.0, 0.62, wetEdge);

            vec3 blendedAlbedo = colGrass * wGrass + colDirt * wDirt + colCliff * wCliff + colPebble * wPebble;
            // Subtle large-scale macro value break across whole valley
            blendedAlbedo *= (0.91 + macroNoise * 0.16);
            diffuseColor.rgb = blendedAlbedo;`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `vec4 rTex = texture2D(uRoughAtlas, uvA);
            float tRough = rTex.r * wGrass + rTex.g * wDirt + rTex.b * wCliff + rTex.a * wPebble;
            // Keep matte earth/rock strictly 0.85-0.96, wet pebbles glossy around 0.42-0.68
            tRough = mix(tRough, 0.44, wetEdge * wPebble);
            float roughnessFactor = clamp(tRough, 0.38, 0.96);`
          )
          .replace(
            '#include <normal_fragment_maps>',
            `vec2 nG = texture2D(uGrassNorm, uvA).xy * 2.0 - 1.0;
            vec2 nD = texture2D(uDirtNorm, uvA * 1.15).xy * 2.0 - 1.0;
            vec2 nC = texture2D(uCliffNorm, cliffUvA).xy * 2.0 - 1.0;
            vec2 nP = texture2D(uPebbleNorm, uvA * 1.45).xy * 2.0 - 1.0;
            vec2 nMix = nG * (wGrass * 0.52) + nD * (wDirt * 0.62) + nC * (wCliff * 0.92) + nP * (wPebble * 0.78);
            vec3 perturbedWN = normalize(tWN + vec3(nMix.x, 0.0, nMix.y));
            normal = normalize(mat3(viewMatrix) * perturbedWN);`
          );
      };
      mat.customProgramCacheKey = () => 'seventh_vein_terrain_pbr_v1';
    }

    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'valley_terrain';
    parent.add(this.mesh);

    // 2. Winding river water surface with custom animated shader
    this._buildRiverWater(parent);
  }

  _buildRiverWater(parent) {
    const segZ = 84;
    const segX = 8;
    const length = WORLD.size * 0.82;
    const zStart = -length * 0.5;
    const positions = [];
    const flowUvs = [];
    const depths = [];
    const bankDists = [];
    const indices = [];

    for (let iz = 0; iz <= segZ; iz++) {
      const t = iz / segZ;
      const z = zStart + t * length;
      const cx = this.riverCenterX(z);
      const hw = this.riverHalfWidth(z) + 3.2;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const x = cx + (u - 0.5) * hw * 2;
        const bedY = this.getTerrainHeight(x, z);
        const depth = WORLD.waterLevel - bedY;
        const bankDist = 1.0 - Math.abs(u * 2.0 - 1.0); // 0 at outer mesh edge, 1 mid-channel
        positions.push(x, WORLD.waterLevel, z);
        flowUvs.push(u, t * 24.0);
        depths.push(depth);
        bankDists.push(bankDist);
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
    wGeom.setAttribute('aFlowUv', new THREE.Float32BufferAttribute(flowUvs, 2));
    wGeom.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
    wGeom.setAttribute('aBankDist', new THREE.Float32BufferAttribute(bankDists, 1));
    wGeom.setIndex(indices);
    wGeom.computeVertexNormals();

    this.waterMat = createWaterMaterial();
    this.waterMesh = new THREE.Mesh(wGeom, this.waterMat);
    this.waterMesh.name = 'millbrook_river';
    parent.add(this.waterMesh);
  }

  syncFog(fogNear, fogFar) {
    if (this.waterMat?.uniforms) {
      this.waterMat.uniforms.uFogNear.value = fogNear;
      this.waterMat.uniforms.uFogFar.value = fogFar;
    }
  }

  update(time) {
    if (this.waterMat?.uniforms?.uTime) {
      this.waterMat.uniforms.uTime.value = time;
    }
  }
}
