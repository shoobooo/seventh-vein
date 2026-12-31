import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';
import { disposeObject3D } from './AssetLoader.js';
import { createSurfaceTextures } from './TextureAtlas.js';
import { TerrainSystem } from './TerrainSystem.js';
import { MillbrookVillage } from './MillbrookVillage.js';
import { AureliaCastle } from './AureliaCastle.js';
import { FoliageAndProps } from './FoliageAndProps.js';
import { ResourceNodes } from './ResourceNodes.js';

import { createSkyDome, SUN_DIRECTION } from './SkyDome.js';

// Zone-isolated container for Millbrook Valley.
// Future zones (e.g. Hell in Phase 4) implement the same build()/update()/dispose() contract.

export class ValleyZone {
  constructor(scene, assetLoader, graphicsConfig, structuralImpact) {
    this.scene = scene;
    this.assetLoader = assetLoader;
    this.config = graphicsConfig;
    this.impact = structuralImpact;

    this.root = new THREE.Group();
    this.root.name = 'zone_millbrook_valley';
    this.textures = null;
    this.terrain = null;
    this.village = null;
    this.castle = null;
    this.foliage = null;
    this.resources = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.skyDome = null;
    this.boxColliders = [];
    this.circleColliders = [];
  }

  build() {
    this.scene.background = new THREE.Color(PALETTE.fogColor);
    this.scene.fog = new THREE.Fog(PALETTE.fogColor, this.config.preset.fogNear, this.config.preset.fogFar);

    this.textures = createSurfaceTextures(this.assetLoader);

    // Late-afternoon (~16:30) crisp golden sun with cool sky-blue hemisphere shadow fill
    this.hemiLight = new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.48);
    this.root.add(this.hemiLight);

    const ambient = new THREE.AmbientLight(0xc2d5e6, 0.34);
    this.root.add(ambient);

    this.sunLight = new THREE.DirectionalLight(PALETTE.sunColor, 2.55);
    this.sunLight.position.copy(SUN_DIRECTION).multiplyScalar(95);
    this.sunLight.castShadow = true;
    const s = this.config.preset.shadowMapSize;
    this.sunLight.shadow.mapSize.set(s, s);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const frust = 72;
    this.sunLight.shadow.camera.left = -frust;
    this.sunLight.shadow.camera.right = frust;
    this.sunLight.shadow.camera.top = frust;
    this.sunLight.shadow.camera.bottom = -frust;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    this.skyDome = createSkyDome();
    this.root.add(this.skyDome.mesh);

    // Build terrain first, then village/castle (registering exclusions), then resources, then foliage
    this.terrain = new TerrainSystem(this.textures);
    this.terrain.build(this.root);
    this.terrain.syncFog(this.config.preset.fogNear, this.config.preset.fogFar);

    this.village = new MillbrookVillage(this.terrain, this.textures, this.impact);
    this.village.build(this.root);

    this.castle = new AureliaCastle(this.terrain, this.textures, this.impact);
    this.castle.build(this.root);

    this.resources = new ResourceNodes(this.terrain, this.textures);
    this.resources.build(this.root);

    this.foliage = new FoliageAndProps(this.terrain, this.textures, this.config);
    this.foliage.build(this.root);

    // Aggregate collision primitives for fast player physics checks
    this.boxColliders = [...this.village.colliders, ...this.castle.colliders];
    this.circleColliders = [...this.resources.colliders, ...this.foliage.treeColliders];

    this.scene.add(this.root);
    return this;
  }

  applyQualityPreset() {
    this.foliage?.applyQualityPreset();
    if (this.scene.fog) {
      this.scene.fog.near = this.config.preset.fogNear;
      this.scene.fog.far = this.config.preset.fogFar;
    }
    this.terrain?.syncFog(this.config.preset.fogNear, this.config.preset.fogFar);
  }

  update(dt, time, playerPos) {
    this.terrain?.update(time);
    this.village?.update(time, this.config.preset.dynamicForgeLight);
    this.resources?.update(dt, time);

    // Keep shadow frustum anchored around player along exact SUN_DIRECTION
    if (this.sunLight && playerPos) {
      this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.sunLight.position.set(
        playerPos.x + SUN_DIRECTION.x * 92,
        playerPos.y + SUN_DIRECTION.y * 92,
        playerPos.z + SUN_DIRECTION.z * 92
      );
    }
    this.skyDome?.update(time, playerPos);
  }

  dispose() {
    this.skyDome?.dispose();
    this.skyDome = null;
    if (this.root) {
      disposeObject3D(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
    this.textures?.dispose();
    this.textures = null;
  }
}
