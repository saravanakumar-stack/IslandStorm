/**
 * Procedural Web Audio API music, ambience, and sound effects system.
 * Uses 100% original synthesized waveforms & noise (no external/copyrighted audio),
 * handles browser autoplay restrictions, and degrades cleanly in headless tests.
 */

const MUSIC_PATTERNS = {
  1: {
    tempoMs: 440,
    wave: 'triangle',
    gain: 0.055,
    notes: [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25],
    bass: [130.81, 0, 196.0, 0, 174.61, 0, 196.0, 0]
  },
  2: {
    tempoMs: 310,
    wave: 'triangle',
    gain: 0.06,
    notes: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 392.0, 329.63],
    bass: [146.83, 0, 110.0, 0, 116.54, 0, 130.81, 0]
  },
  3: {
    tempoMs: 220,
    wave: 'sawtooth',
    gain: 0.045,
    notes: [220.0, 261.63, 329.63, 440.0, 392.0, 349.23, 329.63, 261.63],
    bass: [110.0, 110.0, 87.31, 87.31, 98.0, 98.0, 82.41, 110.0]
  }
};

export class AudioManager {
  constructor(muted = false, volume = 0.7) {
    this.muted = Boolean(muted);
    this.volume = Math.min(1, Math.max(0, Number(volume ?? 0.7)));
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.ambientFilter = null;
    this.ambientStarted = false;
    this.musicTimer = null;
    this.musicLevel = null;
    this.musicStep = 0;
    this.musicPaused = false;
    this._unlockAttached = false;
  }

  attachAutoplayUnlock() {
    if (this._unlockAttached || typeof window === 'undefined') return;
    this._unlockAttached = true;
    const unlock = () => {
      this.ensureContext(true);
      if (this.musicLevel && !this.musicPaused) {
        this.startAmbient();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  ensureContext(forceCreate = false) {
    if (this.muted && !forceCreate) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _syncMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncMasterGain();
  }

  setVolume(volume) {
    const clamped = Math.min(1, Math.max(0, Number(volume)));
    this.volume = Number.isFinite(clamped) ? clamped : 0.7;
    this._syncMasterGain();
  }

  startAmbient() {
    const ctx = this.ensureContext(true);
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
    gain.gain.value = 0.03;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start();

    this.ambientFilter = filter;
    this.ambientGain = gain;
    this.ambientStarted = true;
  }

  updateStormAmbience(windIntensity, rainIntensity, active) {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.ambientGain.gain.setTargetAtTime(0, now, 0.18);
      return;
    }
    const targetGain = 0.025 + Math.min(1, windIntensity * 0.5 + rainIntensity * 0.5) * 0.12;
    const targetFreq = 280 + Math.min(1.3, windIntensity) * 860;
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
  }

  startMusic(levelId = 1) {
    const id = Number(levelId);
    this.stopMusic();
    this.musicLevel = MUSIC_PATTERNS[id] ? id : 1;
    this.musicStep = 0;
    this.musicPaused = false;

    const pattern = MUSIC_PATTERNS[this.musicLevel];
    if (typeof setInterval === 'undefined') return;
    this.musicTimer = setInterval(() => {
      if (this.muted || this.musicPaused || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.musicStep % pattern.notes.length;
      const note = pattern.notes[idx];
      const bass = pattern.bass[idx];
      if (note > 0) {
        this.playTone(note, (pattern.tempoMs / 1000) * 0.85, pattern.wave, pattern.gain);
      }
      if (bass > 0) {
        this.playTone(bass, (pattern.tempoMs / 1000) * 1.1, 'sine', pattern.gain * 1.25);
      }
      this.musicStep += 1;
    }, pattern.tempoMs);
  }

  setMusicPaused(paused) {
    this.musicPaused = Boolean(paused);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicLevel = null;
  }

  playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.masterGain) return;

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
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  playGather(resource) {
    if (resource === 'wood') {
      this.playTone(170, 0.09, 'triangle', 0.15, 95);
    } else if (resource === 'stone') {
      this.playTone(620, 0.07, 'square', 0.09, 340);
    } else if (resource === 'water') {
      this.playTone(520, 0.14, 'sine', 0.12, 790);
    } else {
      this.playTone(430, 0.11, 'sine', 0.12, 590);
    }
  }

  playConsume(resource) {
    if (resource === 'water') {
      this.playTone(460, 0.15, 'sine', 0.11, 700);
    } else {
      this.playTone(340, 0.12, 'triangle', 0.11, 480);
    }
  }

  playBuild(upgraded = false) {
    this.playTone(220, 0.1, 'square', 0.1, 310);
    setTimeout(() => this.playTone(upgraded ? 520 : 340, 0.15, 'triangle', 0.12, upgraded ? 680 : 440), 70);
  }

  playRepair() {
    this.playTone(290, 0.08, 'triangle', 0.11, 410);
    setTimeout(() => this.playTone(440, 0.1, 'sine', 0.1, 560), 65);
  }

  playDamage() {
    this.playTone(130, 0.18, 'sawtooth', 0.14, 55);
  }

  playThunder() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    this.playTone(92, 0.62, 'sawtooth', 0.18, 30);
    this.playTone(540, 0.08, 'square', 0.12, 120);
  }

  playWave() {
    this.playTone(135, 0.48, 'sine', 0.14, 68);
  }

  playDefeat() {
    this.stopMusic();
    const notes = [329.63, 293.66, 246.94, 196.0];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.28, 'sawtooth', 0.11), idx * 130);
    });
  }

  playLevelComplete() {
    this.stopMusic();
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.13), idx * 95);
    });
  }

  playEpicVictory() {
    this.stopMusic();
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    fanfare.forEach((n, idx) => {
      const dur = idx === fanfare.length - 1 ? 0.65 : 0.2;
      setTimeout(() => this.playTone(n, dur, 'triangle', 0.15), idx * 120);
    });
  }
}
