import type { MusicStyle } from '@/types/game';

export interface AudioConfig {
  enabled: boolean;
  musicStyle: MusicStyle;
  musicVol: number; // 0..100
  fxVol: number; // 0..100
  recordSound: boolean;
}

// Diverse Pixabay Studio SFX + Real Spoken Countdown Announcer ("Three, Two, One, Start!") + 7 Fun Korean Reaction Voices!
const SFX_CLIP_FILES: Record<string, string> = {
  count3: '/audio/px-count-3.mp3',
  count2: '/audio/px-count-2.mp3',
  count1: '/audio/px-count-1.mp3',
  countStart: '/audio/px-count-start.mp3',
  finish: '/audio/sfx-finish.mp3',
  sfxCheer: '/audio/px-sfx-cheer.mp3',
  pass: '/audio/px-pass.mp3',
  boom: '/audio/px-boom.mp3',
  sfxCrash: '/audio/px-sfx-crash.mp3',
  sfxDrift: '/audio/px-sfx-drift.mp3',
  sfxTurbo: '/audio/px-sfx-turbo.mp3',
  sfxZap: '/audio/px-sfx-zap.mp3',
  sfxBoing: '/audio/px-sfx-boing.mp3',
  sfxWind: '/audio/px-sfx-wind.mp3',
  sfxBonk: '/audio/px-sfx-bonk.mp3',
  sfxSlip: '/audio/px-sfx-slip.mp3',
  sfxHorn: '/audio/px-sfx-horn.mp3',
  voiceEoiku: '/audio/voice-eoiku.wav',
  voiceDdeuat: '/audio/voice-ddeuat.wav',
  voiceHing: '/audio/voice-hing.wav',
  voiceUwa: '/audio/voice-uwa.wav',
  voiceEuak: '/audio/voice-euak.wav',
  voiceAssa: '/audio/voice-assa.wav',
  voiceHuk: '/audio/voice-huk.wav',
};

// 6 Studio-Grade Beat-Driven Pixabay Racing BGM Tracks (lazy-loaded & cached per map!)
const BGM_CLIP_FILES: Record<string, string> = {
  electro: '/audio/px-bgm-electro.mp3', // Pink_Sound · At full speed (Electro House)
  breakbeat: '/audio/px-bgm-breakbeat.mp3', // Rockot · Drive Breakbeat
  synthwave: '/audio/px-bgm-synthwave.mp3', // Kulakovka · Dark Synthwave
  phonk: '/audio/px-bgm-phonk.mp3', // vaitsez · Aggressive Phonk Drift Beat
  dnb: '/audio/px-bgm-dnb.mp3', // ViacheslavStarostin · Racing Speed Gaming Music (DnB)
  action: '/audio/px-bgm-action.mp3', // lNPLUSMUSIC · Action Racing Speed Music
};

interface MapSoundtrack {
  bgmKey: keyof typeof BGM_CLIP_FILES;
  label: string;
  startOffsetSec: number; // Skip quiet intros so beat hits IMMEDIATELY on GO!
  stepMs: number;
  rootMidi: number;
  scale: number[];
  bass: number[];
  lead: number[];
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  filterHz: number;
}

export const MAP_SOUNDTRACKS: MapSoundtrack[] = [
  // 0: 우리모둠 영광의 레이서 (Village) -> Upbeat Electro House!
  {
    bgmKey: 'electro',
    label: 'Electro House · At Full Speed',
    startOffsetSec: 7.5,
    stepMs: 108,
    rootMidi: 48,
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    bass: [0, 0, 7, 0, 5, 5, 7, 9, 0, 0, 4, 7, 9, 7, 5, 4],
    lead: [0, 2, 4, 5, 4, 2, 3, 5, 6, 5, 4, 2, 4, 3, 2, 0],
    leadWave: 'triangle',
    bassWave: 'sawtooth',
    filterHz: 2600,
  },
  // 1: 양파고의 어리둥절저리둥절 (Jungle Pinball) -> Energetic Drive Breakbeat!
  {
    bgmKey: 'breakbeat',
    label: 'Drive Breakbeat · Funky Groove',
    startOffsetSec: 4.0,
    stepMs: 104,
    rootMidi: 45,
    scale: [0, 2, 3, 5, 7, 9, 10, 12],
    bass: [0, 3, 0, 7, 5, 5, 3, 2, 0, 3, 7, 5, 10, 7, 5, 3],
    lead: [0, 4, 2, 5, 4, 7, 5, 3, 2, 4, 6, 4, 5, 2, 3, 1],
    leadWave: 'square',
    bassWave: 'triangle',
    filterHz: 2100,
  },
  // 2: 혼돈의 카오스! (Glacier Ice Chaos) -> Cyberpunk Dark Synthwave!
  {
    bgmKey: 'synthwave',
    label: 'Ice Chaos · Dark Synthwave',
    startOffsetSec: 6.0,
    stepMs: 98,
    rootMidi: 40,
    scale: [0, 3, 5, 7, 10, 12, 15, 17],
    bass: [0, 0, 12, 0, 3, 3, 7, 5, 0, 0, 10, 7, 5, 3, 7, 10],
    lead: [7, 5, 4, 2, 4, 5, 7, 6, 4, 2, 0, 2, 4, 5, 4, 2],
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    filterHz: 2900,
  },
  // 3: 갈림길 눈치게임 대작전! (Desert) -> Action Racing Speed!
  {
    bgmKey: 'action',
    label: 'Action Racing Speed',
    startOffsetSec: 5.0,
    stepMs: 104,
    rootMidi: 43,
    scale: [0, 1, 4, 5, 7, 8, 10, 12],
    bass: [0, 0, 1, 0, 7, 5, 4, 1, 0, 1, 4, 7, 8, 7, 5, 1],
    lead: [0, 1, 2, 4, 5, 4, 2, 1, 2, 4, 6, 5, 4, 2, 1, 0],
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    filterHz: 2300,
  },
  // 4: 1등만 아니면 되! (Haunted Midnight Mansion) -> Aggressive Phonk Drift Beat!
  {
    bgmKey: 'phonk',
    label: 'Haunted Mansion · Phonk Drift',
    startOffsetSec: 4.5,
    stepMs: 102,
    rootMidi: 50,
    scale: [0, 2, 4, 6, 7, 9, 11, 12],
    bass: [0, 0, 7, 7, 4, 4, 9, 7, 0, 0, 6, 7, 9, 7, 4, 2],
    lead: [0, 2, 4, 7, 6, 4, 2, 4, 0, 3, 5, 7, 6, 5, 3, 2],
    leadWave: 'sine',
    bassWave: 'triangle',
    filterHz: 3200,
  },
  // 5: 발바닥 불났다, 튀어! (Volcano) -> High-Speed Drum & Bass!
  {
    bgmKey: 'dnb',
    label: 'Drum & Bass · Racing Speed',
    startOffsetSec: 4.0,
    stepMs: 96,
    rootMidi: 38,
    scale: [0, 3, 5, 6, 7, 10, 12, 15],
    bass: [0, 0, 0, 3, 5, 0, 6, 5, 0, 0, 7, 6, 5, 3, 0, 10],
    lead: [0, 3, 4, 3, 2, 1, 0, 4, 5, 4, 3, 2, 4, 2, 1, 0],
    leadWave: 'sawtooth',
    bassWave: 'square',
    filterHz: 1950,
  },
  // 6: 우주 끝까지 폭주기관차! (Cosmic) -> High-Speed Electro House / Synthwave!
  {
    bgmKey: 'dnb',
    label: 'Hyper DnB · Orbital Sprint',
    startOffsetSec: 18.0,
    stepMs: 94,
    rootMidi: 46,
    scale: [0, 2, 5, 7, 9, 12, 14, 17],
    bass: [0, 12, 0, 7, 5, 12, 7, 9, 0, 12, 5, 7, 9, 7, 5, 2],
    lead: [0, 3, 5, 7, 5, 3, 2, 4, 6, 7, 5, 4, 2, 3, 1, 0],
    leadWave: 'square',
    bassWave: 'sawtooth',
    filterHz: 3000,
  },
  // 7: 꼴등의 탑 (Grand Prix Pinball) -> Aggressive Phonk Drift Finale!
  {
    bgmKey: 'phonk',
    label: 'Phonk Drift · Grand Prix',
    startOffsetSec: 16.0,
    stepMs: 100,
    rootMidi: 41,
    scale: [0, 2, 3, 5, 7, 8, 11, 12],
    bass: [0, 0, 7, 8, 5, 5, 3, 7, 0, 0, 8, 7, 5, 7, 11, 7],
    lead: [0, 2, 4, 7, 6, 5, 4, 2, 3, 5, 7, 6, 5, 4, 2, 1],
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    filterHz: 2700,
  },
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingClips = new Map<string, Promise<AudioBuffer | null>>();
  private sfxLoaded = false;

  private activeMusicSrc: AudioBufferSourceNode | null = null;
  private activeMusicNode: GainNode | null = null;
  private activeFinishSrc: AudioBufferSourceNode | null = null;
  private beatTimer: number | null = null;
  private beatStep = 0;
  private beatRunning = false;
  private musicPlayGen = 0;
  private lastSfxAt = new Map<string, number>();
  private lastGlobalSfxMs = 0;
  private lastVoiceMs = 0;

  public config: AudioConfig = {
    enabled: true,
    musicStyle: 'trailer',
    musicVol: 68,
    fxVol: 92,
    recordSound: true,
  };

  public courseId = 0;
  public courseToneOffset = 0;
  public currentProgress = 0;
  public isCloseBattle = false;
  public bpmMultiplier = 1.0;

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
      void this.preloadSfxAndCurrentBgm();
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

  private loadClip(key: string, url: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key)!);
    const pending = this.loadingClips.get(key);
    if (pending) return pending;

    const p = (async () => {
      const ctx = this.ctx;
      if (!ctx) return null;
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const ab = await res.arrayBuffer();
        if (ab.byteLength < 100) return null;
        const decoded = await ctx.decodeAudioData(ab.slice(0));
        this.buffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingClips.delete(key);
      }
    })();
    this.loadingClips.set(key, p);
    return p;
  }

  public async preloadSfxAndCurrentBgm(): Promise<void> {
    if (!this.ctx) return;
    if (!this.sfxLoaded) {
      this.sfxLoaded = true;
      await Promise.all(Object.entries(SFX_CLIP_FILES).map(([k, u]) => this.loadClip(k, u)));
    }
    const track = MAP_SOUNDTRACKS[this.courseId % MAP_SOUNDTRACKS.length];
    void this.loadClip(`bgm_${track.bgmKey}`, BGM_CLIP_FILES[track.bgmKey]);
  }

  public preloadCourseBgm(courseIdx: number) {
    this.courseId = courseIdx;
    if (!this.ctx) return;
    const track = MAP_SOUNDTRACKS[courseIdx % MAP_SOUNDTRACKS.length];
    void this.loadClip(`bgm_${track.bgmKey}`, BGM_CLIP_FILES[track.bgmKey]);
  }

  public applyLevels() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.fxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.config.enabled ? 1 : 0, now, 0.02);
    this.musicGain.gain.setTargetAtTime((this.config.musicVol / 100) * 0.78, now, 0.03);
    // Boosted SFX gain 1.5x louder & punchier!
    this.fxGain.gain.setTargetAtTime((this.config.fxVol / 100) * 1.18, now, 0.02);
  }

  private duck(depth = 0.62, hold = 0.2) {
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

    const gen = ++this.musicPlayGen;
    const track = MAP_SOUNDTRACKS[this.courseId % MAP_SOUNDTRACKS.length];

    if (this.config.musicStyle === 'trailer') {
      // Pure studio-produced high-BPM Beat Racing MP3 (NO muddy chiptune synth overlaid!)
      const bgmKey = `bgm_${track.bgmKey}`;
      const startStudioBuffer = (buf: AudioBuffer) => {
        if (gen !== this.musicPlayGen || !this.ctx || !this.musicGain) return;
        const src = this.ctx.createBufferSource();
        const g = this.ctx.createGain();
        src.buffer = buf;
        src.loop = true;
        // Steady 1.0x beat tempo — NEVER slows down during slow-mo!
        src.playbackRate.value = 1.0;
        const offset = track.startOffsetSec < buf.duration - 15 ? track.startOffsetSec : 0;
        g.gain.setValueAtTime(0.01, this.ctx.currentTime);
        g.gain.linearRampToValueAtTime(0.98, this.ctx.currentTime + 0.25);
        src.connect(g);
        g.connect(this.musicGain);
        src.start(0, offset);
        this.activeMusicSrc = src;
        this.activeMusicNode = g;
      };

      const cached = this.buffers.get(bgmKey);
      if (cached) {
        startStudioBuffer(cached);
      } else {
        void this.loadClip(bgmKey, BGM_CLIP_FILES[track.bgmKey]).then((buf) => {
          if (buf) startStudioBuffer(buf);
          else if (gen === this.musicPlayGen) this.startMapThemeBeat(track);
        });
      }
    } else {
      this.startMapThemeBeat(track);
    }
  }

  // Finish-line BGM BPM Acceleration (1.00x -> up to 1.26x near finish / final countdown!)
  // NEVER slows down during slow-motion!
  public updateTension(progress: number, closeBattle: boolean, timePressure = 0) {
    this.currentProgress = progress;
    this.isCloseBattle = closeBattle;
    // Ramp starts noticeably from 55% progress onward, surging sharply in the final 25%!
    const pFactor = progress > 0.55 ? (progress - 0.55) / 0.45 : 0;
    const surge = pFactor * pFactor * 0.22 + (closeBattle && progress > 0.6 ? 0.04 : 0) + timePressure * 0.08;
    const targetRate = Math.min(1.28, 1.0 + surge);
    this.bpmMultiplier = targetRate;
    if (this.activeMusicSrc && this.ctx) {
      this.activeMusicSrc.playbackRate.setTargetAtTime(targetRate, this.ctx.currentTime, 0.22);
    }
  }

  public stopRaceMusic() {
    this.musicPlayGen++;
    this.beatRunning = false;
    if (this.beatTimer !== null) {
      window.clearTimeout(this.beatTimer);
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
      if ((this.beatRunning || this.activeMusicSrc) && this.currentProgress === 0) {
        this.stopRaceMusic();
      }
    }, 6500);
  }

  private startMapThemeBeat(track: MapSoundtrack) {
    if (!this.ctx || !this.musicGain) return;
    this.beatRunning = true;
    this.beatStep = 0;

    const tick = () => {
      if (!this.beatRunning || !this.ctx || !this.musicGain) return;
      const t = this.ctx.currentTime + 0.02;
      const step = this.beatStep++;
      const tension = this.currentProgress > 0.55 || this.isCloseBattle ? 1.15 : 1.0;

      if (step % 4 === 0 || (tension > 1.1 && step % 8 === 6)) {
        this.synthKick(t, 0.38 * tension);
      }
      if (step % 2 === 1) {
        this.synthNoise(t, 0.038, 0.11, 5800, 11000, this.musicGain);
      }
      if (step % 8 === 4) {
        this.synthNoise(t, 0.1, 0.2, 1200, 4200, this.musicGain);
      }
      const bassMidi = track.rootMidi + track.bass[step % track.bass.length];
      this.synthNote(this.musicGain, t, this.midiHz(bassMidi), 0.13, 0.2, track.bassWave, this.midiHz(bassMidi), 760);
      const leadMidi = track.rootMidi + 24 + track.scale[track.lead[step % track.lead.length] % track.scale.length];
      this.synthNote(this.musicGain, t, this.midiHz(leadMidi), 0.12, 0.14 * tension, track.leadWave, this.midiHz(leadMidi), track.filterHz);

      // Dynamic BPM acceleration as leader approaches finish line!
      const nextMs = Math.max(68, Math.round(track.stepMs / Math.max(1.0, this.bpmMultiplier)));
      this.beatTimer = window.setTimeout(tick, nextMs);
    };

    tick();
  }

  public playCountdown(n: number) {
    const ctx = this.unlock();
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;
    const t = ctx.currentTime;
    const key = n === 3 ? 'count3' : n === 2 ? 'count2' : n === 1 ? 'count1' : 'countStart';
    const voiceGain = n === 0 ? 1.55 : 1.42;

    const triggerVoice = (buf: AudioBuffer | null) => {
      if (!buf || !this.ctx || !this.fxGain) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = buf;
      g.gain.value = voiceGain;
      src.connect(g);
      g.connect(this.fxGain);
      src.start();
    };

    const cached = this.buffers.get(key);
    if (cached) {
      triggerVoice(cached);
    } else {
      const url = SFX_CLIP_FILES[key];
      if (url) {
        void this.loadClip(key, url).then((buf) => {
          if (buf) triggerVoice(buf);
        });
      }
    }

    // Subtle crisp stadium chime underneath so the real spoken "Three, Two, One, Start!" voice leads front-and-center!
    if (n > 0) {
      this.synthNote(this.fxGain, t, 480 + (3 - n) * 55, 0.11, 0.14, 'triangle', 475 + (3 - n) * 55);
    } else {
      // Briefly duck race BGM start so the announcer's "START!" cuts cleanly through!
      this.duck(0.36, 0.62);
      this.synthNote(this.fxGain, t, 880, 0.22, 0.18, 'triangle', 940, 3200);
      this.playBuffer('sfxTurbo', 0.42, 1.08) || this.playBuffer('pass', 0.42, 1.15);
    }
  }

  public playSfx(kind: string, intensity = 1, isHero = false) {
    const ctx = this.unlock();
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;

    const nowMs = performance.now();
    if (!isHero && !['warning', 'duel', 'electric'].includes(kind)) {
      if (Math.random() > 0.32) return;
      intensity *= 0.62;
    }

    const isPriority =
      kind === 'duel' ||
      kind === 'warning' ||
      kind === 'electric' ||
      kind === 'roster' ||
      kind === 'tireHit' ||
      kind === 'tornado';
    if (!isPriority && nowMs - this.lastGlobalSfxMs < 155) return;

    const minGap =
      kind === 'drift' || kind === 'wallScrape' || kind === 'windGust'
        ? 440
        : kind === 'pinBounce' || kind === 'bodyBump' || kind === 'horn'
          ? 320
          : 210;
    if (nowMs - (this.lastSfxAt.get(kind) || 0) < minGap) return;

    this.lastSfxAt.set(kind, nowMs);
    this.lastGlobalSfxMs = nowMs;

    const t = ctx.currentTime;
    // 1.5x louder SFX punch!
    const vol = Math.min(1.45, Math.max(0.28, intensity * 1.24));

    type VoiceKey =
      | 'voiceEoiku'
      | 'voiceDdeuat'
      | 'voiceHing'
      | 'voiceUwa'
      | 'voiceEuak'
      | 'voiceAssa'
      | 'voiceHuk';
    const playFunVoice = (keys: VoiceKey | VoiceKey[], prob = 0.72) => {
      if (nowMs - this.lastVoiceMs < 1850 || Math.random() > prob) return;
      const list = Array.isArray(keys) ? keys : [keys];
      const pick = list[Math.floor(Math.random() * list.length)];
      const rate = 0.94 + Math.random() * 0.14;
      if (this.playBuffer(pick, 1.15, rate)) {
        this.lastVoiceMs = nowMs;
      }
    };

    switch (kind) {
      case 'boost':
      case 'miniBoost': {
        this.duck(0.66, 0.22);
        if (!this.playBuffer('sfxTurbo', 0.82 * vol, kind === 'boost' ? 1.0 : 1.22)) {
          this.playBuffer('pass', 0.72 * vol, kind === 'boost' ? 1.05 : 1.3);
        }
        this.synthNote(this.fxGain, t, 260, 0.3, 0.24 * vol, 'sawtooth', kind === 'boost' ? 900 : 660, 2300);
        if (kind === 'boost' && isHero) playFunVoice(['voiceUwa', 'voiceAssa'], 0.58);
        break;
      }
      case 'drift': {
        if (!this.playBuffer('sfxDrift', 0.36 * vol, 0.96 + Math.random() * 0.12)) {
          this.synthNoise(t, 0.14, 0.11 * vol, 1400, 2900, this.fxGain);
        }
        this.synthNote(this.fxGain, t, 360, 0.12, 0.06 * vol, 'triangle', 430, 1200);
        break;
      }
      case 'wallHit': {
        this.duck(0.7, 0.18);
        this.playBuffer('sfxBonk', 0.68 * vol, 0.92 + Math.random() * 0.15);
        this.synthKick(t, 0.5 * vol);
        this.synthNote(this.fxGain, t, 210, 0.13, 0.24 * vol, 'triangle', 88, 900);
        if (isHero) playFunVoice(['voiceEoiku', 'voiceHuk'], 0.68);
        break;
      }
      case 'wallScrape': {
        this.synthNote(this.fxGain, t, 260, 0.08, 0.18 * vol, 'sine', 165, 800);
        break;
      }
      case 'crashHeavy': {
        this.duck(0.58, 0.22);
        if (Math.random() < 0.5) {
          this.playBuffer('sfxCrash', 0.78 * vol, 1.0 + Math.random() * 0.12);
        } else {
          this.playBuffer('boom', 0.85 * vol, 1.12);
        }
        this.synthKick(t, 0.58 * vol);
        this.synthNote(this.fxGain, t, 310, 0.14, 0.26 * vol, 'triangle', 125, 1100);
        if (isHero) playFunVoice(['voiceDdeuat', 'voiceEuak', 'voiceHuk'], 0.84);
        break;
      }
      case 'tireHit': {
        this.duck(0.54, 0.26);
        this.playBuffer('sfxBonk', 0.95 * vol, 0.86 + Math.random() * 0.18);
        this.playBuffer('sfxBoing', 0.52 * vol, 0.82);
        this.synthKick(t, 0.66 * vol);
        if (isHero) playFunVoice(['voiceEuak', 'voiceDdeuat', 'voiceHuk'], 0.9);
        break;
      }
      case 'tornado': {
        this.duck(0.56, 0.32);
        this.playBuffer('sfxWind', 0.92 * vol, 1.08 + Math.random() * 0.12);
        this.synthNoise(t, 0.36, 0.26 * vol, 650, 3200, this.fxGain);
        this.synthNote(this.fxGain, t, 320, 0.34, 0.24 * vol, 'sine', 960);
        if (isHero) playFunVoice(['voiceEuak', 'voiceHuk', 'voiceDdeuat'], 0.92);
        break;
      }
      case 'windGust': {
        this.playBuffer('sfxWind', 0.54 * vol, 1.28 + Math.random() * 0.16);
        this.synthNoise(t, 0.28, 0.16 * vol, 900, 3600, this.fxGain);
        if (isHero) playFunVoice(['voiceEoiku', 'voiceHuk'], 0.42);
        break;
      }
      case 'pinBounce':
      case 'boing': {
        if (!this.playBuffer('sfxBoing', 0.78 * vol, 0.96 + Math.random() * 0.22)) {
          this.synthNote(this.fxGain, t, 760, 0.12, 0.34 * vol, 'triangle', 1100);
        }
        if (isHero) playFunVoice(['voiceEoiku', 'voiceHuk'], 0.65);
        break;
      }
      case 'bodyBump': {
        this.playBuffer('sfxBonk', 0.62 * vol, 1.05 + Math.random() * 0.18);
        this.synthKick(t, 0.42 * vol);
        if (Math.random() < 0.28) this.playBuffer('sfxHorn', 0.55 * vol, 1.02 + Math.random() * 0.12);
        if (isHero) playFunVoice(['voiceEoiku', 'voiceHuk'], 0.45);
        break;
      }
      case 'horn': {
        if (!this.playBuffer('sfxHorn', 0.76 * vol, 0.95 + Math.random() * 0.16)) {
          this.synthNote(this.fxGain, t, 460, 0.11, 0.3 * vol, 'sawtooth', 460, 1800);
          this.synthNote(this.fxGain, t + 0.14, 540, 0.14, 0.3 * vol, 'sawtooth', 540, 1800);
        }
        break;
      }
      case 'puncture': {
        // Sharp rubber blowout pop + long realistic pressurized air-deflation hiss ("PSSSSHHHHH!")
        this.synthKick(t, 0.45 * vol);
        this.synthNote(this.fxGain, t, 520, 0.07, 0.44 * vol, 'sawtooth', 95);
        this.synthNoise(t + 0.02, 0.42, 0.42 * vol, 2600, 9500, this.fxGain);
        this.synthNoise(t + 0.28, 0.62, 0.28 * vol, 1400, 6200, this.fxGain);
        if (isHero) playFunVoice(['voiceHing', 'voiceEuak'], 0.9);
        break;
      }
      case 'reverse': {
        this.duck(0.62, 0.22);
        this.playBuffer('sfxSlip', 0.78 * vol, 0.92);
        this.synthNote(this.fxGain, t, 540, 0.11, 0.3 * vol, 'square', 410);
        this.synthNote(this.fxGain, t + 0.13, 410, 0.14, 0.3 * vol, 'square', 280);
        if (isHero) playFunVoice(['voiceDdeuat', 'voiceHing'], 0.85);
        break;
      }
      case 'banana': {
        if (!this.playBuffer('sfxSlip', 0.88 * vol, 1.0 + Math.random() * 0.12)) {
          this.synthNote(this.fxGain, t, 680, 0.14, 0.36 * vol, 'sine', 1280);
          this.synthNote(this.fxGain, t + 0.14, 1280, 0.18, 0.32 * vol, 'sine', 340);
        }
        if (isHero) playFunVoice(['voiceEoiku', 'voiceHing'], 0.92);
        break;
      }
      case 'electric': {
        this.duck(0.58, 0.24);
        this.playBuffer('sfxZap', 0.86 * vol, 1.0);
        this.synthNote(this.fxGain, t, 1400, 0.09, 0.25 * vol, 'sawtooth', 420);
        if (isHero) playFunVoice(['voiceDdeuat', 'voiceEuak'], 0.85);
        break;
      }
      case 'brake': {
        this.synthNote(this.fxGain, t, 300, 0.2, 0.3 * vol, 'sawtooth', 120, 850);
        if (isHero) playFunVoice(['voiceHing', 'voiceHuk'], 0.78);
        break;
      }
      case 'jump': {
        this.synthKick(t, 0.54 * vol);
        this.playBuffer('sfxBoing', 0.45 * vol, 1.24);
        this.synthNoise(t, 0.36, 0.38 * vol, 1600, 7800, this.fxGain);
        this.synthNote(this.fxGain, t, 220, 0.28, 0.26 * vol, 'sawtooth', 760, 2200);
        if (isHero) playFunVoice(['voiceUwa', 'voiceAssa'], 0.72);
        break;
      }
      case 'roster': {
        this.duck(0.6, 0.26);
        this.playBuffer('sfxWind', 0.65 * vol, 1.35);
        this.playBuffer('pass', 0.78 * vol, 1.25);
        this.synthNote(this.fxGain, t, 440, 0.15, 0.28 * vol, 'triangle', 880);
        if (isHero) playFunVoice(['voiceUwa', 'voiceAssa'], 0.78);
        break;
      }
      case 'shield': {
        this.synthNote(this.fxGain, t, 620, 0.2, 0.34 * vol, 'sine', 1240);
        if (isHero) playFunVoice(['voiceAssa', 'voiceUwa'], 0.7);
        break;
      }
      case 'warning': {
        this.synthNote(this.fxGain, t, 960, 0.09, 0.32 * vol, 'square', 960);
        this.synthNote(this.fxGain, t + 0.13, 960, 0.09, 0.32 * vol, 'square', 960);
        break;
      }
      case 'pass': {
        this.playBuffer('pass', 0.72 * vol, 1.0);
        if (Math.random() < 0.38) this.playBuffer('sfxHorn', 0.55 * vol, 1.08);
        if (isHero) playFunVoice(['voiceAssa', 'voiceUwa'], 0.38);
        break;
      }
      case 'duel': {
        this.playBuffer('boom', 0.78 * vol, 1.15);
        this.playBuffer('sfxHorn', 0.52 * vol, 0.94);
        break;
      }
    }
  }

  // Crisp Referee Pea-Whistle (called ALWAYS when the entire race finishes!)
  public playEndWhistle() {
    const ctx = this.unlock();
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;
    const t = ctx.currentTime;
    // Double referee whistle: short crisp chirp + long celebratory trill!
    const playBlast = (start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2860, start);
      osc.frequency.linearRampToValueAtTime(2980, start + dur * 0.4);
      osc.frequency.linearRampToValueAtTime(2780, start + dur);
      // Signature referee pea-trill FM modulation (36 Hz)
      lfo.type = 'sine';
      lfo.frequency.value = 36;
      lfoGain.gain.value = 135;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.55, start + 0.02);
      g.gain.setValueAtTime(0.52, start + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(g);
      g.connect(this.fxGain!);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.02);
      lfo.stop(start + dur + 0.02);
      // Breath air hiss layer for realistic referee whistle
      this.synthNoise(start, dur, 0.16, 2200, 4400, this.fxGain!);
    };
    playBlast(t, 0.22);
    playBlast(t + 0.30, 0.72);
  }

  public playFinishCelebration(stopMusic = true) {
    const ctx = this.unlock();
    if (stopMusic) {
      this.stopRaceMusic();
    } else {
      // Mid-race winner confirmed (e.g., 1st place / top N / rank K): duck BGM smoothly while applause plays!
      this.duck(0.26, 3.1);
    }
    if (!ctx || !this.fxGain || !this.config.enabled || this.config.fxVol <= 0) return;

    this.stopFinishClip();
    const buf = this.buffers.get('sfxCheer') || this.buffers.get('finish');
    if (buf) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.fxGain);
      src.start();
      this.activeFinishSrc = src;
    }

    const t = ctx.currentTime + 0.42;
    for (const [idx, midi] of [60, 64, 67, 72].entries()) {
      this.synthNote(this.fxGain, t + idx * 0.07, this.midiHz(midi), 0.72, 0.2, 'triangle', this.midiHz(midi));
    }
  }

  private playBuffer(key: string, gainVal = 0.7, rate = 1.0): boolean {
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

  private synthNoise(t: number, dur: number, level: number, loHz: number, hiHz: number, dest: AudioNode) {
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
    g.connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
