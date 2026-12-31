import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';
import { GeometryBatch } from './GeometryBatch.js';

// Aurelia Castle overlook perched on the rocky NE limestone bluff.
// Batched into 4–5 draw calls with StructuralImpact hooks tagged zone: 'royal'.

export class AureliaCastle {
  constructor(terrain, textures, structuralImpact) {
    this.terrain = terrain;
    this.textures = textures;
    this.impact = structuralImpact;
    this.colliders = [];
  }

  build(parent) {
    const cx = this.terrain.castlePlateau.x;
    const cz = this.terrain.castlePlateau.z;
    const baseY = this.terrain.castlePlateau.y;
    const rotY = -0.58; // Angled toward Millbrook valley so gatehouse & towers read cleanly

    const batch = new GeometryBatch();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, baseY, cz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)),
      new THREE.Vector3(1, 1, 1)
    );

    const mats = {
      royal: new THREE.MeshStandardMaterial({
        color: PALETTE.stoneRoyal,
        map: this.textures.stone,
        roughness: 0.9,
        metalness: 0.03,
      }),
      trim: new THREE.MeshStandardMaterial({
        color: PALETTE.stoneTrim,
        map: this.textures.stone,
        roughness: 0.93,
        metalness: 0.02,
      }),
      slate: new THREE.MeshStandardMaterial({
        color: PALETTE.slateRoof,
        map: this.textures.slate,
        roughness: 0.85,
        metalness: 0.08,
      }),
      timber: new THREE.MeshStandardMaterial({
        color: PALETTE.timberDark,
        roughness: 0.9,
      }),
      banner: new THREE.MeshStandardMaterial({
        color: PALETTE.bannerRoyal,
        roughness: 0.92,
        side: THREE.DoubleSide,
      }),
      gold: new THREE.MeshStandardMaterial({
        color: PALETTE.bannerTrim,
        roughness: 0.55,
        metalness: 0.45,
      }),
    };

    const cw = 26;
    const cd = 22;
    const hw = cw * 0.5;
    const hd = cd * 0.5;

    // Deep battered stone terrace sunk 8m into the rocky bluff (zero floating!)
    batch.addBox('trim', cw + 3.2, 8.6, cd + 3.2, 0, -4.0, 0, 0, 0, 0, m);

    // Outer curtain walls
    const wallH = 8.2;
    batch.addBox('royal', cw, wallH, 1.8, 0, wallH * 0.5, -hd, 0, 0, 0, m);
    batch.addBox('royal', 1.8, wallH, cd, -hw, wallH * 0.5, 0, 0, 0, 0, m);
    batch.addBox('royal', 1.8, wallH, cd, hw, wallH * 0.5, 0, 0, 0, 0, m);
    // Front curtain wall split around gatehouse
    batch.addBox('royal', cw * 0.34, wallH, 1.8, -hw + cw * 0.17, wallH * 0.5, hd, 0, 0, 0, m);
    batch.addBox('royal', cw * 0.34, wallH, 1.8, hw - cw * 0.17, wallH * 0.5, hd, 0, 0, 0, m);

    // Battlements (merlons) along curtain walls
    for (let x = -hw + 1.5; x <= hw - 1.5; x += 2.6) {
      batch.addBox('trim', 1.1, 1.3, 0.7, x, wallH + 0.65, -hd + 0.55, 0, 0, 0, m);
      if (Math.abs(x) > 4.2) {
        batch.addBox('trim', 1.1, 1.3, 0.7, x, wallH + 0.65, hd + 0.55, 0, 0, 0, m);
      }
    }

    // Four corner round watchtowers with conical slate roofs
    const towerCorners = [
      [-hw, -hd, 14.5, 3.1],
      [hw, -hd, 14.5, 3.1],
      [-hw, hd, 12.8, 2.9],
      [hw, hd, 12.8, 2.9],
    ];
    for (const [tx, tz, th, tr] of towerCorners) {
      batch.addCylinder('royal', tr * 0.94, tr * 1.06, th + 5.0, 10, tx, (th - 5.0) * 0.5, tz, 0, 0, 0, m);
      batch.addCylinder('trim', tr * 1.08, tr * 1.02, 1.1, 10, tx, th + 0.3, tz, 0, 0, 0, m);
      batch.addCone('slate', tr * 1.24, 5.4, 10, tx, th + 3.4, tz, 0, m);
      // Pole finial
      batch.addCylinder('gold', 0.08, 0.08, 1.6, 5, tx, th + 6.6, tz, 0, 0, 0, m);
    }

    // Twin-tower gatehouse facing the valley
    for (const sx of [-3.6, 3.6]) {
      batch.addBox('royal', 3.4, 11.8, 4.2, sx, 5.9, hd + 0.6, 0, 0, 0, m);
      batch.addBox('trim', 3.8, 0.85, 4.6, sx, 11.8, hd + 0.6, 0, 0, 0, m);
    }
    batch.addBox('royal', 4.6, 6.2, 3.4, 0, 8.2, hd + 0.5, 0, 0, 0, m);
    batch.addBox('timber', 3.8, 4.8, 0.4, 0, 2.4, hd - 0.1, 0, 0, 0, m);

    // Tall central Aurelia Keep with pitched slate roof & banners
    const kw = 10.5;
    const kd = 9.0;
    const kh = 21.5;
    batch.addBox('royal', kw, kh + 4.0, kd, 0.5, (kh - 4.0) * 0.5, -2.5, 0, 0, 0, m);
    batch.addBox('trim', kw + 0.8, 1.1, kd + 0.8, 0.5, kh + 0.2, -2.5, 0, 0, 0, m);
    batch.addGableRoof('slate', kw + 1.4, kd + 1.5, 5.2, 0.5, kh + 0.5, -2.5, m);

    // Keep royal flagpole & crimson-gold banner
    batch.addCylinder('timber', 0.1, 0.13, 5.5, 6, 0.5, kh + 7.6, -2.5, 0, 0, 0, m);
    batch.addBox('banner', 3.4, 1.5, 0.08, 2.25, kh + 9.4, -2.5, 0, 0, 0, m);
    batch.addBox('gold', 3.4, 0.22, 0.1, 2.25, kh + 9.4, -2.5, 0, 0, 0, m);
    // Flanking hanging banners on gatehouse
    batch.addBox('banner', 1.15, 3.4, 0.08, -3.6, 8.2, hd + 2.75, 0, 0, 0, m);
    batch.addBox('banner', 1.15, 3.4, 0.08, 3.6, 8.2, hd + 2.75, 0, 0, 0, m);

    const group = batch.buildGroup(mats, 'aurelia_castle');
    parent.add(group);

    // Collider & Royal StructuralImpact tag
    const pad = 14.5;
    this.colliders.push({ minX: cx - pad, maxX: cx + pad, minZ: cz - pad, maxZ: cz + pad, maxY: baseY + kh });
    this.impact?.register({
      id: 'aurelia_castle_keep',
      name: 'Aurelia Castle',
      zone: 'royal',
      mat: 'stone',
      maxDurability: 500,
      bounds: {
        min: new THREE.Vector3(cx - pad, baseY - 6, cz - pad),
        max: new THREE.Vector3(cx + pad, baseY + kh + 6, cz + pad),
      },
    });

    this.terrain.addExclusion(cx, cz, 23);
    return group;
  }
}
