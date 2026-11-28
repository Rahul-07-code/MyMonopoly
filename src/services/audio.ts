import type { MapId } from '../engine/types';

export type SoundEffectId =
  | 'dice'
  | 'hop'
  | 'coin'
  | 'buy'
  | 'rent'
  | 'card'
  | 'jail'
  | 'auctionTick'
  | 'hack'
  | 'bankrupt'
  | 'win'
  | 'error';

const MAP_SCALES: Record<MapId, number[]> = {
  metros: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], // C major pentatonic
  india: [261.63, 277.18, 329.63, 349.23, 392.0, 415.3], // Bhairav-inspired
  neotokyo: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // A minor synth
  island: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33], // D major tropical
  'kmitians-only': [261.63, 311.13, 349.23, 392.0, 466.16, 523.25], // Playful C minor blues
  'ipl-cricket-universe': [293.66, 369.99, 440.0, 554.37, 587.33], // Energetic D major stadium fanfare
};

/**
 * TC-05, FR-AUD-01, FR-AUD-02: Zero-asset Web Audio API synthesizer with
 * master gain, DynamicsCompressor, polyphony limit of 8, and optional ambient loop.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private activeVoices = 0;
  private readonly maxPolyphony = 8;

  private masterVol = 0.75;
  private sfxVol = 0.85;
  private musicVol = 0.35;
  private muted = false;
  private ambientEnabled = false;
  private ambientTimer: number | null = null;
  private ambientStep = 0;
  private currentMap: MapId = 'metros';

  public unlock(fromUserGesture = true): void {
    if (typeof window === 'undefined') return;
    if (!fromUserGesture && !this.ctx) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(compressor);
      this.musicGain.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended' && fromUserGesture) {
      void this.ctx.resume();
    }
    if (this.ambientEnabled && this.ambientTimer === null && this.ctx.state === 'running') {
      this.startAmbientLoop();
    }
  }

  public configure(opts: {
    masterVolume: number;
    sfxVolume: number;
    musicVolume: number;
    muted: boolean;
    ambientMusic: boolean;
    mapId?: MapId;
  }): void {
    this.masterVol = opts.masterVolume;
    this.sfxVol = opts.sfxVolume;
    this.musicVol = opts.musicVolume;
    this.muted = opts.muted;
    if (opts.mapId) this.currentMap = opts.mapId;
    this.applyVolumes();

    const wantAmbient = opts.ambientMusic && !opts.muted;
    if (wantAmbient !== this.ambientEnabled) {
      this.ambientEnabled = wantAmbient;
      if (wantAmbient && this.ctx) this.startAmbientLoop();
      else this.stopAmbientLoop();
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.4, now, 0.05);
  }

  private acquireVoice(duration: number): boolean {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return false;
    if (this.activeVoices >= this.maxPolyphony) return false;
    this.activeVoices++;
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(duration * 1000) + 40);
    return true;
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    startOffset: number,
    duration: number,
    volume: number,
    dest?: GainNode,
    endFreq?: number
  ): void {
    if (!this.ctx) return;
    const target = dest ?? this.sfxGain;
    if (!target) return;
    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(startOffset: number, duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (i * 16807 % 2147483647) / 1073741824 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  public playDiceClack(intensity: number): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const clamped = Math.max(0.15, Math.min(1, intensity));
    if (!this.acquireVoice(0.12)) return;
    this.playNoise(0, 0.045, 1300 + clamped * 950, 0.32 * clamped);
    this.playTone(
      170 + clamped * 110,
      'triangle',
      0,
      0.055,
      0.26 * clamped,
      undefined,
      95 + clamped * 30
    );
  }

  public play(sfx: SoundEffectId, stepIndex = 0): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    switch (sfx) {
      case 'dice': {
        // Subtle throw whoosh; bounce impacts are triggered live by Dice physics via playDiceClack
        if (!this.acquireVoice(0.2)) return;
        this.playNoise(0, 0.09, 950, 0.14);
        break;
      }
      case 'hop': {
        if (!this.acquireVoice(0.14)) return;
        const base = 360 + Math.min(12, stepIndex) * 30;
        this.playTone(base, 'sine', 0, 0.09, 0.22, undefined, base + 90);
        break;
      }
      case 'coin': {
        if (!this.acquireVoice(0.28)) return;
        this.playTone(988, 'sine', 0, 0.09, 0.25);
        this.playTone(1319, 'sine', 0.08, 0.16, 0.28);
        break;
      }
      case 'buy': {
        if (!this.acquireVoice(0.45)) return;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => this.playTone(n, 'triangle', i * 0.075, 0.16, 0.24));
        break;
      }
      case 'rent': {
        if (!this.acquireVoice(0.32)) return;
        this.playTone(440, 'triangle', 0, 0.13, 0.24);
        this.playTone(330, 'triangle', 0.12, 0.18, 0.24);
        break;
      }
      case 'card': {
        if (!this.acquireVoice(0.22)) return;
        this.playNoise(0, 0.16, 2200, 0.25);
        break;
      }
      case 'jail': {
        if (!this.acquireVoice(0.42)) return;
        this.playTone(110, 'sawtooth', 0, 0.32, 0.22, undefined, 82);
        break;
      }
      case 'auctionTick': {
        if (!this.acquireVoice(0.1)) return;
        this.playTone(880, 'square', 0, 0.04, 0.12);
        break;
      }
      case 'hack': {
        if (!this.acquireVoice(0.42)) return;
        const freqs = [660, 440, 880, 330, 990];
        freqs.forEach((f, i) => this.playTone(f, 'square', i * 0.055, 0.06, 0.16));
        break;
      }
      case 'bankrupt': {
        if (!this.acquireVoice(0.65)) return;
        const notes = [392, 349.23, 311.13, 261.63];
        notes.forEach((n, i) => this.playTone(n, 'sawtooth', i * 0.12, 0.2, 0.18));
        break;
      }
      case 'win': {
        if (!this.acquireVoice(0.9)) return;
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        notes.forEach((n, i) => this.playTone(n, 'triangle', i * 0.1, 0.28, 0.25));
        break;
      }
      case 'error': {
        if (!this.acquireVoice(0.22)) return;
        this.playTone(140, 'sawtooth', 0, 0.15, 0.18);
        break;
      }
    }
  }

  private startAmbientLoop(): void {
    if (this.ambientTimer !== null) return;
    this.ambientTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.ambientEnabled || this.muted || this.ctx.state !== 'running') return;
      const scale = MAP_SCALES[this.currentMap];
      const idx = (this.ambientStep * 7 + (this.ambientStep % 3)) % scale.length;
      const freq = scale[idx] * (this.ambientStep % 4 === 0 ? 0.5 : 1);
      this.playTone(freq, this.currentMap === 'neotokyo' ? 'triangle' : 'sine', 0, 0.55, 0.14, this.musicGain);
      this.ambientStep++;
    }, 650);
  }

  private stopAmbientLoop(): void {
    if (this.ambientTimer !== null) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }
}

export const audioEngine = new AudioEngine();
