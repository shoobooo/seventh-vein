import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';

// Tactile First-Person viewmodel with 4-way swing arcs (overhead, left, right, thrust),
// subtle idle breathing, and walk sway.

export class FirstPersonViewmodel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.name = 'fp_viewmodel';
    this.root.position.set(0.36, -0.32, -0.58);
    this.camera.add(this.root);

    const handleMat = new THREE.MeshStandardMaterial({ color: PALETTE.timberMid, roughness: 0.88 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: PALETTE.boots, roughness: 0.92 });
    const ironMat = new THREE.MeshStandardMaterial({ color: PALETTE.iron, roughness: 0.42, metalness: 0.8 });
    const steelMat = new THREE.MeshStandardMaterial({ color: PALETTE.steel, roughness: 0.25, metalness: 0.88 });
    const skinMat = new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.84 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: PALETTE.tunic, roughness: 0.94 });

    // Forearm / gloved hand base
    this.armGroup = new THREE.Group();
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.34), sleeveMat);
    forearm.position.set(0.02, -0.06, 0.2);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.11), skinMat);
    hand.position.set(0, -0.02, 0.0);
    this.armGroup.add(forearm, hand);
    this.root.add(this.armGroup);

    // Pickaxe mesh
    this.pickGroup = new THREE.Group();
    const pHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.84, 7), handleMat);
    pHaft.position.y = 0.25;
    const pGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.16, 7), wrapMat);
    pGrip.position.y = 0.0;
    const pCollar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.1), ironMat);
    pCollar.position.y = 0.62;
    const pTipF = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.29, 5), steelMat);
    pTipF.rotation.x = -Math.PI * 0.56;
    pTipF.position.set(0, 0.6, -0.17);
    const pTipB = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 5), ironMat);
    pTipB.rotation.x = Math.PI * 0.54;
    pTipB.position.set(0, 0.62, 0.14);
    this.pickGroup.add(pHaft, pGrip, pCollar, pTipF, pTipB);
    this.pickGroup.rotation.set(0.16, 0.1, 0.14);
    this.root.add(this.pickGroup);

    // Felling axe mesh
    this.axeGroup = new THREE.Group();
    const aHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.86, 7), handleMat);
    aHaft.position.y = 0.24;
    const aGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 7), wrapMat);
    aGrip.position.y = 0.0;
    const aCollar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.09), ironMat);
    aCollar.position.y = 0.61;
    const aBody = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.18, 0.22), ironMat);
    aBody.position.set(0, 0.6, -0.12);
    const aEdge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.23, 0.07), steelMat);
    aEdge.position.set(0, 0.6, -0.24);
    this.axeGroup.add(aHaft, aGrip, aCollar, aBody, aEdge);
    this.axeGroup.rotation.set(0.14, 0.12, 0.14);
    this.axeGroup.visible = false;
    this.root.add(this.axeGroup);

    this.basePos = new THREE.Vector3(0.36, -0.32, -0.58);
    this.setTool('pickaxe');
  }

  setTool(toolId) {
    this.pickGroup.visible = toolId === 'pickaxe';
    this.axeGroup.visible = toolId === 'axe';
    this.basePos.set(toolId === 'hands' ? 0.3 : 0.36, toolId === 'hands' ? -0.3 : -0.32, -0.58);
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  update(time, speed, swingState) {
    if (!this.root.visible) return;
    const moveAmt = Math.min(1, speed / 5.5);
    const bobX = Math.sin(time * 7.8) * 0.016 * moveAmt;
    const bobY = Math.abs(Math.cos(time * 7.8)) * 0.018 * moveAmt + Math.sin(time * 1.8) * 0.004;

    let ox = 0;
    let oy = 0;
    let oz = 0;
    let rx = 0;
    let ry = 0;
    let rz = 0;

    if (swingState.active) {
      const p = swingState.progress; // 0 -> 1
      // Fast strike phase (0.28..0.55) with anticipation (0..0.28) and smooth recovery (0.55..1.0)
      let e = 0;
      if (p < 0.28) {
        e = -Math.sin((p / 0.28) * Math.PI * 0.5) * 0.36; // Wind-up back
      } else if (p < 0.54) {
        const s = (p - 0.28) / 0.26;
        e = -0.36 + (s * s * (3 - 2 * s)) * 1.36; // Snap to 1.0
      } else {
        const r = (p - 0.54) / 0.46;
        e = 1.0 - (r * r * (3 - 2 * r)); // Recover to 0
      }

      const dir = swingState.dir;
      if (dir === 'overhead') {
        rx = -e * 1.18;
        oy = -e * 0.14 + Math.max(0, -e) * 0.18;
        oz = -e * 0.12;
        ox = -e * 0.1;
      } else if (dir === 'left') {
        ry = e * 0.95;
        rz = e * 0.72;
        rx = -e * 0.38;
        ox = -e * 0.28;
        oz = -e * 0.12;
      } else if (dir === 'right') {
        ry = -e * 0.85;
        rz = -e * 0.72;
        rx = -e * 0.42;
        ox = e * 0.16;
        oz = -e * 0.12;
      } else {
        // Thrust
        oz = -e * 0.26;
        rx = -e * 0.22;
        oy = e * 0.04;
      }
    }

    this.root.position.set(
      this.basePos.x + bobX + ox,
      this.basePos.y - bobY + oy,
      this.basePos.z + oz
    );
    this.root.rotation.set(rx, ry, rz);
  }
}
