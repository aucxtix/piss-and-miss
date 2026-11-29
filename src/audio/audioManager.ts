import { GameSettings } from '../types/game';
import { VOICE_LINES, VoiceCategory, VoiceLine } from './voiceLines';

export type SfxKind =
  | 'click'
  | 'chargeTick'
  | 'shoot'
  | 'splashGround'
  | 'splashWall'
  | 'splashBucket'
  | 'bullseye'
  | 'ring'
  | 'secret'
  | 'fail'
  | 'chaos'
  | 'bounce';

export interface SubtitleEvent {
  text: string;
  category: VoiceCategory;
  timestamp: number;
}

type SubtitleListener = (event: SubtitleEvent | null) => void;

class AudioManager {
  private ctx: AudioContext | null = null;
  private settings: GameSettings = {
    masterVolume: 0.8,
    sfxVolume: 0.85,
    voiceVolume: 0.9,
    muted: false,
    subtitlesEnabled: true,
    reducedMotion: false,
    showTrajectoryHint: true,
    graphicsQuality: 'auto',
    resolutionScale: 'auto',
  };

  private lastPlayedByCategory: Partial<Record<VoiceCategory, string>> = {};
  private lastVoiceTime = 0;
  private subtitleTimeout: ReturnType<typeof setTimeout> | null = null;
  private subtitleListeners = new Set<SubtitleListener>();

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    if (this.settings.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browsers where speechSynthesis throws in headless mode
      }
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
  }

  public subscribeSubtitles(listener: SubtitleListener): () => void {
    this.subtitleListeners.add(listener);
    return () => {
      this.subtitleListeners.delete(listener);
    };
  }

  private emitSubtitle(event: SubtitleEvent | null): void {
    for (const listener of this.subtitleListeners) {
      listener(event);
    }
  }

  private getEffectiveSfxGain(): number {
    if (this.settings.muted) return 0;
    return Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.sfxVolume));
  }

  private getEffectiveVoiceGain(): number {
    if (this.settings.muted) return 0;
    return Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.voiceVolume));
  }

  public playSfx(kind: SfxKind, pitchFactor = 1): void {
    const gainLevel = this.getEffectiveSfxGain();
    if (gainLevel <= 0.01) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    try {
      switch (kind) {
        case 'click':
          this.tone(now, 660 * pitchFactor, 880 * pitchFactor, 0.06, 'triangle', 0.18 * gainLevel);
          break;
        case 'chargeTick':
          this.tone(
            now,
            240 + pitchFactor * 360,
            260 + pitchFactor * 380,
            0.05,
            'sine',
            0.12 * gainLevel
          );
          break;
        case 'shoot':
          this.noiseBurst(now, 0.18, 800, 2200, 0.22 * gainLevel);
          this.tone(now, 320, 580, 0.14, 'sine', 0.18 * gainLevel);
          break;
        case 'splashGround':
          this.noiseBurst(now, 0.12, 500, 1400, 0.15 * gainLevel);
          break;
        case 'splashWall':
          this.tone(now, 210, 110, 0.1, 'square', 0.16 * gainLevel);
          this.noiseBurst(now, 0.08, 700, 1800, 0.12 * gainLevel);
          break;
        case 'splashBucket':
          this.tone(now, 420, 740, 0.15, 'sine', 0.25 * gainLevel);
          this.noiseBurst(now + 0.04, 0.14, 900, 2400, 0.18 * gainLevel);
          break;
        case 'bullseye':
          this.tone(now, 523.25, 523.25, 0.11, 'triangle', 0.28 * gainLevel);
          this.tone(now + 0.09, 659.25, 659.25, 0.11, 'triangle', 0.28 * gainLevel);
          this.tone(now + 0.18, 783.99, 1046.5, 0.24, 'triangle', 0.32 * gainLevel);
          break;
        case 'ring':
          this.tone(now, 740, 1180, 0.14, 'sine', 0.22 * gainLevel);
          break;
        case 'secret':
          this.tone(now, 587, 880, 0.12, 'sine', 0.26 * gainLevel);
          this.tone(now + 0.11, 880, 1318, 0.22, 'sine', 0.28 * gainLevel);
          break;
        case 'fail':
          this.tone(now, 330, 290, 0.16, 'sawtooth', 0.16 * gainLevel);
          this.tone(now + 0.16, 270, 180, 0.28, 'sawtooth', 0.16 * gainLevel);
          break;
        case 'chaos':
          this.tone(now, 480, 220, 0.2, 'sawtooth', 0.18 * gainLevel);
          this.tone(now + 0.15, 220, 560, 0.2, 'sawtooth', 0.18 * gainLevel);
          break;
        case 'bounce':
          this.tone(now, 240 * pitchFactor, 520 * pitchFactor, 0.08, 'sine', 0.12 * gainLevel);
          break;
      }
    } catch {
      // Safe fallback if audio node creation fails
    }
  }

  private tone(
    startTime: number,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + durationSec);

    gain.gain.setValueAtTime(Math.max(0.001, volume), startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  private noiseBurst(
    startTime: number,
    durationSec: number,
    lowHz: number,
    highHz: number,
    volume: number
  ): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((lowHz + highHz) / 2, startTime);
    filter.Q.setValueAtTime(1.5, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
  }

  public pickVoiceLine(category: VoiceCategory): VoiceLine {
    const pool = VOICE_LINES[category];
    const lastId = this.lastPlayedByCategory[category];
    const filtered = pool.length > 1 ? pool.filter((l) => l.id !== lastId) : pool;
    const chosen = filtered[Math.floor(Math.random() * filtered.length)] ?? pool[0];
    this.lastPlayedByCategory[category] = chosen.id;
    return chosen;
  }

  public triggerVoice(category: VoiceCategory, force = false): VoiceLine | null {
    const now = Date.now();
    if (!force && now - this.lastVoiceTime < 1400) {
      return null;
    }
    this.lastVoiceTime = now;
    const line = this.pickVoiceLine(category);

    if (this.settings.subtitlesEnabled) {
      this.emitSubtitle({ text: line.text, category, timestamp: now });
      if (this.subtitleTimeout) clearTimeout(this.subtitleTimeout);
      this.subtitleTimeout = setTimeout(() => {
        this.emitSubtitle(null);
      }, 3400);
    }

    const voiceGain = this.getEffectiveVoiceGain();
    if (
      voiceGain > 0.02 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(line.text);
        utter.lang = 'en-IN';
        utter.volume = voiceGain;
        utter.pitch = Math.max(0.6, Math.min(1.6, line.pitch + (Math.random() * 0.08 - 0.04)));
        utter.rate = line.rate;
        window.speechSynthesis.speak(utter);
      } catch {
        // Fallback: subtitle + funny voice synth chirp already handles headless/restricted environments
      }
    }

    return line;
  }
}

export const audioManager = new AudioManager();
