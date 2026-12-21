import * as THREE from 'three';
import type { CameraViewMode, CourseConfig, RacePhase, RacerState, ThirdSubAngle } from '@/types/game';
import {
  LENGTH,
  bodySize,
  clamp,
  trackFrame,
  trackHeight,
  trackMedian,
  trackPoint,
  trackWidth,
  trackYaw,
} from './tracks';
import type { KartUserData } from './kartBuilder';
import { computeCarHeading } from './kartBuilder';

const { sin, cos, PI } = Math;

export const CAMERA_LABELS: Record<string, string> = {
  fpv: '1인칭 콕핏',
  chase: '3인칭 추적',
  front: '3인칭 정면',
  drone: '3인칭 항공',
  sweep: '3인칭 코너',
  pack: '출발 그리드',
  roll: '360° 로스터',
  pass: '추월 컷',
  battle: '초접전',
  impact: '충돌 컷',
  sprint: '파이널 질주',
  dash: '결승 추적',
  line: '결승선',
  celebrate: '완주 세리머니',
};

export interface CameraDirectorState {
  viewMode: CameraViewMode;
  thirdSubAngle: ThirdSubAngle;
  shot: string;
  since: number;
  until: number;
  next: number;
  hero: RacerState | null;
  rival: RacerState | null;
  subject: RacerState | null;
  side: number;
  tag: string;
  lastFinish: number;
  lastCar: RacerState | null;
  sector: number;
  initial: boolean;
  trackX: number | null;
  aim: THREE.Vector3;
  eye: THREE.Vector3;
  look: THREE.Vector3;
  focus: number;
  camRange: number;
  orbitYaw: number;
  orbitPitch: number;
  userZoom: number;
  userZoomTarget: number;
  hiddenDriverId: RacerState | null;
}

// REQUIREMENT #2: Default view mode = 3인칭 관람 · 정면 중계!
export function createCameraState(): CameraDirectorState {
  return {
    viewMode: 'third',
    thirdSubAngle: 'front',
    shot: 'grid',
    since: 0,
    until: 0,
    next: 0,
    hero: null,
    rival: null,
    subject: null,
    side: 1,
    tag: '',
    lastFinish: -5,
    lastCar: null,
    sector: 0,
    initial: false,
    trackX: null,
    aim: new THREE.Vector3(),
    eye: new THREE.Vector3(),
    look: new THREE.Vector3(),
    focus: 0,
    camRange: 12,
    orbitYaw: 0,
    orbitPitch: 0,
    userZoom: 1.0,
    userZoomTarget: 1.0,
    hiddenDriverId: null,
  };
}

export function resetCameraState(tv: CameraDirectorState, camera: THREE.PerspectiveCamera) {
  if (tv.hiddenDriverId) {
    setDriverVisible(tv.hiddenDriverId, true);
    tv.hiddenDriverId = null;
  }
  tv.shot = 'grid';
  tv.since = 0;
  tv.until = 0;
  tv.next = 0;
  tv.hero = null;
  tv.rival = null;
  tv.subject = null;
  tv.tag = '';
  tv.lastFinish = -5;
  tv.lastCar = null;
  tv.sector = 0;
  tv.side = 1;
  tv.initial = false;
  tv.trackX = null;
  tv.orbitYaw = 0;
  tv.orbitPitch = 0;
  tv.userZoom = 1.0;
  tv.userZoomTarget = 1.0;
  camera.up.set(0, 1, 0);
}

function setDriverVisible(racer: RacerState, visible: boolean) {
  const data = racer.obj.userData as KartUserData | undefined;
  if (data?.driver) data.driver.visible = visible;
}

export function getActiveCameraLabel(tv: CameraDirectorState): string {
  if (tv.viewMode === 'wide') return '넓은 관전';
  if (tv.viewMode === 'first') return '1인칭 콕핏';
  if (tv.viewMode === 'third') {
    if (tv.thirdSubAngle === 'front') return '3인칭 · 정면 중계';
    if (tv.thirdSubAngle === 'drone') return '3인칭 · 항공 시점';
    return '3인칭 · 후방 추적';
  }
  const sub = CAMERA_LABELS[tv.shot] || '자동 중계';
  return `혼합 · ${sub}`;
}

export function directCameraFrame(params: {
  tv: CameraDirectorState;
  camera: THREE.PerspectiveCamera;
  trackGroup: THREE.Group;
  course: CourseConfig;
  phase: RacePhase;
  racers: RacerState[];
  order: RacerState[];
  finishers: RacerState[];
  watch: RacerState | null;
  spot: number | null;
  realTime: number;
  celebrate: number;
  zoom: number;
  impactShakeLeft: number;
  dt: number;
  widthPx: number;
  heightPx: number;
  leftInset: number;
  rightInset: number;
  reduceMotion: boolean;
}): { hero: RacerState | null; kind: string; isFirstPerson: boolean } {
  const {
    tv,
    camera,
    trackGroup,
    course,
    phase,
    racers,
    order,
    finishers,
    watch,
    spot,
    realTime,
    celebrate,
    zoom,
    impactShakeLeft,
    dt,
    widthPx,
    heightPx,
    leftInset,
    rightInset,
    reduceMotion,
  } = params;

  const ready = phase === 'ready';
  // Requirement #8: Always prioritize the 1st-place leading group (first unfinished racer, or overall winner during finish!)
  const leadGroupCar = order[Math.min(finishers.length, Math.max(0, order.length - 1))] || racers[0] || null;
  const active = watch || leadGroupCar;

  if (tv.tag === 'roll' && tv.hero?.roll && realTime < tv.until) {
    tv.until = Math.max(tv.until, realTime + 0.26);
    tv.next = Math.max(tv.next, tv.until + 0.66);
  }

  let hero: RacerState | null = active;
  let other: RacerState | null = null;
  let kind = 'front';
  let remaining = active ? LENGTH - active.s : LENGTH;
  const holdFinish = !!tv.lastCar && realTime - tv.lastFinish < 0.55;

  if (ready || !active) {
    kind = 'grid';
  } else if (tv.viewMode === 'wide') {
    kind = 'wide';
    if (phase === 'celebrating' || phase === 'result') hero = finishers[0] || active;
  } else if (spot !== null) {
    kind = 'front';
  } else if (phase === 'celebrating') {
    kind = 'celebrate';
    hero = finishers[0] || active;
  } else if (tv.viewMode === 'first') {
    kind = 'fpv';
  } else if (tv.viewMode === 'third') {
    kind = tv.thirdSubAngle;
  } else {
    // Mixed 1st + 3rd Person Broadcast (focused on 1st-place group!)
    if (!watch && holdFinish) {
      kind = 'line';
      hero = tv.lastCar;
      remaining = 0;
    } else if (remaining <= 5.7 || (tv.shot === 'line' && remaining < 9)) {
      kind = 'line';
    } else if (remaining <= 15) {
      kind = 'dash';
    } else if (realTime < tv.until && tv.hero && !tv.hero.done && (!watch || watch === tv.hero || watch === tv.rival)) {
      kind = tv.tag;
      hero = tv.hero;
      if (tv.rival && !tv.rival.done && Math.abs(tv.rival.s - hero.s) < 4.8) other = tv.rival;
    } else if (active.boost > 0.35 && active.s > 22 && remaining > 22 && !active.roll) {
      kind = 'fpv';
    } else if (remaining <= 38) {
      kind = 'sprint';
    } else if (active.s < 16) {
      kind = 'pack';
    } else {
      const views = ['front', 'chase', 'fpv', 'sweep', 'front', 'drone', 'fpv'];
      tv.sector = Math.max(tv.sector, Math.floor((active.s - 16) / 26));
      kind = views[tv.sector % views.length];
      if (views.includes(tv.shot) && realTime - tv.since < 1.35) kind = tv.shot;
    }
  }

  const switchLane = tv.subject && hero && tv.subject !== hero && Math.abs(tv.subject.x - hero.x) > 3.5;
  const cut =
    kind !== tv.shot ||
    (kind === 'line' && tv.subject !== hero) ||
    (kind !== 'wide' && kind !== 'front' && kind !== 'grid' && kind !== 'pack' && kind !== 'fpv' && switchLane);
  tv.subject = hero;
  if (cut) {
    tv.shot = kind;
    tv.since = realTime;
    if (hero && (kind === 'line' || kind === 'dash' || kind === 'sprint')) {
      tv.side = hero.x >= 0 ? 1 : -1;
    }
  }

  const isFirstPerson = kind === 'fpv' && !!hero && !ready;

  if (isFirstPerson && hero) {
    if (tv.hiddenDriverId && tv.hiddenDriverId !== hero) setDriverVisible(tv.hiddenDriverId, true);
    setDriverVisible(hero, false);
    tv.hiddenDriverId = hero;
  } else if (tv.hiddenDriverId) {
    setDriverVisible(tv.hiddenDriverId, true);
    tv.hiddenDriverId = null;
  }

  // Smooth exponential interpolation of user mouse-wheel zoom level!
  tv.userZoom += (tv.userZoomTarget - tv.userZoom) * (1 - Math.exp(-dt * 12));

  const aspect = Math.max(0.28, (widthPx - leftInset - rightInset) / Math.max(1, heightPx));

  // =========================================================================
  // 1ST-PERSON COCKPIT VIEW (Curved Track Aware!)
  // =========================================================================
  if (isFirstPerson && hero) {
    const size = bodySize(hero.s, racers.length);
    const heading = computeCarHeading(course, hero);
    const forwardX = sin(heading);
    const forwardZ = cos(heading);

    const carBase = trackPoint(course, hero.x, hero.s, hero.y + 0.016);
    // P2 FIX: Slightly higher & further forward cockpit mount so spin-out wings never clip the lens!
    const eyeUp = (hero.spinOut > 0 ? 1.72 : 1.54) * size;
    const eyeBack = 0.08 * size;
    const vibe = reduceMotion ? 0 : 0.012 * sin(hero.s * 7.5);
    const shakeAmt = !reduceMotion && impactShakeLeft > 0 ? impactShakeLeft * 0.18 : 0;

    tv.eye.set(
      carBase.x + forwardX * eyeBack + (Math.random() - 0.5) * shakeAmt,
      carBase.y + eyeUp + vibe + (Math.random() - 0.5) * shakeAmt,
      carBase.z + forwardZ * eyeBack,
    );

    const lookS = Math.min(LENGTH + 20, hero.s + 13);
    const lookX = hero.x + hero.vx * 0.22 + (hero.drifting ? hero.drifting * 1.1 : 0);
    trackPoint(course, lookX, lookS, hero.y + 0.85 * size, tv.aim);

    // Apply user left-click drag head-look offset inside 1st-person cockpit!
    if (tv.orbitYaw !== 0 || tv.orbitPitch !== 0) {
      const lookYaw = heading + clamp(tv.orbitYaw, -1.35, 1.35);
      const lookPitch = clamp(-tv.orbitPitch, -0.35, 0.45);
      const d = 14;
      tv.aim.set(
        tv.eye.x + sin(lookYaw) * cos(lookPitch) * d,
        tv.eye.y + sin(lookPitch) * d,
        tv.eye.z + cos(lookYaw) * cos(lookPitch) * d,
      );
    }

    if (cut || !tv.initial) {
      camera.position.copy(tv.eye);
      tv.look.copy(tv.aim);
      tv.initial = true;
    } else {
      const f = 1 - Math.exp(-dt * 24);
      camera.position.lerp(tv.eye, f);
      tv.look.lerp(tv.aim, f);
    }

    const speedRatio = clamp((hero.v - 8) / 15, 0, 1);
    const boostFov = hero.boost > 0 ? 11 : hero.miniBoost > 0 ? 6 : 0;
    const targetFov = clamp((58 + speedRatio * 8 + boostFov) * tv.userZoom, 38, 86);
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 10));
    camera.updateProjectionMatrix();

    camera.up.set(0, 1, 0);
    camera.lookAt(tv.look);
    if (!reduceMotion) {
      const cockpitRoll = -hero.steerVisual * 0.075 + (hero.drifting ? -hero.drifting * 0.05 : 0);
      camera.rotateZ(cockpitRoll + (impactShakeLeft > 0 ? sin(realTime * 48) * 0.038 * impactShakeLeft : 0));
    }
    camera.updateMatrixWorld();
    tv.focus = Math.min(LENGTH, hero.s);
    tv.camRange = 6.5;

    for (const node of trackGroup.children) {
      if (node.userData.rail) node.visible = true;
    }
    return { hero, kind, isFirstPerson: true };
  }

  // =========================================================================
  // 3RD-PERSON & FRONT BROADCAST CAMERA (Curved Track Aware via trackYaw!)
  // =========================================================================
  const spectator = kind === 'wide';
  const speedBoostFov = hero && !ready && !spectator ? (hero.boost > 0 ? 8 : hero.miniBoost > 0 ? 4 : 0) : 0;
  const targetFov = (kind === 'chase' || kind === 'sprint' ? 50 : 46) + speedBoostFov;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 8));
    camera.updateProjectionMatrix();
  }

  const age = realTime - tv.since;
  const wide = spectator || kind === 'grid' || kind === 'front' || kind === 'pack';
  const delta = kind === 'celebrate' ? clamp(1.25 - celebrate, 0, 1.25) : 0;

  if (spot !== null) {
    tv.focus = spot;
  } else if ((spectator || kind === 'front') && hero) {
    const follow = spectator ? 5 : 12;
    tv.focus = tv.initial && !cut ? tv.focus + (hero.s - tv.focus) * (1 - Math.exp(-dt * follow)) : hero.s;
  }

  let s = spot !== null ? spot : wide || !hero ? tv.focus : hero.s;
  let lane = spot !== null || wide || !hero ? 0 : hero.x;
  let up = wide ? 1.04 : 0.92 + Math.min(1.3, (hero?.y || 0) * 0.62);
  if (other && hero && spot === null) {
    lane += 0.42 * (other.x - lane);
    s += 0.4 * (other.s - s);
  }
  if (spot === null && !wide) tv.focus = Math.min(LENGTH + 14, s);

  let angle = 0; // 0 = looking back at cars from front along +tangent; PI = behind cars chasing forward!
  let lift = 0.44;
  let span = 12.6;
  let minimum = 12.2;
  let roll = 0;

  if (spectator) {
    // Follow the road centre, independent of lane swaps, jumps and boosts.
    angle = PI;
    lift = 0.79;
    span = 20;
    minimum = 24;
    up = 0.7;
  } else if (kind === 'grid') {
    lift = 0.31;
    span = 10.6;
    up = 1.38;
  } else if (kind === 'front' || kind === 'pack') {
    s = clamp(s - 0.6, -4, LENGTH + 16);
    span *= 1 - 0.095 * zoom;
    if (spot !== null) {
      span = Math.max(span, (trackWidth(course, s) * 2 + 4) / aspect);
      lift = 0.66;
    } else if (kind === 'front' && hero) {
      const target = hero.x * clamp((trackWidth(course, s) - 5) / 4, 0, 0.85);
      tv.trackX = cut || tv.trackX == null ? target : tv.trackX + (target - tv.trackX) * (1 - Math.exp(-dt * 8));
      lane = tv.trackX;
      span = Math.max(span, (2 * Math.abs(hero.x - lane) + 4.8) / aspect);
    }
    if (kind === 'pack') {
      lift = 0.34 + clamp(s / 16, 0, 1) * 0.14;
      span = 11.8;
    }
  } else if (kind === 'chase') {
    const driftSwing = hero ? hero.drifting * 0.14 : 0;
    angle = PI - driftSwing;
    lift = 0.36;
    span = hero && hero.boost > 0 ? 8.2 : 7.5;
    minimum = 7.9;
    up = 1.26;
    s += 1.65;
    lane *= trackMedian(course, s) > 0 ? 0.96 : 0.86;
    roll = hero ? -hero.drifting * 0.025 : 0;
  } else if (kind === 'drone') {
    angle = PI + 0.26;
    lift = 0.86;
    span = 14.5;
    minimum = 11.6;
    s += 1.5;
    lane *= 0.65;
    up = 0.44;
  } else if (kind === 'sweep') {
    angle = -0.92 + 0.16 * Math.min(3.3, age);
    lift = 0.335;
    span = 7.2;
    minimum = 8.0;
    roll = 0.021;
  } else if (kind === 'roll' || kind === 'impact' || kind === 'pass' || kind === 'battle') {
    const action = kind === 'impact';
    const u = clamp(age / (action ? 1.16 : 1.52), 0, 1);
    angle = tv.side * ((action ? 1.07 : 1.28) + u * (action ? 0.37 : 0.57));
    const spread = other && hero ? Math.hypot(other.s - hero.s, other.x - hero.x) : 0;
    span = (action ? 5.1 : 5.5) + Math.min(2.6, 0.5 * spread) - 0.52 * sin(PI * u);
    minimum = Math.max(5.5, 4.0 + spread * 0.92);
    lift = 0.238 + 0.09 * u + (other ? 0.065 : 0);
    if (kind === 'roll') {
      span = 7.2;
      minimum = 7.6;
      lift = 0.29;
    }
    roll = tv.side * (0.036 * sin(PI * u) + (action ? 0.034 * cos(46 * age) * Math.exp(-6 * age) : 0));
  } else if (kind === 'sprint') {
    angle = PI - tv.side * 0.24;
    lift = 0.25;
    span = 6.9;
    minimum = 7.4;
    up = 1.08;
    s += 1.05;
  } else if (kind === 'dash') {
    const u = clamp((15 - remaining) / 9.3, 0, 1);
    angle = tv.side * (0.63 - 0.38 * u);
    lift = 0.206;
    span = 6.1 - 1.05 * u;
    minimum = 5.6;
    roll = tv.side * 0.021;
  } else if (kind === 'line') {
    const push = clamp((5.7 - remaining) / 5.7, 0, 1);
    angle = tv.side * (0.94 + 0.46 * push);
    lift = 0.265;
    span = 6.8 - 2.4 * push;
    minimum = 5.5;
    up = 0.94;
  } else if (kind === 'celebrate') {
    angle = 0.72 - delta * 0.78;
    span = 6.2;
    minimum = 6.4;
    lift = 0.27;
    up = 1.02;
  }

  // TRUE CURVED-TRACK ORIENTATION + User Left-Click Drag 360° Free Orbit + Mouse-Wheel Zoom!
  let yaw = trackYaw(course, s);
  if (spectator) {
    const from = trackFrame(course, s - 6);
    const to = trackFrame(course, s + 6);
    yaw = Math.atan2(to.x - from.x, to.z - from.z);
  }
  const theta = angle + yaw + tv.orbitYaw;
  const effLift = clamp(lift + tv.orbitPitch, 0.08, 0.94);
  const h = Math.max(span, minimum / aspect) * tv.userZoom;
  tv.camRange = h;
  const dist = h / (2 * Math.tan((camera.fov * PI) / 360));
  const flat = dist * Math.sqrt(Math.max(0.01, 1 - effLift * effLift));

  trackPoint(course, lane, s, up, tv.aim);
  tv.eye.set(tv.aim.x + sin(theta) * flat, tv.aim.y + effLift * dist, tv.aim.z + cos(theta) * flat);

  const ground = trackHeight(course, s, lane);
  tv.eye.y = Math.max(tv.eye.y, ground + 1.55);

  if (!spectator && !reduceMotion && impactShakeLeft > 0) {
    const k = impactShakeLeft * 0.3;
    tv.eye.x += (Math.random() - 0.5) * k;
    tv.eye.y += (Math.random() - 0.5) * k;
  }

  const userOrbiting =
    Math.abs(tv.orbitYaw) > 0.001 || Math.abs(tv.orbitPitch) > 0.001 || Math.abs(tv.userZoom - tv.userZoomTarget) > 0.004;
  if (cut || !tv.initial || spot !== null) {
    camera.position.copy(tv.eye);
    tv.look.copy(tv.aim);
    tv.initial = true;
  } else {
    const f = 1 - Math.exp(-dt * (userOrbiting ? 26 : spectator ? 5 : kind === 'line' ? 20 : 12));
    camera.position.lerp(tv.eye, f);
    tv.look.lerp(tv.aim, f);
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(tv.look);
  if (roll && !reduceMotion) camera.rotateZ(roll);
  camera.updateMatrixWorld();

  for (const node of trackGroup.children) {
    if (node.userData.rail) node.visible = true;
  }

  return { hero, kind, isFirstPerson: false };
}

// =========================================================================
// REQUIREMENT #8: LIVE EVENT PiP SECONDARY CAMERA!
// Aims closely at any racer triggering a dramatic event anywhere on track!
// =========================================================================
export function aimPipCamera(
  pipCamera: THREE.PerspectiveCamera,
  course: CourseConfig,
  racer: RacerState,
  tSec: number,
) {
  const fr = trackFrame(course, racer.s);
  const aim = trackPoint(course, racer.x, racer.s, racer.y + 0.95);
  // Dynamic front-3/4 broadcast close-up rotating slightly around the event racer!
  const az = fr.yaw + 0.55 + 0.25 * sin(tSec * 2.4);
  const dist = 6.2;
  const lift = 2.6;
  pipCamera.position.set(aim.x + sin(az) * dist, aim.y + lift, aim.z + cos(az) * dist);
  pipCamera.lookAt(aim);
  pipCamera.updateMatrixWorld();
}
