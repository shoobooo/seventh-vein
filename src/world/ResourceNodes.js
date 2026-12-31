import * as THREE from 'three';
import { ORE_TIERS, PALETTE } from '../config/GameConstants.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Interactive resource nodes:
// 1. Rock outcrops with embedded, glinting 4-tier ore seams (Impure / Standard / Fine / Pure).
//    Subtle mineral seams flush in rock — zero blinding white spikes.
// 2. Harvestable trees for height-pivot tree felling (rendered in 2 instanced meshes while standing!).

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildHarvestPineCrown() {
  const parts = [];
  const tiers = [
    { r: 2.05, h: 2.6, y: 1.0 },
    { r: 1.6, h: 2.4, y: 2.4 },
    { r: 1.05, h: 2.2, y: 3.7 },
  ];
  for (const t of tiers) {
    const g = new THREE.ConeGeometry(t.r, t.h, 7).toNonIndexed();
    g.translate(0, t.y, 0);
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export class ResourceNodes {
  constructor(terrain, textures) {
    this.terrain = terrain;
    this.textures = textures;
    this.oreNodes = [];
    this.trees = [];
    this.colliders = [];

    this._seamMeshes = [];
    this._trunkInst = null;
    this._crownInst = null;
    this._dummy = new THREE.Object3D();
    this._zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    this._fallingGroup = null;
    this._stumpGroup = null;
  }

  build(parent) {
    this._fallingGroup = new THREE.Group();
    this._fallingGroup.name = 'falling_trees';
    this._stumpGroup = new THREE.Group();
    this._stumpGroup.name = 'tree_stumps';
    parent.add(this._fallingGroup, this._stumpGroup);

    this._buildOreOutcrops(parent);
    this._buildHarvestableTrees(parent);
  }

  _buildOreOutcrops(parent) {
    const rand = seededRand(8821);
    // Carefully placed outcrops: 2 close to Millbrook for immediate testing,
    // several near the east riverbank, and rich veins in the quarry terrace!
    const specs = [
      // Close to spawn / forge yard for immediate tactile mining
      { x: -12.5, z: 27.5, tier: 0, s: 1.15 },
      { x: -2.0, z: 29.8, tier: 1, s: 1.25 },
      // East riverbank outcrops just across the stone arch bridge
      { x: 24.5, z: 14.5, tier: 1, s: 1.3 },
      { x: 22.8, z: -13.5, tier: 2, s: 1.4 },
      { x: 38.2, z: 20.4, tier: 0, s: 1.15 },
      // Quarry terrace veins (all 4 tiers including Pure Seventh Vein!)
      { x: 32.5, z: 36.2, tier: 1, s: 1.45 },
      { x: 38.8, z: 42.0, tier: 2, s: 1.5 },
      { x: 29.5, z: 48.2, tier: 2, s: 1.35 },
      { x: 39.2, z: 51.0, tier: 3, s: 1.55 },
      { x: 44.5, z: 34.0, tier: 3, s: 1.4 },
      // Northern ridge path toward castle bluff
      { x: 49.0, z: -20.5, tier: 2, s: 1.35 },
      { x: 56.5, z: -38.0, tier: 3, s: 1.5 },
    ];

    const hostGeo = new THREE.DodecahedronGeometry(1.18, 0);
    // Stretch & flatten bottom skirt deeply so outcrops anchor into sloped terrain
    const hp = hostGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const y = hp.getY(i);
      if (y < 0) hp.setY(i, y * 1.15);
    }
    hostGeo.computeVertexNormals();

    const hostMat = new THREE.MeshStandardMaterial({
      color: 0x5c5952,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const hostInst = new THREE.InstancedMesh(hostGeo, hostMat, specs.length);
    hostInst.castShadow = true;
    hostInst.receiveShadow = true;
    hostInst.name = 'ore_outcrop_hosts';

    // Embedded low-relief mineral seam shard (never tall white spikes)
    const seamGeo = new THREE.BoxGeometry(0.46, 0.2, 0.34);
    const tierBuckets = ORE_TIERS.map(() => []);

    specs.forEach((sp, i) => {
      const y = this.terrain.getTerrainHeight(sp.x, sp.z);
      const rotY = rand() * Math.PI * 2;
      this._dummy.position.set(sp.x, y + sp.s * 0.22, sp.z);
      this._dummy.rotation.set((rand() - 0.5) * 0.16, rotY, (rand() - 0.5) * 0.16);
      this._dummy.scale.set(sp.s * 1.18, sp.s * 0.88, sp.s * 0.98);
      this._dummy.updateMatrix();
      hostInst.setMatrixAt(i, this._dummy.matrix);

      const tier = ORE_TIERS[sp.tier];
      const seamIndices = [];
      const seamCount = 4 + sp.tier;
      for (let k = 0; k < seamCount; k++) {
        const ang = rotY + (k / seamCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
        const rad = sp.s * (0.76 + rand() * 0.12);
        const sy = y + sp.s * (0.28 + rand() * 0.42);
        const sx = sp.x + Math.cos(ang) * rad;
        const sz = sp.z + Math.sin(ang) * rad;
        seamIndices.push(tierBuckets[sp.tier].length);
        tierBuckets[sp.tier].push({
          x: sx,
          y: sy,
          z: sz,
          ry: -ang,
          rx: (rand() - 0.5) * 0.65,
          rz: (rand() - 0.5) * 0.55,
          scale: (0.7 + rand() * 0.45) * (0.85 + sp.tier * 0.08),
        });
      }

      this.oreNodes.push({
        id: `ore_${i}`,
        index: i,
        tierIndex: sp.tier,
        tier,
        x: sp.x,
        y: y + sp.s * 0.4,
        baseY: y,
        z: sp.z,
        radius: 1.25 * sp.s,
        scale: sp.s,
        maxHp: tier.hits,
        hp: tier.hits,
        depleted: false,
        respawnTimer: 0,
        seamIndices,
      });

      this.terrain.addExclusion(sp.x, sp.z, sp.s * 2.1);
      this.colliders.push({ x: sp.x, z: sp.z, r: 0.95 * sp.s });
    });

    hostInst.instanceMatrix.needsUpdate = true;
    parent.add(hostInst);

    // One InstancedMesh per purity tier = 4 draw calls total for all glowing/metallic veins!
    ORE_TIERS.forEach((tier, tierIdx) => {
      const list = tierBuckets[tierIdx];
      const mat = new THREE.MeshStandardMaterial({
        color: tier.color,
        emissive: tier.emissive,
        emissiveIntensity: tier.emissiveIntensity,
        roughness: tier.roughness,
        metalness: tier.metalness,
        flatShading: true,
      });
      const inst = new THREE.InstancedMesh(seamGeo, mat, Math.max(1, list.length));
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.name = `ore_seams_${tier.id}`;
      list.forEach((s, idx) => {
        this._dummy.position.set(s.x, s.y, s.z);
        this._dummy.rotation.set(s.rx, s.ry, s.rz);
        this._dummy.scale.setScalar(s.scale);
        this._dummy.updateMatrix();
        inst.setMatrixAt(idx, this._dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      parent.add(inst);
      this._seamMeshes.push({ mesh: inst, list, mat });
    });
  }

  _buildHarvestableTrees(parent) {
    const rand = seededRand(5513);
    // Dedicated harvestable pines near Millbrook lane & across river for immediate felling
    const rawSpots = [
      [-31, 20], [-36, 26], [-29, 34], [-13, 35], [-1, 37],
      [-23, -12], [-27, -2], [-3, -14], [-7, -24], [-15, -28],
      [25, 22], [23, 31], [19, 39], [39, 4], [43, -16],
      [48, -11], [28, -24], [34, -27], [46, 12], [50, 26],
      [-39, 4], [-42, 16], [-37, -12], [-44, -2],
    ];
    const spots = rawSpots.filter(([x, z]) => !this.terrain.isExcludedForFoliage(x, z, 2.2));

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 4.2, 7);
    trunkGeo.translate(0, 2.1, 0);
    const crownGeo = buildHarvestPineCrown();

    this._trunkMat = new THREE.MeshStandardMaterial({
      color: PALETTE.barkDark,
      map: this.textures.bark,
      roughness: 0.94,
    });
    this._crownMat = new THREE.MeshStandardMaterial({
      color: PALETTE.pineMid,
      roughness: 0.94,
      flatShading: true,
    });
    this._cutCapMat = new THREE.MeshStandardMaterial({
      color: PALETTE.timberFreshCut,
      roughness: 0.88,
    });

    this._trunkInst = new THREE.InstancedMesh(trunkGeo, this._trunkMat, spots.length);
    this._trunkInst.castShadow = true;
    this._trunkInst.receiveShadow = true;
    this._trunkInst.name = 'harvest_tree_trunks';

    this._crownInst = new THREE.InstancedMesh(crownGeo, this._crownMat, spots.length);
    this._crownInst.castShadow = true;
    this._crownInst.receiveShadow = true;
    this._crownInst.name = 'harvest_tree_crowns';

    spots.forEach(([x, z], idx) => {
      const y = this.terrain.getTerrainHeight(x, z);
      const scale = 0.92 + rand() * 0.28;
      const rot = rand() * Math.PI * 2;
      const trunkH = 4.2 * scale;

      this._dummy.position.set(x, y - 0.1, z);
      this._dummy.rotation.set(0, rot, 0);
      this._dummy.scale.set(scale, scale, scale);
      this._dummy.updateMatrix();
      this._trunkInst.setMatrixAt(idx, this._dummy.matrix);

      this._dummy.position.set(x, y + 2.4 * scale, z);
      this._dummy.rotation.set(0, rot, 0);
      this._dummy.scale.set(scale, scale, scale);
      this._dummy.updateMatrix();
      this._crownInst.setMatrixAt(idx, this._dummy.matrix);

      const collider = { x, z, r: 0.48 * scale };
      this.colliders.push(collider);
      this.terrain.addExclusion(x, z, 2.2);

      this.trees.push({
        id: `tree_${idx}`,
        index: idx,
        x,
        z,
        baseY: y,
        scale,
        rot,
        trunkHeight: trunkH,
        radius: 0.42 * scale,
        maxHp: 3,
        hp: 3,
        state: 'standing', // standing | falling | felled
        cutY: 1.0,
        collider,
        stumpObj: null,
        fallingObj: null,
        fallAngle: 0,
        fallVel: 0,
        fallDir: new THREE.Vector3(1, 0, 0),
        bounced: false,
      });
    });

    this._trunkInst.instanceMatrix.needsUpdate = true;
    this._crownInst.instanceMatrix.needsUpdate = true;
    parent.add(this._trunkInst, this._crownInst);
  }

  // Deplete ore node seams visually (rock host remains grounded)
  setOreDepleted(node, depleted) {
    node.depleted = depleted;
    const bucket = this._seamMeshes[node.tierIndex];
    if (!bucket) return;
    for (const seamIdx of node.seamIndices) {
      if (depleted) {
        bucket.mesh.setMatrixAt(seamIdx, this._zeroMatrix);
      } else {
        const s = bucket.list[seamIdx];
        this._dummy.position.set(s.x, s.y, s.z);
        this._dummy.rotation.set(s.rx, s.ry, s.rz);
        this._dummy.scale.setScalar(s.scale);
        this._dummy.updateMatrix();
        bucket.mesh.setMatrixAt(seamIdx, this._dummy.matrix);
      }
    }
    bucket.mesh.instanceMatrix.needsUpdate = true;
  }

  // Height-pivot felling: splits the trunk cleanly at cutHeightAboveGround
  fellTree(tree, cutYWorld, playerPos, onGroundImpact) {
    if (tree.state !== 'standing') return;
    tree.state = 'falling';
    const relCut = THREE.MathUtils.clamp(cutYWorld - tree.baseY, 0.55, 2.15);
    tree.cutY = relCut;

    // Hide standing instanced trunk & crown
    this._trunkInst.setMatrixAt(tree.index, this._zeroMatrix);
    this._crownInst.setMatrixAt(tree.index, this._zeroMatrix);
    this._trunkInst.instanceMatrix.needsUpdate = true;
    this._crownInst.instanceMatrix.needsUpdate = true;

    // Direction away from player swing
    const dir = new THREE.Vector3(tree.x - playerPos.x, 0, tree.z - playerPos.z);
    if (dir.lengthSq() < 0.001) dir.set(1, 0, 0);
    dir.normalize();
    tree.fallDir.copy(dir);

    // Taper radius at exact cut height
    const rBot = 0.34 * tree.scale;
    const rTop = 0.18 * tree.scale;
    const tCut = Math.min(1, relCut / tree.trunkHeight);
    const rCut = THREE.MathUtils.lerp(rBot, rTop, tCut);

    // 1. Grounded stump with pale heartwood cut cap
    const stump = new THREE.Group();
    const stumpGeo = new THREE.CylinderGeometry(rCut, rBot * 1.04, relCut + 0.15, 7);
    stumpGeo.translate(0, (relCut - 0.15) * 0.5, 0);
    const stumpMesh = new THREE.Mesh(stumpGeo, this._trunkMat);
    stumpMesh.castShadow = true;
    stumpMesh.receiveShadow = true;

    const capGeo = new THREE.CircleGeometry(rCut * 0.96, 7);
    capGeo.rotateX(-Math.PI / 2);
    const capMesh = new THREE.Mesh(capGeo, this._cutCapMat);
    capMesh.position.y = relCut + 0.01;
    stump.add(stumpMesh, capMesh);
    stump.position.set(tree.x, tree.baseY, tree.z);
    this._stumpGroup.add(stump);
    tree.stumpObj = stump;

    // 2. Falling upper log + canopy pivoted precisely at (tree.x, tree.baseY + relCut, tree.z)
    const upperH = Math.max(2.0, tree.trunkHeight - relCut);
    const pivot = new THREE.Group();
    pivot.position.set(tree.x, tree.baseY + relCut, tree.z);

    const upperGeo = new THREE.CylinderGeometry(rTop, rCut, upperH, 7);
    upperGeo.translate(0, upperH * 0.5, 0);
    const upperTrunk = new THREE.Mesh(upperGeo, this._trunkMat);
    upperTrunk.castShadow = true;
    upperTrunk.receiveShadow = true;

    const bottomCapGeo = new THREE.CircleGeometry(rCut * 0.96, 7);
    bottomCapGeo.rotateX(Math.PI / 2);
    const bottomCap = new THREE.Mesh(bottomCapGeo, this._cutCapMat);
    bottomCap.position.y = 0.01;

    const crownMesh = new THREE.Mesh(buildHarvestPineCrown(), this._crownMat);
    crownMesh.scale.setScalar(tree.scale);
    crownMesh.position.y = 2.4 * tree.scale - relCut;
    crownMesh.castShadow = true;
    crownMesh.receiveShadow = true;

    pivot.add(upperTrunk, bottomCap, crownMesh);
    // Align local +Z with fall direction so rotating +X falls away from player
    pivot.rotation.y = Math.atan2(dir.x, dir.z);
    this._fallingGroup.add(pivot);
    tree.fallingObj = pivot;
    tree.fallAngle = 0;
    tree.fallVel = 0.25;
    tree.bounced = false;
    tree.onGroundImpact = onGroundImpact;
    // Shrink collider to stump so player can walk past fallen trunk later
    tree.collider.r = 0.36;
  }

  update(dt, time) {
    // Respawn depleted ore veins after 45s so the quarry stays playable
    for (const node of this.oreNodes) {
      if (node.depleted) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.hp = node.maxHp;
          this.setOreDepleted(node, false);
        }
      }
    }

    // Subtle glint modulation on Pure Seventh Vein tier (never blinding!)
    const pureBucket = this._seamMeshes[3];
    if (pureBucket?.mat) {
      pureBucket.mat.emissiveIntensity = 0.18 + Math.sin(time * 2.2) * 0.06;
    }

    // Physics update for falling trees
    for (const tree of this.trees) {
      if (tree.state !== 'falling' || !tree.fallingObj) continue;
      // Gravity torque accelerates tilt
      tree.fallVel += Math.max(0.8, Math.sin(tree.fallAngle + 0.18) * 6.8) * dt;
      tree.fallAngle += tree.fallVel * dt;

      const targetAngle = Math.PI * 0.495;
      if (tree.fallAngle >= targetAngle) {
        tree.fallAngle = targetAngle;
        if (!tree.bounced) {
          tree.bounced = true;
          tree.fallVel = -tree.fallVel * 0.22;
          const impactPt = new THREE.Vector3(
            tree.x + tree.fallDir.x * 3.8,
            tree.baseY + 0.5,
            tree.z + tree.fallDir.z * 3.8
          );
          if (tree.onGroundImpact) tree.onGroundImpact(impactPt, tree);
        } else if (Math.abs(tree.fallVel) < 0.25) {
          tree.state = 'felled';
        }
      }
      tree.fallingObj.rotation.x = tree.fallAngle;
    }
  }
}
