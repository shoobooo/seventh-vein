import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';

// Grounded medieval humanoid silhouette for Third-Person mode (V toggle):
// tunic, leather smith apron, draped cloak/hood shoulder mantle, wide belt, boots,
// and properly lit warm skin head (never unshaded black).

function makeToolMesh(type, handleMat, ironMat, steelMat) {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.92, 6), handleMat);
  handle.position.y = 0.25;
  handle.castShadow = true;
  g.add(handle);

  if (type === 'pickaxe') {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.1), ironMat);
    collar.position.y = 0.65;
    const armL = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 5), steelMat);
    armL.rotation.z = Math.PI * 0.54;
    armL.position.set(-0.17, 0.63, 0);
    const armR = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 5), steelMat);
    armR.rotation.z = -Math.PI * 0.54;
    armR.position.set(0.17, 0.63, 0);
    g.add(collar, armL, armR);
  } else if (type === 'axe') {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), ironMat);
    collar.position.y = 0.64;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.03), steelMat);
    blade.position.set(0, 0.64, 0.14);
    blade.rotation.y = Math.PI / 2;
    g.add(collar, blade);
  }
  return g;
}

export class PlayerModel {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'player_third_person';

    const skinMat = new THREE.MeshStandardMaterial({ color: PALETTE.skin, roughness: 0.85, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: PALETTE.hair, roughness: 0.92 });
    const tunicMat = new THREE.MeshStandardMaterial({ color: PALETTE.tunic, roughness: 0.94 });
    const cloakMat = new THREE.MeshStandardMaterial({ color: PALETTE.cloak, roughness: 0.95, side: THREE.DoubleSide });
    const apronMat = new THREE.MeshStandardMaterial({ color: PALETTE.apron, roughness: 0.91 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: PALETTE.trousers, roughness: 0.94 });
    const bootMat = new THREE.MeshStandardMaterial({ color: PALETTE.boots, roughness: 0.88 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: 0x9b8653, roughness: 0.42, metalness: 0.72 });
    const handleMat = new THREE.MeshStandardMaterial({ color: PALETTE.timberMid, roughness: 0.88 });
    const ironMat = new THREE.MeshStandardMaterial({ color: PALETTE.iron, roughness: 0.44, metalness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: PALETTE.steel, roughness: 0.28, metalness: 0.86 });

    // Legs & boots
    this.legL = new THREE.Group();
    this.legL.position.set(-0.13, 0.78, 0);
    const lLegM = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.19), pantsMat);
    lLegM.position.y = -0.28;
    const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 0.25), bootMat);
    lBoot.position.set(0, -0.64, 0.03);
    this.legL.add(lLegM, lBoot);

    this.legR = new THREE.Group();
    this.legR.position.set(0.13, 0.78, 0);
    const rLegM = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.19), pantsMat);
    rLegM.position.y = -0.28;
    const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.28, 0.25), bootMat);
    rBoot.position.set(0, -0.64, 0.03);
    this.legR.add(rLegM, rBoot);

    // Torso (tunic + belt + smith apron + mantle cloak)
    this.torso = new THREE.Group();
    this.torso.position.y = 0.78;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.27), tunicMat);
    chest.position.y = 0.34;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.29), tunicMat);
    skirt.position.y = 0.02;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.09, 0.3), bootMat);
    belt.position.y = 0.14;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.05), buckleMat);
    buckle.position.set(0, 0.14, 0.155);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.04), apronMat);
    apron.position.set(0, 0.08, 0.148);
    // Cloak shoulder mantle + hanging back cape
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.34), cloakMat);
    mantle.position.y = 0.6;
    this.cloak = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.92, 0.05), cloakMat);
    this.cloak.position.set(0, 0.14, -0.16);
    this.cloak.rotation.x = 0.08;
    this.torso.add(chest, skirt, belt, buckle, apron, mantle, this.cloak);

    // Head (warm lit skin + hair + collar hood trim)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 6), skinMat);
    neck.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.29, 0.27), skinMat);
    head.position.y = 0.87;
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.13, 0.29), hairMat);
    hair.position.set(0, 0.98, -0.02);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.18, 0.08), hairMat);
    hairBack.position.set(0, 0.88, -0.12);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.02), hairMat);
    eyeL.position.set(-0.06, 0.88, 0.14);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    const hoodCollar = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.33), cloakMat);
    hoodCollar.position.set(0, 0.72, -0.04);
    this.torso.add(neck, head, hair, hairBack, eyeL, eyeR, hoodCollar);

    // Arms
    this.armL = new THREE.Group();
    this.armL.position.set(-0.31, 0.58, 0);
    const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.16), tunicMat);
    lSleeve.position.y = -0.22;
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), skinMat);
    lHand.position.y = -0.49;
    this.armL.add(lSleeve, lHand);

    this.armR = new THREE.Group();
    this.armR.position.set(0.31, 0.58, 0);
    const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.16), tunicMat);
    rSleeve.position.y = -0.22;
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), skinMat);
    rHand.position.y = -0.49;
    this.armR.add(rSleeve, rHand);

    // Held tools (swapped based on active slot)
    this.pickMesh = makeToolMesh('pickaxe', handleMat, ironMat, steelMat);
    this.pickMesh.position.set(0, -0.48, 0.05);
    this.pickMesh.rotation.x = Math.PI * 0.42;
    this.axeMesh = makeToolMesh('axe', handleMat, ironMat, steelMat);
    this.axeMesh.position.set(0, -0.48, 0.05);
    this.axeMesh.rotation.x = Math.PI * 0.42;
    this.axeMesh.visible = false;
    this.armR.add(this.pickMesh, this.axeMesh);

    this.torso.add(this.armL, this.armR);
    this.root.add(this.legL, this.legR, this.torso);

    // Enable shadows on character meshes
    this.root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  setTool(toolId) {
    this.pickMesh.visible = toolId === 'pickaxe';
    this.axeMesh.visible = toolId === 'axe';
  }

  update(dt, time, speed, swingState) {
    const moveAmt = Math.min(1, speed / 5.0);
    const walkPhase = time * 8.5;
    this.legL.rotation.x = Math.sin(walkPhase) * 0.55 * moveAmt;
    this.legR.rotation.x = -Math.sin(walkPhase) * 0.55 * moveAmt;
    this.armL.rotation.x = -Math.sin(walkPhase) * 0.42 * moveAmt;
    this.cloak.rotation.x = 0.08 + moveAmt * 0.24 + Math.sin(time * 2.5) * 0.02;

    if (swingState && swingState.active) {
      const p = swingState.progress;
      const strike = Math.sin(Math.min(1, p * 1.15) * Math.PI);
      this.armR.rotation.x = -1.65 + strike * 2.15;
      this.armR.rotation.z = swingState.dir === 'left' ? 0.55 : (swingState.dir === 'right' ? -0.55 : 0);
    } else {
      this.armR.rotation.x = THREE.MathUtils.lerp(
        this.armR.rotation.x,
        Math.sin(walkPhase) * 0.3 * moveAmt,
        Math.min(1, dt * 12)
      );
      this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, 0, Math.min(1, dt * 12));
    }
  }
}
