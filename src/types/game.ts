import type * as THREE from 'three';

export type RacePhase = 'ready' | 'count' | 'running' | 'paused' | 'celebrating' | 'result';

export type CameraViewMode = 'mixed' | 'third' | 'first' | 'wide';
export type ThirdSubAngle = 'chase' | 'front' | 'drone';

export type PickMode = 'first' | 'last' | 'one' | 'top' | 'lot' | 'rank';
export type NameMode = 0 | 1 | 2 | 3; // 0: 이름, 1: 학번, 2: 모둠명, 3: 자유 입력
export type SkillLevel = 0 | 1 | 2 | 3; // 0: 끄기, 1: 약하게, 2: 중간, 3: 강하게
export type MusicStyle = 'trailer' | 'beat';
export type CourseDifficulty = 'easy' | 'normal' | 'hard'; // 단순 / 보통 / 복잡
export type MaxRaceTimeSec = 80 | 90 | 100 | 105 | 110 | 120;

export type CourseThemeType =
  | 'village'
  | 'jungle'
  | 'haunted'
  | 'desert'
  | 'ice'
  | 'volcano'
  | 'cosmic'
  | 'grandprix';

export interface DriverProfile {
  id: number;
  species: string;
  quote: string;
  finishName: string;
  livery: string;
  accent: string;
  coat: string;
  dark: string;
  portraitUrl: string;
}

// W = Flying Oncoming Monster Tire, N = Roaming Tornado Vortex, F = Final-Sector Wind Gust Zone, C = Pop-Up Traffic Cone (라바콘)!
export type ObstacleKind = 'P' | 'B' | 'R' | 'V' | 'T' | 'G' | 'W' | 'N' | 'F' | 'C';
export type RowKind = 'P' | 'B' | 'S' | 'M' | 'L';
export type PadType = 'boost' | 'brake' | 'banana' | 'electric' | 'roster';

export interface DividerSpec {
  start: number;
  end: number;
  lanes: number;
  bend: number;
}

export interface CourseConfig {
  id: number;
  name: string;
  subtitle: string;
  theme: CourseThemeType;
  difficulty: CourseDifficulty;
  badge: string;
  skyTop: string;
  skyBottom: string;
  fog: string;
  trackColor: string;
  curbA: string;
  curbB: string;
  railColor: string;
  trimColor: string;
  grip: number; // 1.0 = normal, 0.28 = extreme slippery ice chaos, 1.12 = high grip GP
  driftBonus: number; // KartRider corner drift boost multiplier
  iceSurface?: boolean; // Persistent slippery glacier ice physics & glossy ice-sheet visuals!
  pinballFinish?: boolean; // Narrow funnel finish with pinball bounce bumpers!
  finishHalf?: number;
  waypoints: [number, number][]; // True 2D curved KartRider path (X, Z) with 90° bends, U-turns, loops!
  h: number[];
  width: [number, number][];
  forks: [number, number, number][];
  ramps: number[];
  rows: [number, RowKind, ...number[]][];
  end: [PadType, PadType, 'S' | 'G'];
  dividers: DividerSpec[];
  reverseRows: [number, number][];
  tackRows: [number, ...number[]][];
  boostChains: [number, number][]; // Extra KartRider turbo boost pads [s, x]
  toneOffset: number;
}

export interface ObstacleEntity {
  kind: ObstacleKind;
  variant?: 'blue' | 'black';
  singleArm?: boolean; // True = Single-arm 360° rotating gate bar ([0..+reach] only!)
  s: number;
  x: number;
  r: number;
  reach: number;
  spin: number;
  phase: number;
  plate?: boolean;
  obj: THREE.Object3D;
  // v6.1 Real-world visual impact reaction state (bumper pop, pin wobble, rotor shudder)
  hitAnim?: number;
  hitDirX?: number;
  hitDirZ?: number;
  // v7.2 Destructible barrier durability ('V' Reverse Plate: 3 hits -> shattered & passable!)
  hp?: number;
  maxHp?: number;
  breakAnim?: number;
  // v6.1 Dynamic rigid-body state for oncoming giant tires ('W')
  dynS?: number;
  dynX?: number;
  dynY?: number;
  dynVs?: number;
  dynVx?: number;
  dynVy?: number;
  dynSpin?: number;
  dynReady?: boolean;
}

export interface PadEntity {
  type: PadType;
  s: number;
  x: number;
  half: number;
  obj: THREE.Object3D;
}

export interface TrackCollider {
  wx: number;
  wz: number;
  radius: number;
  sHint: number;
  kind: 'building' | 'pillar' | 'stand';
}

export interface RollState {
  startS: number;
  endS: number;
  startX: number;
  endX: number;
  height: number;
}

export interface TornadoTrapState {
  obs: ObstacleEntity;
  variant: 'blue' | 'black';
  timeLeft: number;
  duration: number;
  angle: number;
}

export interface RacerState {
  id: number;
  i: number;
  name: string;
  color: string;
  obj: THREE.Group;
  shadow: THREE.Mesh;
  x: number;
  s: number;
  y: number;
  vy: number;
  v: number;
  vx: number;
  wheelAngle: number;
  steerVisual: number;
  steerDir: number; // Deliberate obstacle-avoidance steering: -1 = A방향(좌), +1 = B방향(우), 0 = 직진
  steerTimer: number; // Active A/B avoidance steering duration (seconds)
  driftCharge: number; // KartRider drift gauge 0..1
  drifting: number; // -1, 0, 1
  spinOut: number; // KartRider spin-out timer (banana/bumper)
  spinDir: number;
  wallGrind: number; // Active divider scrape timer
  wallGrindSide: number;
  divider: DividerSpec | null;
  channel: number;
  wallContact: DividerSpec | null;
  wallCool: number;
  flat: number;
  flatSide: number;
  flatMask: number;
  reverse: number;
  branch: number;
  roll: RollState | null;
  charge: number | null;
  spinProgress: number;
  halo: THREE.Object3D | null;
  field: THREE.Object3D | null;
  drag: number;
  stun: number;
  boost: number;
  miniBoost: number;
  hit: number;
  done: number;
  coastDecel: boolean; // Post-finish smooth braking & stop
  pinballBounces: number;
  seed: number;
  shield: boolean;
  guard: number;
  reboundRow: number | null;
  vaulted: boolean;
  slide: number;
  slideMax: number;
  skid: number;
  iceSlip: number; // Smooth visual fishtail yaw angle on icy tracks
  stuckTime: number; // Anti-Stuck Watchdog accumulator (seconds without >= 0.65m progress)
  stuckRefS: number; // Reference progress s for Anti-Stuck Watchdog
  tornadoTrap: TornadoTrapState | null; // Active 3s tornado vortex suction capture!
  tornadoPushBack: number; // Black super-tornado 2~3s violent backward push timer!
  roadsterCool: number; // Cooldown gating Tesla Roadster special effects (50% rate overhaul)
  recoil: number;
  safeUntil: number;
  bodyCool: number;
  status: string;
  statusUntil: number;
  draft: number;
  charged: boolean;
  used: Set<PadEntity>;
  cool: Map<ObstacleEntity, number>;
}

export interface RankRowSnapshot {
  i: number;
  id: number;
  name: string;
  color: string;
  done: number;
  progress: number;
  status: string;
  isFinished: boolean;
  isPrize: boolean;
  isWatched: boolean;
  speedKmh: number;
  driftCharge: number;
  boostActive: boolean;
}

export interface ReactionSnapshot {
  visible: boolean;
  driverId: number;
  name: string;
  mood: string;
  moodLabel: string;
  color: string;
  portraitUrl: string;
}

export interface SplitSnapshot {
  visible: boolean;
  mode: 'normal' | 'attack' | 'alarm' | 'electric';
  bulletin: string;
  toGo: string;
  duo: string;
  gap: string;
  progress: number;
}

export interface ResultSnapshot {
  open: boolean;
  timedOut: boolean;
  summary: string;
  pickTitle: string;
  prizes: string;
  photoResult: string;
  countDone: string;
  rows: RankRowSnapshot[];
}

export interface RecordingSnapshot {
  active: boolean;
  hasClip: boolean;
  clipUrl: string;
  clipName: string;
  status: string;
  showPanel: boolean;
}

export interface PipEventSnapshot {
  visible: boolean;
  label: string;
  racerName: string;
  tone: 'attack' | 'alarm' | 'electric';
}

export interface HudSnapshot {
  phase: RacePhase;
  stateLabel: string;
  timeText: string;
  maxTimeSec: MaxRaceTimeSec;
  remainingSec: number;
  percentText: string;
  finishingMode: boolean;
  courseIndex: number;
  courseName: string;
  courseSubtitle: string;
  viewMode: CameraViewMode;
  thirdSubAngle: ThirdSubAngle;
  activeCameraLabel: string;
  watchingName: string | null;
  hasSpot: boolean;
  hasCustomOrbit: boolean;
  cueText: string;
  cueNote: boolean;
  toastText: string;
  speedKmh: number;
  driftPct: number;
  boostActive: boolean;
  impactKind: '' | 'hit' | 'storm' | 'boost';
  impactOpacity: number;
  ranks: RankRowSnapshot[];
  reaction: ReactionSnapshot;
  split: SplitSnapshot;
  pipEvent: PipEventSnapshot;
  result: ResultSnapshot;
  recording: RecordingSnapshot;
  soundEnabled: boolean;
  musicStyle: MusicStyle;
  musicVol: number;
  fxVol: number;
  recordSound: boolean;
}
