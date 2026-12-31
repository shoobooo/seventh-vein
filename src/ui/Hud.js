import { ICONS } from './Icons.js';
import { GRAPHICS_PRESETS } from '../config/GraphicsConfig.js';
import { ORE_TIERS, TOOLS } from '../config/GameConstants.js';

export class Hud {
  constructor(root, { graphicsConfig, inventory, audio, onEnter, onSelectTool, onToggleCamera }) {
    this.root = root;
    this.config = graphicsConfig;
    this.inventory = inventory;
    this.audio = audio;
    this.onEnter = onEnter;
    this.onSelectTool = onSelectTool;
    this.onToggleCamera = onToggleCamera;

    this.settingsOpen = false;
    this._swingTimer = null;
    this._render();
    this._bindEvents();
    this.syncInventory();
    this.syncSettings();
  }

  _render() {
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-zone-plaque">
          <span>Millbrook Valley</span>
          <span class="sub" id="hud-cam-label">First-Person</span>
        </div>
        <div class="hud-perf-badge" id="hud-perf-badge" style="display:none">
          <span>FPS <b id="perf-fps">--</b></span>
          <span>Draws <b id="perf-draws">--</b></span>
          <span>Tris <b id="perf-tris">--</b></span>
          <span id="perf-preset">Low</span>
        </div>
      </div>

      <div class="hud-top-right hud-interactive">
        <button class="hud-icon-btn" id="btn-camera" title="Toggle First / Third Person [V]">${ICONS.camera}</button>
        <button class="hud-icon-btn" id="btn-perf" title="Performance Counter [G]">${ICONS.perf}</button>
        <button class="hud-icon-btn" id="btn-audio" title="Toggle Sound">${ICONS.audioOn}</button>
        <button class="hud-icon-btn" id="btn-settings" title="Graphics & Settings [Tab]">${ICONS.settings}</button>
      </div>

      <div class="hud-settings-panel hud-interactive" id="hud-settings-panel">
        <div class="settings-title">Display &amp; Graphics</div>
        <div class="settings-row">
          <div class="settings-label"><span>Quality Preset</span><strong id="lbl-preset">Low</strong></div>
          <div class="preset-grid" id="preset-grid">
            ${Object.values(GRAPHICS_PRESETS)
              .map((p) => `<button class="preset-btn" data-preset="${p.id}">${p.label}</button>`)
              .join('')}
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-label"><span>Resolution Scale</span><strong id="lbl-res">1.00x</strong></div>
          <input class="iron-slider" id="slider-res" type="range" min="0.5" max="1.0" step="0.05" value="1.0" />
        </div>
        <label class="settings-toggle">
          <span>Show FPS / Draw Calls [G]</span>
          <input type="checkbox" id="chk-perf" />
        </label>
        <div class="settings-row">
          <div class="settings-label"><span>Audio Volume</span><strong id="lbl-vol">85%</strong></div>
          <input class="iron-slider" id="slider-vol" type="range" min="0" max="1" step="0.05" value="0.85" />
        </div>
        <label class="settings-toggle">
          <span>Mute Audio</span>
          <input type="checkbox" id="chk-mute" />
        </label>
        <div class="settings-hint">
          WASD Move &middot; Shift Sprint &middot; Space Jump<br/>
          Click / F Swing (4-way) &middot; V Camera<br/>
          1 Pickaxe &middot; 2 Axe &middot; 3 Hands
        </div>
      </div>

      <div class="hud-reticle" id="hud-reticle">
        <div class="reticle-dot"></div>
        <div class="swing-tick overhead" data-dir="overhead"></div>
        <div class="swing-tick thrust" data-dir="thrust"></div>
        <div class="swing-tick left" data-dir="left"></div>
        <div class="swing-tick right" data-dir="right"></div>
      </div>

      <div class="hud-target" id="hud-target">
        <div class="t-name" id="target-name"></div>
        <div class="t-sub" id="target-sub"></div>
      </div>

      <div class="hud-feed" id="hud-feed"></div>

      <div class="hud-pouch">
        <div class="pouch-item" title="Impure Iron">
          <span class="tier-dot" style="background:#6f5542"></span>
          <span id="ore-impure">0</span>
        </div>
        <div class="pouch-item" title="Standard Iron">
          <span class="tier-dot" style="background:#6d7782"></span>
          <span id="ore-standard">0</span>
        </div>
        <div class="pouch-item" title="Fine Vein Ore">
          <span class="tier-dot" style="background:#8da4ba"></span>
          <span id="ore-fine">0</span>
        </div>
        <div class="pouch-item" title="Pure Seventh Vein">
          <span class="tier-dot" style="background:#c8b27e"></span>
          <span id="ore-pure">0</span>
        </div>
        <div class="pouch-item" title="Timber Logs">
          ${ICONS.timber}
          <span id="inv-timber">0</span>
        </div>
      </div>

      <div class="hud-hotbar hud-interactive" id="hud-hotbar">
        <button class="tool-slot" data-tool="pickaxe">
          <span class="slot-key">1</span>${ICONS.pickaxe}<span class="slot-label">${TOOLS.pickaxe.short}</span>
        </button>
        <button class="tool-slot" data-tool="axe">
          <span class="slot-key">2</span>${ICONS.axe}<span class="slot-label">${TOOLS.axe.short}</span>
        </button>
        <button class="tool-slot" data-tool="hands">
          <span class="slot-key">3</span>${ICONS.hand}<span class="slot-label">${TOOLS.hands.short}</span>
        </button>
      </div>

      <div class="hud-start-overlay" id="hud-start-overlay">
        <div class="start-plaque">
          <div class="start-title">Seventh Vein</div>
          <div class="start-sub">Millbrook &middot; Eastern Marches of Aurelia</div>
          <button class="start-btn" id="btn-enter">Enter Valley</button>
          <div class="start-controls">WASD Move &middot; Mouse Look &middot; Click Swing &middot; V Third-Person</div>
        </div>
      </div>
    `;

    this.elPerfBadge = this.root.querySelector('#hud-perf-badge');
    this.elFps = this.root.querySelector('#perf-fps');
    this.elDraws = this.root.querySelector('#perf-draws');
    this.elTris = this.root.querySelector('#perf-tris');
    this.elPerfPreset = this.root.querySelector('#perf-preset');
    this.elSettings = this.root.querySelector('#hud-settings-panel');
    this.elTarget = this.root.querySelector('#hud-target');
    this.elTargetName = this.root.querySelector('#target-name');
    this.elTargetSub = this.root.querySelector('#target-sub');
    this.elFeed = this.root.querySelector('#hud-feed');
    this.elStart = this.root.querySelector('#hud-start-overlay');
    this.elCamLabel = this.root.querySelector('#hud-cam-label');
    this.elBtnAudio = this.root.querySelector('#btn-audio');
    this.elBtnPerf = this.root.querySelector('#btn-perf');
    this.elBtnSettings = this.root.querySelector('#btn-settings');
    this.elSliderRes = this.root.querySelector('#slider-res');
    this.elLblRes = this.root.querySelector('#lbl-res');
    this.elLblPreset = this.root.querySelector('#lbl-preset');
    this.elChkPerf = this.root.querySelector('#chk-perf');
    this.elChkMute = this.root.querySelector('#chk-mute');
    this.elSliderVol = this.root.querySelector('#slider-vol');
    this.elLblVol = this.root.querySelector('#lbl-vol');
  }

  _bindEvents() {
    this.root.querySelector('#btn-enter').addEventListener('click', () => {
      this.elStart.classList.add('hidden');
      this.onEnter?.();
    });

    this.root.querySelector('#btn-camera').addEventListener('click', () => this.onToggleCamera?.());

    this.elBtnPerf.addEventListener('click', () => {
      this.config.togglePerfOverlay();
      this.syncSettings();
    });

    this.elBtnAudio.addEventListener('click', () => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.elBtnAudio.innerHTML = muted ? ICONS.audioOff : ICONS.audioOn;
      this.elChkMute.checked = muted;
    });

    this.elBtnSettings.addEventListener('click', () => this.toggleSettings());

    this.root.querySelectorAll('#preset-grid .preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.config.setPreset(btn.dataset.preset);
        this.syncSettings();
      });
    });

    this.elSliderRes.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.config.setResolutionScale(val);
      this.elLblRes.textContent = `${this.config.resolutionScale.toFixed(2)}x`;
    });

    this.elSliderVol.addEventListener('input', (e) => {
      this.audio.unlock();
      const val = parseFloat(e.target.value);
      this.audio.setVolume(val);
      if (val > 0 && this.audio.muted) {
        this.audio.setMuted(false);
        this.elChkMute.checked = false;
        this.elBtnAudio.innerHTML = ICONS.audioOn;
      }
      this.elLblVol.textContent = `${Math.round(val * 100)}%`;
    });

    this.elChkPerf.addEventListener('change', (e) => {
      this.config.setShowPerfOverlay(e.target.checked);
      this.syncSettings();
    });

    this.elChkMute.addEventListener('change', (e) => {
      this.audio.unlock();
      this.audio.setMuted(e.target.checked);
      this.elBtnAudio.innerHTML = e.target.checked ? ICONS.audioOff : ICONS.audioOn;
    });

    this.root.querySelectorAll('.hud-interactive').forEach((el) => {
      el.addEventListener('mousedown', (e) => e.stopPropagation());
    });

    this.root.querySelectorAll('#hud-hotbar .tool-slot').forEach((btn) => {
      btn.addEventListener('click', () => this.onSelectTool?.(btn.dataset.tool));
    });
  }

  toggleSettings() {
    this.settingsOpen = !this.settingsOpen;
    this.elSettings.classList.toggle('open', this.settingsOpen);
    this.elBtnSettings.classList.toggle('active', this.settingsOpen);
    if (this.settingsOpen && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.onSettingsToggle?.(this.settingsOpen);
  }

  setCameraMode(mode) {
    this.elCamLabel.textContent = mode === 'third' ? 'Third-Person' : 'First-Person';
  }

  flashSwingDir(dir) {
    this.root.querySelectorAll('.swing-tick').forEach((t) => {
      t.classList.toggle('active', t.dataset.dir === dir);
    });
    clearTimeout(this._swingTimer);
    this._swingTimer = setTimeout(() => {
      this.root.querySelectorAll('.swing-tick').forEach((t) => t.classList.remove('active'));
    }, 220);
  }

  setTarget(info) {
    if (!info) {
      this.elTarget.classList.remove('visible');
      return;
    }
    this.elTargetName.textContent = info.label;
    this.elTargetSub.textContent = info.sub;
    this.elTarget.classList.add('visible');
  }

  pushNotice(text) {
    const el = document.createElement('div');
    el.className = 'feed-item';
    el.textContent = text;
    this.elFeed.appendChild(el);
    while (this.elFeed.children.length > 3) {
      this.elFeed.removeChild(this.elFeed.firstChild);
    }
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 420);
    }, 2600);
  }

  syncInventory() {
    for (const tier of ORE_TIERS) {
      const el = this.root.querySelector(`#ore-${tier.id}`);
      if (el) el.textContent = String(this.inventory.ores[tier.id] || 0);
    }
    const timberEl = this.root.querySelector('#inv-timber');
    if (timberEl) timberEl.textContent = String(this.inventory.timber || 0);

    this.root.querySelectorAll('#hud-hotbar .tool-slot').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tool === this.inventory.activeTool);
    });
  }

  syncSettings() {
    const p = this.config.preset;
    this.elLblPreset.textContent = p.label;
    this.elPerfPreset.textContent = p.label;
    this.elSliderRes.value = String(this.config.resolutionScale);
    this.elLblRes.textContent = `${this.config.resolutionScale.toFixed(2)}x`;
    this.elChkPerf.checked = this.config.showPerfOverlay;
    this.elPerfBadge.style.display = this.config.showPerfOverlay ? 'flex' : 'none';
    this.elBtnPerf.classList.toggle('active', this.config.showPerfOverlay);

    this.root.querySelectorAll('#preset-grid .preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === p.id);
    });
  }

  updatePerf(fps, calls, tris) {
    if (!this.config.showPerfOverlay) return;
    this.elFps.textContent = String(Math.round(fps));
    this.elDraws.textContent = String(calls);
    this.elTris.textContent = tris >= 1000 ? `${(tris / 1000).toFixed(1)}k` : String(tris);
  }
}
