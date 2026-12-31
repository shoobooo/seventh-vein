import * as THREE from 'three';
import { PALETTE, WORLD } from '../config/GameConstants.js';
import { GeometryBatch } from './GeometryBatch.js';

// Millbrook Village: grounded medieval timber-frame cottages, smithy & forge overhang,
// riverside watermill with rotating wheel, stone arch bridge, village well, cart, fences & lanterns.
// All foundations extend 1.0–1.5m below the lowest terrain corner so zero edges ever float.

export class MillbrookVillage {
  constructor(terrain, textures, structuralImpact) {
    this.terrain = terrain;
    this.textures = textures;
    this.impact = structuralImpact;
    this.waterwheel = null;
    this.forgeLight = null;
    this.emberMat = null;
    this.colliders = []; // { minX, maxX, minZ, maxZ, maxY }
  }

  _makeMaterials() {
    this.emberMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ember,
      emissive: 0xc94f14,
      emissiveIntensity: 1.35,
      roughness: 0.78,
      metalness: 0.0,
    });

    return {
      stone: new THREE.MeshStandardMaterial({
        color: PALETTE.stoneWall,
        map: this.textures.stone,
        roughness: 0.92,
        metalness: 0.02,
      }),
      plinth: new THREE.MeshStandardMaterial({
        color: PALETTE.stonePlinth,
        map: this.textures.stone,
        roughness: 0.95,
        metalness: 0.02,
      }),
      timber: new THREE.MeshStandardMaterial({
        color: PALETTE.timberDark,
        map: this.textures.timber,
        roughness: 0.9,
        metalness: 0.02,
      }),
      timberMid: new THREE.MeshStandardMaterial({
        color: PALETTE.timberMid,
        map: this.textures.timber,
        roughness: 0.89,
        metalness: 0.02,
      }),
      plaster: new THREE.MeshStandardMaterial({
        color: PALETTE.plaster,
        map: this.textures.plaster,
        roughness: 0.95,
        metalness: 0.0,
      }),
      thatch: new THREE.MeshStandardMaterial({
        color: PALETTE.thatch,
        map: this.textures.thatch,
        roughness: 0.96,
        metalness: 0.0,
      }),
      slate: new THREE.MeshStandardMaterial({
        color: PALETTE.slateRoof,
        map: this.textures.slate,
        roughness: 0.86,
        metalness: 0.06,
      }),
      iron: new THREE.MeshStandardMaterial({
        color: PALETTE.iron,
        roughness: 0.42,
        metalness: 0.78,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: PALETTE.steel,
        roughness: 0.28,
        metalness: 0.88,
      }),
      water: new THREE.MeshStandardMaterial({
        color: PALETTE.riverWater,
        roughness: 0.18,
        metalness: 0.15,
      }),
      lantern: new THREE.MeshStandardMaterial({
        color: PALETTE.lanternGlass,
        emissive: 0xc98834,
        emissiveIntensity: 0.9,
        roughness: 0.55,
      }),
      ember: this.emberMat,
    };
  }

  _sampleCornerHeights(x, z, w, d, rotY) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const hw = w * 0.5;
    const hd = d * 0.5;
    const pts = [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
      [0, 0],
    ];
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [lx, lz] of pts) {
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      const y = this.terrain.getTerrainHeight(wx, wz);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minY, maxY };
  }

  _registerCollider(id, name, x, z, w, d, baseY, topY, mat = 'timber', durability = 120) {
    const hw = w * 0.5 + 0.35;
    const hd = d * 0.5 + 0.35;
    this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, maxY: topY });
    this.impact?.register({
      id,
      name,
      zone: 'village',
      mat,
      maxDurability: durability,
      bounds: {
        min: new THREE.Vector3(x - hw, baseY, z - hd),
        max: new THREE.Vector3(x + hw, topY, z + hd),
      },
    });
  }

  _addCottage(batch, opts) {
    const { id, name, x, z, w, d, wallH, rotY = 0, roofType = 'thatch', chimney = true, twoStory = false } = opts;
    const { minY, maxY } = this._sampleCornerHeights(x, z, w, d, rotY);
    // Floor sits slightly above highest slope corner; stone plinth sinks 1.2m below lowest corner
    const floorY = maxY + 0.15;
    const plinthBottom = minY - 1.25;
    const plinthH = floorY - plinthBottom;

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    // Grounded stone foundation plinth
    batch.addBox('plinth', w + 0.35, plinthH, d + 0.35, 0, plinthBottom + plinthH * 0.5, 0, 0, 0, 0, m);

    // Ground floor plaster body
    const f1H = twoStory ? wallH * 0.52 : wallH;
    batch.addBox('plaster', w, f1H, d, 0, floorY + f1H * 0.5, 0, 0, 0, 0, m);

    // Corner oak posts + horizontal sill & plate beams
    const hw = w * 0.5;
    const hd = d * 0.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        batch.addBox('timber', 0.24, f1H + 0.08, 0.24, sx * hw, floorY + f1H * 0.5, sz * hd, 0, 0, 0, m);
      }
    }
    // Mid vertical studs & beams
    batch.addBox('timber', w + 0.16, 0.2, 0.22, 0, floorY + 0.1, hd, 0, 0, 0, m);
    batch.addBox('timber', w + 0.16, 0.2, 0.22, 0, floorY + 0.1, -hd, 0, 0, 0, m);
    batch.addBox('timber', w + 0.16, 0.2, 0.22, 0, floorY + f1H, hd, 0, 0, 0, m);
    batch.addBox('timber', w + 0.16, 0.2, 0.22, 0, floorY + f1H, -hd, 0, 0, 0, m);
    batch.addBox('timber', 0.2, f1H, 0.18, 0, floorY + f1H * 0.5, hd, 0, 0, 0, m);
    batch.addBox('timber', 0.2, f1H, 0.18, 0, floorY + f1H * 0.5, -hd, 0, 0, 0, m);
    // Clean timber framing studs flanking the door & windows (never crossing glass)
    batch.addBox('timber', 0.16, f1H, 0.16, -hw * 0.32, floorY + f1H * 0.5, hd + 0.02, 0, 0, 0, m);
    batch.addBox('timber', 0.16, f1H, 0.16, hw * 0.32, floorY + f1H * 0.5, hd + 0.02, 0, 0, 0, m);

    // Optional jettied second story
    let roofBaseY = floorY + f1H;
    let rw = w;
    let rd = d;
    if (twoStory) {
      const f2H = wallH * 0.5;
      rw = w + 0.55;
      rd = d + 0.55;
      batch.addBox('plaster', rw, f2H, rd, 0, roofBaseY + f2H * 0.5, 0, 0, 0, 0, m);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          batch.addBox('timber', 0.22, f2H + 0.05, 0.22, sx * rw * 0.5, roofBaseY + f2H * 0.5, sz * rd * 0.5, 0, 0, 0, m);
        }
      }
      batch.addBox('timber', rw + 0.14, 0.18, 0.2, 0, roofBaseY + f2H, rd * 0.5, 0, 0, 0, m);
      batch.addBox('timber', rw + 0.14, 0.18, 0.2, 0, roofBaseY + f2H, -rd * 0.5, 0, 0, 0, m);
      roofBaseY += f2H;
    }

    // Wooden door + stone threshold step + shuttered windows (front +Z)
    batch.addBox('timberMid', 1.15, 2.0, 0.14, 0.0, floorY + 1.0, hd + 0.06, 0, 0, 0, m);
    batch.addBox('timber', 1.35, 0.16, 0.22, 0.0, floorY + 2.04, hd + 0.08, 0, 0, 0, m);
    batch.addBox('stone', 1.5, 0.26, 0.7, 0.0, floorY + 0.04, hd + 0.36, 0, 0, 0, m);

    for (const wx of [-w * 0.3, w * 0.3]) {
      batch.addBox('lantern', 0.72, 0.76, 0.08, wx, floorY + 1.55, hd + 0.04, 0, 0, 0, m);
      batch.addBox('timber', 0.9, 0.12, 0.14, wx, floorY + 1.98, hd + 0.08, 0, 0, 0, m);
      batch.addBox('timber', 0.9, 0.12, 0.14, wx, floorY + 1.12, hd + 0.08, 0, 0, 0, m);
      batch.addBox('timberMid', 0.22, 0.82, 0.1, wx - 0.44, floorY + 1.55, hd + 0.07, 0, 0, 0, m);
      batch.addBox('timberMid', 0.22, 0.82, 0.1, wx + 0.44, floorY + 1.55, hd + 0.07, 0, 0, 0, m);
    }

    // Overhanging pitched gable roof + ridge beam
    const ridgeH = rd * 0.54;
    batch.addGableRoof(roofType, rw + 1.1, rd + 1.2, ridgeH, 0, roofBaseY - 0.12, 0, m);
    batch.addBox('timber', rw + 1.25, 0.18, 0.18, 0, roofBaseY + ridgeH - 0.12, 0, 0, 0, 0, m);

    // Gable plaster triangles filled cleanly
    const gverts = new Float32Array([
      rw * 0.5, 0, -rd * 0.5, rw * 0.5, 0, rd * 0.5, rw * 0.5, ridgeH - 0.15, 0,
      -rw * 0.5, 0, rd * 0.5, -rw * 0.5, 0, -rd * 0.5, -rw * 0.5, ridgeH - 0.15, 0,
    ]);
    const gableG = new THREE.BufferGeometry();
    gableG.setAttribute('position', new THREE.BufferAttribute(gverts, 3));
    gableG.computeVertexNormals();
    const gm = new THREE.Matrix4().makeTranslation(0, roofBaseY, 0).premultiply(m);
    batch.add('plaster', gableG, gm);
    gableG.dispose();

    // Stone chimney rising through the roof
    if (chimney) {
      const chH = roofBaseY - plinthBottom + ridgeH + 1.2;
      batch.addBox('stone', 1.1, chH, 1.0, -hw * 0.65, plinthBottom + chH * 0.5, -hd * 0.2, 0, 0, 0, m);
      batch.addBox('plinth', 1.32, 0.26, 1.22, -hw * 0.65, plinthBottom + chH + 0.08, -hd * 0.2, 0, 0, 0, m);
    }

    this.terrain.addExclusion(x, z, Math.max(w, d) * 0.72 + 1.4);
    const colW = Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d;
    const colD = Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d;
    this._registerCollider(id, name, x, z, colW, colD, plinthBottom, roofBaseY + ridgeH, 'plaster', 130);
  }

  _addSmithy(batch, x, z, rotY = -0.35) {
    const w = 9.0;
    const d = 6.2;
    const { minY, maxY } = this._sampleCornerHeights(x, z, w, d, rotY);
    const floorY = maxY + 0.1;
    const plinthBottom = minY - 1.3;
    const plinthH = floorY - plinthBottom;

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    // Wide stone smithy apron sunk deeply into slope
    batch.addBox('plinth', w + 0.8, plinthH, d + 0.8, 0, plinthBottom + plinthH * 0.5, 0, 0, 0, 0, m);

    // Closed rear stone workshop wall + timber frame open forge awning
    batch.addBox('stone', w, 3.3, 0.55, 0, floorY + 1.65, -d * 0.45, 0, 0, 0, m);
    batch.addBox('stone', 0.55, 3.3, d * 0.55, -w * 0.47, floorY + 1.65, -d * 0.18, 0, 0, 0, m);

    // Heavy front oak posts holding the forge canopy
    for (const px of [-w * 0.44, 0, w * 0.44]) {
      batch.addBox('timber', 0.28, 3.4, 0.28, px, floorY + 1.7, d * 0.44, 0, 0, 0, m);
    }
    batch.addBox('timber', w + 0.3, 0.26, 0.3, 0, floorY + 3.35, d * 0.44, 0, 0, 0, m);

    // Pitched slate smithy roof
    batch.addGableRoof('slate', w + 1.3, d + 1.4, 2.7, 0, floorY + 3.25, 0, m);

    // Stone forge hearth, glowing embers, tapering flue chimney
    batch.addBox('stone', 2.4, 1.05, 1.6, -2.5, floorY + 0.52, -1.65, 0, 0, 0, m);
    batch.addBox('ember', 1.45, 0.28, 0.95, -2.5, floorY + 1.12, -1.65, 0, 0, 0, m);
    batch.addBox('stone', 2.0, 4.6, 1.25, -2.5, floorY + 3.85, -2.15, 0, 0, 0, m);
    batch.addBox('plinth', 2.3, 0.26, 1.5, -2.5, floorY + 6.25, -2.15, 0, 0, 0, m);

    // Forged steel anvil on oak block right inside open bay
    batch.addCylinder('timberMid', 0.34, 0.38, 0.72, 8, 1.4, floorY + 0.36, 0.7, 0, 0, 0, m);
    batch.addBox('iron', 0.85, 0.22, 0.34, 1.4, floorY + 0.84, 0.7, 0, 0, 0, m);
    batch.addBox('steel', 0.96, 0.14, 0.36, 1.42, floorY + 1.01, 0.7, 0, 0, 0, m);
    batch.addCone('steel', 0.11, 0.34, 6, 1.98, floorY + 0.99, 0.7, -Math.PI / 2, m);

    // Quench trough
    batch.addBox('timber', 1.3, 0.62, 0.7, 3.0, floorY + 0.31, -0.5, 0, 0, 0, m);
    batch.addBox('water', 1.1, 0.08, 0.5, 3.0, floorY + 0.58, -0.5, 0, 0, 0, m);

    // Dynamic point light (toggled by GraphicsConfig — OFF on Low preset!)
    const lPos = new THREE.Vector3(-2.5, floorY + 2.0, -1.0).applyMatrix4(m);
    this.forgeLight = new THREE.PointLight(0xe67e30, 14, 16, 1.8);
    this.forgeLight.position.copy(lPos);
    this.forgeLight.castShadow = false;
    this.forgeLight.visible = false;

    this.terrain.addExclusion(x, z, 7.2, 6.2);
    this._registerCollider('smithy_main', 'Millbrook Smithy', x, z, w * 0.9, d * 0.9, plinthBottom, floorY + 6.2, 'stone', 180);
  }

  _addWatermill(batch, parent) {
    const z = -6.0;
    const rx = this.terrain.riverCenterX(z);
    const hw = this.terrain.riverHalfWidth(z);
    const x = rx - hw - 4.2;
    const w = 7.4;
    const d = 6.2;
    const rotY = 0.08;
    const { minY, maxY } = this._sampleCornerHeights(x, z, w, d, rotY);
    const floorY = Math.max(maxY + 0.25, 2.4);
    const plinthBottom = Math.min(minY, -1.6) - 0.8;
    const plinthH = floorY - plinthBottom;

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, 0, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    // Heavy riverside stone base extending straight down into the riverbed
    batch.addBox('plinth', w + 0.6, plinthH, d + 0.5, 0, plinthBottom + plinthH * 0.5, 0, 0, 0, 0, m);
    batch.addBox('stone', w, 2.8, d, 0, floorY + 1.4, 0, 0, 0, 0, m);
    batch.addBox('plaster', w + 0.4, 2.4, d + 0.4, 0, floorY + 4.0, 0, 0, 0, 0, m);
    batch.addBox('timber', w + 0.5, 0.2, 0.24, 0, floorY + 2.8, d * 0.5 + 0.2, 0, 0, 0, m);
    batch.addBox('timber', w + 0.5, 0.2, 0.24, 0, floorY + 2.8, -d * 0.5 - 0.2, 0, 0, 0, m);
    batch.addGableRoof('thatch', w + 1.4, d + 1.4, 3.1, 0, floorY + 5.15, 0, m);

    // Wooden sluice spout
    batch.addBox('timberMid', 2.4, 0.35, 1.0, w * 0.5 + 1.1, WORLD.waterLevel + 1.9, 0, 0, 0, -0.1, m);

    // Animated timber waterwheel mounted on the east wall dipping into river
    const wheelGroup = new THREE.Group();
    const wBatch = new GeometryBatch();
    wBatch.addCylinder('timber', 0.24, 0.24, 1.35, 8, 0, 0, 0, 0, 0, Math.PI / 2);
    const spokes = 8;
    const rad = 2.15;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      wBatch.addBox('timberMid', 0.14, rad * 2, 0.14, -0.45, 0, 0, a, 0, 0);
      wBatch.addBox('timberMid', 0.14, rad * 2, 0.14, 0.45, 0, 0, a, 0, 0);
      const py = Math.sin(a) * rad;
      const pz = Math.cos(a) * rad;
      wBatch.addBox('timber', 1.1, 0.42, 0.1, 0, py, pz, -a, 0, 0);
    }
    const rim = new THREE.TorusGeometry(rad - 0.12, 0.1, 6, 16);
    rim.rotateY(Math.PI / 2);
    wBatch.add('timber', rim, new THREE.Matrix4().makeTranslation(-0.45, 0, 0));
    wBatch.add('timber', rim, new THREE.Matrix4().makeTranslation(0.45, 0, 0));
    rim.dispose();

    const wMats = {
      timber: new THREE.MeshStandardMaterial({ color: PALETTE.timberDark, map: this.textures.timber, roughness: 0.9 }),
      timberMid: new THREE.MeshStandardMaterial({ color: PALETTE.timberMid, map: this.textures.timber, roughness: 0.88 }),
    };
    wheelGroup.add(wBatch.buildGroup(wMats, 'waterwheel_mesh'));
    const wheelLocal = new THREE.Vector3(w * 0.5 + 0.95, WORLD.waterLevel + 1.5, 0).applyMatrix4(m);
    wheelGroup.position.copy(wheelLocal);
    wheelGroup.rotation.y = rotY;
    parent.add(wheelGroup);
    this.waterwheel = wheelGroup;

    this.terrain.addExclusion(x, z, 6.2, 5.4);
    this._registerCollider('millbrook_mill', 'Millbrook Watermill', x, z, w, d, plinthBottom, floorY + 7.5, 'stone', 170);
  }

  _addStoneBridge(batch) {
    const b = this.terrain.bridgeBox;
    const angle = -0.19;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(b.x, 0, b.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, angle, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    const segs = 11;
    const span = b.halfLen * 2;
    const segL = span / segs;
    for (let i = 0; i < segs; i++) {
      const u = (i + 0.5) / segs - 0.5;
      const lx = u * span;
      const arch = Math.cos(u * Math.PI) * 0.9;
      const deckY = b.deckY - 0.55 + arch;
      const thickness = i === 0 || i === segs - 1 || i === 1 || i === segs - 2 ? 4.6 : 0.85;
      batch.addBox('stone', segL + 0.08, thickness, b.halfWid * 2, lx, deckY - thickness * 0.5, 0, 0, 0, 0, m);
      // Low stone parapets on both sides
      batch.addBox('plinth', segL + 0.08, 0.92, 0.42, lx, deckY + 0.46, b.halfWid - 0.22, 0, 0, 0, m);
      batch.addBox('plinth', segL + 0.08, 0.92, 0.42, lx, deckY + 0.46, -b.halfWid + 0.22, 0, 0, 0, m);
    }

    // Bridge abutment piers anchored deep in riverbed
    for (const sx of [-1, 1]) {
      batch.addBox('plinth', 2.4, 5.2, b.halfWid * 2 + 0.6, sx * (b.halfLen - 0.6), 0.1, 0, 0, 0, 0, m);
    }

    // Register impact hook (walkable so no solid blocking box in colliders!)
    this.impact?.register({
      id: 'millbrook_bridge',
      name: 'Millbrook Stone Bridge',
      zone: 'village',
      mat: 'stone',
      maxDurability: 260,
      bounds: {
        min: new THREE.Vector3(b.x - b.halfLen, -1, b.z - b.halfWid),
        max: new THREE.Vector3(b.x + b.halfLen, b.deckY + 1.2, b.z + b.halfWid),
      },
    });
  }

  _addWell(batch, x, z) {
    const y = this.terrain.getTerrainHeight(x, z);
    batch.addCylinder('stone', 1.15, 1.22, 1.8, 10, x, y + 0.05, z);
    batch.addCylinder('water', 0.85, 0.85, 0.12, 8, x, y + 0.45, z);
    batch.addBox('timber', 0.18, 2.2, 0.18, x - 0.95, y + 1.8, z);
    batch.addBox('timber', 0.18, 2.2, 0.18, x + 0.95, y + 1.8, z);
    batch.addGableRoof('thatch', 2.7, 2.0, 0.95, x, y + 2.75, z);
    batch.addCylinder('timberMid', 0.08, 0.08, 1.8, 6, x, y + 1.95, z, 0, 0, Math.PI / 2);

    this.terrain.addExclusion(x, z, 2.4);
    this._registerCollider('village_well', 'Village Well', x, z, 2.3, 2.3, y - 0.8, y + 3.6, 'stone', 110);
  }

  _addLanternPost(batch, x, z) {
    const y = this.terrain.getTerrainHeight(x, z);
    batch.addBox('timber', 0.18, 3.8, 0.18, x, y + 1.35, z);
    batch.addBox('timber', 0.9, 0.14, 0.14, x + 0.35, y + 3.15, z);
    batch.addBox('iron', 0.36, 0.12, 0.36, x + 0.68, y + 2.98, z);
    batch.addBox('lantern', 0.28, 0.38, 0.28, x + 0.68, y + 2.72, z);
    batch.addBox('iron', 0.36, 0.1, 0.36, x + 0.68, y + 2.48, z);
    this.terrain.addExclusion(x, z, 1.0);
  }

  _addFenceRun(batch, points) {
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      const y = this.terrain.getTerrainHeight(x, z);
      batch.addBox('timber', 0.16, 1.35, 0.16, x, y + 0.42, z);
      if (i < points.length - 1) {
        const [nx, nz] = points[i + 1];
        const ny = this.terrain.getTerrainHeight(nx, nz);
        const mx = (x + nx) * 0.5;
        const mz = (z + nz) * 0.5;
        const my = (y + ny) * 0.5;
        const len = Math.hypot(nx - x, nz - z);
        const ry = Math.atan2(nx - x, nz - z);
        const slope = Math.atan2(ny - y, len);
        batch.addBox('timberMid', 0.08, 0.12, len, mx, my + 0.5, mz, -slope, ry, 0);
        batch.addBox('timberMid', 0.08, 0.12, len, mx, my + 0.9, mz, -slope, ry, 0);
      }
    }
  }

  _addWoodCart(batch, x, z, rotY = 0.5) {
    const y = this.terrain.getTerrainHeight(x, z);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    batch.addBox('timberMid', 1.6, 0.5, 2.5, 0, 0.85, 0, 0, 0, 0, m);
    batch.addBox('timber', 1.85, 0.12, 0.14, 0, 0.52, 0, 0, 0, 0, m);
    batch.addCylinder('timber', 0.55, 0.55, 0.14, 10, -0.92, 0.52, 0, 0, 0, Math.PI / 2, m);
    batch.addCylinder('timber', 0.55, 0.55, 0.14, 10, 0.92, 0.52, 0, 0, 0, Math.PI / 2, m);
    batch.addBox('timber', 0.1, 0.1, 1.5, -0.45, 0.62, 1.8, 0.16, 0, 0, m);
    batch.addBox('timber', 0.1, 0.1, 1.5, 0.45, 0.62, 1.8, 0.16, 0, 0, m);
    this.terrain.addExclusion(x, z, 1.8);
  }

  build(parent) {
    const batch = new GeometryBatch();
    const mats = this._makeMaterials();

    // Cottages & Guild Hall framing Millbrook lane
    this._addCottage(batch, {
      id: 'cottage_west',
      name: 'Cooper Cottage',
      x: -29, z: 7, w: 6.4, d: 5.0, wallH: 3.1, rotY: 0.45, roofType: 'thatch',
    });
    this._addCottage(batch, {
      id: 'millbrook_inn',
      name: 'The Ironstone Inn',
      x: -11, z: -2, w: 9.2, d: 6.4, wallH: 5.4, rotY: -0.25, roofType: 'slate', twoStory: true,
    });
    this._addCottage(batch, {
      id: 'cottage_north',
      name: 'Woodcutter House',
      x: -32, z: -18, w: 6.2, d: 5.2, wallH: 3.0, rotY: 1.15, roofType: 'thatch',
    });
    this._addCottage(batch, {
      id: 'cottage_east_bank',
      name: 'River Tollhouse',
      x: 34, z: -5, w: 6.6, d: 5.0, wallH: 3.2, rotY: -0.75, roofType: 'slate',
    });
    this._addCottage(batch, {
      id: 'cottage_south',
      name: 'Tanner Shed',
      x: -19, z: 32, w: 5.8, d: 4.8, wallH: 2.9, rotY: 2.75, roofType: 'thatch',
    });

    // Smithy right along the main vista from spawn
    this._addSmithy(batch, -5.5, 22.5, -0.32);

    // Watermill + arched stone bridge + well + props
    this._addWatermill(batch, parent);
    this._addStoneBridge(batch);
    this._addWell(batch, -13.5, 11.2);
    this._addWoodCart(batch, -16.2, 23.0, 0.72);
    this._addWoodCart(batch, 28.5, 9.2, -0.9);

    // Emissive-only warm lanterns along the village lane & bridge approaches
    this._addLanternPost(batch, -19.5, 16.0);
    this._addLanternPost(batch, -7.2, 16.2);
    this._addLanternPost(batch, 2.5, 10.6);
    this._addLanternPost(batch, 20.5, 8.8);
    this._addLanternPost(batch, -16.2, -5.2);

    // Split-rail pasture fences
    this._addFenceRun(batch, [[-37, 13], [-34, 17], [-30, 21], [-26, 25]]);
    this._addFenceRun(batch, [[-21, -10], [-19, -15], [-16, -20], [-12, -23]]);
    this._addFenceRun(batch, [[27, 13], [29, 17], [31, 21]]);

    const villageGroup = batch.buildGroup(mats, 'millbrook_village');
    parent.add(villageGroup);

    if (this.forgeLight) {
      parent.add(this.forgeLight);
    }

    return villageGroup;
  }

  update(time, dynamicForgeLight) {
    if (this.waterwheel) {
      this.waterwheel.rotation.x = time * 0.58;
    }
    const flicker = 0.88 + Math.sin(time * 7.3) * 0.08 + Math.sin(time * 13.1) * 0.04;
    if (this.emberMat) {
      this.emberMat.emissiveIntensity = 1.25 * flicker;
    }
    if (this.forgeLight) {
      this.forgeLight.visible = Boolean(dynamicForgeLight);
      if (dynamicForgeLight) {
        this.forgeLight.intensity = 14 * flicker;
      }
    }
  }
}
