import * as THREE from 'three';
import type {
  CameraViewMode,
  HudSnapshot,
  MaxRaceTimeSec,
  MusicStyle,
  ObstacleEntity,
  PadEntity,
  PickMode,
  RacePhase,
  RacerState,
  RankRowSnapshot,
  SkillLevel,
  ThirdSubAngle,
  TrackCollider,
} from '@/types/game';
import {
  COURSES,
  DIFFICULTY_META,
  DRIVERS,
  LENGTH,
  bodySize,
  clamp,
  dividerX,
  formatLimitKorean,
  getTrackBounds,
  nearestStationToWorld,
  trackBank,
  trackPoint,
  trackWidth,
  trackYaw,
} from './tracks';
import { SHARED_GEO, addMesh, makeCanvasTexture } from './geometry';
import { animateKart, buildTeslariderKart, createGroundThrusterCloud, moodLabel, moodOf } from './kartBuilder';
import { type OccluderEntry, buildCourseTrack } from './trackBuilder';
import {
  type PhysicsContext,
  coneElevation,
  coneWarning,
  flatLabel,
  reverseLabel,
  stepPhysics,
  tirePos,
  tornadoPos,
  trapX,
  wheelAngle,
} from './physics';
import {
  type CameraDirectorState,
  aimPipCamera,
  createCameraState,
  directCameraFrame,
  getActiveCameraLabel,
  resetCameraState,
} from './cameraDirector';
import { ParticleSystem } from './particles';
import { AudioEngine } from './audioEngine';
import { RaceRecorder } from './recorder';

const { sin, cos, PI } = Math;

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: string;
  r: number;
  rot: number;
  vrot: number;
}

export function parseRosterInput(raw: string): { names: string[]; labels: string[]; error?: string } {
  const names: string[] = [];
  const tokens = raw
    .split(/[,，\n\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const word of tokens) {
    const m = word.match(/^([^*]+?)(?:\s*\*(\d+))?$/);
    if (!m || Number(m[2]) === 0) {
      return { names: [], labels: [], error: '반복은 지민*2처럼 입력해 주세요.' };
    }
    const n = Number(m[2] || 1);
    if (n + names.length > 32) {
      return { names: [], labels: [], error: '최대 32명까지 참가할 수 있어요.' };
    }
    for (let j = 0; j < n; j++) names.push(m[1].trim());
  }
  if (!names.length) return { names: [], labels: [], error: '참가 명단을 입력해 주세요.' };
  const seen = new Map<string, number>();
  const reserved = new Set(names);
  const labels = names.map((n) => {
    seen.set(n, (seen.get(n) || 0) + 1);
    if (names.indexOf(n) === names.lastIndexOf(n)) return n;
    while (reserved.has(`${n} #${seen.get(n)}`)) seen.set(n, (seen.get(n) || 0) + 1);
    const label = `${n} #${seen.get(n)}`;
    reserved.add(label);
    return label;
  });
  return { names, labels };
}

export function formatClock(t: number): string {
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
}

function shuffleArr<T>(arr: T[]): T[] {
  for (let j = arr.length - 1; j > 0; j--) {
    const i = Math.floor(Math.random() * (j + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class RaceEngine {
  private worldCanvas: HTMLCanvasElement;
  private labelsCanvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private mapCanvas: HTMLCanvasElement | null = null;
  private labelsCtx: CanvasRenderingContext2D;
  private fxCtx: CanvasRenderingContext2D;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(48, 1, 0.1, 320);
  private pipCamera = new THREE.PerspectiveCamera(44, 264 / 162, 0.1, 200);
  private trackGroup = new THREE.Group();
  private actorsGroup = new THREE.Group();
  private ownedResources: { dispose: () => void }[] = [];

  // Garage Exhibit Scene
  private garageScene = new THREE.Scene();
  private garageCamera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  private garageRoot = new THREE.Group();
  private garageOpen = false;
  private garageIndex = 0;
  private garageYaw = 0.65;
  private garagePitch = 0.24;
  private garageZoom = 1.0;
  private garageZoomTarget = 1.0;

  private particles: ParticleSystem;
  public audio = new AudioEngine();
  public recorder: RaceRecorder;
  private tv: CameraDirectorState = createCameraState();

  private courseIndex = 0;
  private skillLevel: SkillLevel = 2;
  private speedMul = 1;
  private slowMoEnabled = true;
  private maxTimeSec: MaxRaceTimeSec = 90; // Default 1분 30초!
  private timedOut = false;
  private pickMode: PickMode = 'first';
  private pickQuantity = 1;

  private phase: RacePhase = 'ready';
  private previousPhase: RacePhase = 'running';
  private currentLabels: string[] = [];
  private racers: RacerState[] = [];
  private order: RacerState[] = [];
  private finishers: RacerState[] = [];
  private prizeList: RacerState[] = [];
  private obstacles: ObstacleEntity[] = [];
  private pads: PadEntity[] = [];
  private colliders: TrackCollider[] = [];
  private occluders: OccluderEntry[] = [];
  private occluderMeshes: THREE.Mesh[] = [];
  private meshToOccluder = new Map<THREE.Object3D, OccluderEntry>();
  private raycaster = new THREE.Raycaster();
  private gateGroup: THREE.Group = new THREE.Group();
  private shieldOwner: RacerState | null = null;

  private watch: RacerState | null = null;
  private spot: number | null = null;
  private reactTo: RacerState | null = null;
  private reactUntil = 0;

  // Live Event PiP Secondary Camera State (Requirement #8)
  private pipRacer: RacerState | null = null;
  private pipLabel = '';
  private pipTone: 'attack' | 'alarm' | 'electric' = 'alarm';
  private pipUntil = 0;

  private raceTime = 0;
  private realTime = 0;
  private countdown = 0;
  private lastCountBeep = 4;
  private acc = 0;
  private slowRate = 1;
  private highlight = 0;
  private lastHighlight = -9;
  private photoUntil = 0;
  private nextDuel = 0;
  private celebrate = 0;
  private recordHoldAfterResult = 0;
  private lastHudSnapshot: HudSnapshot | null = null;
  private zoom = 0;
  private stormAt = 5;
  private stormCount = 0;
  private stormWarned = false;

  private reportText = '';
  private reportMode: 'normal' | 'attack' | 'alarm' | 'electric' = 'normal';
  private reportEnd = 0;
  private reportPriority = 0;
  private cueText = '';
  private cueNote = false;
  private toastText = '';
  private toastUntil = 0;
  private impactEnd = 0;
  private impactKind: '' | 'hit' | 'storm' | 'boost' = '';
  private eventName = '';
  private decisiveApplausePlayed = false;

  private confettiPieces: ConfettiPiece[] = [];
  private finishFxTimer = 0;
  private fireworkTimer = 0;
  private shadowMat: THREE.MeshBasicMaterial;
  private fieldGeo = new THREE.SphereGeometry(1.55, 22, 16);
  private fieldMat = new THREE.MeshBasicMaterial({ color: '#58ffe8', transparent: true, opacity: 0.26, wireframe: true });
  private haloMat = new THREE.MeshBasicMaterial({ color: '#ffdf46', transparent: true, opacity: 0.7, side: THREE.DoubleSide });

  private rafId = 0;
  private lastFrameMs = 0;
  private lastHudPushMs = 0;
  private widthPx = 1280;
  private heightPx = 720;
  private reduceMotion = false;
  private disposed = false;

  // Cached minimap projection bounds for exact click-to-world inverse mapping!
  private mapProjection = { ox: 0, oz: 0, scale: 1, padX: 16, padY: 16, drawW: 100, drawH: 100 };

  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(
    worldCanvas: HTMLCanvasElement,
    labelsCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void,
  ) {
    this.worldCanvas = worldCanvas;
    this.labelsCanvas = labelsCanvas;
    this.fxCanvas = fxCanvas;
    this.labelsCtx = labelsCanvas.getContext('2d')!;
    this.fxCtx = fxCanvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas: worldCanvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });

    const amb = new THREE.HemisphereLight(0xfff5e6, 0x748aa8, 1.65);
    const sun = new THREE.DirectionalLight(0xfff5e0, 2.25);
    const rim = new THREE.DirectionalLight(0xa3dcff, 1.45);
    sun.position.set(-8, 14, 9);
    rim.position.set(6, 7, -10);
    this.scene.add(amb, sun, rim, this.trackGroup, this.actorsGroup);

    // Garage Exhibit Scene
    this.garageScene.background = new THREE.Color('#071122');
    const gAmb = new THREE.HemisphereLight(0xffffff, 0x263f63, 1.8);
    const gKey = new THREE.DirectionalLight(0xfff7e6, 2.3);
    gKey.position.set(5, 8, 6);
    const gRim = new THREE.DirectionalLight(0x4bf5ff, 1.9);
    gRim.position.set(-6, 5, -5);
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 0.28, 48),
      new THREE.MeshStandardMaterial({ color: '#102033', roughness: 0.35, metalness: 0.55 }),
    );
    floor.position.y = -0.15;
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(3.85, 4.15, 48),
      new THREE.MeshBasicMaterial({ color: '#4cf4ff', side: THREE.DoubleSide }),
    );
    floorRing.rotation.x = -PI / 2;
    floorRing.position.y = 0.01;
    this.garageScene.add(gAmb, gKey, gRim, floor, floorRing, this.garageRoot);
    this.rebuildGarageCar();

    this.particles = new ParticleSystem(this.scene);
    this.recorder = new RaceRecorder(() => this.pushHud(true));

    const shadeTex = makeCanvasTexture(64, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.58)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    this.shadowMat = new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false });

    this.resize();
    this.rebuildCourse();

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  public setMapCanvas(canvas: HTMLCanvasElement | null) {
    this.mapCanvas = canvas;
    if (canvas) this.drawMinimap();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    if (this.recorder.state.active) this.recorder.stop();
    this.audio.stopRaceMusic();
    this.audio.stopFinishClip();
    for (const r of this.ownedResources) r.dispose();
    this.fieldGeo.dispose();
    this.fieldMat.dispose();
    this.haloMat.dispose();
    this.shadowMat.map?.dispose();
    this.shadowMat.dispose();
    this.renderer.dispose();
  }

  private handleResize = () => this.resize();

  private handleVisibility = () => {
    if (document.hidden && (this.phase === 'running' || this.phase === 'count')) {
      this.pauseToggle();
    }
  };

  public resize() {
    const dpr = Math.min(2.2, window.devicePixelRatio || 1);
    this.widthPx = window.innerWidth;
    this.heightPx = window.innerHeight;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.widthPx, this.heightPx, false);
    this.camera.aspect = this.widthPx / Math.max(1, this.heightPx);
    this.camera.updateProjectionMatrix();
    this.garageCamera.aspect = this.camera.aspect;
    this.garageCamera.updateProjectionMatrix();

    for (const c of [this.labelsCanvas, this.fxCanvas]) {
      c.width = Math.round(this.widthPx * dpr);
      c.height = Math.round(this.heightPx * dpr);
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // =========================================================================
  // PUBLIC CONTROLS FOR REACT UI
  // =========================================================================
  public setCourse(idx: number) {
    this.courseIndex = ((idx % COURSES.length) + COURSES.length) % COURSES.length;
    this.maxTimeSec = DIFFICULTY_META[COURSES[this.courseIndex].difficulty].defaultSec;
    this.audio.preloadCourseBgm(this.courseIndex);
    this.audio.courseToneOffset = COURSES[this.courseIndex].toneOffset;
    this.spot = null;
    this.watch = null;
    this.rebuildCourse();
    if (this.currentLabels.length) this.prepareRacers(this.currentLabels, false);
    this.pushHud(true);
  }

  public setRoster(labels: string[]) {
    this.currentLabels = labels;
    if (this.phase === 'ready') {
      this.prepareRacers(labels, false);
      this.pushHud(true);
    }
  }

  public setSkillLevel(lvl: SkillLevel) {
    this.skillLevel = lvl;
    this.gateGroup.visible = !!lvl && !this.shieldOwner;
    for (const o of this.obstacles) {
      if (o.plate || o.kind === 'T') o.obj.visible = !!lvl;
    }
    for (const pad of this.pads) pad.obj.visible = !!lvl;
    this.pushHud(true);
  }

  public setSpeedMultiplier(v: number) {
    this.speedMul = v;
  }

  public setSlowMo(on: boolean) {
    this.slowMoEnabled = on;
  }

  public setMaxTimeSec(sec: MaxRaceTimeSec) {
    this.maxTimeSec = sec;
    this.pushHud(true);
  }

  public setPickConfig(mode: PickMode, qty: number) {
    this.pickMode = mode;
    this.pickQuantity = qty;
  }

  public setViewMode(mode: CameraViewMode) {
    this.tv.viewMode = mode;
    this.tv.orbitYaw = 0;
    this.tv.orbitPitch = 0;
    this.tv.initial = false;
    this.tv.until = 0;
    this.showToast(
      mode === 'mixed'
        ? '🎥 1·3인칭 혼합 관람 (자동 중계)'
        : mode === 'third'
          ? `🏎️ 3인칭 관람 (${this.tv.thirdSubAngle === 'front' ? '정면 중계' : this.tv.thirdSubAngle === 'drone' ? '항공 시점' : '후방 추적'})`
          : '👁️ 1인칭 운전석 콕핏 모드',
    );
    this.pushHud(true);
  }

  public cycleThirdSubAngle() {
    const seq: ThirdSubAngle[] = ['front', 'chase', 'drone'];
    const next = seq[(seq.indexOf(this.tv.thirdSubAngle) + 1) % seq.length];
    this.tv.thirdSubAngle = next;
    this.tv.orbitYaw = 0;
    this.tv.orbitPitch = 0;
    if (this.tv.viewMode !== 'third') this.tv.viewMode = 'third';
    this.tv.initial = false;
    this.pushHud(true);
  }

  // Left-click drag free 360° camera rotation (works in ready, racing, paused & 1st-person look!)
  public rotateCameraView(dx: number, dy: number) {
    this.tv.orbitYaw -= dx * 0.0075;
    this.tv.orbitPitch = clamp(this.tv.orbitPitch + dy * 0.0052, -0.28, 0.45);
  }

  // Mouse-wheel smooth zoom in / zoom out (0.48x close-up to 2.25x grand overview!)
  public zoomCameraView(deltaY: number) {
    const step = clamp(deltaY, -240, 240);
    this.tv.userZoomTarget = clamp(this.tv.userZoomTarget * Math.exp(step * 0.0012), 0.48, 2.25);
  }

  public resetCameraOrbit() {
    this.tv.orbitYaw = 0;
    this.tv.orbitPitch = 0;
    this.tv.userZoomTarget = 1.0;
    this.showToast('🎥 기본 시점 각도·줌 배율로 복원');
    this.pushHud(true);
  }

  public watchRacer(index: number) {
    const r = this.racers.find((x) => x.i === index) || null;
    this.watch = r;
    this.spot = null;
    if (r) this.showToast(`${r.name} 차량 추적 중`);
    this.pushHud(true);
  }

  public focusPipRacer() {
    if (!this.pipRacer) return;
    this.watchRacer(this.pipRacer.i);
  }

  // REQUIREMENT #7: Click anywhere on minimap -> immediately show that exact curved track location!
  public jumpToMinimapPoint(clickX: number, clickY: number) {
    const course = COURSES[this.courseIndex];
    const p = this.mapProjection;
    const wx = p.ox + (clickX - p.padX) / Math.max(1e-5, p.scale);
    const wz = p.oz + (clickY - p.padY) / Math.max(1e-5, p.scale);
    const s = nearestStationToWorld(course, wx, wz);
    this.spot = clamp(s, 0, LENGTH);
    this.tv.focus = this.spot;
    this.tv.initial = false;
    this.watch = null;
    this.showToast(`📍 미니맵 구간 이동 (${Math.round((this.spot / LENGTH) * 100)}%)`);
    this.pushHud(true);
  }

  public resumeAutoFollow() {
    this.watch = null;
    this.spot = null;
    this.tv.orbitYaw = 0;
    this.tv.orbitPitch = 0;
    this.tv.userZoomTarget = 1.0;
    this.tv.initial = false;
    this.showToast('🎥 1등 그룹 자동 중계 복귀');
    this.pushHud(true);
  }

  public startRace(labels?: string[]) {
    if (labels && labels.length) this.currentLabels = labels;
    if (!this.currentLabels.length) return;
    this.audio.courseId = this.courseIndex;
    this.audio.unlock();
    this.audio.stopFinishClip();
    this.prepareRacers(this.currentLabels, true);
    this.phase = 'count';
    this.countdown = 3.06;
    this.lastCountBeep = 4;
    this.finishFxTimer = 0;
    this.fireworkTimer = 0;
    this.cueText = '3';
    this.cueNote = false;
    this.confettiPieces = [];
    // Immediately kick off theme-matched Finish Line celebration FX (petals/confetti/snow/fireworks) right on game start!
    this.stepThemeCelebrationFx(0.1, true);
    this.pushHud(true);
  }

  public restartRace() {
    this.startRace();
  }

  public pauseToggle() {
    if (this.phase === 'running' || this.phase === 'count') {
      this.previousPhase = this.phase;
      this.phase = 'paused';
      this.audio.stopRaceMusic();
    } else if (this.phase === 'paused') {
      this.phase = this.previousPhase;
      if (this.phase === 'running') this.audio.startRaceMusic();
    }
    this.pushHud(true);
  }

  public stopToSetup() {
    this.phase = 'ready';
    this.audio.stopRaceMusic();
    this.audio.stopFinishClip();
    this.confettiPieces = [];
    this.cueText = '';
    this.pipRacer = null;
    this.pipUntil = 0;
    this.decisiveApplausePlayed = false;
    this.timedOut = false;
    for (const o of this.obstacles) {
      o.hitAnim = 0;
      o.dynReady = false;
      if (o.kind === 'B' || o.kind === 'G') o.obj.scale.setScalar(1);
      if (o.kind === 'P') {
        o.obj.rotation.x = 0;
        o.obj.rotation.z = 0;
      }
      if (o.kind === 'V') {
        o.hp = o.maxHp ?? 3;
        o.breakAnim = 0;
        o.obj.visible = !!this.skillLevel;
        const pivot = o.obj.userData.revPivot as THREE.Object3D | undefined;
        if (pivot) {
          pivot.visible = true;
          pivot.position.set(0, 0, 0);
          pivot.rotation.set(0, 0, 0);
          pivot.scale.setScalar(1);
        }
        const c1 = o.obj.userData.crackStage1 as THREE.Object3D | undefined;
        const c2 = o.obj.userData.crackStage2 as THREE.Object3D | undefined;
        if (c1) c1.visible = false;
        if (c2) c2.visible = false;
        const pips = o.obj.userData.hpPips as THREE.Mesh[] | undefined;
        if (pips) pips.forEach((p) => { p.visible = true; });
      }
    }
    this.recordHoldAfterResult = 0;
    if (this.recorder.state.active) this.recorder.stop();
    this.prepareRacers(this.currentLabels, false);
    this.pushHud(true);
  }

  public toggleGarage(open: boolean, idx?: number) {
    this.garageOpen = open;
    if (typeof idx === 'number') {
      this.garageIndex = ((idx % DRIVERS.length) + DRIVERS.length) % DRIVERS.length;
      this.rebuildGarageCar();
    }
  }

  public stepGarageCar(dir: number): number {
    this.garageIndex = (this.garageIndex + dir + DRIVERS.length) % DRIVERS.length;
    this.rebuildGarageCar();
    return this.garageIndex;
  }

  public rotateGarage(dx: number, dy: number) {
    this.garageYaw += dx * 0.011;
    this.garagePitch = clamp(this.garagePitch + dy * 0.008, 0.08, 0.72);
  }

  public zoomGarage(deltaY: number) {
    const step = clamp(deltaY, -240, 240);
    this.garageZoomTarget = clamp(this.garageZoomTarget * Math.exp(step * 0.0012), 0.62, 1.65);
  }

  public resetGarageView() {
    this.garageYaw = 0.65;
    this.garagePitch = 0.24;
    this.garageZoomTarget = 1.0;
  }

  private rebuildGarageCar() {
    this.garageRoot.clear();
    const car = buildTeslariderKart(this.garageIndex, this.garageRoot);
    car.scale.setScalar(1.05);
  }

  public setAudioConfig(patch: Partial<{ enabled: boolean; musicStyle: MusicStyle; musicVol: number; fxVol: number; recordSound: boolean }>) {
    Object.assign(this.audio.config, patch);
    this.audio.applyLevels();
    if (patch.musicStyle && this.phase === 'running') {
      this.audio.startRaceMusic();
    }
    this.pushHud(true);
  }

  public toggleSound() {
    this.audio.config.enabled = !this.audio.config.enabled;
    this.audio.applyLevels();
    this.pushHud(true);
  }

  public previewAudio() {
    this.audio.courseId = this.courseIndex;
    this.audio.playPreview();
  }

  public toggleRecording(startRaceIfReady = true) {
    if (this.recorder.state.active) {
      this.recorder.stop();
      return;
    }
    const audioStream = this.audio.getRecordAudioStream();
    const ok = this.recorder.start(audioStream);
    if (ok && startRaceIfReady && this.phase === 'ready') {
      this.startRace();
    }
  }

  private showToast(msg: string) {
    this.toastText = msg;
    this.toastUntil = performance.now() + 2000;
  }

  // =========================================================================
  // INTERNAL BUILD & PREPARE
  // =========================================================================
  private rebuildCourse() {
    const course = COURSES[this.courseIndex];
    const built = buildCourseTrack(course, this.scene, this.trackGroup, this.skillLevel, this.ownedResources);
    this.obstacles = built.obstacles;
    this.pads = built.pads;
    this.colliders = built.colliders;
    this.occluders = built.occluders;
    this.occluderMeshes = [];
    this.meshToOccluder.clear();
    for (const entry of this.occluders) {
      for (const m of entry.meshes) {
        this.occluderMeshes.push(m);
        this.meshToOccluder.set(m, entry);
      }
    }
    this.gateGroup = built.gate;
    this.ownedResources = built.ownedResources;
    this.particles.clear();
  }

  private prepareRacers(names: string[], randomSlots: boolean) {
    resetCameraState(this.tv, this.camera);
    this.shieldOwner = null;
    this.gateGroup.visible = !!this.skillLevel;
    this.actorsGroup.clear();
    this.particles.clear();
    this.finishers = [];
    this.prizeList = [];
    this.raceTime = this.realTime = this.acc = this.zoom = this.highlight = this.celebrate = this.recordHoldAfterResult = 0;
    this.lastHighlight = -9;
    this.slowRate = 1;
    this.photoUntil = this.nextDuel = this.reportEnd = this.reportPriority = this.impactEnd = 0;
    this.stormAt = 4.6 + Math.random() * 2.8;
    this.stormCount = 0;
    this.stormWarned = false;
    this.watch = null;
    this.spot = null;
    this.reactTo = null;
    this.reactUntil = 0;
    this.pipRacer = null;
    this.pipUntil = 0;
    this.decisiveApplausePlayed = false;
    this.timedOut = false;
    for (const o of this.obstacles) {
      o.hitAnim = 0;
      o.dynReady = false;
      if (o.kind === 'B' || o.kind === 'G') o.obj.scale.setScalar(1);
      if (o.kind === 'P') {
        o.obj.rotation.x = 0;
        o.obj.rotation.z = 0;
      }
      if (o.kind === 'V') {
        o.hp = o.maxHp ?? 3;
        o.breakAnim = 0;
        o.obj.visible = !!this.skillLevel;
        const pivot = o.obj.userData.revPivot as THREE.Object3D | undefined;
        if (pivot) {
          pivot.visible = true;
          pivot.position.set(0, 0, 0);
          pivot.rotation.set(0, 0, 0);
          pivot.scale.setScalar(1);
        }
        const c1 = o.obj.userData.crackStage1 as THREE.Object3D | undefined;
        const c2 = o.obj.userData.crackStage2 as THREE.Object3D | undefined;
        if (c1) c1.visible = false;
        if (c2) c2.visible = false;
        const pips = o.obj.userData.hpPips as THREE.Mesh[] | undefined;
        if (pips) pips.forEach((p) => { p.visible = true; });
      }
    }

    const positions = Array.from(names.keys());
    if (randomSlots) shuffleArr(positions);

    const course = COURSES[this.courseIndex];
    this.racers = names.map((name, i) => {
      const slot = positions[i];
      const x = (slot - (names.length - 1) * 0.5) * Math.min(2.15, 9.8 / Math.max(1, names.length));
      const id = i % DRIVERS.length;
      const obj = buildTeslariderKart(id, this.actorsGroup);

      const shadow = addMesh(this.actorsGroup, SHARED_GEO.plane, this.shadowMat, 0, 0, 0, 2.45 * 0.8, 1.56 * 0.8, 1);
      shadow.rotation.x = -PI / 2;
      shadow.userData.groundCloud = createGroundThrusterCloud(this.actorsGroup);

      const field = new THREE.Mesh(this.fieldGeo, this.fieldMat);
      field.position.y = 0.85;
      field.visible = false;
      obj.add(field);

      const halo = new THREE.Mesh(SHARED_GEO.hoop, this.haloMat);
      halo.rotation.x = PI / 2;
      halo.position.y = 0.7;
      halo.scale.setScalar(1.65);
      halo.visible = false;
      obj.add(halo);

      const racer: RacerState = {
        id,
        i,
        name,
        color: DRIVERS[id].livery,
        obj,
        shadow,
        x,
        s: 0,
        y: 0,
        vy: 0,
        v: 0,
        vx: 0,
        wheelAngle: 0,
        steerVisual: 0,
        steerDir: 0,
        steerTimer: 0,
        driftCharge: 0,
        drifting: 0,
        spinOut: 0,
        spinDir: 1,
        wallGrind: 0,
        wallGrindSide: 0,
        divider: null,
        channel: 0,
        wallContact: null,
        wallCool: 0,
        flat: 0,
        flatSide: 0,
        flatMask: 0,
        reverse: 0,
        branch: 0,
        roll: null,
        charge: null,
        spinProgress: 0,
        halo,
        field,
        drag: 0,
        stun: 0,
        boost: 0,
        miniBoost: 0,
        hit: 0,
        done: 0,
        coastDecel: false,
        pinballBounces: 0,
        seed: Math.random() * 7,
        shield: false,
        guard: 0,
        reboundRow: null,
        vaulted: false,
        slide: 0,
        slideMax: 1,
        skid: 0,
        iceSlip: 0,
        stuckTime: 0,
        stuckRefS: 0,
        tornadoTrap: null,
        tornadoPushBack: 0,
        roadsterCool: 0,
        recoil: 0,
        safeUntil: 0,
        bodyCool: 0,
        status: '',
        statusUntil: 0,
        draft: 0,
        charged: false,
        used: new Set(),
        cool: new Map(),
      };
      const size = bodySize(0, names.length);
      animateKart(racer, course, 0, 0, true, size, [], [], [], this.reduceMotion);
      trackPoint(course, x, 0, 0.04, shadow.position);
      return racer;
    });

    this.order = this.racers.slice();
    this.drawMinimap();
  }

  private selectPrizes(): RacerState[] {
    const n = this.finishers.length;
    if (!n) return [];
    const q = clamp(this.pickQuantity, 1, n);
    if (this.pickMode === 'first') return [this.finishers[0]];
    if (this.pickMode === 'last') return [this.finishers[n - 1]];
    if (this.pickMode === 'top') return this.finishers.slice(0, q);
    if (this.pickMode === 'rank') return [this.finishers[clamp(q - 1, 0, n - 1)]];
    const pool = shuffleArr(this.finishers.slice());
    return pool.slice(0, this.pickMode === 'one' ? 1 : q);
  }

  // =========================================================================
  // MAIN FRAME LOOP (With Live Event PiP Scissor Viewport!)
  // =========================================================================
  private loop = (nowMs: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    const tSec = nowMs / 1000;

    if (this.garageOpen) {
      this.renderGarage(rawDt, tSec);
      return;
    }

    const course = COURSES[this.courseIndex];

    if (this.phase === 'count') {
      this.countdown -= rawDt;
      const secInt = Math.ceil(this.countdown);
      if (secInt < this.lastCountBeep && secInt >= 1 && secInt <= 3) {
        this.lastCountBeep = secInt;
        this.audio.playCountdown(secInt);
        this.cueText = String(secInt);
        this.cueNote = false;
      }
      if (this.countdown <= 0) {
        this.phase = 'running';
        this.audio.playCountdown(0);
        this.audio.startRaceMusic();
        this.cueText = 'START!';
        this.cueNote = false;
        // Grand opening theme-matched celebration burst at BOTH Start Gate & Finish Line!
        this.stepThemeCelebrationFx(0.1, true);
        this.pushHud(true);
      }
      this.stepThemeCelebrationFx(rawDt, false);
      this.particles.update(rawDt);
    } else if (this.phase === 'running') {
      this.realTime += rawDt;
      this.highlight = Math.max(0, this.highlight - rawDt);
      this.updateSlowMo();

      this.acc += rawDt * this.speedMul * this.slowRate;
      const step = 1 / 120;
      let loops = 0;
      const physCtx = this.buildPhysicsCtx();
      while (this.acc >= step && this.phase === 'running' && loops < 16) {
        stepPhysics(physCtx, step);
        this.syncBackPhysicsCtx(physCtx);
        this.acc -= step;
        loops++;
      }
      this.stepThemeCelebrationFx(rawDt, false);
      this.particles.update(rawDt * this.slowRate);

      // Update adaptive racing music BPM acceleration (speeds up near finish line & final 20s!)
      const lead = this.order[Math.min(this.finishers.length, Math.max(0, this.order.length - 1))];
      const next = this.order[this.finishers.length + 1];
      const close = !!(lead && next && lead.s > 24 && lead.s - next.s < 2.2);
      const timeRem = Math.max(0, this.maxTimeSec - this.raceTime);
      const timePressure = timeRem < 20 ? (20 - timeRem) / 20 : 0;
      const leaderProg = this.finishers.length > 0 ? Math.max(0.86, (lead?.s || 0) / LENGTH) : (lead?.s || 0) / LENGTH;
      this.audio.updateTension(leaderProg, close, timePressure);

      // v6.2: Max Race Time Cutoff (1분 30초 / 1분 45초 / 2분) — lock current standings immediately!
      if (this.phase === 'running' && this.raceTime >= this.maxTimeSec) {
        this.finishByTimeout();
      }
    } else if (this.phase === 'celebrating') {
      this.realTime += rawDt;
      this.celebrate -= rawDt;
      // Keep running gentle coasting physics on normal completion (skip on timeout so locked ranks never change!)
      if (!this.timedOut) {
        const physCtx = this.buildPhysicsCtx();
        stepPhysics(physCtx, Math.min(rawDt, 1 / 60));
        this.syncBackPhysicsCtx(physCtx);
      }
      this.stepThemeCelebrationFx(rawDt, false);
      this.particles.update(rawDt);
      if (this.celebrate <= 0) {
        this.phase = 'result';
        this.pushHud(true);
        // v5.0 Requirement #6: Keep recording for 3.8s ON the Full Final Results board (1st ~ Last Place)!
        if (this.recorder.state.active) {
          this.recordHoldAfterResult = 3.8;
        }
      }
    } else if (this.phase === 'result' && this.recordHoldAfterResult > 0) {
      this.particles.update(rawDt);
      this.recordHoldAfterResult -= rawDt;
      if (this.recordHoldAfterResult <= 0) {
        this.recordHoldAfterResult = 0;
        if (this.recorder.state.active) this.recorder.stop();
      }
    }

    // Animate Obstacles, Real Physical Impact Reactions (Bumper Pop, Pin Wobble, Dynamic Tire Roll/Ricochet) & Pickups!
    for (const o of this.obstacles) {
      const ha = o.hitAnim || 0;
      if (o.kind === 'R') {
        const bar = o.obj.userData.rotorBar as THREE.Object3D | undefined;
        const shudder = ha > 0 ? sin(ha * 26) * ha * 0.08 : 0;
        if (bar) bar.rotation.y = wheelAngle(o, this.raceTime) + shudder;
        else o.obj.rotation.y = wheelAngle(o, this.raceTime) + shudder;
      } else if (o.kind === 'B') {
        // Real Pinball Bumper Pop-Pulse scale expansion on impact!
        const pop = ha > 0 ? 1 + 0.36 * sin(ha * PI * 1.5) * ha : 1;
        o.obj.scale.set(pop, 1 - (pop - 1) * 0.35, pop);
      } else if (o.kind === 'P') {
        // Real Spring-Mounted Pin/Bollard Tilt Wobble away from exact impact vector!
        if (ha > 0) {
          const sway = sin(ha * PI * 3.0) * ha * 0.62;
          o.obj.rotation.z = -(o.hitDirX || 0) * sway;
          o.obj.rotation.x = (o.hitDirZ || 0) * sway;
        } else {
          o.obj.rotation.z = 0;
          o.obj.rotation.x = 0;
        }
      } else if (o.kind === 'C') {
        // Pop-Up Safety Traffic Cone (라바콘): slides smoothly up from under the asphalt & back down!
        const lift = o.obj.userData.coneLift as THREE.Object3D | undefined;
        const ring = o.obj.userData.coneHatchRing as THREE.Mesh | undefined;
        const elev = coneElevation(o, this.phase === 'ready' ? tSec * 0.65 : this.raceTime);
        if (lift) {
          lift.visible = elev > 0.02;
          lift.position.y = -0.84 * (1 - elev);
          lift.scale.y = clamp(0.18 + elev * 0.82, 0.05, 1.0);
          if (ha > 0) {
            const sway = sin(ha * PI * 3.0) * ha * 0.48;
            lift.rotation.z = -(o.hitDirX || 0) * sway;
            lift.rotation.x = (o.hitDirZ || 0) * sway;
          } else {
            lift.rotation.z = 0;
            lift.rotation.x = 0;
          }
        }
        if (ring) {
          const warn = coneWarning(o, this.phase === 'ready' ? tSec * 0.65 : this.raceTime);
          const pulse = warn ? 1.0 + 0.16 * sin(tSec * 18) : elev > 0.35 ? 1.06 : 0.92;
          ring.scale.set(0.56 * pulse, 0.56 * pulse, 1);
        }
      } else if (o.kind === 'G') {
        const gx = trapX(o, this.raceTime, course.id);
        trackPoint(course, gx, o.s, 0, o.obj.position);
        const pop = ha > 0 ? 1 + 0.14 * sin(ha * PI * 2) * ha : 1;
        o.obj.scale.setScalar(pop);
      } else if (o.kind === 'W') {
        const tp = tirePos(o, this.raceTime, course);
        trackPoint(course, tp.x, tp.s, tp.y, o.obj.position);
        // Orient tire along its real dynamic velocity vector (tilts when ricocheting off karts/walls!)
        const dynAngle = Math.atan2(o.dynVx ?? 0, Math.abs(o.dynVs ?? o.spin) + 2.5);
        o.obj.rotation.order = 'YXZ';
        o.obj.rotation.set(0, trackYaw(course, tp.s) - dynAngle * 0.7, (o.dynVx ?? 0) * 0.045);
        const spinVal = o.dynSpin !== undefined ? o.dynSpin : -this.raceTime * 11.5 - o.phase;
        const tm = o.obj.userData.tireMesh as THREE.Object3D | undefined;
        if (tm && tm !== o.obj) {
          tm.rotation.x = spinVal;
        } else {
          o.obj.rotation.x = spinVal;
        }
      } else if (o.kind === 'N') {
        const np = tornadoPos(o, this.raceTime, course);
        trackPoint(course, np.x, np.s, 0, o.obj.position);
        const nm = o.obj.userData.tornadoMesh as THREE.Object3D | undefined;
        const spinRate = o.variant === 'black' ? 11.5 : 7.8;
        if (nm && nm !== o.obj) {
          nm.rotation.y = tSec * spinRate + o.phase;
        } else {
          o.obj.rotation.y = tSec * spinRate + o.phase;
        }
        if (this.phase === 'running' && Math.random() < 0.25) {
          const ang = tSec * 9 + o.phase;
          const wp = trackPoint(course, np.x + cos(ang) * 0.9, np.s + sin(ang) * 0.9, 0.7 + Math.random() * 1.6);
          this.particles.emitWindStreak(wp, -sin(ang) * 1.2, cos(ang) * 1.2, 1);
        }
      } else if (o.kind === 'V') {
        // v7.2 Destructible Reverse Barrier visual feedback: progressive lean, jagged cracks, HP pips & dramatic collapse!
        const hp = o.hp ?? o.maxHp ?? 3;
        const pivot = o.obj.userData.revPivot as THREE.Object3D | undefined;
        const pips = o.obj.userData.hpPips as THREE.Mesh[] | undefined;
        const c1 = o.obj.userData.crackStage1 as THREE.Object3D | undefined;
        const c2 = o.obj.userData.crackStage2 as THREE.Object3D | undefined;
        if (hp <= 0) {
          o.breakAnim = Math.min(1, (o.breakAnim ?? 0.001) + rawDt * 2.45);
          const b = o.breakAnim;
          if (pivot) {
            pivot.visible = b < 0.99;
            pivot.rotation.x = b * 1.48;
            pivot.rotation.z = (o.hitDirX || 0.4) * b * 0.62;
            pivot.position.y = -b * 0.36;
            const sc = Math.max(0.01, 1 - b * 0.72);
            pivot.scale.set(1 + b * 0.14, sc, sc);
          }
          if (pips) pips.forEach((p) => { p.visible = false; });
        } else if (pivot) {
          pivot.visible = true;
          const dmg = (o.maxHp ?? 3) - hp; // 0 = intact, 1 = cracked, 2 = critical
          const shudder = ha > 0 ? sin(ha * PI * 4.5) * ha * 0.24 : 0;
          const baseLean = dmg === 0 ? 0 : dmg === 1 ? 0.15 : 0.32;
          const baseTilt = dmg === 2 ? 0.11 + 0.04 * sin(tSec * 18) : dmg === 1 ? -0.05 : 0;
          pivot.rotation.x = baseLean + shudder;
          pivot.rotation.z = baseTilt - (o.hitDirX || 0) * shudder * 0.8;
          pivot.position.y = dmg === 2 ? -0.06 : 0;
          const pop = ha > 0 ? 1 + 0.12 * sin(ha * PI * 2) * ha : 1;
          pivot.scale.set(pop, 1 - dmg * 0.04, pop);
          if (c1) c1.visible = dmg >= 1;
          if (c2) c2.visible = dmg >= 2;
          if (pips) {
            for (let pi = 0; pi < pips.length; pi++) {
              pips[pi].visible = pi < hp;
              if (hp === 1 && pi === 0) {
                const blink = 0.85 + 0.3 * sin(tSec * 22);
                pips[pi].scale.setScalar(blink);
              } else {
                pips[pi].scale.setScalar(1);
              }
            }
          }
        }
      } else if (o.kind === 'F') {
        const blades = o.obj.userData.fanBlades as THREE.Object3D | undefined;
        if (blades) blades.rotation.z = tSec * 14.5 + o.phase;
        if (this.phase === 'running' && Math.random() < 0.22) {
          const w = trackWidth(course, o.s);
          const ws = o.s + (Math.random() - 0.5) * 18;
          const wx = o.x * (w - 0.4);
          const wp = trackPoint(course, wx, ws, 0.45 + Math.random() * 1.1);
          const yaw = trackYaw(course, ws);
          const rx = cos(yaw);
          const rz = -sin(yaw);
          this.particles.emitWindStreak(wp, -o.x * rx * 1.9, -o.x * rz * 1.9, 1);
        }
      }
    }
    for (const p of this.pads) {
      const spinObj = p.obj.userData.spinItem as THREE.Object3D | undefined;
      if (spinObj) {
        spinObj.rotation.y = tSec * 2.6 + p.s;
        spinObj.position.y = 0.44 + 0.08 * sin(tSec * 3.5 + p.s);
      }
    }

    // Animate Karts
    const ready = this.phase === 'ready' || this.phase === 'count';
    for (const a of this.racers) {
      const size = bodySize(a.s, this.racers.length);
      animateKart(a, course, tSec, this.raceTime, ready, size, this.finishers, this.prizeList, this.order, this.reduceMotion);
      trackPoint(course, a.x, a.s, 0.04, a.shadow.position);
      a.shadow.rotation.order = 'YXZ';
      a.shadow.rotation.set(-PI / 2, trackYaw(course, a.s), Math.atan(trackBank(course, a.s)));
      const sFactor = clamp(1 - a.y * 0.16, 0.45, 1) * size * 1.1;
      a.shadow.scale.set(2.3 * sFactor, 1.48 * sFactor, 1);
    }

    // Direct Main Broadcast Camera (Default: 3rd-Person Front Broadcast focusing on 1st-place group!)
    const camResult = directCameraFrame({
      tv: this.tv,
      camera: this.camera,
      trackGroup: this.trackGroup,
      course,
      phase: this.phase,
      racers: this.racers,
      order: this.order,
      finishers: this.finishers,
      watch: this.watch,
      spot: this.spot,
      realTime: this.realTime,
      celebrate: this.celebrate,
      zoom: this.zoom,
      impactShakeLeft: Math.max(0, this.impactEnd - this.realTime),
      dt: rawDt,
      widthPx: this.widthPx,
      heightPx: this.heightPx,
      leftInset: this.phase === 'ready' && this.widthPx > 920 ? 370 : 0,
      rightInset: this.widthPx > 920 ? 220 : 0,
      reduceMotion: this.reduceMotion,
    });

    // Real-time Camera-to-Focus Building Occlusion Fade-Out (never lets buildings block spectator view!)
    this.updateBuildingOcclusion(camResult.hero, camResult.isFirstPerson, rawDt);

    // Render Main Viewport
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.widthPx, this.heightPx);
    this.renderer.render(this.scene, this.camera);

    // REQUIREMENT #8: Render Live Event PiP Secondary Camera in Bottom-Right Scissor Viewport!
    const pipActive = this.phase === 'running' && !!this.pipRacer && this.realTime < this.pipUntil && this.widthPx >= 820;
    if (pipActive && this.pipRacer) {
      const pipW = 264;
      const pipH = 158;
      const edge = Math.round(clamp(this.widthPx * 0.015, 12, 28));
      const pipX = this.widthPx - pipW - edge;
      const pipY = edge; // WebGL Y=0 is bottom!

      aimPipCamera(this.pipCamera, course, this.pipRacer, tSec);
      this.pipCamera.aspect = pipW / pipH;
      this.pipCamera.updateProjectionMatrix();

      this.renderer.setScissorTest(true);
      this.renderer.setViewport(pipX, pipY, pipW, pipH);
      this.renderer.setScissor(pipX, pipY, pipW, pipH);
      this.renderer.clearDepth();
      this.renderer.render(this.scene, this.pipCamera);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.widthPx, this.heightPx);
    }

    this.drawLabelsAndSpeedFx(camResult.hero, camResult.isFirstPerson, tSec);
    this.drawConfetti(rawDt);
    this.drawMinimap();

    if (this.recorder.state.active) {
      this.recorder.captureComposite(
        this.worldCanvas,
        this.labelsCanvas,
        this.fxCanvas,
        this.mapCanvas,
        this.lastHudSnapshot,
      );
    }

    if (nowMs - this.lastHudPushMs >= 55) {
      this.pushHud(false);
      this.lastHudPushMs = nowMs;
    }
  };

  private updateBuildingOcclusion(hero: RacerState | null, isFirstPerson: boolean, dt: number) {
    if (!this.occluders.length) return;
    const hitSet = new Set<OccluderEntry>();

    if (!isFirstPerson && this.occluderMeshes.length) {
      const origin = this.camera.position;
      const targets: THREE.Vector3[] = [this.tv.look.clone()];
      if (hero) {
        const hp = hero.obj.position;
        targets.push(new THREE.Vector3(hp.x, hp.y + 0.9, hp.z));
      }
      const dir = new THREE.Vector3();
      for (const tgt of targets) {
        dir.subVectors(tgt, origin);
        const dist = dir.length();
        if (dist < 1.2) continue;
        dir.divideScalar(dist);
        this.raycaster.set(origin, dir);
        this.raycaster.near = 0.2;
        this.raycaster.far = Math.max(0.5, dist - 0.5);
        const hits = this.raycaster.intersectObjects(this.occluderMeshes, false);
        for (let i = 0; i < hits.length; i++) {
          const entry = this.meshToOccluder.get(hits[i].object);
          if (entry) hitSet.add(entry);
        }
      }
    }

    const fadeRate = 1 - Math.exp(-dt * 14);
    for (let i = 0; i < this.occluders.length; i++) {
      const entry = this.occluders[i];
      const targetOp = hitSet.has(entry) ? 0.14 : 1.0;
      if (Math.abs(entry.opacity - targetOp) < 0.008) {
        if (entry.opacity !== targetOp) {
          entry.opacity = targetOp;
          const faded = targetOp < 0.98;
          for (const mat of entry.materials) {
            mat.opacity = targetOp;
            mat.transparent = faded;
            mat.depthWrite = !faded;
          }
        }
        continue;
      }
      entry.opacity += (targetOp - entry.opacity) * fadeRate;
      const faded = entry.opacity < 0.98;
      for (const mat of entry.materials) {
        mat.opacity = entry.opacity;
        mat.transparent = faded;
        mat.depthWrite = !faded;
      }
    }
  }

  private renderGarage(dt: number, t: number) {
    this.labelsCtx.clearRect(0, 0, this.widthPx, this.heightPx);
    this.fxCtx.clearRect(0, 0, this.widthPx, this.heightPx);
    this.garageYaw += dt * 0.34;
    this.garageZoom += (this.garageZoomTarget - this.garageZoom) * (1 - Math.exp(-dt * 12));
    const r = 5.65 * this.garageZoom;
    this.garageCamera.position.set(
      sin(this.garageYaw) * cos(this.garagePitch) * r,
      0.95 + sin(this.garagePitch) * r,
      cos(this.garageYaw) * cos(this.garagePitch) * r,
    );
    this.garageCamera.lookAt(0, 1.08, 0);
    if (this.garageRoot.children[0]) {
      this.garageRoot.children[0].position.y = 0.03 * sin(t * 2.5);
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.widthPx, this.heightPx);
    this.renderer.render(this.garageScene, this.garageCamera);
  }

  private buildPhysicsCtx(): PhysicsContext {
    return {
      course: COURSES[this.courseIndex],
      level: this.skillLevel,
      racers: this.racers,
      order: this.order,
      finishers: this.finishers,
      obstacles: this.obstacles,
      pads: this.pads,
      colliders: this.colliders,
      raceTime: this.raceTime,
      stormAt: this.stormAt,
      stormCount: this.stormCount,
      stormWarned: this.stormWarned,
      shieldOwner: this.shieldOwner,
      watch: this.watch,
      particles: this.particles,
      cb: {
        onSfx: (kind, intensity, isHero) => this.audio.playSfx(kind, intensity, isHero),
        onReport: (text, mode, priority, sec = 1.18) => {
          if (this.realTime < this.reportEnd && priority < this.reportPriority) return;
          this.reportText = text;
          this.reportMode = mode;
          this.reportPriority = priority;
          this.reportEnd = this.realTime + sec;
        },
        onPipEvent: (racer, label, tone) => {
          // Show any dramatic event in the Live Event PiP screen without losing the 1st-place main camera!
          if (this.phase !== 'running') return;
          this.pipRacer = racer;
          this.pipLabel = label;
          this.pipTone = tone;
          this.pipUntil = this.realTime + 2.6;
        },
        onMoment: (reason) => {
          if (!this.slowMoEnabled || this.realTime - this.lastHighlight < 4.5 || this.tv.focus > LENGTH - 22) return;
          this.eventName = reason;
          this.lastHighlight = this.realTime;
          this.highlight = 1.15;
        },
        onSideCut: (tag, a, b) => this.triggerSideCut(tag, a, b || null),
        onReact: (a, force = false) => {
          if (force || this.raceTime >= this.reactUntil || (a === this.order[0] && (this.reactTo?.stun || 0) <= 0)) {
            this.reactTo = a;
            this.reactUntil = this.raceTime + 1.15;
          }
        },
        onImpactShake: (duration, kind = 'hit') => {
          this.impactEnd = Math.max(this.impactEnd, this.realTime + duration);
          this.impactKind = kind;
        },
        onWatchBattles: (before, crossings) => this.watchBattles(before, crossings),
        onRaceCalls: (prevLeader, crossings) => {
          if (crossings.length) {
            // Grand theme celebration salvo at finish line as racers cross!
            this.stepThemeCelebrationFx(0.1, true);
            // Check exact decisive moment per PickMode to fire whistle + crowd applause!
            const total = this.racers.length;
            const q = clamp(this.pickQuantity, 1, Math.max(1, total));
            const targetCount =
              this.pickMode === 'first'
                ? 1
                : this.pickMode === 'top' || this.pickMode === 'rank'
                  ? q
                  : total; // 'last', 'one', 'lot' decide when the very last racer finishes!

            if (!this.decisiveApplausePlayed && this.finishers.length >= targetCount) {
              this.decisiveApplausePlayed = true;
              const isAllDone = this.finishers.length >= total;
              this.audio.playFinishCelebration(isAllDone);
              this.spawnConfetti();
              const decider =
                this.pickMode === 'rank'
                  ? this.finishers[q - 1]
                  : this.pickMode === 'first'
                    ? this.finishers[0]
                    : crossings[crossings.length - 1];
              const badge =
                this.pickMode === 'first'
                  ? `🏆 1위 확정! ${decider?.name || ''}`
                  : this.pickMode === 'top'
                    ? `🏆 상위 ${q}명 확정!`
                    : this.pickMode === 'rank'
                      ? `🏆 ${q}위 당첨 확정! ${decider?.name || ''}`
                      : this.pickMode === 'last'
                        ? `🏁 마지막 순번 확정! ${decider?.name || ''}`
                        : '🏁 전원 완주 · 추첨 완료!';
              this.reportText = badge;
              this.reportMode = 'attack';
              this.reportPriority = 4;
              this.reportEnd = this.realTime + 2.2;
            } else if (this.finishers.length === crossings.length) {
              // Non-decisive 1st crossing (e.g., in 'last' / 'lot' mode): subtle pass cue only!
              this.audio.playSfx('pass', 0.85, true);
            }
          } else if (this.order[0] && this.order[0] !== prevLeader && this.order[0].s > 20) {
            this.audio.playSfx('pass', 0.75, true);
            this.reportText = `선두 교체! ${this.order[0].name}`;
            this.reportMode = 'attack';
            this.reportPriority = 3;
            this.reportEnd = this.realTime + 1.25;
            this.reactTo = this.order[0];
            this.reactUntil = this.raceTime + 1.25;
            this.pipRacer = this.order[0];
            this.pipLabel = '선두 역전 돌파!';
            this.pipTone = 'attack';
            this.pipUntil = this.realTime + 2.4;
          }
        },
        onShieldAwarded: () => {
          this.gateGroup.visible = false;
          this.audio.playSfx('shield', 0.85, true);
        },
        onAllFinished: () => {
          // P0 FIX: Guard so onAllFinished fires strictly ONCE on running -> celebrating!
          if (this.phase !== 'running') return;
          this.prizeList = this.selectPrizes();
          this.spot = null;
          this.watch = null;
          this.pipRacer = null;
          this.pipUntil = 0;
          this.cueText = '';
          this.cueNote = false;
          this.slowRate = 1;
          this.phase = 'celebrating';
          this.celebrate = 1.85; // Smooth coasting stop showcase, then opens Results + auto-stops MP4!
          if (!this.confettiPieces.length) this.spawnConfetti();
          // v4.0 Requirement #3: ALWAYS sound crisp referee end whistle when entire race ends!
          this.audio.playEndWhistle();
          if (!this.decisiveApplausePlayed) {
            this.decisiveApplausePlayed = true;
            this.audio.playFinishCelebration(true);
          } else {
            this.audio.stopRaceMusic();
          }
          this.pushHud(true);
        },
      },
    };
  }

  private finishByTimeout() {
    if (this.phase !== 'running') return;
    this.timedOut = true;
    // Lock current live standings exactly as they stand at timeout (finished racers first, then by distance s!)
    this.order = this.racers
      .slice()
      .sort((u, v) => (u.done && v.done ? u.done - v.done : u.done ? -1 : v.done ? 1 : v.s - u.s));
    this.finishers = this.order.slice();
    for (const a of this.racers) {
      a.tornadoTrap = null;
      a.tornadoPushBack = 0;
      a.boost = a.miniBoost = a.driftCharge = a.drifting = 0;
      a.v *= 0.35;
      a.vx *= 0.35;
    }
    this.prizeList = this.selectPrizes();
    this.spot = null;
    this.watch = null;
    this.pipRacer = null;
    this.pipUntil = 0;
    this.cueText = 'TIME UP!';
    this.cueNote = false;
    this.slowRate = 1;
    this.phase = 'celebrating';
    this.celebrate = 1.65;
    if (!this.confettiPieces.length) this.spawnConfetti();
    this.audio.playEndWhistle();
    if (!this.decisiveApplausePlayed) {
      this.decisiveApplausePlayed = true;
      this.audio.playFinishCelebration(true);
    } else {
      this.audio.stopRaceMusic();
    }
    this.reportText = '⏱️ 최대 제한 시간 종료 · 현재 순위 확정!';
    this.reportMode = 'alarm';
    this.reportPriority = 5;
    this.reportEnd = this.realTime + 2.5;
    this.pushHud(true);
  }

  private syncBackPhysicsCtx(ctx: PhysicsContext) {
    this.raceTime = ctx.raceTime;
    this.order = ctx.order;
    this.finishers = ctx.finishers;
    this.stormAt = ctx.stormAt;
    this.stormCount = ctx.stormCount;
    this.stormWarned = ctx.stormWarned;
    this.shieldOwner = ctx.shieldOwner;
  }

  private triggerSideCut(tag: string, a: RacerState, b: RacerState | null) {
    if (this.tv.viewMode !== 'mixed' || !a || a.done || this.phase !== 'running' || this.spot !== null) return;
    if (tag !== 'roll' && this.realTime < this.tv.next) return;
    if (a.s < 15 || a.s > LENGTH - 12) return;
    const leader = this.order[Math.min(this.finishers.length, this.order.length - 1)];
    if (this.watch ? this.watch !== a && this.watch !== b : Math.abs(leader.s - a.s) > 6.5) return;
    const same = !!b && !b.done && Math.abs(a.s - b.s) < 3.8 && Math.abs(a.x - b.x) < 6;
    this.tv.hero = a;
    this.tv.rival = same ? b : null;
    this.tv.tag = tag;
    this.tv.side = (same && b ? (a.x + b.x) * 0.5 : a.x) >= 0 ? 1 : -1;
    this.tv.until = this.realTime + (tag === 'impact' ? 1.1 : 1.48);
    this.tv.next = this.tv.until + 1.45;
  }

  private watchBattles(before: RacerState[], crossings: RacerState[]) {
    if (crossings.length) {
      if (this.finishers.length === crossings.length || this.finishers.length === this.racers.length || !this.tv.lastCar || this.realTime - this.tv.lastFinish > 0.9) {
        this.tv.lastFinish = this.realTime;
        this.tv.lastCar = crossings[0];
      }
    }
    if (this.tv.viewMode !== 'mixed' || this.realTime < this.tv.next || crossings.length || this.phase !== 'running') return;
    const n = this.finishers.length;
    for (let j = n; j < Math.min(n + 3, this.order.length - 1); j++) {
      const a = this.order[j];
      const b = before[j];
      if (a !== b && b && !b.done && a.s > b.s && a.s - b.s < 1.2 && Math.abs(a.x - b.x) < 5.9 && a.v > 3) {
        this.triggerSideCut('pass', a, b);
        this.audio.playSfx('pass', 0.6, true);
        break;
      }
    }
  }

  private updateSlowMo() {
    const lead = this.order[Math.min(this.finishers.length, Math.max(0, this.order.length - 1))];
    const second = this.order[this.finishers.length + 1];
    if (!lead) return;
    const finishRem = LENGTH - lead.s;
    const close = !!second && lead.s > 20 && lead.s - second.s < 1.35 && Math.abs(lead.x - second.x) < 4.5;
    const clash = close && (second.v > lead.v + 0.4 || lead.s - second.s < 0.46 || lead.s > LENGTH - 13);

    if (!this.slowMoEnabled) {
      this.highlight = this.photoUntil = 0;
      this.slowRate = 1;
      this.cueText = this.realTime < 0.75 ? 'START!' : '';
      this.cueNote = false;
      return;
    }

    if (clash && this.realTime >= this.nextDuel) {
      this.triggerSideCut('battle', lead, second);
      this.photoUntil = this.realTime + 1.45;
      this.nextDuel = this.realTime + 5.8;
      this.lastHighlight = this.realTime;
      this.highlight = 0;
      this.audio.playSfx('duel', 0.72, true);
    }

    const duelLeft = this.photoUntil - this.realTime;
    const nearGoal = finishRem < 9.5 && finishRem > 0;
    const rate =
      duelLeft > 0
        ? 0.18 + 0.22 * (1 - Math.min(1, duelLeft * 2.8, (1.45 - duelLeft) * 4))
        : this.highlight > 0
          ? close
            ? 0.24
            : 0.36
          : 1;
    const lineRate = nearGoal ? clamp(0.18 + finishRem * 0.039, 0.18, 0.55) : 1;
    this.slowRate = Math.min(rate, lineRate);

    const reason = nearGoal
      ? close
        ? '결승 초접전'
        : '결승선 앞'
      : duelLeft > 0
        ? '초접전 배틀'
        : this.highlight > 0
          ? `하이라이트 · ${this.eventName}`
          : '';
    this.cueText = reason ? `${reason}  ×${this.slowRate.toFixed(2)}` : this.realTime < 0.75 ? 'START!' : '';
    this.cueNote = !!reason;
  }

  // =========================================================================
  // 2D OVERLAYS: Name Tags, Speed Lines, 1st-Person Visor, TRUE 2D CURVED MINIMAP
  // =========================================================================
  private drawLabelsAndSpeedFx(hero: RacerState | null, isFirstPerson: boolean, tSec: number) {
    const ctx = this.labelsCtx;
    const W = this.widthPx;
    const H = this.heightPx;
    ctx.clearRect(0, 0, W, H);
    if (this.phase === 'result') return;

    if (this.phase === 'running' && hero && !this.reduceMotion) {
      const intensity = hero.boost > 0 ? 1 : hero.miniBoost > 0 ? 0.65 : hero.v > 14 ? (hero.v - 14) / 8 : 0;
      if (intensity > 0.08) {
        ctx.save();
        const cx = W * 0.5;
        const cy = H * 0.48;
        const lineCount = isFirstPerson ? 36 : 24;
        for (let i = 0; i < lineCount; i++) {
          const ang = (i / lineCount) * PI * 2 + sin(tSec * 22 + i) * 0.04;
          const r0 = Math.min(W, H) * (0.34 + 0.08 * sin(tSec * 30 + i * 2.1));
          const r1 = Math.max(W, H) * 0.78;
          ctx.strokeStyle =
            hero.boost > 0
              ? `rgba(88, 248, 255, ${0.38 * intensity})`
              : `rgba(255, 206, 86, ${0.3 * intensity})`;
          ctx.lineWidth = hero.boost > 0 ? 2.4 : 1.7;
          ctx.beginPath();
          ctx.moveTo(cx + cos(ang) * r0, cy + sin(ang) * r0);
          ctx.lineTo(cx + cos(ang) * r1, cy + sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    if (isFirstPerson && hero && this.phase === 'running') {
      ctx.save();
      const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(4,12,24,0.46)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = hero.boost > 0 ? 'rgba(92,248,255,0.6)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      const m = 28;
      const L = 34;
      ctx.beginPath();
      ctx.moveTo(m, m + L); ctx.lineTo(m, m); ctx.lineTo(m + L, m);
      ctx.moveTo(W - m - L, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + L);
      ctx.moveTo(m, H - m - L); ctx.lineTo(m, H - m); ctx.lineTo(m + L, H - m);
      ctx.moveTo(W - m - L, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - L);
      ctx.stroke();
      ctx.restore();
    }

    const placed: [number, number, number, number][] = [];
    const proj = new THREE.Vector3();
    const course = COURSES[this.courseIndex];
    ctx.font = '800 12px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let idx = 0; idx < this.order.length; idx++) {
      const a = this.order[idx];
      if (isFirstPerson && a === hero) continue;
      const size = bodySize(a.s, this.racers.length);
      trackPoint(course, a.x, a.s, a.y + 2.15 * size, proj);
      proj.project(this.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * W;
      const sy = (-proj.y * 0.5 + 0.5) * H;
      if (sx < 30 || sx > W - 30 || sy < 76 || sy > H - 70) continue;

      const label = `${idx + 1}. ${a.name}`;
      const tw = ctx.measureText(label).width + 18;
      const th = 22;
      const overlap = placed.some(([px, py, pw, ph]) => Math.abs(sx - px) < (tw + pw) * 0.5 && Math.abs(sy - py) < (th + ph) * 0.5);
      if (overlap && idx > 2) continue;
      placed.push([sx, sy, tw, th]);

      ctx.fillStyle = idx === 0 ? 'rgba(20,28,46,0.9)' : 'rgba(10,18,32,0.78)';
      ctx.strokeStyle = idx === 0 ? '#ffdf46' : a.color;
      ctx.lineWidth = idx === 0 ? 2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(sx - tw / 2, sy - th / 2, tw, th, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? '#ffeb70' : '#f4f8ff';
      ctx.fillText(label, sx, sy + 0.5);

      if (a.status && this.raceTime < a.statusUntil) {
        ctx.font = '800 10px "Pretendard", sans-serif';
        const stw = ctx.measureText(a.status).width + 12;
        ctx.fillStyle = 'rgba(255, 86, 64, 0.9)';
        ctx.beginPath();
        ctx.roundRect(sx - stw / 2, sy - th - 6, stw, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(a.status, sx, sy - th + 2);
        ctx.font = '800 12px "Pretendard", "Malgun Gothic", sans-serif';
      }
    }
  }

  // =========================================================================
  // v6.6 THEME-SPECIFIC 3D FINISH-LINE & RACE-START CELEBRATION FX!
  // Petals (꽃가루), Paper Confetti (종이가루), Snowflakes (눈송이), 3D Fireworks (폭죽) per map theme!
  // =========================================================================
  private stepThemeCelebrationFx(dt: number, burst: boolean) {
    if (this.reduceMotion) return;
    const course = COURSES[this.courseIndex];
    const theme = course.theme;
    const finishCenter = trackPoint(course, 0, LENGTH + 0.6, 5.2);
    const startCenter = trackPoint(course, 0, 10.5, 4.8);
    const showStartSalute = this.phase === 'count' || (this.phase === 'running' && this.realTime < 4.2);

    const emitAt = (origin: THREE.Vector3, isBurst: boolean, isFinish: boolean) => {
      const mul = isBurst ? 2.4 : 1.0;
      if (theme === 'village') {
        // 🌸 Sakura Village: Pink Cherry Blossom Petals + soft sakura paper confetti!
        const sakura = ['#ffb3d9', '#ffe3f1', '#ff7fb8', '#fff5fa', '#ffd1e8'];
        this.particles.emitPetals(origin, sakura, Math.round(7 * mul), 11.5);
        if (isBurst) this.particles.emitConfetti3D(origin, ['#ff9ec8', '#ffffff', '#ffdf6b', '#63f3ff'], 18, 8.5, 5.4);
      } else if (theme === 'jungle') {
        // 🎊 Tropical Coral: Vibrant paper confetti + tropical hibiscus petals!
        const trop = ['#ffdf46', '#48f5d6', '#ff6e54', '#58ff9c', '#ffffff', '#ff5da2'];
        this.particles.emitConfetti3D(origin, trop, Math.round(8 * mul), 10.5, isBurst ? 6.2 : 3.2);
        this.particles.emitPetals(origin, ['#ff7a5c', '#ffe85c', '#54f5d6'], Math.round(3 * mul), 9.5);
      } else if (theme === 'ice') {
        // ❄️ Ice Chaos: Swirling crystalline snowflakes blizzard!
        this.particles.emitSnowflakes(origin, Math.round(9 * mul), 13.0);
        if (isBurst) this.particles.emitConfetti3D(origin, ['#ffffff', '#9ef2ff', '#48d6ff'], 14, 9.0, 4.4);
      } else if (theme === 'desert') {
        // ✨ Desert Pyramid: Glittering golden confetti + desert festival fireworks!
        const gold = ['#ffdf46', '#ff9f2e', '#fff3b0', '#4bd4db', '#ffffff'];
        this.particles.emitConfetti3D(origin, gold, Math.round(8 * mul), 10.5, isBurst ? 5.8 : 3.0);
        if (isBurst) {
          const fwPos = trackPoint(course, (Math.random() - 0.5) * 8, isFinish ? LENGTH + 1 : 14, 9.5 + Math.random() * 3.5);
          this.particles.emitFirework(fwPos, gold);
        }
      } else if (theme === 'haunted') {
        // 🎆 Haunted Mansion: Spooky neon lime/violet fireworks + phantom confetti!
        const spooky = ['#8cff4d', '#b84dff', '#ff8824', '#4cf5ff'];
        this.particles.emitConfetti3D(origin, spooky, Math.round(5 * mul), 9.5, 3.8);
        if (isBurst) {
          const fwPos = trackPoint(course, (Math.random() - 0.5) * 9, isFinish ? LENGTH + 1 : 14, 9.0 + Math.random() * 4.0);
          this.particles.emitFirework(fwPos, spooky);
        }
      } else if (theme === 'volcano') {
        // 🎆 Magma Volcano: Blazing fiery fireworks + rising ember petals!
        const lava = ['#ff4b1f', '#ffae2b', '#ffdf46', '#ff2a55'];
        this.particles.emitPetals(origin, lava, Math.round(5 * mul), 10.0);
        if (isBurst) {
          const fwPos = trackPoint(course, (Math.random() - 0.5) * 9, isFinish ? LENGTH + 1 : 14, 9.2 + Math.random() * 4.0);
          this.particles.emitFirework(fwPos, lava);
        }
      } else if (theme === 'cosmic') {
        // 🎆 Rainbow Road: Prismatic cosmic fireworks + rainbow star confetti!
        const rainbow = ['#ff42c6', '#3ef6ff', '#ffea54', '#5eff8a', '#9b6bff'];
        this.particles.emitConfetti3D(origin, rainbow, Math.round(7 * mul), 10.5, 4.2);
        if (isBurst) {
          const fwPos = trackPoint(course, (Math.random() - 0.5) * 10, isFinish ? LENGTH + 1 : 14, 9.5 + Math.random() * 4.5);
          this.particles.emitFirework(fwPos, rainbow);
        }
      } else {
        // 🎆 Cyberpunk Grand Prix: Electric neon magenta/cyan victory fireworks + metallic confetti!
        const cyber = ['#00f5ff', '#ff2b9c', '#ffea54', '#ffffff'];
        this.particles.emitConfetti3D(origin, cyber, Math.round(7 * mul), 10.5, 4.4);
        if (isBurst) {
          const fwPos = trackPoint(course, (Math.random() - 0.5) * 9, isFinish ? LENGTH + 1 : 14, 9.2 + Math.random() * 4.2);
          this.particles.emitFirework(fwPos, cyber);
        }
      }
    };

    if (burst) {
      emitAt(finishCenter, true, true);
      if (showStartSalute) emitAt(startCenter, true, false);
      return;
    }

    this.finishFxTimer -= dt;
    if (this.finishFxTimer <= 0) {
      this.finishFxTimer = 0.24;
      emitAt(finishCenter, false, true);
      if (showStartSalute) emitAt(startCenter, false, false);
    }

    // Periodic 3D sky fireworks over Finish Line (and Start Gate during opening 4s) on firework themes!
    const hasFireworks =
      theme === 'desert' || theme === 'haunted' || theme === 'volcano' || theme === 'cosmic' || theme === 'grandprix';
    if (hasFireworks) {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = this.phase === 'celebrating' ? 0.55 : 1.15;
        const pal =
          theme === 'desert'
            ? ['#ffdf46', '#ff9f2e', '#ffffff']
            : theme === 'haunted'
              ? ['#8cff4d', '#b84dff', '#ff8824']
              : theme === 'volcano'
                ? ['#ff4b1f', '#ffdf46', '#ff2a55']
                : theme === 'cosmic'
                  ? ['#ff42c6', '#3ef6ff', '#ffea54', '#5eff8a']
                  : ['#00f5ff', '#ff2b9c', '#ffea54'];
        const fwFinish = trackPoint(course, (Math.random() - 0.5) * 10, LENGTH + (Math.random() - 0.4) * 6, 8.8 + Math.random() * 4.5);
        this.particles.emitFirework(fwFinish, pal);
        if (showStartSalute) {
          const fwStart = trackPoint(course, (Math.random() - 0.5) * 10, 12 + Math.random() * 6, 8.5 + Math.random() * 3.5);
          this.particles.emitFirework(fwStart, pal);
        }
      }
    }
  }

  private spawnConfetti() {
    const theme = COURSES[this.courseIndex].theme;
    const paletteMap: Record<string, string[]> = {
      village: ['#ffb3d9', '#ffe3f1', '#ff7fb8', '#ffffff', '#ffdf6b'],
      jungle: ['#ffdf46', '#48f5d6', '#ff6e54', '#58ff9c', '#ffffff'],
      ice: ['#ffffff', '#ccf6ff', '#7ce8ff', '#e8fbff'],
      desert: ['#ffdf46', '#ff9f2e', '#fff3b0', '#4bd4db', '#ffffff'],
      haunted: ['#8cff4d', '#b84dff', '#ff8824', '#4cf5ff'],
      volcano: ['#ff4b1f', '#ffae2b', '#ffdf46', '#ff2a55'],
      cosmic: ['#ff42c6', '#3ef6ff', '#ffea54', '#5eff8a', '#9b6bff'],
      grandprix: ['#00f5ff', '#ff2b9c', '#ffea54', '#ffffff'],
    };
    const colors = paletteMap[theme] || ['#ffdf46', '#4ef5ff', '#ff5d87', '#58ff9c', '#ff8b3d', '#ffffff'];
    this.confettiPieces = Array.from({ length: 130 }, () => ({
      x: Math.random() * this.widthPx,
      y: -Math.random() * 140,
      vx: (Math.random() - 0.5) * (theme === 'ice' ? 95 : 180),
      vy: (theme === 'ice' ? 85 : 140) + Math.random() * (theme === 'ice' ? 130 : 260),
      c: colors[Math.floor(Math.random() * colors.length)],
      r: 4 + Math.random() * 5,
      rot: Math.random() * PI * 2,
      vrot: (Math.random() - 0.5) * 8,
    }));
  }

  private drawConfetti(dt: number) {
    const ctx = this.fxCtx;
    ctx.clearRect(0, 0, this.widthPx, this.heightPx);
    if (!this.confettiPieces.length) return;
    const theme = COURSES[this.courseIndex].theme;
    for (const p of this.confettiPieces) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.y > this.heightPx + 20) {
        p.y = -12;
        p.x = Math.random() * this.widthPx;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (theme === 'ice') {
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.72, 0, PI * 2);
        ctx.fill();
      } else if (theme === 'village') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.15, p.r * 0.62, 0, 0, PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
      }
      ctx.restore();
    }
  }

  // REQUIREMENT #4 & #7: True 2D Curved KartRider Minimap Silhouette with Exact Click Mapping!
  public drawMinimap() {
    const canvas = this.mapCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width;
    const H = rect.height;
    ctx.clearRect(0, 0, W, H);
    if (this.phase === 'result') return;

    const course = COURSES[this.courseIndex];
    const b = getTrackBounds(course);
    const spanX = Math.max(10, b.maxX - b.minX);
    const spanZ = Math.max(10, b.maxZ - b.minZ);
    const margin = 14;
    const scale = Math.min((W - margin * 2) / spanX, (H - margin * 2) / spanZ);
    const padX = (W - spanX * scale) * 0.5;
    const padY = (H - spanZ * scale) * 0.5;

    this.mapProjection = { ox: b.minX, oz: b.minZ, scale, padX, padY, drawW: W, drawH: H };

    const toMap = (wx: number, wz: number): [number, number] => [
      padX + (wx - b.minX) * scale,
      padY + (wz - b.minZ) * scale,
    ];

    const pt = new THREE.Vector3();

    // Draw true 2D curved track ribbon silhouette (KartRider style!)
    ctx.fillStyle = 'rgba(130, 175, 215, 0.28)';
    ctx.strokeStyle = course.railColor + 'cc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const steps = 110;
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * LENGTH;
      trackPoint(course, -trackWidth(course, s), s, 0, pt);
      const [mx, my] = toMap(pt.x, pt.z);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    for (let i = steps; i >= 0; i--) {
      const s = (i / steps) * LENGTH;
      trackPoint(course, trackWidth(course, s), s, 0, pt);
      const [mx, my] = toMap(pt.x, pt.z);
      ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dividers on curved minimap
    ctx.strokeStyle = '#ffbe3d';
    ctx.lineWidth = 1.3;
    for (const d of course.dividers) {
      for (let j = 1; j < d.lanes; j++) {
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) {
          const s = d.start + ((d.end - d.start) * k) / 8;
          trackPoint(course, dividerX(course, d, s, j), s, 0, pt);
          const [mx, my] = toMap(pt.x, pt.z);
          if (k === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      }
    }

    // Start & Finish Line markers
    trackPoint(course, -trackWidth(course, 0), 0, 0, pt);
    const [sx0, sy0] = toMap(pt.x, pt.z);
    trackPoint(course, trackWidth(course, 0), 0, 0, pt);
    const [sx1, sy1] = toMap(pt.x, pt.z);
    ctx.strokeStyle = '#4cf5ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sx0, sy0);
    ctx.lineTo(sx1, sy1);
    ctx.stroke();

    trackPoint(course, -trackWidth(course, LENGTH - 1), LENGTH, 0, pt);
    const [fx0, fy0] = toMap(pt.x, pt.z);
    trackPoint(course, trackWidth(course, LENGTH - 1), LENGTH, 0, pt);
    const [fx1, fy1] = toMap(pt.x, pt.z);
    ctx.strokeStyle = '#ffdf46';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(fx0, fy0);
    ctx.lineTo(fx1, fy1);
    ctx.stroke();

    // Camera Focus Ring on curved minimap!
    trackPoint(course, 0, clamp(this.tv.focus, 0, LENGTH), 0, pt);
    const [camX, camY] = toMap(pt.x, pt.z);
    ctx.beginPath();
    ctx.arc(camX, camY, 8.5, 0, PI * 2);
    ctx.strokeStyle = this.spot !== null ? '#ffdb4d' : 'rgba(92, 248, 255, 0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Racer Dots
    for (let idx = this.order.length - 1; idx >= 0; idx--) {
      const a = this.order[idx];
      trackPoint(course, a.x, clamp(a.s, 0, LENGTH), 0, pt);
      const [rx, ry] = toMap(pt.x, pt.z);
      ctx.beginPath();
      ctx.arc(rx, ry, idx === 0 ? 5.0 : 3.6, 0, PI * 2);
      ctx.fillStyle = a.color;
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? '#ffdf46' : '#08121f';
      ctx.lineWidth = idx === 0 ? 2 : 1.1;
      ctx.stroke();
    }
  }

  // =========================================================================
  // SNAPSHOT TO REACT HUD
  // =========================================================================
  private pushHud(force: boolean) {
    void force;
    const course = COURSES[this.courseIndex];
    const lead = this.order[Math.min(this.finishers.length, Math.max(0, this.order.length - 1))] || this.racers[0];
    const second = this.order[this.finishers.length + 1];
    const watched = this.watch || lead;

    const finishingMode = this.finishers.length > 0 && this.phase === 'running';
    const percentText = finishingMode
      ? `${this.finishers.length}/${this.racers.length} 완주`
      : `${Math.round(clamp(((lead?.s || 0) / LENGTH) * 100, 0, 100))}%`;

    const stateMap: Record<RacePhase, string> = {
      ready: '출발 대기',
      count: '카운트다운',
      running: '레이스 진행 중',
      paused: '일시정지',
      celebrating: '전원 완주!',
      result: '경기 완료',
    };

    const ranks: RankRowSnapshot[] = this.order.map((a) => ({
      i: a.i,
      id: a.id,
      name: a.name,
      color: a.color,
      done: a.done,
      progress: Math.round(clamp((a.s / LENGTH) * 100, 0, 100)),
      status: this.raceTime < a.statusUntil ? a.status : '',
      isFinished: a.done > 0,
      isPrize: this.prizeList.includes(a),
      isWatched: this.watch === a,
      speedKmh: Math.round(Math.max(0, a.v * 14.5)),
      driftCharge: Math.round(a.driftCharge * 100),
      boostActive: a.boost > 0 || a.miniBoost > 0,
    }));

    const reactCar = this.phase === 'running' && this.raceTime < this.reactUntil ? this.reactTo : this.phase === 'running' ? watched : null;
    const reactMood = reactCar ? moodOf(reactCar, this.finishers, this.prizeList, this.order, this.raceTime, false) : 'calm';

    const gapVal = lead && second ? Math.max(0, lead.s - second.s) : 0;
    const leftDist = lead ? Math.max(0, LENGTH - lead.s) : LENGTH;
    const tight = !!second && !!lead && lead.s > 30 && gapVal < 2.4;
    const splitTitle = !lead
      ? ''
      : lead.reverse > 0
        ? reverseLabel(lead)
        : lead.flat > 0
          ? flatLabel(lead)
          : this.stormWarned && this.raceTime < this.stormAt
            ? '⚡ 낙뢰 임박!'
            : this.realTime < this.reportEnd
              ? this.reportText
              : leftDist < 12 && tight
                ? '사진 판독 승부!'
                : leftDist < 12
                  ? '결승선 코앞!'
                  : tight
                    ? '초접전 배틀!'
                    : lead.boost > 0
                      ? '니트로 부스터 질주!'
                      : '1등 그룹 중계 중';

    const splitMode: 'normal' | 'attack' | 'alarm' | 'electric' =
      this.stormWarned && this.raceTime < this.stormAt
        ? 'electric'
        : this.realTime < this.reportEnd
          ? this.reportMode
          : leftDist < 12
            ? 'alarm'
            : tight || (lead && lead.boost > 0)
              ? 'attack'
              : 'normal';

    const pickTitleMap: Record<PickMode, string> = {
      first: '1위 당첨 결과',
      last: '마지막 순위 당첨',
      one: '무작위 1명 당첨',
      top: `상위 ${this.pickQuantity}명 당첨`,
      lot: `무작위 ${this.pickQuantity}명 당첨`,
      rank: `${this.pickQuantity}위 지정 당첨`,
    };

    const impactLeft = Math.max(0, this.impactEnd - this.realTime);
    const pipVisible = this.phase === 'running' && !!this.pipRacer && this.realTime < this.pipUntil && this.widthPx >= 820;

    const completedCount = this.racers.filter((r) => r.done > 0).length;
    const limitLabel = formatLimitKorean(this.maxTimeSec);
    const remainingSec = Math.max(0, this.maxTimeSec - this.raceTime);

    const snap: HudSnapshot = {
      phase: this.phase,
      stateLabel: stateMap[this.phase],
      timeText: formatClock(this.raceTime),
      maxTimeSec: this.maxTimeSec,
      remainingSec,
      percentText,
      finishingMode,
      courseIndex: this.courseIndex,
      courseName: course.name,
      courseSubtitle: course.subtitle,
      viewMode: this.tv.viewMode,
      thirdSubAngle: this.tv.thirdSubAngle,
      activeCameraLabel: getActiveCameraLabel(this.tv),
      watchingName: this.watch ? this.watch.name : null,
      hasSpot: this.spot !== null,
      hasCustomOrbit:
        Math.abs(this.tv.orbitYaw) > 0.02 ||
        Math.abs(this.tv.orbitPitch) > 0.02 ||
        Math.abs(this.tv.userZoomTarget - 1.0) > 0.04,
      cueText: this.cueText,
      cueNote: this.cueNote,
      toastText: performance.now() < this.toastUntil ? this.toastText : '',
      speedKmh: watched ? Math.round(Math.max(0, watched.v * 20.5)) : 0,
      driftPct: watched ? Math.round(watched.driftCharge * 100) : 0,
      boostActive: !!watched && (watched.boost > 0 || watched.miniBoost > 0),
      impactKind: impactLeft > 0 ? this.impactKind : '',
      impactOpacity: clamp(impactLeft * 2.4, 0, 0.85),
      ranks,
      reaction: {
        visible: !!reactCar && this.phase === 'running',
        driverId: reactCar ? reactCar.id : 0,
        name: reactCar ? reactCar.name : '',
        mood: reactMood,
        moodLabel: reactCar && this.raceTime < reactCar.statusUntil && reactCar.status ? reactCar.status : moodLabel(reactMood),
        color: reactCar ? reactCar.color : '#4ef5ff',
        portraitUrl: DRIVERS[reactCar ? reactCar.id : 0].portraitUrl,
      },
      split: {
        visible: this.phase === 'running' && !!lead,
        mode: splitMode,
        bulletin: splitTitle,
        toGo: `${Math.round(leftDist)}m 남음`,
        duo: second ? `${lead.name} vs ${second.name}` : lead?.name || '',
        gap: second ? `격차 ${gapVal.toFixed(1)}m` : '단독 주행',
        progress: clamp((lead?.s || 0) / LENGTH, 0, 1),
      },
      pipEvent: {
        visible: pipVisible,
        label: this.pipLabel,
        racerName: this.pipRacer?.name || '',
        tone: this.pipTone,
      },
      result: {
        open: this.phase === 'result',
        timedOut: this.timedOut,
        summary: this.timedOut
          ? `${course.name} · 제한시간(${limitLabel}) 종료 (${completedCount}/${this.racers.length}명 완주)`
          : `${course.name} · ${this.racers.length}명 전원 완주`,
        pickTitle: pickTitleMap[this.pickMode],
        prizes: this.prizeList.map((p) => p.name).join(' · '),
        photoResult:
          completedCount >= 2 && this.finishers[1]?.done > 0 && this.finishers[0]?.done > 0 && this.finishers[1].done - this.finishers[0].done < 0.15
            ? `⚡ 초박빙 승부! 1위와 2위 기록 차 ${(this.finishers[1].done - this.finishers[0].done).toFixed(3)}초`
            : this.timedOut
              ? `⏱️ 제한시간 ${limitLabel} 도달로 현재 주행 순위 그대로 경기가 종료되었습니다.`
              : '',
        countDone: this.timedOut ? `${completedCount}/${this.racers.length}명 완주` : `${this.finishers.length}명 완료`,
        rows: ranks,
      },
      recording: { ...this.recorder.state },
      soundEnabled: this.audio.config.enabled,
      musicStyle: this.audio.config.musicStyle,
      musicVol: this.audio.config.musicVol,
      fxVol: this.audio.config.fxVol,
      recordSound: this.audio.config.recordSound,
    };
    this.lastHudSnapshot = snap;
    this.onHudUpdate(snap);
  }
}
