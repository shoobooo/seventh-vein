import * as THREE from 'three';
import { PALETTE, WORLD } from '../config/GameConstants.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Instanced matte medieval foliage: layered faceted pines, multi-lobe oaks,
// boulders, river pebbles, grass tufts, shrubs, and soft ground contact shadows.
// Automatically strips vegetation inside roads, river channel, and building footprints.

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildPineCanopyGeo() {
  const parts = [];
  const tiers = [
    { r: 2.35, h: 3.1, y: 2.6, rot: 0.1 },
    { r: 1.85, h: 2.9, y: 4.3, rot: 0.6 },
    { r: 1.25, h: 2.7, y: 5.9, rot: 1.1 },
  ];
  for (const t of tiers) {
    const g = new THREE.ConeGeometry(t.r, t.h, 7);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      // Slight organic jitter on lower skirt verts
      if (y < 0) {
        const j = 0.88 + ((Math.sin(x * 3.1 + z * 2.7) * 0.5 + 0.5) * 0.24);
        p.setX(i, x * j);
        p.setZ(i, z * j);
        p.setY(i, y + Math.sin(x * 2.4 - z * 1.9) * 0.18);
      }
    }
    const non = g.toNonIndexed();
    g.dispose();
    non.rotateY(t.rot);
    non.translate(0, t.y, 0);
    non.computeVertexNormals();
    parts.push(non);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildOakCanopyGeo() {
  const parts = [];
  const lobes = [
    { x: 0, y: 4.8, z: 0, sx: 2.3, sy: 1.7, sz: 2.2 },
    { x: 1.15, y: 4.3, z: 0.7, sx: 1.45, sy: 1.2, sz: 1.4 },
    { x: -1.1, y: 4.4, z: -0.6, sx: 1.5, sy: 1.25, sz: 1.45 },
    { x: 0.2, y: 5.8, z: -0.35, sx: 1.4, sy: 1.15, sz: 1.35 },
  ];
  for (const l of lobes) {
    const g = new THREE.IcosahedronGeometry(1.0, 1);
    const non = g.index ? g.toNonIndexed() : g.clone();
    g.dispose();
    non.scale(l.sx, l.sy, l.sz);
    non.translate(l.x, l.y, l.z);
    non.computeVertexNormals();
    parts.push(non);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildGrassTuftGeo() {
  const blades = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(0.45, 0.56, 1, 1);
    const non = g.toNonIndexed();
    g.dispose();
    non.translate(0, 0.24, 0);
    // Taper top verts gently into soft grass blade cluster
    const p = non.attributes.position;
    for (let v = 0; v < p.count; v++) {
      if (p.getY(v) > 0.35) {
        p.setX(v, p.getX(v) * 0.42);
      }
    }
    non.rotateY((i / 3) * Math.PI);
    non.computeVertexNormals();
    blades.push(non);
  }
  const merged = mergeGeometries(blades, false);
  blades.forEach((b) => b.dispose());
  return merged;
}

export class FoliageAndProps {
  constructor(terrain, textures, graphicsConfig) {
    this.terrain = terrain;
    this.textures = textures;
    this.config = graphicsConfig;
    this.treeColliders = []; // { x, z, r }
    this.grassMesh = null;
    this._grassMax = 2600;
    this.pineInstances = null;
    this.oakInstances = null;
    this._pineMax = 0;
    this._oakMax = 0;
  }

  build(parent) {
    const rand = seededRand(4217);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Collect valid scenic tree placements around valley slopes (away from spawn vista cone!)
    const pinePlacements = [];
    const oakPlacements = [];
    const attempts = 780;

    for (let i = 0; i < attempts; i++) {
      const angle = rand() * Math.PI * 2;
      const rad = 22 + Math.sqrt(rand()) * 162;
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (Math.abs(x) > WORLD.halfSize - 12 || Math.abs(z) > WORLD.halfSize - 12) continue;
      if (this.terrain.isExcludedForFoliage(x, z, 2.2)) continue;

      // Keep spawn vista corridor to Millbrook & Aurelia Castle clear
      if (x > -28 && x < 24 && z > -2 && z < 30) continue;
      // Keep direct sightline toward Aurelia castle crest clear
      if (x > 25 && x < 62 && z > -58 && z < -18) continue;

      const y = this.terrain.getTerrainHeight(x, z);
      const n = this.terrain.getTerrainNormal(x, z);
      if (y < 0.7 || n.y < 0.74) continue;

      // Avoid piling trees on top of each other
      let tooClose = false;
      const minSpacing = y > 16 ? 5.2 : 6.2;
      for (const p of pinePlacements) {
        if (Math.hypot(p.x - x, p.z - z) < minSpacing) { tooClose = true; break; }
      }
      if (tooClose) continue;
      for (const p of oakPlacements) {
        if (Math.hypot(p.x - x, p.z - z) < minSpacing) { tooClose = true; break; }
      }
      if (tooClose) continue;

      const scale = 0.85 + rand() * 0.55;
      const rot = rand() * Math.PI * 2;
      const isPine = y > 10 || rand() > 0.42;
      const rec = { x, y, z, scale, rot, shade: 0.84 + rand() * 0.28 };
      if (isPine) pinePlacements.push(rec);
      else oakPlacements.push(rec);

      if (rad < 105) {
        this.treeColliders.push({ x, z, r: 0.55 * scale });
      }
    }

    this._pineMax = pinePlacements.length;
    this._oakMax = oakPlacements.length;

    const trunkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.barkDark,
      map: this.textures.bark,
      roughness: 0.94,
      metalness: 0.0,
    });
    const pineLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });
    const oakLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: true,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.42, 3.6, 6);
    trunkGeo.translate(0, 1.5, 0);
    const pineCanopyGeo = buildPineCanopyGeo();
    const oakCanopyGeo = buildOakCanopyGeo();

    // Instanced canopies & matching per-species trunks + contact AO shadows
    const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePlacements.length);
    pineTrunks.castShadow = true;
    pineTrunks.receiveShadow = true;
    pineTrunks.name = 'forest_pine_trunks';

    const oakTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, oakPlacements.length);
    oakTrunks.castShadow = true;
    oakTrunks.receiveShadow = true;
    oakTrunks.name = 'forest_oak_trunks';

    const pineMesh = new THREE.InstancedMesh(pineCanopyGeo, pineLeafMat, pinePlacements.length);
    pineMesh.castShadow = true;
    pineMesh.receiveShadow = true;
    pineMesh.name = 'forest_pines';

    const oakMesh = new THREE.InstancedMesh(oakCanopyGeo, oakLeafMat, oakPlacements.length);
    oakMesh.castShadow = true;
    oakMesh.receiveShadow = true;
    oakMesh.name = 'forest_oaks';

    const aoGeo = new THREE.PlaneGeometry(5.6, 5.6);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const pineAo = new THREE.InstancedMesh(aoGeo, aoMat, pinePlacements.length);
    pineAo.name = 'forest_pine_ao';
    const oakAo = new THREE.InstancedMesh(aoGeo, aoMat, oakPlacements.length);
    oakAo.name = 'forest_oak_ao';

    const cPineA = new THREE.Color(PALETTE.pineDark);
    const cPineB = new THREE.Color(PALETTE.pineMid);
    const cOakA = new THREE.Color(PALETTE.oakDark);
    const cOakB = new THREE.Color(PALETTE.oakMid);
    const cBirch = new THREE.Color(PALETTE.birchLeaf);

    pinePlacements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.2, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale * 1.1, p.scale);
      dummy.updateMatrix();
      pineTrunks.setMatrixAt(idx, dummy.matrix);
      pineMesh.setMatrixAt(idx, dummy.matrix);
      color.copy(cPineA).lerp(cPineB, (p.shade - 0.84) / 0.28).multiplyScalar(p.shade);
      pineMesh.setColorAt(idx, color);

      dummy.position.set(p.x, p.y + 0.08, p.z);
      dummy.scale.set(p.scale, 1, p.scale);
      dummy.updateMatrix();
      pineAo.setMatrixAt(idx, dummy.matrix);
    });

    oakPlacements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.2, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale * 0.96, p.scale);
      dummy.updateMatrix();
      oakTrunks.setMatrixAt(idx, dummy.matrix);
      oakMesh.setMatrixAt(idx, dummy.matrix);
      const t = rand();
      color.copy(cOakA).lerp(cOakB, t);
      if (t > 0.86) color.lerp(cBirch, 0.55); // Subtle late-summer olive-gold accent
      color.multiplyScalar(p.shade);
      oakMesh.setColorAt(idx, color);

      dummy.position.set(p.x, p.y + 0.08, p.z);
      dummy.scale.set(p.scale * 1.1, 1, p.scale * 1.1);
      dummy.updateMatrix();
      oakAo.setMatrixAt(idx, dummy.matrix);
    });

    pineTrunks.instanceMatrix.needsUpdate = true;
    oakTrunks.instanceMatrix.needsUpdate = true;
    pineMesh.instanceMatrix.needsUpdate = true;
    if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
    oakMesh.instanceMatrix.needsUpdate = true;
    if (oakMesh.instanceColor) oakMesh.instanceColor.needsUpdate = true;
    pineAo.instanceMatrix.needsUpdate = true;
    oakAo.instanceMatrix.needsUpdate = true;

    parent.add(pineTrunks, oakTrunks, pineMesh, oakMesh, pineAo, oakAo);
    this.pineInstances = pineMesh;
    this.oakInstances = oakMesh;
    this.pineTrunks = pineTrunks;
    this.oakTrunks = oakTrunks;
    this.pineAo = pineAo;
    this.oakAo = oakAo;

    // 2. Grounded decorative boulders & riverbank stones (1 draw call)
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.03,
      flatShading: true,
    });
    const rockPositions = [];
    for (let i = 0; i < 160; i++) {
      const a = rand() * Math.PI * 2;
      const r = 10 + Math.sqrt(rand()) * 145;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (this.terrain.isOnRoad(x, z, 2.8)) continue;
      const rx = this.terrain.riverCenterX(z);
      const nearRiver = Math.abs(x - rx) < this.terrain.riverHalfWidth(z) + 3.2;
      if (!nearRiver && this.terrain.isExcludedForFoliage(x, z, 0.5)) continue;
      const y = this.terrain.getTerrainHeight(x, z);
      if (y < -0.6) continue;
      if (!nearRiver && this.terrain.getTerrainNormal(x, z).y < 0.86) continue;
      rockPositions.push({ x, y, z, s: 0.45 + rand() * (nearRiver ? 0.8 : 1.35) });
    }
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    rockMesh.name = 'valley_boulders';
    const cRockA = new THREE.Color(PALETTE.rockCliff);
    const cRockB = new THREE.Color(PALETTE.rockDark);
    rockPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - p.s * 0.48, p.z);
      dummy.rotation.set(rand() * 1.4, rand() * 6.28, rand() * 1.4);
      dummy.scale.set(p.s * (0.9 + rand() * 0.5), p.s * (0.55 + rand() * 0.35), p.s * (0.85 + rand() * 0.45));
      dummy.updateMatrix();
      rockMesh.setMatrixAt(idx, dummy.matrix);
      rockMesh.setColorAt(idx, color.copy(cRockA).lerp(cRockB, rand()));
    });
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    parent.add(rockMesh);

    // 3. Instanced low meadow grass tufts (stripped from roads, buildings, river)
    const grassGeo = buildGrassTuftGeo();
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, this._grassMax);
    grassMesh.receiveShadow = true;
    grassMesh.castShadow = false;
    grassMesh.name = 'meadow_grass';

    const cGrassA = new THREE.Color(PALETTE.grassLow);
    const cGrassB = new THREE.Color(PALETTE.grassDry);
    let placed = 0;
    let tries = 0;
    while (placed < this._grassMax && tries < this._grassMax * 4) {
      tries++;
      const a = rand() * Math.PI * 2;
      const r = 4 + Math.sqrt(rand()) * 92;
      const x = Math.cos(a) * r - 4;
      const z = Math.sin(a) * r + 6;
      if (this.terrain.isExcludedForFoliage(x, z, 0.2)) continue;
      const y = this.terrain.getTerrainHeight(x, z);
      if (y < 0.35 || y > 16) continue;
      const s = 0.65 + rand() * 0.68;
      dummy.position.set(x, y - 0.04, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.75 + rand() * 0.6), s);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(placed, dummy.matrix);
      grassMesh.setColorAt(placed, color.copy(cGrassA).lerp(cGrassB, rand() * 0.72));
      placed++;
    }
    grassMesh.count = Math.min(placed, this.config.preset.grassCount);
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    parent.add(grassMesh);
    this.grassMesh = grassMesh;

    this.applyQualityPreset();
  }

  applyQualityPreset() {
    if (this.grassMesh) {
      this.grassMesh.count = Math.min(this._grassMax, this.config.preset.grassCount);
    }
    const pCount = Math.max(20, Math.floor(this._pineMax * Math.max(0.7, this.config.preset.foliageDensity)));
    const oCount = Math.max(16, Math.floor(this._oakMax * Math.max(0.7, this.config.preset.foliageDensity)));
    if (this.pineInstances) this.pineInstances.count = pCount;
    if (this.pineTrunks) this.pineTrunks.count = pCount;
    if (this.pineAo) this.pineAo.count = pCount;
    if (this.oakInstances) this.oakInstances.count = oCount;
    if (this.oakTrunks) this.oakTrunks.count = oCount;
    if (this.oakAo) this.oakAo.count = oCount;
  }
}
