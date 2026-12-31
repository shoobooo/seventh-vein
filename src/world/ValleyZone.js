import * as THREE from 'three';
import { PALETTE } from '../config/GameConstants.js';
import { disposeObject3D } from './AssetLoader.js';
import { createSurfaceTextures } from './TextureAtlas.js';
import { TerrainSystem } from './TerrainSystem.js';
import { MillbrookVillage } from './MillbrookVillage.js';
import { AureliaCastle } from './AureliaCastle.js';
import { FoliageAndProps } from './FoliageAndProps.js';
import { ResourceNodes } from './ResourceNodes.js';

// Zone-isolated container for Millbrook Valley.
// Future zones (e.g. Hell in Phase 4) implement the same build()/update()/dispose() contract.

function createSkyDome() {
  const geo = new THREE.SphereGeometry(290, 24, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uMid: { value: new THREE.Color(PALETTE.skyMid) },
      uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uSunDir: { value: new THREE.Vector3(-0.74, 0.36, 0.56).normalize() },
      uSunCol: { value: new THREE.Color(0xffe7bf) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunCol * (pow(sunAmt, 16.0) * 0.24 + pow(sunAmt, 240.0) * 0.9);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky_dome';
  return mesh;
}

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

    // Late-afternoon (~16:30) directional sun with cool hemisphere sky/ground bounce
    this.hemiLight = new THREE.HemisphereLight(PALETTE.hemiSky, PALETTE.hemiGround, 1.42);
    this.root.add(this.hemiLight);

    const ambient = new THREE.AmbientLight(0xd9d6ce, 0.36);
    this.root.add(ambient);

    this.sunLight = new THREE.DirectionalLight(PALETTE.sunColor, 2.25);
    this.sunLight.position.set(-74, 38, 56);
    this.sunLight.castShadow = true;
    const s = this.config.preset.shadowMapSize;
    this.sunLight.shadow.mapSize.set(s, s);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const frust = 68;
    this.sunLight.shadow.camera.left = -frust;
    this.sunLight.shadow.camera.right = frust;
    this.sunLight.shadow.camera.top = frust;
    this.sunLight.shadow.camera.bottom = -frust;
    this.sunLight.shadow.bias = -0.00055;
    this.sunLight.shadow.normalBias = 0.04;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    this.skyDome = createSkyDome();
    this.root.add(this.skyDome);

    // Build terrain first, then village/castle (registering exclusions), then resources, then foliage
    this.terrain = new TerrainSystem(this.textures);
    this.terrain.build(this.root);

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
  }

  update(dt, time, playerPos) {
    this.terrain?.update(time);
    this.village?.update(time, this.config.preset.dynamicForgeLight);
    this.resources?.update(dt, time);

    // Keep shadow frustum anchored around player for crisp shadows everywhere in the valley
    if (this.sunLight && playerPos) {
      this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.sunLight.position.set(playerPos.x - 66, playerPos.y + 34, playerPos.z + 50);
    }
    if (this.skyDome && playerPos) {
      this.skyDome.position.set(playerPos.x, playerPos.y - 8, playerPos.z);
    }
  }

  dispose() {
    if (this.root) {
      disposeObject3D(this.root);
      this.scene.remove(this.root);
      this.root = null;
    }
    this.textures?.dispose();
    this.textures = null;
  }
}
