import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Automatically loads optional CC0 .glb models and PBR textures listed in public/assets/*/manifest.json.
// When folders are empty (or a file fails to load), callers cleanly use procedural matte fallbacks.

export class AssetLoader {
  constructor() {
    this.gltfLoader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();
    this.models = new Map();
    this.textures = new Map();
    this.loadedCount = 0;
  }

  async loadManifests() {
    await Promise.all([this._loadModelManifest(), this._loadTextureManifest()]);
    return {
      models: Array.from(this.models.keys()),
      textures: Array.from(this.textures.keys()),
    };
  }

  getModel(key) {
    return this.models.get(key) || null;
  }

  getTexture(key) {
    return this.textures.get(key) || null;
  }

  async _loadModelManifest() {
    try {
      const res = await fetch('./assets/models/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const manifest = await res.json();
      const entries = Array.isArray(manifest?.models) ? manifest.models : [];
      await Promise.all(
        entries.map(async (entry) => {
          if (!entry?.key || !entry?.file) return;
          try {
            const gltf = await this.gltfLoader.loadAsync(`./assets/models/${entry.file}`);
            if (entry.scale) gltf.scene.scale.setScalar(entry.scale);
            gltf.scene.traverse((child) => {
              if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            this.models.set(entry.key, gltf);
            this.loadedCount += 1;
          } catch (err) {
            console.warn(`[AssetLoader] Model fallback for "${entry.key}":`, err?.message || err);
          }
        })
      );
    } catch {
      // Empty or absent manifest — use procedural fallbacks silently
    }
  }

  async _loadTextureManifest() {
    try {
      const res = await fetch('./assets/textures/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const manifest = await res.json();
      const entries = Array.isArray(manifest?.textures) ? manifest.textures : [];
      await Promise.all(
        entries.map(async (entry) => {
          if (!entry?.key || !entry?.file) return;
          try {
            const tex = await this.textureLoader.loadAsync(`./assets/textures/${entry.file}`);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            if (Array.isArray(entry.repeat) && entry.repeat.length === 2) {
              tex.repeat.set(entry.repeat[0], entry.repeat[1]);
            }
            if (entry.srgb !== false) {
              tex.colorSpace = THREE.SRGBColorSpace;
            }
            this.textures.set(entry.key, tex);
            this.loadedCount += 1;
          } catch (err) {
            console.warn(`[AssetLoader] Texture fallback for "${entry.key}":`, err?.message || err);
          }
        })
      );
    } catch {
      // Empty or absent manifest — use procedural textures silently
    }
  }

  dispose() {
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();

    for (const gltf of this.models.values()) {
      disposeObject3D(gltf.scene);
    }
    this.models.clear();
  }
}

export function disposeObject3D(root) {
  if (!root) return;
  const disposedGeoms = new Set();
  const disposedMats = new Set();

  root.traverse((obj) => {
    if (obj.geometry && !disposedGeoms.has(obj.geometry)) {
      disposedGeoms.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          if (mat.map) mat.map.dispose();
          if (mat.roughnessMap) mat.roughnessMap.dispose();
          if (mat.normalMap) mat.normalMap.dispose();
          if (mat.bumpMap) mat.bumpMap.dispose();
          mat.dispose();
        }
      }
    }
  });
}
