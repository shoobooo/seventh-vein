// Procedural Web Audio SFX engine (zero external audio file dependencies).
// Reliably creates and resumes AudioContext on the first user gesture (click,
// pointerdown, keydown, touchstart, or pointerlockchange).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.ambientGain = null;
    this.riverGain = null;
    this.windLfo = null;
    this.muted = false;
    this.volume = 0.85;
    this.unlocked = false;
    this._gestureBound = false;
  }

  bindAutoUnlock() {
    if (this._gestureBound) return;
    this._gestureBound = true;
    const handler = () => this.unlock();
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', handler, opts);
    window.addEventListener('click', handler, opts);
    window.addEventListener('keydown', handler, opts);
    window.addEventListener('touchstart', handler, opts);
    document.addEventListener('pointerlockchange', handler);
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.12;

        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.volume;

        this.compressor.connect(this.master);
        this.master.connect(this.ctx.destination);

        this.noiseBuffer = this._createNoiseBuffer(2.5);
        this._startAmbience();
        this.unlocked = true;
      }

      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      if (this.master && !this.muted) {
        this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
      }
      return true;
    } catch {
      return false;
    }
  }

  _ensureReady() {
    if (this.muted) return false;
    if (!this.ctx) {
      if (!this.unlock()) return false;
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      const p = this.ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    return this.ctx && this.master && this.noiseBuffer && this.ctx.state !== 'closed';
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getState() {
    return {
      exists: Boolean(this.ctx),
      state: this.ctx ? this.ctx.state : 'uninitialized',
      muted: this.muted,
      volume: this.volume,
      unlocked: this.unlocked,
      ambientActive: Boolean(this.ambientGain && this.riverGain),
    };
  }

  _createNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish tilt so wind/river/dirt feel natural rather than harsh white hiss
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.28) * 1.45));
    }
    return buf;
  }

  _startAmbience() {
    // Subtle breathing valley wind through pines
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.65;

    this.windLfo = this.ctx.createOscillator();
    this.windLfo.type = 'sine';
    this.windLfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 110;
    this.windLfo.connect(lfoGain).connect(windFilter.frequency);
    this.windLfo.start();

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.11;
    windSrc.connect(windFilter).connect(this.ambientGain).connect(this.compressor);
    windSrc.start();

    // River murmur (scales gently with distance to river)
    const riverSrc = this.ctx.createBufferSource();
    riverSrc.buffer = this.noiseBuffer;
    riverSrc.loop = true;
    const riverFilter = this.ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 780;
    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0.035;
    riverSrc.connect(riverFilter).connect(this.riverGain).connect(this.compressor);
    riverSrc.start();
  }

  updateAmbience(distToRiver) {
    if (!this.riverGain || !this.ctx || this.ctx.state !== 'running') return;
    const proximity = Math.max(0, 1 - distToRiver / 42);
    const target = 0.02 + proximity * proximity * 0.22;
    this.riverGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.16);
  }

  playFootstep(surface = 'grass') {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.value = 1050 + Math.random() * 280;
      filter.Q.value = 2.2;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 720 + Math.random() * 380;
      filter.Q.value = 0.85;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (surface === 'dirt') {
      filter.type = 'lowpass';
      filter.frequency.value = 680 + Math.random() * 180;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // Soft rustling grass step
      filter.type = 'bandpass';
      filter.frequency.value = 1350 + Math.random() * 320;
      filter.Q.value = 0.75;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    }

    src.connect(filter).connect(gain).connect(this.compressor);
    src.start(now, Math.random() * 1.6, 0.25);
  }

  playSwingWhoosh(pitch = 1.0) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(1040 * pitch, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(210 * pitch, now + 0.22);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter).connect(gain).connect(this.compressor);
    src.start(now, Math.random() * 1.2, 0.27);
  }

  // Pickaxe striking ore — mineral crunch + purity-scaled steel ring
  playPickaxeOre(purityPitch = 1.0, veinBreak = false) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    this.playStoneThud(veinBreak ? 1.2 : 0.95);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(980 * purityPitch, now);
    osc1.frequency.exponentialRampToValueAtTime(920 * purityPitch, now + 0.22);
    osc2.frequency.setValueAtTime(1920 * purityPitch, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(veinBreak ? 0.34 : 0.24, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (veinBreak ? 0.48 : 0.3));

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.compressor);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.5);
    osc2.stop(now + 0.5);
  }

  playStoneThud(strength = 1.0) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 820;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36 * strength, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(gain).connect(this.compressor);
    src.start(now, Math.random() * 1.4, 0.2);

    // Subtle rocky low knock
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    og.gain.setValueAtTime(0.22 * strength, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(og).connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playWoodChop(strength = 1.0) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    // Hollow timber body thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195 + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.12);
    gain.gain.setValueAtTime(0.42 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.16);

    // Sharp axe-bite wood splinter transient
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620 + Math.random() * 180;
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28 * strength, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(bp).connect(ng).connect(this.compressor);
    src.start(now, Math.random(), 0.12);
  }

  playTreeCrack() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    // Groaning creak + snapping wood fibers
    const creak = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    creak.type = 'sawtooth';
    const cFilter = this.ctx.createBiquadFilter();
    cFilter.type = 'bandpass';
    cFilter.frequency.value = 280;
    cFilter.Q.value = 4.0;
    creak.frequency.setValueAtTime(118, now);
    creak.frequency.linearRampToValueAtTime(78, now + 0.36);
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.14, now + 0.08);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    creak.connect(cFilter).connect(cg).connect(this.compressor);
    creak.start(now);
    creak.stop(now + 0.4);

    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.085;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640 + i * 240;
      bp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(bp).connect(g).connect(this.compressor);
      src.start(t, Math.random(), 0.1);
    }
  }

  playTreeCrash() {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(og).connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.5);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now);
    lp.frequency.exponentialRampToValueAtTime(190, now + 0.52);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.42, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(lp).connect(ng).connect(this.compressor);
    src.start(now, Math.random(), 0.58);
  }

  // Grounded medieval bronze pickup chime for ore / timber gains
  playPickupChime(tierIndex = 0) {
    if (!this._ensureReady()) return;
    const now = this.ctx.currentTime;
    const roots = [392, 440, 493.88, 587.33]; // G4, A4, B4, D5
    const base = roots[Math.max(0, Math.min(roots.length - 1, tierIndex))];

    [base, base * 1.498].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(this.compressor);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}
