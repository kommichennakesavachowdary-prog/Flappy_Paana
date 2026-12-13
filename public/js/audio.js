import { VOICE_CLIP_BANK } from './dialogues.js';
import { Storage } from './storage.js';

/**
 * Web Audio API sound & voice manager.
 * Plays ONLY user-supplied voice recordings for voice lines (no voice synthesis/cloning)
 * and clean arcade chimes for non-voice score/record UI feedback.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.voiceGain = null;
    this.sfxGain = null;

    this.buffers = new Map();
    this.loadingPromises = new Map();
    this.failedAssets = new Set();
    this.lastClipIndex = new Map();
    this.lastJumpAt = 0;

    this.bgmSource = null;
    this.bgmPlaying = false;
    this.bgmWanted = false;
    this.activeVoiceSource = null;

    this.muted = Storage.isMuted();
    this.preloadPromise = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.setValueAtTime(-2, this.ctx.currentTime);
      this.limiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.limiter.ratio.setValueAtTime(12, this.ctx.currentTime);
      this.limiter.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.limiter.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.musicGain.connect(this.masterGain);
      this.voiceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      this.applyMuteState();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async preloadAll() {
    if (this.preloadPromise) {
      return this.preloadPromise;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    const uniqueSources = new Set();
    for (const clips of Object.values(VOICE_CLIP_BANK)) {
      for (const clip of clips) {
        uniqueSources.add(clip.src);
      }
    }

    this.preloadPromise = Promise.all(
      Array.from(uniqueSources).map((src) => this.loadBuffer(src))
    );
    return this.preloadPromise;
  }

  async loadBuffer(src) {
    if (this.buffers.has(src)) {
      return this.buffers.get(src);
    }
    if (this.loadingPromises.has(src)) {
      return this.loadingPromises.get(src);
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return null;
    }

    const promise = (async () => {
      try {
        const response = await fetch(src);
        if (!response.ok) {
          this.failedAssets.add(src);
          return null;
        }
        const arrayBuffer = await response.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        this.buffers.set(src, decoded);
        this.failedAssets.delete(src);
        return decoded;
      } catch {
        this.failedAssets.add(src);
        return null;
      } finally {
        this.loadingPromises.delete(src);
      }
    })();

    this.loadingPromises.set(src, promise);
    return promise;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    Storage.setMuted(this.muted);
    this.applyMuteState();
    if (this.muted) {
      this.stopMusic();
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  applyMuteState() {
    if (!this.masterGain || !this.ctx) {
      return;
    }
    const target = this.muted ? 0 : 1;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  pickClip(category) {
    const list = VOICE_CLIP_BANK[category];
    if (!list || list.length === 0) {
      return null;
    }
    if (list.length === 1) {
      return list[0];
    }

    const prev = this.lastClipIndex.get(category);
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prev) {
      idx = (idx + 1) % list.length;
    }
    this.lastClipIndex.set(category, idx);
    return list[idx];
  }

  async playVoiceCategory(category, { interrupt = false } = {}) {
    if (this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    const clip = this.pickClip(category);
    if (!clip) {
      return;
    }

    let buffer = this.buffers.get(clip.src);
    if (!buffer && !this.failedAssets.has(clip.src)) {
      buffer = await this.loadBuffer(clip.src);
    }
    if (!buffer) {
      return;
    }

    if (interrupt && this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // Already stopped
      }
      this.activeVoiceSource = null;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const clipGain = ctx.createGain();
    const vol = clip.volume ?? 0.9;
    clipGain.gain.setValueAtTime(vol, ctx.currentTime);

    source.connect(clipGain);
    clipGain.connect(this.voiceGain);

    const maxDur = clip.maxDurationSec
      ? Math.min(clip.maxDurationSec, buffer.duration)
      : buffer.duration;

    // Gentle fade-out at end if clipped so it never clicks
    if (clip.maxDurationSec && buffer.duration > clip.maxDurationSec) {
      const fadeStart = ctx.currentTime + Math.max(0.05, maxDur - 0.08);
      clipGain.gain.setValueAtTime(vol, fadeStart);
      clipGain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + maxDur);
    }

    this.activeVoiceSource = source;
    source.onended = () => {
      if (this.activeVoiceSource === source) {
        this.activeVoiceSource = null;
      }
    };

    source.start(0, 0, maxDur);
  }

  async startMusic() {
    this.bgmWanted = true;
    if (this.muted || this.bgmPlaying) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    const clip = this.pickClip('bgm');
    if (!clip) {
      return;
    }

    let buffer = this.buffers.get(clip.src);
    if (!buffer && !this.failedAssets.has(clip.src)) {
      buffer = await this.loadBuffer(clip.src);
    }
    if (!buffer || this.muted || this.bgmPlaying || !this.bgmWanted) {
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    this.musicGain.gain.setValueAtTime(clip.volume ?? 1.5, ctx.currentTime);
    source.connect(this.musicGain);
    source.start(0);

    this.bgmSource = source;
    this.bgmPlaying = true;
    source.onended = () => {
      if (this.bgmSource === source) {
        this.bgmSource = null;
        this.bgmPlaying = false;
      }
    };
  }

  stopMusic() {
    this.bgmWanted = false;
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // Ignore if already stopped
      }
      this.bgmSource = null;
    }
    this.bgmPlaying = false;
  }

  duckMusic(factor = 0.25, durationSec = 0.8) {
    if (!this.ctx || !this.musicGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const baseVol = VOICE_CLIP_BANK.bgm[0]?.volume ?? 1.5;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(baseVol * factor, now, 0.04);
    this.musicGain.gain.setTargetAtTime(baseVol, now + durationSec, 0.2);
  }

  hasLoadedClip(category) {
    const list = VOICE_CLIP_BANK[category];
    return Boolean(list && list.some((c) => this.buffers.has(c.src)));
  }

  playStartVoice() {
    if (this.hasLoadedClip('start')) {
      this.duckMusic(0.35, 1.4);
    }
    this.playVoiceCategory('start', { interrupt: true });
  }

  playJumpVoice() {
    const now = performance.now();
    // Prevent overlapping rapid-fire voice spam while still sounding snappy
    if (now - this.lastJumpAt < 230) {
      return;
    }
    this.lastJumpAt = now;
    this.playVoiceCategory('jump', { interrupt: false });
  }

  playCollisionVoice() {
    if (this.hasLoadedClip('collision')) {
      this.duckMusic(0.2, 1.2);
    }
    this.playVoiceCategory('collision', { interrupt: true });
  }

  playGameOverVoice() {
    this.stopMusic();
    this.playVoiceCategory('gameOver', { interrupt: true });
  }

  // Subtle non-voice arcade chimes for score, button taps, and new-record fanfare
  playUiClick() {
    if (this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playScoreTick() {
    if (this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const notes = [660, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  playNewRecordFanfare() {
    if (this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.09;
      const dur = idx === fanfare.length - 1 ? 0.36 : 0.14;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  getMissingAssets() {
    return Array.from(this.failedAssets);
  }
}
