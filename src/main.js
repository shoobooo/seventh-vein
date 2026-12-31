import * as THREE from 'three';
import { GraphicsConfig } from './config/GraphicsConfig.js';
import { AssetLoader } from './world/AssetLoader.js';
import { ValleyZone } from './world/ValleyZone.js';
import { StructuralImpact } from './systems/StructuralImpact.js';
import { DebrisPool } from './systems/DebrisPool.js';
import { InventoryState } from './systems/InventoryState.js';
import { HarvestingSystem } from './systems/HarvestingSystem.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { PlayerController } from './player/PlayerController.js';
import { Hud } from './ui/Hud.js';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const hudRoot = document.getElementById('hud-root');

  const config = new GraphicsConfig();
  const audio = new AudioEngine();
  const inventory = new InventoryState();
  const structuralImpact = new StructuralImpact();
  const assetLoader = new AssetLoader();

  // Discover any CC0 .glb / texture overrides dropped in public/assets/
  await assetLoader.loadManifests();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'default',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = config.preset.toneMappingExposure;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, config.preset.farClip);
  scene.add(camera);

  // Build Millbrook Valley zone
  const zone = new ValleyZone(scene, assetLoader, config, structuralImpact);
  zone.build();

  // Pooled micro-debris (3 draw calls total)
  const debris = new DebrisPool(scene);

  let hud = null;
  let player = null;

  const harvesting = new HarvestingSystem({
    zone,
    debris,
    audio,
    inventory,
    structuralImpact,
    onNotice: (text) => hud?.pushNotice(text),
    onHitstop: (dur, kick) => player?.applyHitstop(dur, kick),
  });

  player = new PlayerController(camera, canvas, zone, inventory, audio, harvesting, (ev, val) => {
    if (ev === 'cameraMode') hud?.setCameraMode(val);
    if (ev === 'swingDir') hud?.flashSwingDir(val);
    if (ev === 'togglePerf') {
      config.togglePerfOverlay();
      hud?.syncSettings();
    }
    if (ev === 'toggleSettings') hud?.toggleSettings();
  });

  hud = new Hud(hudRoot, {
    graphicsConfig: config,
    inventory,
    audio,
    onEnter: () => {
      audio.unlock();
      player.enabled = true;
      try {
        canvas.requestPointerLock?.();
      } catch {
        // Drag-look fallback works seamlessly if pointer lock is blocked
      }
    },
    onSelectTool: (toolId) => player.selectTool(toolId),
    onToggleCamera: () => player.toggleCameraMode(),
  });
  hud.onSettingsToggle = (isOpen) => {
    player.uiOpen = isOpen;
  };

  inventory.onChange(() => hud.syncInventory());

  // Apply initial GraphicsConfig & respond live to preset/resolution slider changes
  const applyConfig = () => {
    config.applyToRenderer(renderer, camera, zone.sunLight, scene);
    zone.applyQualityPreset();
  };
  applyConfig();
  config.onChange(() => {
    applyConfig();
    hud.syncSettings();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    config.applyToRenderer(renderer, camera, zone.sunLight, scene);
  });

  // Expose minimal read-only debug handle for preview inspection
  window.__SEVENTH_VEIN__ = {
    config,
    audio,
    inventory,
    structuralImpact,
    player,
    zone,
    renderer,
    getStats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      preset: config.presetId,
      assetsLoaded: assetLoader.loadedCount,
      audio: audio.getState(),
    }),
  };

  // Main animation loop with lightweight FPS telemetry
  let lastTime = performance.now();
  let elapsed = 0;
  let fpsFrames = 0;
  let fpsTimer = 0;
  let inspectTimer = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    player.update(dt, elapsed);
    zone.update(dt, elapsed, player.position);
    debris.update(dt, (x, z) => zone.terrain.getWalkHeight(x, z));

    // Update target reticle tooltip ~12 Hz
    inspectTimer += dt;
    if (inspectTimer >= 0.08 && player.enabled) {
      inspectTimer = 0;
      const { origin, dir } = player.getAimRay();
      hud.setTarget(harvesting.inspectTarget(origin, dir, 4.4));
    }

    renderer.render(scene, camera);

    fpsFrames++;
    fpsTimer += dt;
    if (fpsTimer >= 0.4) {
      const fps = fpsFrames / fpsTimer;
      hud.updatePerf(fps, renderer.info.render.calls, renderer.info.render.triangles);
      fpsFrames = 0;
      fpsTimer = 0;
    }
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('[Seventh Vein] Boot failed:', err);
});
