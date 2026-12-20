import type { MusicStyle } from '@/types/game';

export interface AudioConfig {
  enabled: boolean;
  musicStyle: MusicStyle;
  musicVol: number; // 0..100
  fxVol: number; // 0..100
  recordSound: boolean;
}

export interface AudioCredit {
  title: string;
  url: string;
}

const CLIP_FILES: Record<string, string> = {
  finish: '/audio/sfx-finish.mp3',
  score: '/audio/px-score.mp3',
  finale: '/audio/px-finale.mp3',
  pass: '/audio/px-pass.mp3',
  boom: '/audio/px-boom.mp3',
  // Optional extra Pixabay high-tension clips (loaded seamlessly if present!)
  bgmAction: '/audio/px-bgm-action.mp3',
  sfxTurbo: '/audio/px-sfx-turbo.mp3',
  sfxDrift: '/audio/px-sfx-drift.mp3',
  sfxCrash: '/audio/px-sfx-crash.mp3',
  sfxZap: '/audio/px-sfx-zap.mp3',
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;

  private activeMusicSrc: AudioBufferSourceNode | null = null;
  private activeMusicNode: GainNode | null = null;
  private activeFinishSrc: AudioBufferSourceNode | null = null;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private beatRunning = false;
  private lastSfxAt = new Map<string, number>();

  public config: AudioConfig = {
    enabled: true,
    musicStyle: 'trailer',
    musicVol: 68,
    fxVol: 95,
    recordSound: true,
  };

  public courseToneOffset = 0;
  public currentProgress = 0;
  public isCloseBattle = false;
  public isSlowMo = false;

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.duckGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.fxGain = this.ctx.createGain();

      this.musicGain.connect(this.duckGain);
      this.duckGain.connect(this.masterGain);
      this.fxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.recordDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.recordDest);
      this.applyLevels();
      void this.loadClips();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getRecordAudioStream(): MediaStream | null {
    this.unlock();
    if (!this.config.recordSound || !this.config.enabled || !this.recordDest) return null;
    return this.recordDest.stream;
  }

  public async loadClips(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      const ctx = this.ctx;
      if (!ctx) return;
      await Promise.all(
        Object.entries(CLIP_FILES).map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const ab = await res.arrayBuffer();
            if (ab.byteLength < 100) return;
            const decoded = await ctx.decodeAudioData(ab.slice(0));
            this.buffers.set(key, decoded);
          } catch {
            // Optional external clip unavailable; fallback procedural synth handles it smoothly
          }
        }),
      );
    })();
    return this.loadingPromise;
  }

  public applyLevels() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.fxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.config.enabled ? 1 : 0, now, 0.02);
    this.musicGain.gain.setTargetAtTime((this.config.musicVol / 100) * 0.72, now, 0.03);
    this.fxGain.gain.setTargetAtTime((this.config.fxVol / 100) * 0.95, now, 0.02);
  }

  private duck(depth = 0.36, hold = 0.25) {
    if (!this.ctx || !this.duckGain) return;
    const t = this.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setTargetAtTime(depth, t, 0.02);
    this.duckGain.gain.setTargetAtTime(1.0, t + hold, 0.14);
  }

  public startRaceMusic() {
    const ctx = this.unlock();
    if (!ctx) return;
    this.stopRaceMusic();
    this.stopFinishClip();

    if (this.config.musicStyle === 'trailer') {
      const buf = this.buffers.get('bgmAction') || this.buffers.get('score');
      if (buf && this.musicGain) {
        const src = ctx.createBufferSource();
        const g = ctx.createGain();
        src.buffer = buf;
        src.loop = true;
        // High-tension playback rate subtly intensifies with race progress!
        src.playbackRate.value = 1.04;
        g.gain.setValueAtTime(0.01, ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.95, ctx.currentTime + 0.35);
        src.connect(g);
        g.connect(this.musicGain);
        src.start();
        this.activeMusicSrc = src;
        this.activeMusicNode = g;
      }
      // Layer driving KartRider tension pulse on top of trailer score!
      this.startProceduralBeat(true);
    } else {
      this.startProceduralBeat(false);
    }
  }

  public updateTension(progress: number, closeBattle: boolean, slowMo: boolean) {
    this.currentProgress = progress;
    this.isCloseBattle = closeBattle;
    this.isSlowMo = slowMo;
    if (this.activeMusicSrc && this.ctx) {
      // Adrenaline tempo escalation in the final 30% of the race!
      const targetRate = slowMo ? 0.96 : 1.03 + (progress > 0.65 ? (progress - 0.65) * 0.26 : 0) + (closeBattle ? 0.04 : 0);
      this.activeMusicSrc.playbackRate.setTargetAtTime(targetRate, this.ctx.currentTime, 0.18);
    }
  }

  public stopRaceMusic() {
    this.beatRunning = false;
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.activeMusicSrc && this.ctx) {
      try {
        if (this.activeMusicNode) {
          this.activeMusicNode.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        }
        this.activeMusicSrc.stop(this.ctx.currentTime + 0.15);
      } catch {
        // already stopped
      }
      this.activeMusicSrc = null;
      this.activeMusicNode = null;
    }
  }

  public stopFinishClip() {
    if (this.activeFinishSrc) {
      try {
        this.activeFinishSrc.stop();
      } catch {
        // ignore
      }
      this.activeFinishSrc = null;
    }
  }

  public playPreview() {
    const ctx = this.unlock();
    if (!ctx) return;
    if (this.beatRunning || this.activeMusicSrc) {
      this.stopRaceMusic();
      return;
    }
    this.startRaceMusic();
    window.setTimeout(() => {
      if (this.beatRunning && this.currentProgress === 0) {
        this.stopRaceMusic();
      }
    }, 5500);
  }

  // High-tension 146 BPM KartRider Arcade Synthwave / Eurobeat Pulse!
  private startProceduralBeat(subtleLayer: boolean) {
    if (!this.ctx || !this.musicGain) return;
    this.beatRunning = true;
    this.beatStep = 0;

    const scale = [0, 3, 5, 7, 10, 12, 15, 17];
    const bassLine = [0, 0, 7, 0, 5, 5, 3, 7, 0, 0, 10, 7, 5, 7, 3, 5];
    const arpPattern = [0, 2, 4, 5, 4, 2, 3, 5, 0, 4, 6, 7, 5, 4, 2, 1];

    const tick = () => {
      if (!this.beatRunning || !this.ctx || !this.musicGain) return;
      const t = this.ctx.currentTime + 0.02;
      const step = this.beatStep++;
      const gainMul = subtleLayer ? 0.34 : 0.88;
      const tension = this.currentProgress > 0.65 || this.isCloseBattle ? 1.25 : 1.0;

      // Punchy 4-on-the-floor kick drum
      if (step % 4 === 0 || (tension > 1.1 && step % 8 === 6)) {
        this.synthKick(t, 0.42 * gainMul * tension);
      }
      // Crisp hi-hat offbeat
      if (step % 2 === 1) {
        this.synthNoise(t, 0.04, 0.14 * gainMul, 5800, 11000);
      }
      // Driving snare/clap on 4 and 12
      if (step % 8 === 4) {
        this.synthNoise(t, 0.11, 0.24 * gainMul, 1200, 4200);
      }
      // Pumping racing sawtooth bassline
      const rootMidi = 38 + this.courseToneOffset + bassLine[step % bassLine.length];
      this.synthNote(this.musicGain, t, this.midiHz(rootMidi), 0.13, 0.22 * gainMul, 'sawtooth', this.midiHz(rootMidi), 780);

      // High-adrenaline KartRider arcade lead arpeggio!
      if (!subtleLayer || this.currentProgress > 0.45 || this.isCloseBattle) {
        const arpMidi = 62 + this.courseToneOffset + scale[arpPattern[step % arpPattern.length]];
        this.synthNote(
          this.musicGain,
          t,
          this.midiHz(arpMidi),
          0.11,
          (subtleLayer ? 0.075 : 0.14) * tension,
          'square',
          this.midiHz(arpMidi),
          2400,
        );
      }
    };

    tick();
    this.beatTimer = window.setInterval(tick, 102); // ~147 BPM 16th notes!
  }

  public playCountdown(n: number) {
    const ctx = this.unlock();
    if (!ctx || !this.fxGain) return;
    const t = ctx.currentTime;
    if (n > 0) {
      // Crisp KartRider 3-2-1 countdown beep + engine rev hum
      this.synthNote(this.fxGain, t, 520, 0.14, 0.42, 'triangle', 510);
      this.synthNote(this.fxGain, t, 140 + (4 - n) * 28, 0.18, 0.22, 'sawtooth', 190 + (4 - n) * 32, 650);
    } else {
      // GO!! Turbo launch horn + whoosh
      this.synthNote(this.fxGain, t, 880, 0.34, 0.52, 'sawtooth', 940, 3600);
      this.synthNote(this.fxGain, t, 1108, 0.34, 0.4, 'triangle', 1175);
      this.playBuffer('sfxTurbo', 0.85, 1.05) || this.playBuffer('pass', 0.8, 1.15);
    }
  }

  public playSfx(kind: string, intensity = 1) {
    const ctx = this.unlock();
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;

    const nowMs = performance.now();
    const minGap = kind === 'drift' || kind === 'wallScrape' ? 160 : 75;
    if (nowMs - (this.lastSfxAt.get(kind) || 0) < minGap) return;
    this.lastSfxAt.set(kind, nowMs);

    const t = ctx.currentTime;
    const vol = Math.min(1.2, Math.max(0.2, intensity));

    switch (kind) {
      case 'boost':
      case 'miniBoost': {
        this.duck(0.55, 0.28);
        if (!this.playBuffer('sfxTurbo', 0.78 * vol, kind === 'boost' ? 1.0 : 1.22)) {
          this.playBuffer('pass', 0.72 * vol, kind === 'boost' ? 1.05 : 1.3);
        }
        // Iconic KartRider twin-jet turbine rising pitch + whoosh
        this.synthNote(this.fxGain, t, 260, 0.38, 0.32 * vol, 'sawtooth', kind === 'boost' ? 980 : 720, 2800);
        this.synthNote(this.fxGain, t + 0.04, 520, 0.28, 0.22 * vol, 'triangle', 1240);
        this.synthNoise(t, 0.36, 0.26 * vol, 1400, 6200);
        break;
      }
      case 'drift': {
        if (!this.playBuffer('sfxDrift', 0.36 * vol, 1.08 + Math.random() * 0.14)) {
          this.synthNoise(t, 0.14, 0.14 * vol, 2600, 4800);
          this.synthNote(this.fxGain, t, 1420 + Math.random() * 160, 0.12, 0.07 * vol, 'sine', 1260);
        }
        break;
      }
      case 'wallHit': {
        this.duck(0.52, 0.24);
        this.playBuffer('sfxCrash', 0.72 * vol, 1.15) || this.playBuffer('boom', 0.65 * vol, 1.3);
        this.synthKick(t, 0.55 * vol);
        this.synthNote(this.fxGain, t, 310, 0.18, 0.34 * vol, 'square', 95, 1600);
        this.synthNoise(t, 0.2, 0.3 * vol, 1800, 7500);
        break;
      }
      case 'wallScrape': {
        this.synthNoise(t, 0.13, 0.2 * vol, 3200, 9200);
        this.synthNote(this.fxGain, t, 880, 0.11, 0.12 * vol, 'sawtooth', 620, 4000);
        break;
      }
      case 'crashHeavy': {
        this.duck(0.38, 0.35);
        this.playBuffer('sfxCrash', 0.9 * vol, 0.96) || this.playBuffer('boom', 0.92 * vol, 1.05);
        this.synthKick(t, 0.72 * vol);
        this.synthNoise(t, 0.28, 0.38 * vol, 600, 3800);
        break;
      }
      case 'pinBounce': {
        this.synthNote(this.fxGain, t, 760, 0.14, 0.34 * vol, 'triangle', 1120);
        this.synthNote(this.fxGain, t, 380, 0.12, 0.25 * vol, 'sine', 240);
        break;
      }
      case 'bodyBump': {
        this.synthKick(t, 0.42 * vol);
        this.synthNoise(t, 0.1, 0.2 * vol, 900, 3200);
        break;
      }
      case 'puncture': {
        // Sharp air-burst hiss + rubber pop!
        this.synthNote(this.fxGain, t, 460, 0.08, 0.44 * vol, 'sawtooth', 110);
        this.synthNoise(t + 0.02, 0.34, 0.36 * vol, 2400, 9500);
        break;
      }
      case 'reverse': {
        this.duck(0.5, 0.3);
        this.synthNoise(t, 0.24, 0.3 * vol, 1900, 5200);
        this.synthNote(this.fxGain, t, 540, 0.12, 0.35 * vol, 'square', 410);
        this.synthNote(this.fxGain, t + 0.14, 410, 0.15, 0.35 * vol, 'square', 280);
        break;
      }
      case 'banana': {
        // Classic cartoon slip whistle + screech!
        this.synthNote(this.fxGain, t, 680, 0.16, 0.34 * vol, 'sine', 1320);
        this.synthNote(this.fxGain, t + 0.15, 1320, 0.22, 0.32 * vol, 'sine', 340);
        this.synthNoise(t + 0.05, 0.22, 0.2 * vol, 2600, 6200);
        break;
      }
      case 'electric': {
        this.duck(0.45, 0.32);
        this.playBuffer('sfxZap', 0.85 * vol, 1.0);
        for (let k = 0; k < 4; k++) {
          this.synthNote(this.fxGain, t + k * 0.045, 1500 - k * 210, 0.05, 0.28 * vol, 'sawtooth', 420);
        }
        this.synthNoise(t, 0.25, 0.32 * vol, 2800, 11000);
        break;
      }
      case 'brake': {
        this.synthNote(this.fxGain, t, 320, 0.25, 0.3 * vol, 'sawtooth', 120, 900);
        break;
      }
      case 'jump': {
        this.synthNote(this.fxGain, t, 340, 0.24, 0.32 * vol, 'triangle', 920);
        break;
      }
      case 'roster': {
        this.duck(0.5, 0.35);
        this.playBuffer('pass', 0.82 * vol, 1.28);
        this.synthNote(this.fxGain, t, 440, 0.16, 0.3 * vol, 'triangle', 880);
        this.synthNote(this.fxGain, t + 0.1, 660, 0.22, 0.3 * vol, 'triangle', 1320);
        break;
      }
      case 'shield': {
        this.synthNote(this.fxGain, t, 620, 0.24, 0.35 * vol, 'sine', 1240);
        this.synthNote(this.fxGain, t + 0.05, 930, 0.24, 0.28 * vol, 'triangle', 1560);
        break;
      }
      case 'warning': {
        this.synthNote(this.fxGain, t, 960, 0.1, 0.3 * vol, 'square', 960);
        this.synthNote(this.fxGain, t + 0.14, 960, 0.1, 0.3 * vol, 'square', 960);
        break;
      }
      case 'pass': {
        this.playBuffer('pass', 0.72 * vol, 1.0);
        break;
      }
      case 'duel': {
        this.playBuffer('boom', 0.75 * vol, 1.15);
        break;
      }
    }
  }

  public playFinishCelebration() {
    const ctx = this.unlock();
    this.stopRaceMusic();
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;

    this.stopFinishClip();
    const buf = this.buffers.get('finish');
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.fxGain);
      src.start();
      this.activeFinishSrc = src;
    }

    // Triumphant KartRider victory fanfare chord right after whistle!
    const t = ctx.currentTime + 0.42;
    for (const [idx, midi] of [60, 64, 67, 72].entries()) {
      this.synthNote(this.fxGain, t + idx * 0.07, this.midiHz(midi), 0.75, 0.24, 'triangle', this.midiHz(midi));
    }
  }

  private playBuffer(key: string, gainVal = 0.8, rate = 1.0): boolean {
    if (!this.ctx || !this.fxGain) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(this.fxGain);
    src.start();
    return true;
  }

  private midiHz(m: number): number {
    return 440 * 2 ** ((m - 69) / 12);
  }

  private synthKick(t: number, amp: number) {
    if (!this.ctx || !this.fxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.13);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.musicGain || this.fxGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  private synthNote(
    dest: AudioNode,
    t: number,
    hz: number,
    dur: number,
    level: number,
    type: OscillatorType = 'sine',
    endHz = hz,
    cutoff = 0,
  ) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, hz), t);
    if (endHz !== hz) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t + dur);

    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    if (cutoff > 0) {
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = cutoff;
      osc.connect(filt);
      filt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private synthNoise(t: number, dur: number, level: number, loHz: number, hiHz: number) {
    if (!this.ctx || !this.fxGain) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = (loHz + hiHz) * 0.5;
    filt.Q.value = Math.max(0.5, filt.frequency.value / Math.max(100, hiHz - loHz));

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.fxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
