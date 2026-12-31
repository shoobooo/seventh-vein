// Procedural Web Audio SFX engine (zero external audio file dependencies).
// Synthesizes footsteps by surface, tool whooshes, pitch-scaled ore clinks, wood chops,
// tree crack & crash, plus subtle late-afternoon wind & river murmur.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.ambientGain = null;
    this.riverGain = null;
    this.muted = false;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.65;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._createNoiseBuffer(2.0);
      this._startAmbience();
      this.unlocked = true;
    } catch {
      // Audio unavailable (headless / restricted sandbox)
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _createNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _startAmbience() {
    // Gentle valley wind through pines
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 310;
    windFilter.Q.value = 0.7;
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.045;
    windSrc.connect(windFilter).connect(this.ambientGain).connect(this.master);
    windSrc.start();

    // River murmur (scales with distance to river)
    const riverSrc = this.ctx.createBufferSource();
    riverSrc.buffer = this.noiseBuffer;
    riverSrc.loop = true;
    const riverFilter = this.ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 620;
    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0.015;
    riverSrc.connect(riverFilter).connect(this.riverGain).connect(this.master);
    riverSrc.start();
  }

  updateAmbience(distToRiver) {
    if (!this.riverGain || !this.ctx) return;
    const proximity = Math.max(0, 1 - distToRiver / 38);
    this.riverGain.gain.setTargetAtTime(0.008 + proximity * 0.11, this.ctx.currentTime, 0.12);
  }

  playFootstep(surface = 'grass') {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.value = 900 + Math.random() * 250;
      filter.Q.value = 2.0;
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 650 + Math.random() * 350;
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (surface === 'dirt') {
      filter.type = 'lowpass';
      filter.frequency.value = 520 + Math.random() * 140;
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + Math.random() * 260;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    }

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 1.4, 0.22);
  }

  playSwingWhoosh(pitch = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(980 * pitch, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(220 * pitch, now + 0.2);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 1.0, 0.25);
  }

  // Pickaxe striking ore — purity scales metallic ring pitch!
  playPickaxeOre(purityPitch = 1.0, veinBreak = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playStoneThud(veinBreak ? 1.15 : 0.9);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(940 * purityPitch, now);
    osc2.frequency.setValueAtTime(1780 * purityPitch, now);

    gain.gain.setValueAtTime(veinBreak ? 0.24 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (veinBreak ? 0.42 : 0.26));

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.master);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.45);
    osc2.stop(now + 0.45);
  }

  playStoneThud(strength = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now, Math.random() * 1.2, 0.18);
  }

  playWoodChop(strength = 1.0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 + Math.random() * 35, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.11);
    gain.gain.setValueAtTime(0.32 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.15);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.14 * strength, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(bp).connect(ng).connect(this.master);
    src.start(now, Math.random(), 0.1);
  }

  playTreeCrack() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.09;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 600 + i * 220;
      bp.Q.value = 3.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t, Math.random(), 0.1);
    }
  }

  playTreeCrash() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(og).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.42);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(lp).connect(ng).connect(this.master);
    src.start(now, Math.random(), 0.48);
  }
}
