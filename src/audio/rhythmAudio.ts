import { AudioSettings, RhythmStyle } from '../chess/types';

export type SoundEvent = 'move' | 'capture' | 'castle' | 'promote' | 'check' | 'gameover' | 'draw' | 'tick' | 'illegal';

class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private schedulerId: number | null = null;
  private step = 0;
  private currentStyle: RhythmStyle = 'off';
  private currentBpm = 88;
  private currentVolume = 0.55;
  private sfxEnabled = true;
  private isPlaying = false;
  private isUrgent = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.currentVolume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.25);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public configure(settings: AudioSettings, activePlaying: boolean, urgentClock: boolean): void {
    this.sfxEnabled = settings.sfxEnabled;
    this.currentVolume = Math.max(0, Math.min(1, settings.volume));
    this.currentBpm = Math.max(60, Math.min(140, settings.bpm));
    this.currentStyle = settings.rhythmStyle;
    this.isPlaying = activePlaying;
    this.isUrgent = urgentClock;

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.currentVolume, this.ctx.currentTime, 0.03);
    }

    const shouldLoop = this.isPlaying && this.currentStyle !== 'off' && this.currentVolume > 0.01;
    if (shouldLoop) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  public previewBeat(style: RhythmStyle, bpm: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), ctx.currentTime);
    const effectiveStyle = style === 'off' ? 'ambient' : style;
    const intervalMs = (60 / Math.max(60, Math.min(140, bpm)) / 2) * 1000;
    for (let i = 0; i < 4; i++) {
      window.setTimeout(() => {
        this.playGrooveStep(effectiveStyle, i, false);
      }, i * intervalMs);
    }
  }

  private startLoop(): void {
    this.stopLoop();
    const stepMs = Math.max(180, (60 / this.currentBpm / 2) * 1000);
    this.schedulerId = window.setInterval(() => {
      if (!this.isPlaying || this.currentStyle === 'off') {
        this.stopLoop();
        return;
      }
      this.playGrooveStep(this.currentStyle, this.step, this.isUrgent);
      this.step = (this.step + 1) % 8;
    }, stepMs);
  }

  public stopLoop(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private playWoodBlock(freq: number, gainAmt: number, duration = 0.065): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + duration);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.1, now);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmt, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playShaker(gainAmt: number, highpassFreq = 4500, duration = 0.04): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpassFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmt, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  private playSoftBass(freq: number, gainAmt: number, duration = 0.14): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainAmt, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playGrooveStep(style: RhythmStyle, step: number, urgent: boolean): void {
    const s = step % 8;
    const boost = urgent ? 1.25 : 1;

    if (style === 'ambient') {
      // Gentle, non-fatiguing warm pentatonic marimba + muted pulse (zero harsh highs)
      const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 329.63, 293.66, 392.0];
      if (s === 0) {
        this.playSoftBass(98, 0.14 * boost, 0.24);
        this.playWoodBlock(pentatonic[0], 0.08 * boost, 0.18);
      } else if (s === 2) {
        this.playWoodBlock(pentatonic[2], 0.065 * boost, 0.16);
      } else if (s === 4) {
        this.playSoftBass(110, 0.1 * boost, 0.2);
        this.playWoodBlock(pentatonic[3], 0.075 * boost, 0.17);
      } else if (s === 6) {
        this.playWoodBlock(pentatonic[5], 0.055 * boost, 0.15);
      } else if (s === 7 && urgent) {
        this.playWoodBlock(440, 0.06, 0.09);
      }
      if (s % 2 === 0) {
        this.playShaker(0.018 * boost, 3600, 0.035);
      }
    } else if (style === 'wood') {
      // Minimalist wooden club pulse: 1 . 3 . 5 . 7 .
      if (s === 0) {
        this.playSoftBass(112, 0.2 * boost, 0.12);
        this.playWoodBlock(680, 0.16 * boost, 0.05);
      } else if (s === 3) {
        this.playWoodBlock(520, 0.09 * boost, 0.045);
      } else if (s === 4) {
        this.playWoodBlock(820, 0.13 * boost, 0.048);
      } else if (s === 6) {
        this.playWoodBlock(580, 0.08 * boost, 0.042);
      }
      if (urgent && s % 2 === 1) {
        this.playShaker(0.055, 6200, 0.025);
      }
    } else if (style === 'bossa') {
      // Gentle bossa-inspired marimba + shaker pattern
      if (s === 0 || s === 4) this.playSoftBass(98, 0.18 * boost, 0.16);
      if (s === 0 || s === 3 || s === 6) {
        const notes = [392, 493.88, 440];
        this.playWoodBlock(notes[s === 0 ? 0 : s === 3 ? 1 : 2], 0.12 * boost, 0.09);
      }
      if (s % 2 === 0) {
        this.playShaker(0.05 * boost, 5200, 0.032);
      } else {
        this.playShaker(0.028 * boost, 6800, 0.025);
      }
    } else if (style === 'clock') {
      // Mechanical chess-clock tick-tock pulse
      if (s % 2 === 0) {
        const high = (s / 2) % 2 === 0;
        this.playWoodBlock(high ? 1150 : 900, (urgent ? 0.19 : 0.12), 0.028);
        this.playShaker(urgent ? 0.07 : 0.035, 7000, 0.018);
      } else if (urgent) {
        this.playWoodBlock(1420, 0.08, 0.022);
      }
    }
  }

  public play(event: SoundEvent): void {
    if (!this.sfxEnabled || this.currentVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    switch (event) {
      case 'move': {
        this.playSoftBass(168, 0.28, 0.075);
        this.playWoodBlock(365, 0.5, 0.065);
        this.playShaker(0.085, 1900, 0.025);
        break;
      }
      case 'capture': {
        this.playSoftBass(145, 0.55, 0.11);
        this.playWoodBlock(280, 0.52, 0.08);
        this.playShaker(0.18, 1200, 0.05);
        break;
      }
      case 'castle': {
        this.playWoodBlock(340, 0.44, 0.06);
        window.setTimeout(() => this.playWoodBlock(430, 0.46, 0.065), 85);
        break;
      }
      case 'promote': {
        const notes = [440, 554.37, 659.25, 880];
        notes.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const t = now + idx * 0.055;
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
          osc.connect(gain);
          gain.connect(this.masterGain!);
          osc.start(t);
          osc.stop(t + 0.26);
        });
        break;
      }
      case 'check': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.22);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.32, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.27);
        this.playWoodBlock(310, 0.36, 0.06);
        break;
      }
      case 'gameover': {
        const chord = [293.66, 369.99, 440, 587.33];
        chord.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          const t = now + idx * 0.08;
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
          osc.connect(gain);
          gain.connect(this.masterGain!);
          osc.start(t);
          osc.stop(t + 0.76);
        });
        break;
      }
      case 'draw': {
        const notes = [392, 349.23];
        notes.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const t = now + idx * 0.12;
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
          osc.connect(gain);
          gain.connect(this.masterGain!);
          osc.start(t);
          osc.stop(t + 0.48);
        });
        break;
      }
      case 'tick': {
        this.playWoodBlock(1250, 0.16, 0.022);
        break;
      }
      case 'illegal': {
        this.playSoftBass(120, 0.25, 0.09);
        break;
      }
    }
  }
}

export const rhythmAudio = new RhythmAudioEngine();
