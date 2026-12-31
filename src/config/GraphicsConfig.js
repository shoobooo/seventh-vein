// Central GraphicsConfig managing quality presets, resolution scaling, and perf telemetry.
// Default preset is Low, targeting Intel Celeron J4005 / 4GB RAM / UHD 600 (<150 draw calls, 30+ FPS).

const STORAGE_KEY = 'seventh_vein_graphics_v1';

export const GRAPHICS_PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    maxPixelRatio: 1,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    fogNear: 78,
    fogFar: 250,
    farClip: 320,
    foliageDensity: 0.52,
    grassCount: 650,
    dynamicForgeLight: false,
    toneMappingExposure: 1.04,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.25,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    fogNear: 105,
    fogFar: 310,
    farClip: 380,
    foliageDensity: 0.78,
    grassCount: 1200,
    dynamicForgeLight: true,
    toneMappingExposure: 1.06,
  },
  high: {
    id: 'high',
    label: 'High',
    maxPixelRatio: 1.75,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    fogNear: 130,
    fogFar: 360,
    farClip: 430,
    foliageDensity: 1.0,
    grassCount: 1900,
    dynamicForgeLight: true,
    toneMappingExposure: 1.08,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    maxPixelRatio: 2.0,
    shadowMapSize: 4096,
    shadowsEnabled: true,
    fogNear: 155,
    fogFar: 410,
    farClip: 480,
    foliageDensity: 1.0,
    grassCount: 2600,
    dynamicForgeLight: true,
    toneMappingExposure: 1.1,
  },
};

export class GraphicsConfig {
  constructor() {
    this.presetId = 'low';
    this.resolutionScale = 1.0;
    this.showPerfOverlay = false;
    this._listeners = new Set();
    this._load();
  }

  get preset() {
    return GRAPHICS_PRESETS[this.presetId] || GRAPHICS_PRESETS.low;
  }

  get effectivePixelRatio() {
    const native = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);
    return Math.max(0.5, native * this.resolutionScale);
  }

  setPreset(presetId) {
    if (!GRAPHICS_PRESETS[presetId]) return;
    this.presetId = presetId;
    this._save();
    this._emit('preset');
  }

  setResolutionScale(scale) {
    const clamped = Math.max(0.5, Math.min(1.0, Math.round(scale * 20) / 20));
    this.resolutionScale = clamped;
    this._save();
    this._emit('resolution');
  }

  setShowPerfOverlay(enabled) {
    this.showPerfOverlay = Boolean(enabled);
    this._save();
    this._emit('overlay');
  }

  togglePerfOverlay() {
    this.setShowPerfOverlay(!this.showPerfOverlay);
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  applyToRenderer(renderer, camera, sunLight, scene) {
    const p = this.preset;
    renderer.setPixelRatio(this.effectivePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMappingExposure = p.toneMappingExposure;

    if (renderer.shadowMap.enabled !== p.shadowsEnabled) {
      renderer.shadowMap.enabled = p.shadowsEnabled;
    }

    if (sunLight && sunLight.shadow) {
      const targetSize = p.shadowMapSize;
      if (sunLight.shadow.mapSize.width !== targetSize || sunLight.shadow.mapSize.height !== targetSize) {
        sunLight.shadow.mapSize.set(targetSize, targetSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }

    if (camera) {
      camera.far = p.farClip;
      camera.updateProjectionMatrix();
    }

    if (scene && scene.fog && scene.fog.isFog) {
      scene.fog.near = p.fogNear;
      scene.fog.far = p.fogFar;
    }
  }

  _emit(reason) {
    for (const fn of this._listeners) fn(reason, this);
  }

  _save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          presetId: this.presetId,
          resolutionScale: this.resolutionScale,
          showPerfOverlay: this.showPerfOverlay,
        })
      );
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.presetId && GRAPHICS_PRESETS[data.presetId]) {
        this.presetId = data.presetId;
      }
      if (typeof data.resolutionScale === 'number') {
        this.resolutionScale = Math.max(0.5, Math.min(1.0, data.resolutionScale));
      }
      if (typeof data.showPerfOverlay === 'boolean') {
        this.showPerfOverlay = data.showPerfOverlay;
      }
    } catch {
      // Default to Low preset on read error
    }
  }
}
