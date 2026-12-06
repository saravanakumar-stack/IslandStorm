/**
 * Procedural Web Audio API sound effects & dynamic storm ambience.
 * Gracefully degrades to no-op in headless/test environments without AudioContext.
 */

export class AudioManager {
  constructor(muted = false) {
    this.muted = muted;
    this.ctx = null;
    this.ambientGain = null;
    this.ambientFilter = null;
    this.ambientStarted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.04, this.ctx.currentTime, 0.1);
    }
  }

  startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || this.ambientStarted) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.035;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.ambientFilter = filter;
    this.ambientGain = gain;
    this.ambientStarted = true;
  }

  updateStormAmbience(windIntensity, rainIntensity, active) {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.ambientGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }
    const targetGain = 0.02 + Math.min(1, windIntensity * 0.5 + rainIntensity * 0.5) * 0.11;
    const targetFreq = 260 + Math.min(1.3, windIntensity) * 780;
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
  }

  playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playGather(resource) {
    if (resource === 'wood') {
      this.playTone(170, 0.09, 'triangle', 0.14, 95);
    } else if (resource === 'water') {
      this.playTone(520, 0.14, 'sine', 0.11, 780);
    } else {
      this.playTone(420, 0.11, 'sine', 0.11, 560);
    }
  }

  playBuild() {
    this.playTone(220, 0.1, 'square', 0.1, 310);
    setTimeout(() => this.playTone(330, 0.14, 'triangle', 0.12, 440), 70);
  }

  playRepair() {
    this.playTone(290, 0.09, 'triangle', 0.11, 410);
  }

  playDamage() {
    this.playTone(130, 0.18, 'sawtooth', 0.13, 55);
  }

  playThunder() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    this.playTone(95, 0.55, 'sawtooth', 0.18, 34);
    this.playTone(520, 0.08, 'square', 0.12, 120);
  }

  playWave() {
    this.playTone(140, 0.45, 'sine', 0.13, 72);
  }

  playLevelComplete() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.13), idx * 95);
    });
  }

  playEpicVictory() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    fanfare.forEach((n, idx) => {
      const dur = idx === fanfare.length - 1 ? 0.65 : 0.2;
      setTimeout(() => this.playTone(n, dur, 'triangle', 0.15), idx * 120);
    });
  }
}
