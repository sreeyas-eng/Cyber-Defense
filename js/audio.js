import { clamp } from './utils.js';

export const AUDIO_STORAGE_KEY = 'cyber-defense:audio:v1';

export const SOUND_EFFECTS = Object.freeze({
  BUTTON_CLICK: 'click',
  NODE_SELECT: 'select',
  FIREWALL_ALLOCATE: 'allocate',
  DEFENSE_SUCCESS: 'defend',
  ATTACK_IMPACT: 'impact',
  NODE_DESTROYED: 'destroy',
  INVALID_ACTION: 'invalid',
  LEVEL_COMPLETE: 'levelComplete',
  GAME_OVER: 'gameOver',
  VICTORY: 'victory',
});

const COOLDOWN_MS = Object.freeze({
  [SOUND_EFFECTS.BUTTON_CLICK]: 45,
  [SOUND_EFFECTS.NODE_SELECT]: 60,
  [SOUND_EFFECTS.FIREWALL_ALLOCATE]: 85,
  [SOUND_EFFECTS.DEFENSE_SUCCESS]: 95,
  [SOUND_EFFECTS.ATTACK_IMPACT]: 115,
  [SOUND_EFFECTS.NODE_DESTROYED]: 160,
  [SOUND_EFFECTS.INVALID_ACTION]: 100,
  [SOUND_EFFECTS.LEVEL_COMPLETE]: 450,
  [SOUND_EFFECTS.GAME_OVER]: 500,
  [SOUND_EFFECTS.VICTORY]: 500,
});

const MAX_CONCURRENT_VOICES = 8;

/**
 * Reusable lightweight audio manager using original Web Audio API procedural synthesis,
 * with graceful fallback when audio contexts or optional external files are unavailable.
 */
export class AudioManager {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   * @param {string} [options.storageKey=AUDIO_STORAGE_KEY]
   * @param {Storage | null} [options.storage]
   * @param {Record<string, string> | null} [options.assetMap=null] - Optional custom audio file URLs.
   */
  constructor({
    eventBus = null,
    storageKey = AUDIO_STORAGE_KEY,
    storage = typeof window !== 'undefined' ? window.localStorage : null,
    assetMap = null,
  } = {}) {
    this.eventBus = eventBus;
    this.storageKey = storageKey;
    this.storage = storage;
    this.assetMap = assetMap && typeof assetMap === 'object' ? { ...assetMap } : null;

    this.muted = false;
    this.masterVolume = 0.7;
    this.context = null;
    this.masterGain = null;
    this.musicAudio = null;
    this._activeVoices = 0;
    this._hasUserGesture = false;
    /** @type {Map<string, number>} */
    this._lastPlayedAt = new Map();
    /** @type {Set<string>} */
    this._failedAssets = new Set();
    this._unlockAbortController = null;

    this.loadPreferences();
    this.bindUnlockListeners();
  }

  /**
   * Restore mute and master volume preferences from localStorage safely.
   */
  loadPreferences() {
    if (!this.storage) return;

    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (typeof parsed.muted === 'boolean') {
        this.muted = parsed.muted;
      }
      if (Number.isFinite(parsed.volume)) {
        this.masterVolume = clamp(parsed.volume, 0, 1);
      }
    } catch {
      this.muted = false;
      this.masterVolume = 0.7;
    }
  }

  /**
   * Persist mute and master volume preferences to localStorage.
   */
  savePreferences() {
    if (!this.storage) return;

    try {
      this.storage.setItem(
        this.storageKey,
        JSON.stringify({
          muted: this.muted,
          volume: Number(this.masterVolume.toFixed(2)),
        })
      );
    } catch {
      // Ignore storage quota or private browsing errors gracefully.
    }
  }

  /**
   * Attach one-time user gesture listeners to unlock browser AudioContext safely.
   */
  bindUnlockListeners() {
    if (typeof window === 'undefined') return;
    this.unbindUnlockListeners();

    this._unlockAbortController = new AbortController();
    const { signal } = this._unlockAbortController;
    const handleGesture = () => {
      this._hasUserGesture = true;
      this.unlock();
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true, signal });
    window.addEventListener('keydown', handleGesture, { passive: true, signal });
  }

  /**
   * Remove browser gesture unlock listeners.
   */
  unbindUnlockListeners() {
    if (this._unlockAbortController) {
      this._unlockAbortController.abort();
      this._unlockAbortController = null;
    }
  }

  /**
   * Lazily initialize or resume Web Audio context upon user interaction.
   * Safe no-op when Web Audio API is unsupported.
   * @returns {boolean} True if an AudioContext is ready and running.
   */
  unlock() {
    if (typeof window === 'undefined') return false;
    if (!this._hasUserGesture && !this.context) return false;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return false;
    }

    try {
      if (!this.context) {
        this.context = new AudioCtx();
        this.masterGain = this.context.createGain();
        this.masterGain.connect(this.context.destination);
        this.syncMasterGain();
      }

      if (this.context.state === 'suspended') {
        this.context
          .resume()
          .then(() => {
            if (this.context && this.context.state === 'running') {
              this.unbindUnlockListeners();
            }
          })
          .catch(() => {});
      }

      if (this.context.state === 'running') {
        this.unbindUnlockListeners();
        return true;
      }
    } catch {
      this.context = null;
      this.masterGain = null;
      return false;
    }

    return false;
  }

  /**
   * Synchronize Web Audio master GainNode and optional background audio volume.
   */
  syncMasterGain() {
    const effective = this.muted ? 0 : this.masterVolume;
    if (this.masterGain && this.context) {
      try {
        this.masterGain.gain.setValueAtTime(effective, this.context.currentTime);
      } catch {
        // Ignore context timing errors gracefully.
      }
    }
    if (this.musicAudio) {
      this.musicAudio.muted = this.muted;
      this.musicAudio.volume = clamp(effective * 0.45, 0, 1);
    }
  }

  /**
   * @returns {boolean}
   */
  isMuted() {
    return this.muted;
  }

  /**
   * Set mute state, persist preference, and notify listeners.
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.muted = Boolean(muted);
    this.syncMasterGain();
    this.savePreferences();
    if (this.eventBus) {
      this.eventBus.emit('audio:changed', { muted: this.muted, volume: this.masterVolume });
    }
  }

  /**
   * Toggle mute/unmute state.
   * @returns {boolean} New muted state.
   */
  toggleMute() {
    this._hasUserGesture = true;
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.play(SOUND_EFFECTS.BUTTON_CLICK);
    }
    return this.muted;
  }

  /**
   * @returns {number} Normalized master volume in [0, 1].
   */
  getMasterVolume() {
    return this.masterVolume;
  }

  /**
   * Set normalized master volume in [0, 1], persist preference, and notify listeners.
   * @param {number} volume
   */
  setMasterVolume(volume) {
    const next = clamp(Number.isFinite(volume) ? volume : this.masterVolume, 0, 1);
    this.masterVolume = next;
    this.syncMasterGain();
    this.savePreferences();
    if (this.eventBus) {
      this.eventBus.emit('audio:changed', { muted: this.muted, volume: this.masterVolume });
    }
  }

  /**
   * Optional background music hook when a valid licensed audio file URL is provided.
   * Never fails or blocks gameplay if unavailable or restricted.
   * @param {string | null} trackUrl
   */
  playMusic(trackUrl = null) {
    if (!trackUrl || typeof Audio === 'undefined') {
      return;
    }

    try {
      this.stopMusic();
      const audio = new Audio(trackUrl);
      audio.loop = true;
      audio.muted = this.muted;
      audio.volume = clamp((this.muted ? 0 : this.masterVolume) * 0.45, 0, 1);
      audio.addEventListener('error', () => {
        if (this.musicAudio === audio) {
          this.musicAudio = null;
        }
      });
      this.musicAudio = audio;
      const promise = audio.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    } catch {
      this.musicAudio = null;
    }
  }

  /**
   * Stop background music if playing.
   */
  stopMusic() {
    if (!this.musicAudio) return;
    try {
      this.musicAudio.pause();
      this.musicAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors.
    }
    this.musicAudio = null;
  }

  /**
   * Play a named sound effect while enforcing cooldowns, voice limits, mute, and browser policies.
   * Falls back from external audio files to Web Audio procedural tones seamlessly.
   * @param {string} effectKey
   */
  play(effectKey) {
    if (!effectKey || this.muted || this.masterVolume <= 0.001) {
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minInterval = COOLDOWN_MS[effectKey] ?? 75;
    const lastAt = this._lastPlayedAt.get(effectKey) ?? -Infinity;
    if (now - lastAt < minInterval) {
      return;
    }

    if (this._activeVoices >= MAX_CONCURRENT_VOICES) {
      return;
    }

    this._lastPlayedAt.set(effectKey, now);

    // Try optional configured audio asset first; fall back cleanly to procedural synthesis
    const assetUrl = this.assetMap?.[effectKey];
    if (assetUrl && !this._failedAssets.has(assetUrl) && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(assetUrl);
        audio.volume = clamp(this.masterVolume, 0, 1);
        audio.addEventListener(
          'error',
          () => {
            this._failedAssets.add(assetUrl);
            this.playSynthesized(effectKey);
          },
          { once: true }
        );
        const promise = audio.play();
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {
            this.playSynthesized(effectKey);
          });
        }
        return;
      } catch {
        this._failedAssets.add(assetUrl);
      }
    }

    this.playSynthesized(effectKey);
  }

  /**
   * Synthesize lightweight original cyber sound effects via Web Audio API.
   * @param {string} effectKey
   */
  playSynthesized(effectKey) {
    if (!this.unlock() || !this.context || !this.masterGain) {
      return;
    }

    const ctx = this.context;
    const now = ctx.currentTime;

    switch (effectKey) {
      case SOUND_EFFECTS.BUTTON_CLICK:
        this.scheduleTone({ startFreq: 760, endFreq: 520, duration: 0.045, type: 'sine', gain: 0.16, time: now });
        break;

      case SOUND_EFFECTS.NODE_SELECT:
        this.scheduleTone({ startFreq: 520, endFreq: 780, duration: 0.07, type: 'sine', gain: 0.15, time: now });
        break;

      case SOUND_EFFECTS.FIREWALL_ALLOCATE:
        this.scheduleTone({ startFreq: 360, endFreq: 720, duration: 0.14, type: 'triangle', gain: 0.18, time: now });
        this.scheduleTone({
          startFreq: 540,
          endFreq: 1080,
          duration: 0.12,
          type: 'sine',
          gain: 0.11,
          time: now + 0.03,
        });
        break;

      case SOUND_EFFECTS.DEFENSE_SUCCESS:
        this.scheduleTone({ startFreq: 660, endFreq: 990, duration: 0.1, type: 'triangle', gain: 0.16, time: now });
        break;

      case SOUND_EFFECTS.ATTACK_IMPACT:
        this.scheduleTone({
          startFreq: 230,
          endFreq: 90,
          duration: 0.11,
          type: 'sawtooth',
          gain: 0.16,
          cutoffHz: 620,
          time: now,
        });
        break;

      case SOUND_EFFECTS.NODE_DESTROYED:
        this.scheduleTone({
          startFreq: 280,
          endFreq: 52,
          duration: 0.3,
          type: 'sawtooth',
          gain: 0.24,
          cutoffHz: 520,
          time: now,
        });
        this.scheduleTone({
          startFreq: 140,
          endFreq: 42,
          duration: 0.26,
          type: 'square',
          gain: 0.1,
          cutoffHz: 360,
          time: now + 0.05,
        });
        break;

      case SOUND_EFFECTS.INVALID_ACTION:
        this.scheduleTone({ startFreq: 190, endFreq: 145, duration: 0.08, type: 'triangle', gain: 0.16, time: now });
        break;

      case SOUND_EFFECTS.LEVEL_COMPLETE:
        this.scheduleTone({ startFreq: 523.25, duration: 0.1, type: 'triangle', gain: 0.18, time: now });
        this.scheduleTone({ startFreq: 659.25, duration: 0.1, type: 'triangle', gain: 0.18, time: now + 0.09 });
        this.scheduleTone({ startFreq: 783.99, duration: 0.18, type: 'triangle', gain: 0.2, time: now + 0.18 });
        break;

      case SOUND_EFFECTS.GAME_OVER:
        this.scheduleTone({
          startFreq: 349.23,
          endFreq: 320,
          duration: 0.16,
          type: 'sawtooth',
          gain: 0.18,
          cutoffHz: 750,
          time: now,
        });
        this.scheduleTone({
          startFreq: 293.66,
          endFreq: 260,
          duration: 0.16,
          type: 'sawtooth',
          gain: 0.18,
          cutoffHz: 650,
          time: now + 0.15,
        });
        this.scheduleTone({
          startFreq: 220,
          endFreq: 150,
          duration: 0.28,
          type: 'sawtooth',
          gain: 0.2,
          cutoffHz: 520,
          time: now + 0.3,
        });
        break;

      case SOUND_EFFECTS.VICTORY:
        this.scheduleTone({ startFreq: 523.25, duration: 0.1, type: 'triangle', gain: 0.18, time: now });
        this.scheduleTone({ startFreq: 659.25, duration: 0.1, type: 'triangle', gain: 0.18, time: now + 0.09 });
        this.scheduleTone({ startFreq: 783.99, duration: 0.12, type: 'triangle', gain: 0.18, time: now + 0.18 });
        this.scheduleTone({ startFreq: 1046.5, duration: 0.26, type: 'sine', gain: 0.22, time: now + 0.28 });
        break;

      default:
        break;
    }
  }

  /**
   * Schedule a short envelope-shaped Web Audio oscillator voice with automatic cleanup.
   * @param {object} params
   */
  scheduleTone({
    startFreq,
    endFreq = startFreq,
    duration = 0.08,
    type = 'sine',
    gain = 0.16,
    cutoffHz = 0,
    time,
  }) {
    if (!this.context || !this.masterGain) return;

    try {
      const ctx = this.context;
      const startTime = Number.isFinite(time) ? time : ctx.currentTime;
      const endTime = startTime + Math.max(0.02, duration);

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
      if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), endTime);
      }

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), startTime + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, endTime);

      if (cutoffHz > 0) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoffHz, startTime);
        osc.connect(filter);
        filter.connect(env);
      } else {
        osc.connect(env);
      }

      env.connect(this.masterGain);
      this._activeVoices += 1;
      osc.addEventListener(
        'ended',
        () => {
          this._activeVoices = Math.max(0, this._activeVoices - 1);
          try {
            osc.disconnect();
            env.disconnect();
          } catch {
            // Ignore cleanup errors.
          }
        },
        { once: true }
      );

      osc.start(startTime);
      osc.stop(endTime + 0.01);
    } catch {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
    }
  }

  /**
   * Release listeners, music, and audio context cleanly.
   */
  destroy() {
    this.unbindUnlockListeners();
    this.stopMusic();
    if (this.context) {
      try {
        this.context.close().catch(() => {});
      } catch {
        // Ignore close errors.
      }
      this.context = null;
      this.masterGain = null;
    }
  }
}
