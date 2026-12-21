import type {
  CourseConfig,
  ObstacleEntity,
  PadEntity,
  RacerState,
  SkillLevel,
  TrackCollider,
} from '@/types/game';
import {
  LENGTH,
  WALL_RADIUS,
  bodySize,
  clamp,
  dividerAt,
  dividerSlopeX,
  dividerX,
  smooth,
  trackFrame,
  trackMedian,
  trackPoint,
  trackSlope,
  trackTurn,
  trackWidth,
} from './tracks';
import { GATE_AT } from './trackBuilder';
import type { ParticleSystem } from './particles';

const { sin, cos, PI } = Math;

export interface PhysicsCallbacks {
  onSfx: (kind: string, intensity?: number, isHero?: boolean) => void;
  onReport: (text: string, mode: 'normal' | 'attack' | 'alarm' | 'electric', priority: number, sec?: number) => void;
  onPipEvent: (racer: RacerState, label: string, tone: 'attack' | 'alarm' | 'electric') => void;
  onMoment: (reason: string) => void;
  onSideCut: (tag: string, a: RacerState, b?: RacerState | null) => void;
  onReact: (a: RacerState, force?: boolean) => void;
  onImpactShake: (duration: number, kind?: 'hit' | 'storm' | 'boost') => void;
  onWatchBattles: (before: RacerState[], crossings: RacerState[]) => void;
  onRaceCalls: (prevLeader: RacerState, crossings: RacerState[]) => void;
  onAllFinished: () => void;
  onShieldAwarded: (owner: RacerState) => void;
}

export interface PhysicsContext {
  course: CourseConfig;
  level: SkillLevel;
  racers: RacerState[];
  order: RacerState[];
  finishers: RacerState[];
  obstacles: ObstacleEntity[];
  pads: PadEntity[];
  colliders: TrackCollider[];
  raceTime: number;
  stormAt: number;
  stormCount: number;
  stormWarned: boolean;
  shieldOwner: RacerState | null;
  watch: RacerState | null;
  particles: ParticleSystem;
  cb: PhysicsCallbacks;
}

export function wheelAngle(o: ObstacleEntity, raceTime: number): number {
  return o.phase + raceTime * o.spin;
}

export function trapX(o: ObstacleEntity, raceTime: number, courseId: number): number {
  return o.kind === 'G' ? 1.77 * sin(2.65 * raceTime + courseId) : o.x;
}

// v6.7 Pop-Up Traffic Cone (라바콘) Elevation: 0 = hidden beneath asphalt, 1 = fully raised on track!
export function coneElevation(o: ObstacleEntity, raceTime: number): number {
  const period = 6.2;
  const cyc = ((raceTime * (o.spin || 1.0) + o.phase) % period + period) % period;
  if (cyc < 0.42) return smooth(cyc / 0.42); // Snappy hydraulic rise
  if (cyc < 3.02) return 1.0; // Fully popped up hazard (2.6s)
  if (cyc < 3.44) return smooth(1 - (cyc - 3.02) / 0.42); // Smooth hydraulic retract
  return 0.0; // Hidden flush below road
}

export function coneWarning(o: ObstacleEntity, raceTime: number): boolean {
  const period = 6.2;
  const cyc = ((raceTime * (o.spin || 1.0) + o.phase) % period + period) % period;
  return cyc >= 5.45 || cyc < 0.42;
}

// Dynamic Rigid-Body Position Reader for Oncoming Monster Tires ('W')!
export function tirePos(
  o: ObstacleEntity,
  raceTime: number,
  course: CourseConfig,
): { s: number; x: number; y: number } {
  if (o.dynReady && o.dynS !== undefined && o.dynX !== undefined && o.dynY !== undefined) {
    return { s: o.dynS, x: o.dynX, y: o.dynY };
  }
  const span = 54;
  const traveled = (raceTime * o.spin + o.phase) % span;
  const s = clamp(o.s - traveled, LENGTH - 58, LENGTH - 2.5);
  const w = Math.max(1.25, trackWidth(course, s) - 0.95);
  const x = clamp(o.x * w, -w, w);
  const y = o.r;
  return { s, x, y };
}

function resetDynamicTire(o: ObstacleEntity, course: CourseConfig, initialPhase = false) {
  const startS = initialPhase ? clamp(o.s - (o.phase % 48), LENGTH - 52, LENGTH - 3.5) : LENGTH - 3.2;
  const w = Math.max(1.25, trackWidth(course, startS) - 1.0);
  o.dynS = startS;
  o.dynX = clamp(o.x * w, -w, w);
  o.dynY = o.r + 0.35;
  o.dynVs = -o.spin; // Rolls fast down-track toward oncoming racers!
  o.dynVx = (Math.random() - 0.5) * 1.6;
  o.dynVy = 2.4;
  o.dynSpin = o.dynSpin ?? 0;
  o.dynReady = true;
}

function stepDynamicTires(ctx: PhysicsContext, dt: number) {
  const { course, obstacles, particles } = ctx;
  for (const o of obstacles) {
    if (o.hitAnim && o.hitAnim > 0) {
      o.hitAnim = Math.max(0, o.hitAnim - dt * 2.2);
    }
    if (o.kind !== 'W') continue;
    if (!o.dynReady) resetDynamicTire(o, course, true);

    // Gravity + realistic rubber bounce on tarmac!
    o.dynVy = (o.dynVy ?? 0) - 21 * dt;
    o.dynY = (o.dynY ?? o.r) + o.dynVy * dt;
    if (o.dynY <= o.r) {
      o.dynY = o.r;
      // Natural lively rubber tire bounce as it rolls down the track
      o.dynVy = Math.abs(o.dynVy) > 1.8 ? Math.abs(o.dynVy) * 0.68 : 3.2;
      if (Math.abs(o.dynVy) > 3.8 && Math.random() < 0.35) {
        particles.emitBurst(trackPoint(course, o.dynX!, o.dynS!, 0.12), '#2e343d', 3, 2.2, 'smoke');
      }
    }

    // Gently re-accelerate downslope if knocked backward so tires keep menacingly rolling!
    o.dynVs = (o.dynVs ?? -o.spin) + (-o.spin - (o.dynVs ?? -o.spin)) * Math.min(1, dt * 1.15);
    o.dynVx = (o.dynVx ?? 0) * Math.exp(-0.55 * dt);
    o.dynS = (o.dynS ?? o.s) + o.dynVs * dt;
    o.dynX = (o.dynX ?? 0) + o.dynVx * dt;
    o.dynSpin = (o.dynSpin ?? 0) + (o.dynVs / Math.max(0.3, o.r)) * dt;

    // Elastic bounce off track guardrails (realistic tire ricochet across the road!)
    const wLim = Math.max(1.1, trackWidth(course, o.dynS) - o.r - 0.15);
    if (Math.abs(o.dynX) > wLim) {
      o.dynX = Math.sign(o.dynX) * wLim;
      o.dynVx = -Math.sign(o.dynX) * Math.max(2.6, Math.abs(o.dynVx) * 0.84);
      o.dynVy = Math.max(o.dynVy, 2.8);
      particles.emitBurst(trackPoint(course, o.dynX, o.dynS, o.dynY), '#ffaa44', 5, 3.6, 'spark');
    }

    // Respawn smoothly at finish line once tire exits final chaos zone!
    if (o.dynS < LENGTH - 58 || o.dynS > LENGTH + 4) {
      resetDynamicTire(o, course, false);
    }
  }
}

export function tornadoPos(
  o: ObstacleEntity,
  raceTime: number,
  course: CourseConfig,
): { s: number; x: number } {
  let s = clamp(o.s + cos(raceTime * 1.15 + o.phase) * 3.2, 24, LENGTH - 6);
  // Hard divider-avoidance safety net so a roaming tornado NEVER drifts onto a divider wall!
  const nearDiv = dividerAt(course, s, 2.4);
  if (nearDiv) {
    s = o.s < (nearDiv.start + nearDiv.end) * 0.5 ? nearDiv.start - 2.5 : nearDiv.end + 2.5;
    s = clamp(s, 24, LENGTH - 6);
  }
  const w = Math.max(1.35, trackWidth(course, s) - 0.95);
  const med = trackMedian(course, s);
  if (med > 0) {
    const side = o.phase % 2 < 1 ? 1 : -1;
    const mid = med + (w - med) * 0.5;
    const amp = Math.max(0.4, (w - med) * 0.34);
    return { s, x: side * (mid + sin(raceTime * o.spin + o.phase) * amp) };
  }
  const x = sin(raceTime * o.spin + o.phase) * w * 0.72;
  return { s, x };
}

// v6.0 Requirement #2: 50% probabilistic gate + per-racer cooldown for Tesla Roadster special effects!
function tryTriggerRoadsterEffect(ctx: PhysicsContext, a: RacerState): boolean {
  if (ctx.raceTime < a.roadsterCool) return false;
  if (Math.random() >= 0.5) {
    a.roadsterCool = ctx.raceTime + 1.6;
    return false;
  }
  a.roadsterCool = ctx.raceTime + 4.8;
  return true;
}

export function tyreStop(a: RacerState): boolean {
  return a.flat > 0 && a.flatSide === 0;
}

export function flatLabel(a: RacerState): string {
  const sec = (Math.ceil(a.flat * 10 - 1e-7) / 10).toFixed(1);
  if (tyreStop(a)) return `▲ 양쪽 펑크 정지 ${sec}초`;
  return a.flatSide < 0 ? `▲ 왼쪽 펑크 쏠림 ${sec}초` : `▲ 오른쪽 펑크 쏠림 ${sec}초`;
}

export function reverseLabel(a: RacerState): string {
  return `◀◀ 후진 ${(Math.ceil(a.reverse * 10 - 1e-7) / 10).toFixed(1)}초`;
}

function paceLeader(ctx: PhysicsContext): RacerState {
  return ctx.order[Math.min(ctx.finishers.length, ctx.order.length - 1)];
}

function isHero(ctx: PhysicsContext, a: RacerState): boolean {
  const lead = paceLeader(ctx);
  return a === lead || a === ctx.watch || (!!lead && Math.abs(lead.s - a.s) < 6);
}

function announce(
  ctx: PhysicsContext,
  a: RacerState,
  label: string,
  tone: 'normal' | 'attack' | 'alarm' | 'electric',
  force = false,
  pipTrigger = false,
) {
  a.status = label;
  a.statusUntil = ctx.raceTime + 1.05;
  if (force || isHero(ctx, a)) {
    ctx.cb.onReport(`${a.name} · ${label}`, tone, tone === 'alarm' ? 3 : 2, 1.15);
    ctx.cb.onReact(a, force || tone === 'alarm');
  }
  // Requirement #8: Trigger secondary Live Event PiP cam for notable events across the field!
  if (pipTrigger && tone !== 'normal') {
    ctx.cb.onPipEvent(a, label, tone);
  }
}

function blockedByShield(ctx: PhysicsContext, a: RacerState): boolean {
  if (!a.shield) return false;
  a.shield = false;
  a.guard = ctx.raceTime + 0.64;
  a.safeUntil = ctx.raceTime + 0.64;
  const pos = trackPoint(ctx.course, a.x, a.s, a.y + 0.5);
  ctx.particles.emitShockwave(pos, '#5fffe5');
  ctx.particles.emitBurst(pos, '#7efff0', 12, 5.5, 'spark');
  ctx.cb.onSfx('shield', 0.9, isHero(ctx, a));
  announce(ctx, a, '방어막 방어!', 'electric', true, true);
  return true;
}

// Compute exact playable lateral bounds [lo, hi] at station s (respecting outer walls, fork branches & dividers!)
function computeSafeLaneBounds(
  course: CourseConfig,
  a: RacerState,
  sNow: number,
  carRoom: number,
  lookAhead = 0,
): { lo: number; hi: number } {
  const sAhead = Math.min(LENGTH, sNow + lookAhead);
  const w = Math.min(trackWidth(course, sNow), trackWidth(course, sAhead));
  const edgeBuf = carRoom + 0.18;
  let lo = -w + edgeBuf;
  let hi = w - edgeBuf;

  const med = Math.max(trackMedian(course, sNow), trackMedian(course, sAhead));
  if (med > 0) {
    const branch = a.branch || Math.sign(a.x) || (a.i % 2 === 0 ? 1 : -1);
    const medBuf = med + carRoom + 0.12;
    if (branch > 0) lo = Math.max(lo, medBuf);
    else hi = Math.min(hi, -medBuf);
  }
  if (a.divider) {
    const d = a.divider;
    const divBuf = carRoom + WALL_RADIUS + 0.08;
    if (a.channel > 0) lo = Math.max(lo, dividerX(course, d, sNow, a.channel) + divBuf);
    if (a.channel < d.lanes - 1) hi = Math.min(hi, dividerX(course, d, sNow, a.channel + 1) - divBuf);
  }
  if (lo > hi) {
    const mid = (lo + hi) * 0.5;
    return { lo: mid, hi: mid };
  }
  return { lo, hi };
}

// =========================================================================
// v7.0 DELIBERATE A/B OBSTACLE-AVOIDANCE STEERING SELECTOR
// Evaluates left (A: -1) vs right (B: +1) usable road clearance around an obstacle!
// =========================================================================
function pickAvoidSteerDir(
  course: CourseConfig,
  a: RacerState,
  obsX: number,
  obsR: number,
  preferSign = 0,
): number {
  const carRoom = 0.82;
  const { lo: minX, hi: maxX } = computeSafeLaneBounds(course, a, a.s, carRoom, 2.0);
  const span = maxX - minX;
  if (span < 0.85) {
    // Tight single-file branch/channel -> steer toward corridor center instead of wall-bouncing!
    const mid = (minX + maxX) * 0.5;
    return mid >= a.x ? 1 : -1;
  }

  const leftClear = obsX - obsR - minX;
  const rightClear = maxX - (obsX + obsR);

  // Never steer into a cramped guardrail/divider wall when the other side is open!
  if (leftClear < 1.35 && rightClear > leftClear + 0.2) return 1; // B방향 (우회전)
  if (rightClear < 1.35 && leftClear > rightClear + 0.2) return -1; // A방향 (좌회전)

  // Both sides have open clearance -> respect clear off-center glancing side, or split A/B on center hits!
  const relX = a.x - obsX;
  if (Math.abs(relX) > Math.max(0.32, obsR * 0.45)) {
    return relX > 0 ? 1 : -1;
  }
  if (preferSign !== 0 && Math.random() < 0.58) {
    return preferSign > 0 ? 1 : -1;
  }
  return Math.random() < 0.5 ? -1 : 1; // Deliberate A(-1) or B(+1) split!
}

function triggerAvoidSteer(a: RacerState, dir: number, duration: number) {
  a.steerDir = dir >= 0 ? 1 : -1;
  a.steerTimer = Math.max(a.steerTimer, duration);
}

// =========================================================================
// REFINED DIVIDER (칸막이) COLLISION: Zero-Clipping Front/Tail/Side Protection!
// =========================================================================
function pushClearOfDividerWalls(course: CourseConfig, a: RacerState, room: number) {
  const d = dividerAt(course, a.s, 1.35);
  if (!d) return;
  const minClear = room + WALL_RADIUS + 0.08;
  const sClamp = clamp(a.s, d.start, d.end);
  const wLim = Math.max(0.35, trackWidth(course, a.s) - room);
  for (let j = 1; j < d.lanes; j++) {
    const wx = dividerX(course, d, sClamp, j);
    const diff = a.x - wx;
    if (Math.abs(diff) < minClear) {
      const side = Math.abs(diff) > 0.04 ? Math.sign(diff) : a.channel >= j ? 1 : -1;
      a.x = clamp(wx + side * minClear, -wLim, wLim);
    }
  }
}

function handleDividerCollision(ctx: PhysicsContext, a: RacerState, room: number, dt: number) {
  const { course, raceTime, particles, cb } = ctx;
  const d = dividerAt(course, a.s, 1.45);
  if (!d) {
    a.divider = null;
    return;
  }
  // High airborne karts (e.g. SpaceX hover / ramp jump > 1.12m) clear the 1.0m divider cleanly!
  if (a.y > 1.12) {
    a.divider = null;
    return;
  }

  const gap = room + WALL_RADIUS + 0.04;

  // 1) Nose (Front-Tip) & Tail (Rear-Tip) Impact
  if (a.divider !== d) {
    let bestChannel = 0;
    let hitTip = false;
    let tipX = 0;
    let tipS = d.start;
    let pushDir = 1;

    for (let j = 1; j < d.lanes; j++) {
      const sClamped = clamp(a.s, d.start, d.end);
      const wx = dividerX(course, d, sClamped, j);
      const dist = a.x - wx;
      const nearFront = a.s >= d.start - 1.15 && a.s <= d.start + 0.95;
      const nearBack = a.s >= d.end - 0.95 && a.s <= d.end + 1.15;
      if (Math.abs(dist) < gap && (nearFront || nearBack)) {
        hitTip = true;
        tipX = wx;
        tipS = nearFront ? d.start : d.end;
        const preferRight = Math.abs(dist) > 0.06 ? dist > 0 : a.vx >= 0;
        pushDir = preferRight ? 1 : -1;
        bestChannel = preferRight ? j : j - 1;
        break;
      }
      if (a.x > wx) bestChannel = j;
    }

    a.divider = d;
    a.channel = clamp(bestChannel, 0, d.lanes - 1);

    if (hitTip && !a.roll) {
      a.x = tipX + pushDir * (gap + 0.06);
      if (!a.reverse && Math.abs(a.v) > 1.2) {
        a.vx = pushDir * clamp(Math.abs(a.vx) * 0.65 + 4.2, 3.6, 6.8);
        a.v = a.v > 0 ? Math.max(2.6, a.v * 0.62) : Math.min(-1.8, a.v * 0.62);
        a.hit = Math.max(a.hit, 0.72);
        a.recoil = 0.08;
        a.wallContact = d;
        a.wallCool = raceTime + 0.4;
        a.wallGrind = 0.25;
        a.wallGrindSide = -pushDir;
        triggerAvoidSteer(a, pushDir, 0.36);
        const p = trackPoint(course, tipX, tipS, 0.45);
        particles.emitBurst(p, '#ffcc44', 14, 6.0, 'spark');
        particles.emitShockwave(p, '#ffaa2b');
        if (isHero(ctx, a)) {
          cb.onSfx('wallHit', 0.9, true);
          cb.onImpactShake(0.24, 'hit');
        }
        announce(ctx, a, '칸막이 선단 충돌!', 'alarm', false, true);
      }
      return;
    }
  }

  // 2) Side Wall-Grinding (Normal / Tangent Decomposition) — full overhang clearance across posts!
  const approach = Math.min(a.s - d.start, d.end - a.s);
  const effGap = gap * smooth(clamp(1 + (approach + 0.82) / 0.95, 0, 1));
  const leftWallIdx = a.channel > 0 ? a.channel : -1;
  const rightWallIdx = a.channel < d.lanes - 1 ? a.channel + 1 : -1;

  const sWall = clamp(a.s, d.start, d.end);
  const lo = leftWallIdx > 0 ? dividerX(course, d, sWall, leftWallIdx) + effGap : -Infinity;
  const hi = rightWallIdx > 0 ? dividerX(course, d, sWall, rightWallIdx) - effGap : Infinity;

  if (a.x < lo || a.x > hi) {
    const hitLeft = a.x < lo;
    const dir = hitLeft ? 1 : -1;
    const wallIdx = hitLeft ? leftWallIdx : rightWallIdx;
    const wallX = dividerX(course, d, a.s, wallIdx);
    const slopeM = dividerSlopeX(course, d, a.s, wallIdx);

    const invLen = 1 / Math.hypot(slopeM, 1);
    const tx = slopeM * invLen;
    const ts = invLen;
    const nx = dir * invLen;
    const ns = -dir * slopeM * invLen;

    a.x = clamp(a.x, lo, hi);

    const vNorm = a.vx * nx + a.v * ns;
    const vTang = a.vx * tx + a.v * ts;

    if (vNorm < 0) {
      const speedMag = Math.max(1, Math.hypot(a.vx, a.v));
      const sinAngle = clamp(Math.abs(vNorm) / speedMag, 0, 1);
      const bounce = Math.min(3.5, Math.abs(vNorm) * 0.42 + 1.0);
      const glideFactor = 1 - clamp(sinAngle * 0.32 + 0.06, 0.06, 0.3) * (a.wallGrind > 0 ? dt * 6 : 1);
      const nextTang = Math.max(2.4, vTang * glideFactor);

      a.vx = nextTang * tx + bounce * nx;
      if (a.v > 0) a.v = Math.max(2.4, nextTang * ts + bounce * ns);
    } else {
      a.vx += dir * 1.4 * dt * 10;
    }

    a.wallGrind = 0.24;
    a.wallGrindSide = -dir;
    a.driftCharge = Math.max(0, a.driftCharge - dt * 1.5);

    if (a.v > 2.2 && Math.random() < 0.6) {
      const sparkPos = trackPoint(course, wallX + dir * 0.16, a.s, 0.32);
      particles.emitDirectionalSparks(sparkPos, dir * 0.85, -0.7, '#ffd35c', 3);
    }

    if (a.v > 0 && !a.roll && !a.reverse && raceTime >= a.wallCool) {
      a.wallCool = raceTime + 0.55;
      a.wallContact = d;
      a.hit = Math.max(a.hit, 0.36);
      if (isHero(ctx, a)) cb.onSfx('wallScrape', 0.65, true);
      a.status = '칸막이 마찰!';
      a.statusUntil = raceTime + 0.55;
    }
  }
}

export function constrainLane(ctx: PhysicsContext, a: RacerState, dt: number) {
  const { course, particles, cb } = ctx;
  const size = bodySize(a.s, ctx.racers.length);
  const room = 0.14 + size * 1.02;
  const limit = Math.max(0.25, trackWidth(course, a.s) - room);
  const med = trackMedian(course, a.s);

  if (!a.done) handleDividerCollision(ctx, a, room, dt);

  if (med > 0 && !a.done) {
    if (!a.branch) a.branch = Math.sign(a.x) || Math.sign(a.vx) || 1;
    const low = Math.min(limit, med + room * Math.min(1, med * 3.5));
    if (a.branch * a.x < low) {
      a.x = low * a.branch;
      a.vx = a.branch * Math.max(1.2, Math.abs(a.vx) * 0.55);
      if (a.v > 3 && Math.random() < 0.3) {
        particles.emitDirectionalSparks(trackPoint(course, a.x, a.s, 0.3), a.branch, -0.6, '#7af5ff', 2);
      }
    }
  } else {
    a.branch = 0;
  }

  if (Math.abs(a.x) > limit) {
    const dir = -Math.sign(a.x);
    a.x = Math.sign(a.x) * limit;

    // Pinball Funnel Wall Rebound right before finish gate (1 playful bounce max so cars never jam!)
    if (course.pinballFinish && !a.done && a.s > LENGTH - 18 && a.s < LENGTH - 1.2 && a.v > 4.2 && a.pinballBounces < 1) {
      a.pinballBounces++;
      a.v = -clamp(3.6 + a.v * 0.25, 3.6, 5.4);
      a.recoil = 0.16;
      a.vx = dir * (3.8 + Math.random() * 1.8);
      a.hit = 0.72;
      const p = trackPoint(course, a.x, a.s, 0.42);
      particles.emitBurst(p, '#ff48a4', 12, 5.6, 'spark');
      particles.emitShockwave(p, '#ff48a4');
      cb.onSfx('pinBounce', 0.86, isHero(ctx, a));
      announce(ctx, a, '핀볼 깔때기 튕김!', 'alarm', false, true);
      return;
    }

    // Overhauled Outer Barrier / Wall Impact Physics (angle-aware rebound + speed loss + sparks + shake!)
    const isIce = !!course.iceSurface || course.grip <= 0.45;
    const impactSpeed = Math.abs(a.vx);
    const bounce = clamp(impactSpeed * (isIce ? 0.78 : 0.62) + 1.65, 1.65, 7.4);
    a.vx = dir * bounce;
    a.v = Math.max(2.2, a.v * clamp(1 - impactSpeed * 0.035, 0.72, 0.94));
    a.wallGrind = 0.24;
    a.wallGrindSide = -dir;
    if (!a.done && impactSpeed > 2.2) {
      triggerAvoidSteer(a, dir, 0.26);
    }
    if (impactSpeed > 2.2 && a.v > 2.5) {
      a.hit = Math.max(a.hit, clamp(impactSpeed * 0.11, 0.3, 0.82));
      a.recoil = Math.max(a.recoil, 0.06);
      const hitPos = trackPoint(course, a.x, a.s, 0.36);
      particles.emitDirectionalSparks(hitPos, dir * 1.1, -0.75, isIce ? '#9bf2ff' : '#ffcf5c', impactSpeed > 4 ? 7 : 3);
      if (impactSpeed > 4.2 && ctx.raceTime >= a.wallCool) {
        a.wallCool = ctx.raceTime + 0.55;
        particles.emitShockwave(hitPos, isIce ? '#7cf2ff' : '#ffaa38');
        if (isHero(ctx, a)) {
          cb.onSfx('wallHit', 0.82, true);
          cb.onImpactShake(0.18, 'hit');
        }
        a.status = '외벽 강충돌!';
        a.statusUntil = ctx.raceTime + 0.65;
      } else if (isHero(ctx, a) && ctx.raceTime >= a.wallCool) {
        a.wallCool = ctx.raceTime + 0.5;
        cb.onSfx('wallScrape', 0.55, true);
      }
    }
  }

  // 3D Track Structure / Pillar / Building Collision Resolution!
  if (!a.done && ctx.colliders.length && a.y < 1.35) {
    const carR = 1.08 * size;
    const carPos = trackPoint(course, a.x, a.s, 0);
    for (let i = 0; i < ctx.colliders.length; i++) {
      const c = ctx.colliders[i];
      if (Math.abs(a.s - c.sHint) > 16) continue;
      const wdx = carPos.x - c.wx;
      const wdz = carPos.z - c.wz;
      const minD = c.radius + carR;
      const distSq = wdx * wdx + wdz * wdz;
      if (distSq >= minD * minD) continue;

      const dist = Math.sqrt(distSq) || 0.001;
      const wnx = wdx / dist;
      const wnz = wdz / dist;
      const pen = minD - dist + 0.05;

      // Project world normal onto curved track local (right, forward) frame — always bias inward + forward so zero pinching!
      const fr = trackFrame(course, a.s);
      const rawNx = wnx * fr.rx + wnz * fr.rz;
      const rawNs = wnx * fr.tx + wnz * fr.tz;
      const inwardDir = a.x !== 0 ? -Math.sign(a.x) : Math.sign(rawNx || 1);
      const nx = Math.abs(rawNx) < 0.25 ? inwardDir * 0.85 : rawNx;
      const ns = Math.max(0.15, rawNs);

      a.x = clamp(a.x + nx * pen, -limit + 0.15, limit - 0.15);
      a.s = clamp(a.s + ns * pen * 0.4, 0, LENGTH - 0.01);

      const vn = a.vx * nx + a.v * ns;
      if (vn < 0) {
        const restitution = 0.62;
        const j = -(1 + restitution) * vn;
        a.vx = clamp(a.vx + j * nx + inwardDir * 1.4, -9.5, 9.5);
        a.v = clamp(a.v * 0.78, 3.2, 22);
      } else {
        a.vx += inwardDir * 2.4;
      }

      a.hit = Math.max(a.hit, 0.78);
      a.recoil = 0.1;
      a.boost = 0;
      triggerAvoidSteer(a, inwardDir, 0.42);
      if (ctx.raceTime >= a.wallCool) {
        a.wallCool = ctx.raceTime + 0.55;
        const hitP = trackPoint(course, a.x, a.s, 0.42);
        particles.emitBurst(hitP, '#ffaa38', 14, 6.2, 'spark');
        particles.emitShockwave(hitP, '#ff7733');
        if (isHero(ctx, a)) {
          cb.onSfx('wallHit', 0.92, true);
          cb.onImpactShake(0.24, 'hit');
        }
        announce(ctx, a, c.kind === 'pillar' ? '기둥 충돌!' : '건물 벽 충돌!', 'alarm', false, true);
      }
      break;
    }
  }
}

// =========================================================================
// REFINED OBSTACLE IMPACTS
// =========================================================================
function startReverse(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity) {
  a.cool.set(o, ctx.raceTime + 0.65);
  a.reverse = 3.0;
  a.drag = a.slide = a.boost = a.miniBoost = a.hit = a.recoil = a.y = a.vy = a.vx = a.draft = a.driftCharge = 0;
  a.v = -4.8;
  a.reboundRow = null;
  a.vaulted = false;
  const pos = trackPoint(ctx.course, a.x, a.s, 0.45);
  ctx.particles.emitBurst(pos, '#ff4d79', 16, 6.2, 'spark');
  ctx.particles.emitShockwave(pos, '#ff4d79');
  ctx.cb.onSfx('reverse', 0.95, isHero(ctx, a));
  const remHp = o.hp ?? 0;
  const maxHp = o.maxHp ?? 3;
  const label = remHp > 0 ? `3초 강제 후진! (후진판 ${remHp}/${maxHp})` : '3초 강제 후진!';
  announce(ctx, a, label, 'alarm', false, true);
  ctx.cb.onSideCut('impact', a);
  if (isHero(ctx, a)) ctx.cb.onImpactShake(0.32, 'hit');
}

function backUp(ctx: PhysicsContext, a: RacerState, dt: number) {
  const step = Math.min(a.reverse, dt);
  a.v = -4.8;
  a.s = Math.max(0, a.s + a.v * step);
  a.wheelAngle += (a.v * step) / (0.365 * bodySize(a.s, ctx.racers.length));
  a.reverse -= step;
  if (a.reverse < 1e-8) {
    a.reverse = 0;
    a.v = 3.2;
    a.vx = 0;
    a.miniBoost = 0.65;
    a.status = '재출발 터보!';
    a.statusUntil = ctx.raceTime + 0.65;
    a.safeUntil = ctx.raceTime + 0.6;
    ctx.cb.onSfx('miniBoost', 0.7, isHero(ctx, a));
  }
}

function tyreOnTack(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity): { side: number; bit: number } | null {
  const size = bodySize(a.s, ctx.racers.length);
  const wHalf = 0.96 * size;
  const zHalf = 1.08 * size;
  const hitR = Math.max(0.46, o.r) + 0.34 * size;
  const dx = a.x - o.x;
  const dz = a.s - o.s;
  // Rotate wheel offsets by actual car heading/spin so backward slides & spin-outs puncture accurately!
  const vz = Math.abs(a.v) < 0.25 ? 2.5 : Math.abs(a.v);
  const yaw = Math.atan2(a.vx, Math.max(2.5, vz)) + (a.spinOut > 0 ? a.spinDir * a.spinOut * 11.5 : 0);
  const cy = cos(yaw);
  const sy = sin(yaw);
  const candidates: { side: number; bit: number; d: number }[] = [];
  let bitIdx = 0;
  for (const side of [-1, 1]) {
    for (const zOff of [-zHalf, zHalf]) {
      const bit = 1 << bitIdx++;
      if (a.flatMask & bit) continue;
      const lx = side * wHalf;
      const lz = zOff;
      const wx = lx * cy + lz * sy;
      const wz = -lx * sy + lz * cy;
      const d = Math.hypot(dx + wx, dz + wz);
      if (d < hitR) candidates.push({ side, bit, d });
    }
  }
  candidates.sort((u, v) => u.d - v.d);
  return candidates[0] || null;
}

function checkTackCollisions(ctx: PhysicsContext, a: RacerState) {
  if (!ctx.level || a.done || a.roll || a.tornadoTrap || tyreStop(a) || a.y >= 0.88) return;
  for (const o of ctx.obstacles) {
    if (o.kind !== 'T') continue;
    if (Math.abs(a.s - o.s) > 2.6) continue;
    if (ctx.raceTime < (a.cool.get(o) || 0)) continue;
    const w = tyreOnTack(ctx, a, o);
    if (w) {
      puncture(ctx, a, o, w);
      if (tyreStop(a)) break;
    }
  }
}

function puncture(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity, w: { side: number; bit: number }) {
  if (blockedByShield(ctx, a)) {
    a.cool.set(o, ctx.raceTime + 1.4);
    return;
  }
  // Finite per-tack cooldown (0.85s) so getting knocked BACKWARD onto a tack still punctures intact tires!
  a.cool.set(o, ctx.raceTime + 0.85);
  a.flatMask |= w.bit;
  const hadLeft = !!(a.flatMask & 3);
  const hadRight = !!(a.flatMask & 12);
  const fr = trackFrame(ctx.course, a.s);
  const wheelZOff = w.bit === 2 || w.bit === 8 ? 0.72 : -0.72;
  const pos = trackPoint(ctx.course, a.x + w.side * 0.78, a.s + wheelZOff, 0.22);
  // Dramatic pressurized air blowout cloud + thick burnt-rubber smoke + shredded tire bits!
  ctx.particles.emitFlatTireSmoke(pos, fr.rx * w.side - fr.tx * 0.4, fr.rz * w.side - fr.tz * 0.4, 16, true);
  ctx.particles.emitShockwave(pos, '#dfe8f0');
  ctx.particles.emitBurst(pos, '#ffcf54', 10, 4.8, 'spark');
  ctx.cb.onSfx('puncture', 1.0, isHero(ctx, a));

  if (hadLeft && hadRight) {
    a.flat = 3.0;
    a.flatSide = 0;
    a.reverse = 0;
    a.tornadoPushBack = 0;
    a.v = 0;
    a.vx = 0;
    a.boost = a.miniBoost = a.driftCharge = 0;
    a.hit = 1.0;
    announce(ctx, a, '💨 양쪽 타이어 펑크! 연기·정지', 'alarm', false, true);
    ctx.cb.onSideCut('impact', a);
    if (isHero(ctx, a)) ctx.cb.onImpactShake(0.32, 'hit');
  } else {
    if (!a.flat) a.flat = 3.0;
    a.flatSide = w.side;
    a.hit = 0.85;
    a.boost = 0;
    announce(ctx, a, w.side < 0 ? '💨 좌측 타이어 펑크 · 연기!' : '💨 우측 타이어 펑크 · 연기!', 'alarm', false, true);
  }
}

function repairTyres(ctx: PhysicsContext, a: RacerState, dt: number) {
  if (a.flat <= 0) return;
  const stopped = tyreStop(a);
  a.flat = Math.max(0, a.flat - dt);
  if (a.flat === 0) {
    a.flatSide = 0;
    a.flatMask = 0;
    a.vx *= 0.4;
    a.miniBoost = 0.55;
    a.status = '타이어 복구 · 재가속!';
    a.statusUntil = ctx.raceTime + 0.7;
    if (stopped) a.safeUntil = Math.max(a.safeUntil, ctx.raceTime + 0.42);
    ctx.particles.emitShockwave(trackPoint(ctx.course, a.x, a.s, 0.25), '#5fffe5');
  }
}

// =========================================================================
// v6.1 EXACT CAR-BOX (halfW × halfL) vs OBSTACLE-CIRCLE RIGID-BODY CONTACT!
// Eliminates front-hood / fender clipping completely — exact surface contact!
// =========================================================================
interface ContactResult {
  nx: number; // Unit normal pointing FROM obstacle TO car
  nz: number;
  pen: number; // Exact overlap depth > 0
  cx: number; // Exact contact X on track
  cs: number; // Exact contact S on track
}

function boxCircleContact(
  carX: number,
  carS: number,
  halfW: number,
  halfL: number,
  obsX: number,
  obsS: number,
  obsR: number,
): ContactResult | null {
  const qx = clamp(obsX, carX - halfW, carX + halfW);
  const qz = clamp(obsS, carS - halfL, carS + halfL);
  const dx = qx - obsX;
  const dz = qz - obsS;

  if (dx !== 0 || dz !== 0) {
    const dSq = dx * dx + dz * dz;
    if (dSq >= obsR * obsR) return null;
    const d = Math.sqrt(dSq);
    return {
      nx: dx / d,
      nz: dz / d,
      pen: obsR - d,
      cx: qx,
      cs: qz,
    };
  }

  // Obstacle center penetrated inside car chassis rectangle -> minimum translation axis!
  const shiftPosX = obsX + obsR - (carX - halfW);
  const shiftNegX = carX + halfW - (obsX - obsR);
  const shiftPosS = obsS + obsR - (carS - halfL);
  const shiftNegS = carS + halfL - (obsS - obsR);
  const minShift = Math.min(shiftPosX, shiftNegX, shiftPosS, shiftNegS);

  if (minShift === shiftPosX) return { nx: 1, nz: 0, pen: shiftPosX, cx: carX - halfW, cs: obsS };
  if (minShift === shiftNegX) return { nx: -1, nz: 0, pen: shiftNegX, cx: carX + halfW, cs: obsS };
  if (minShift === shiftPosS) return { nx: 0, nz: 1, pen: shiftPosS, cx: obsX, cs: carS - halfL };
  return { nx: 0, nz: -1, pen: shiftNegS, cx: obsX, cs: carS + halfL };
}

// Exact AABB-vs-AABB contact for wide rectangular barriers (Destructible Reverse Gate 'V') — ZERO corner/edge clipping!
function boxBoxContact(
  carX: number,
  carS: number,
  carHalfW: number,
  carHalfL: number,
  obsX: number,
  obsS: number,
  obsHalfW: number,
  obsHalfL: number,
): ContactResult | null {
  const dx = carX - obsX;
  const dz = carS - obsS;
  const overlapX = carHalfW + obsHalfW - Math.abs(dx);
  const overlapS = carHalfL + obsHalfL - Math.abs(dz);
  if (overlapX <= 0 || overlapS <= 0) return null;
  if (overlapX < overlapS) {
    const nx = dx >= 0 ? 1 : -1;
    return { nx, nz: 0, pen: overlapX, cx: obsX + nx * obsHalfW, cs: clamp(carS, obsS - obsHalfL, obsS + obsHalfL) };
  }
  const nz = dz >= 0 ? 1 : -1;
  return { nx: 0, nz, pen: overlapS, cx: clamp(carX, obsX - obsHalfW, obsX + obsHalfW), cs: obsS + nz * obsHalfL };
}

// v7.2 Destructible Solid Reverse Barrier ('V'): 100% impassable while HP > 0; cracks on every hit & shatters at HP = 0!
function resolveReverseGateContact(
  ctx: PhysicsContext,
  a: RacerState,
  o: ObstacleEntity,
  carHalfW: number,
  carHalfL: number,
  pass: number,
): boolean {
  if (!ctx.level || (o.hp ?? 3) <= 0 || a.y > 1.25) return false;
  const gateHalfW = Math.max(0.84, o.r);
  const gateHalfL = 0.28;
  if (Math.abs(a.s - o.s) > carHalfL + gateHalfL + 0.5) return false;

  const ct = boxBoxContact(a.x, a.s, carHalfW, carHalfL, o.x, o.s, gateHalfW, gateHalfL);
  if (!ct) return false;

  const { course, particles, cb, raceTime } = ctx;
  const canDamage = pass === 0 && raceTime >= (a.cool.get(o) || 0);

  if (canDamage) {
    const curHp = o.hp ?? o.maxHp ?? 3;
    const nextHp = Math.max(0, curHp - 1);
    o.hp = nextHp;
    o.hitAnim = 1.0;
    o.hitDirX = -ct.nx;
    o.hitDirZ = -ct.nz;
    a.cool.set(o, raceTime + 0.55);

    const hitPos = trackPoint(course, ct.cx, ct.cs, 0.55);
    const hero = isHero(ctx, a);

    if (nextHp <= 0) {
      // SHATTERED!! Car smashes cleanly straight through the destroyed Reverse Gate!
      o.breakAnim = 0.001;
      a.hit = Math.max(a.hit, 0.68);
      a.v = a.v >= 0 ? Math.max(6.4, a.v * 0.84) : a.v * 0.8;
      particles.emitBurst(hitPos, '#ff487a', 26, 8.2, 'spark');
      particles.emitBurst(hitPos, '#1f2836', 18, 6.4, 'smoke');
      particles.emitBurst(hitPos, '#ffdf58', 14, 7.0, 'spark');
      particles.emitShockwave(hitPos, '#ff4d79');
      cb.onSfx('crashHeavy', 1.0, hero);
      if (hero) cb.onImpactShake(0.30, 'hit');
      announce(ctx, a, '💥 후진판 완전 파괴! 돌파!', 'attack', hero, true);
      cb.onSideCut('impact', a);
      return true;
    }

    // Still intact (HP 2 or 1): 100% solid separation + visible crack sparks + reverse/rebound!
    const wLim = Math.max(0.3, trackWidth(course, a.s) - 0.65);
    a.x = clamp(a.x + ct.nx * (ct.pen + 0.05), -wLim, wLim);
    a.s = clamp(a.s + ct.nz * (ct.pen + 0.05), 0, LENGTH - 0.01);

    particles.emitBurst(hitPos, '#ff5c8a', 14, 6.2, 'spark');
    particles.emitBurst(hitPos, '#ffdf58', 8, 5.0, 'spark');

    if (a.reverse > 0 || a.tornadoPushBack > 0) {
      // Car pushed backward/reversing into gate -> solid block without re-triggering reverse timer!
      a.vx = clamp(a.vx + ct.nx * 3.8, -10, 10);
      if (ct.nz !== 0) a.v = ct.nz * Math.max(2.2, Math.abs(a.v) * 0.45);
      cb.onSfx('wallHit', 0.85, hero);
    } else if (blockedByShield(ctx, a)) {
      // Shield prevents 3s reverse & cracks the gate, while bouncing car cleanly off the standing barrier!
      const avoidDir = pickAvoidSteerDir(course, a, o.x, gateHalfW);
      a.vx = clamp(avoidDir * 5.2, -10.5, 10.5);
      a.v = Math.min(a.v, -2.6);
      a.recoil = Math.max(a.recoil, 0.24);
      triggerAvoidSteer(a, avoidDir, 0.56);
    } else if (ct.nz < 0 || a.v > 1.5) {
      // Front impact on standing Reverse Barrier -> 3s forced reverse + visible barrier crack!
      startReverse(ctx, a, o);
    } else {
      // Side brush against standing Reverse Barrier -> solid lateral deflection + A/B avoid steer!
      const avoidDir = ct.nx !== 0 ? Math.sign(ct.nx) : pickAvoidSteerDir(course, a, o.x, gateHalfW);
      a.vx = clamp(avoidDir * 4.8, -10.5, 10.5);
      a.v = Math.max(2.2, a.v * 0.72);
      a.hit = Math.max(a.hit, 0.62);
      a.recoil = Math.max(a.recoil, 0.16);
      triggerAvoidSteer(a, avoidDir, 0.48);
      cb.onSfx('wallHit', 0.82, hero);
      announce(ctx, a, `💥 후진판 균열! (${nextHp}/${o.maxHp ?? 3})`, 'alarm');
    }
    return true;
  }

  // Subsequent passes or within cooldown while gate STILL stands (hp > 0): STRICT solid positional separation (ZERO pass-through!)
  const wLim = Math.max(0.3, trackWidth(course, a.s) - 0.65);
  a.x = clamp(a.x + ct.nx * (ct.pen + 0.04), -wLim, wLim);
  a.s = clamp(a.s + ct.nz * (ct.pen + 0.04), 0, LENGTH - 0.01);
  if (ct.nx !== 0 && a.vx * ct.nx < 0) a.vx = ct.nx * Math.max(2.2, Math.abs(a.vx) * 0.5);
  if (ct.nz !== 0 && a.v * ct.nz < 0) a.v = ct.nz * Math.max(1.8, Math.abs(a.v) * 0.45);
  return true;
}

function resolveSolidObstacleContact(
  ctx: PhysicsContext,
  a: RacerState,
  o: ObstacleEntity,
  contact: ContactResult,
  obsVx: number,
  obsVz: number,
  restitution: number,
  pass: number,
  leverArm = 0,
): boolean {
  const { level, course, particles, cb, raceTime } = ctx;
  const { nx, nz, pen, cx, cs } = contact;

  // 1) STRICT 100% SOLID POSITIONAL SEPARATION along exact surface normal (ZERO hood/fender clipping!)
  const wLimit = Math.max(0.3, trackWidth(course, a.s) - 0.65);
  const isTire = o.kind === 'W';
  if (isTire && o.dynReady) {
    // 2-Body Dynamic Separation: Kart moves 62%, Giant Tire moves 38% apart!
    a.x = clamp(a.x + nx * (pen + 0.04) * 0.62, -wLimit, wLimit);
    a.s = clamp(a.s + nz * (pen + 0.04) * 0.62, 0, LENGTH - 0.01);
    const tLim = Math.max(1.1, trackWidth(course, o.dynS!) - o.r - 0.15);
    o.dynX = clamp(o.dynX! - nx * (pen + 0.06) * 0.48, -tLim, tLim);
    o.dynS = clamp(o.dynS! - nz * (pen + 0.06) * 0.48, LENGTH - 57, LENGTH + 2);
  } else {
    a.x = clamp(a.x + nx * (pen + 0.03), -wLimit, wLimit);
    a.s = clamp(a.s + nz * (pen + 0.03), 0, LENGTH - 0.01);
  }

  // 2) Authentic Real-World Rigid-Body Momentum & Rebound Impulse (on pass 0)
  if (pass === 0) {
    const rvx = a.vx - obsVx;
    const rvz = a.v - obsVz;
    const relVn = rvx * nx + rvz * nz;

    // Trigger obstacle visual impact reaction (bumper pop, pin wobble, rotor/gate shudder!)
    o.hitAnim = 1.0;
    o.hitDirX = -nx;
    o.hitDirZ = -nz;

    // v7.0: Choose deliberate A (Left: -1) or B (Right: +1) avoidance steering around the hit obstacle!
    const obsCenterX = isTire ? (o.dynX ?? o.x) : trapX(o, raceTime, course.id);
    const obsEffR = o.kind === 'R' ? Math.max(o.r, o.reach * 0.52) : o.r;
    const avoidDir = pickAvoidSteerDir(course, a, obsCenterX, obsEffR, Math.abs(nx) > 0.25 ? nx : 0);

    if (relVn < 0) {
      if (isTire && o.dynReady) {
        // TRUE 2-BODY ELASTIC TIRE-vs-KART COLLISION!
        // Kart gets hammered backward/sideways; Tire ITSELF physically rebounds & flies back/sideways!
        const invCar = 1.0;
        const invTire = 0.82;
        const jImp = (-(1 + restitution) * relVn) / (invCar + invTire);
        const sideSign = avoidDir;

        a.vx = clamp(a.vx + nx * jImp * invCar + sideSign * 2.8, -12.5, 12.5);
        a.v = clamp(a.v + nz * jImp * invCar, -11.5, 18);
        // Guarantee unmistakable backward slam when hit head-on by oncoming giant tire!
        if (nz < -0.45) a.v = Math.min(a.v, -7.8 - level * 0.6);

        // THE GIANT TIRE PHYSICALLY BOUNCES BACK & SIDEWAYS OFF THE KART'S BUMPER!
        o.dynVx = clamp((o.dynVx ?? 0) - nx * jImp * invTire - sideSign * 4.4, -13, 13);
        o.dynVs = clamp((o.dynVs ?? -o.spin) - nz * jImp * invTire, -14, 11);
        if (o.dynVs < 2.2 && nz < -0.35) o.dynVs = 5.4; // Visibly rebounds forward/away off the nose!
        o.dynVy = Math.max(o.dynVy ?? 0, 5.8); // High rubber bounce into the air!

        a.recoil = Math.max(a.recoil, 0.56); // Long clear recoil arc so player SEES the full slam!
        triggerAvoidSteer(a, avoidDir, 0.56);
      } else {
        // Static / Kinematic Solid Obstacle (Pin, Bumper, Rotor, Gate)
        const j = -(1 + restitution) * relVn;
        a.vx = clamp(a.vx + j * nx, -12.5, 12.5);
        a.v = clamp(a.v + j * nz, -11.5, 22);

        // Pinball Bumper ('B') guarantees snappy elastic spring pop away from center!
        if (o.kind === 'B') {
          const minBounce = 7.6;
          const outSpeed = a.vx * nx + a.v * nz;
          if (outSpeed < minBounce) {
            const boost = minBounce - outSpeed;
            a.vx = clamp(a.vx + nx * boost, -11.5, 11.5);
            a.v = clamp(a.v + nz * boost, -8.5, 22);
          }
        }

        // Realistic glancing deflection aligned with chosen A/B avoidance steering — zero wall-pinch!
        const twHere = trackWidth(course, o.s);
        const isOuterObs = Math.abs(o.x) > twHere - 1.65;
        if (isOuterObs) {
          const inward = -Math.sign(o.x);
          a.vx = clamp(a.vx + inward * (4.0 + Math.min(2.4, Math.abs(relVn) * 0.24)), -12.0, 12.0);
        } else if (Math.abs(nx) < 0.42 && nz < -0.55) {
          a.vx = clamp(a.vx + avoidDir * (3.4 + Math.min(2.6, Math.abs(relVn) * 0.25)), -12.0, 12.0);
        }

        // Pinball Finale extra elastic kick near the goal (capped to 1 bounce so zero deadlock!)
        const inPinballEnd = !!course.pinballFinish && a.s > LENGTH - 24;
        if (inPinballEnd && (o.kind === 'B' || o.kind === 'P') && a.pinballBounces < 1) {
          a.pinballBounces++;
          a.v = Math.min(a.v, -4.4);
        }

        const nearGoalCap = a.s > LENGTH - 24 ? 0.24 : 0.44;
        const recoilDur = Math.min(nearGoalCap, o.kind === 'B' || o.kind === 'R' || o.kind === 'G' ? 0.36 : 0.24);
        a.recoil = Math.max(a.recoil, recoilDur);
        triggerAvoidSteer(a, avoidDir, o.kind === 'R' ? 0.56 : 0.42 + Math.random() * 0.16);
      }

      a.boost = a.miniBoost = a.driftCharge = 0;
      a.drifting = 0;
    } else {
      // Resting contact clearance nudge + deliberate A/B steer around obstacle!
      a.vx = clamp(a.vx + avoidDir * 2.4, -10.5, 10.5);
      triggerAvoidSteer(a, avoidDir, 0.42);
    }

    // 3) Grounded Visual FX, SFX, Spin-out & Announcements (NO moon-jump that lets cars hop OVER obstacles!)
    if (raceTime >= (a.cool.get(o) || 0)) {
      a.cool.set(o, raceTime + (isTire ? 0.95 : 0.48));
      const hero = isHero(ctx, a);
      const hitPos = trackPoint(course, cx, cs, a.y + 0.48);
      const dir = nx >= 0 ? 1 : -1;
      a.hit = Math.max(a.hit, isTire ? 1.25 : 0.98);

      if (blockedByShield(ctx, a)) {
        a.v = Math.max(a.v, 7.5);
        return true;
      }

      if (isTire) {
        const isLeader = a === ctx.order[0];
        // Crisp chassis impact jolt (grounded — does NOT lift above obstacle height!)
        a.vy = Math.max(a.vy, 2.8);
        a.spinOut = Math.max(a.spinOut, 0.82);
        a.spinDir = dir;
        particles.emitBurst(hitPos, '#ff5944', 20, 7.6, 'spark');
        particles.emitBurst(hitPos, '#232830', 14, 4.8, 'smoke');
        particles.emitShockwave(hitPos, '#ff3d52');
        cb.onSfx('tireHit', 1.05, hero);
        announce(ctx, a, '🛞 역주행 타이어 정면 강타!', 'alarm', isLeader, true);
        cb.onSideCut('impact', a);
        if (hero) cb.onImpactShake(0.36, 'hit');
      } else if (o.kind === 'R') {
        const isHard = Math.abs(leverArm) > 0.4 || level > 0;
        a.vy = Math.max(a.vy, 1.45); // Grounded chassis shock!
        a.spinOut = Math.max(a.spinOut, isHard ? 0.62 : 0.36);
        a.spinDir = Math.sign(o.spin) || dir;
        particles.emitBurst(hitPos, '#ff6836', 16, 6.8, 'spark');
        particles.emitShockwave(hitPos, '#ff8d3b');
        cb.onSfx('crashHeavy', 0.92, hero);
        announce(ctx, a, '회전봉 강타 스핀!', 'alarm', false, isHard);
        cb.onSideCut('impact', a);
        if (hero) cb.onImpactShake(0.28, 'hit');
      } else if (o.kind === 'B' || o.kind === 'G') {
        a.vy = Math.max(a.vy, 1.35);
        a.spinOut = Math.max(a.spinOut, 0.44);
        a.spinDir = dir;
        const inPin = !!course.pinballFinish && a.s > LENGTH - 26;
        particles.emitBurst(hitPos, inPin ? '#ff48a4' : '#ffdd55', 16, 6.6, 'spark');
        particles.emitShockwave(hitPos, inPin ? '#ff48a4' : '#ff5640');
        cb.onSfx(o.kind === 'B' ? 'pinBounce' : 'crashHeavy', 0.9, hero);
        announce(
          ctx,
          a,
          inPin ? '핀볼 범퍼 튕김!' : o.kind === 'G' ? '결승 게이트 강타!' : '범퍼 탄성 튕김!',
          'alarm',
          false,
          true,
        );
        if (hero) cb.onImpactShake(0.25, 'hit');
      } else {
        // Compact Spring-Mounted Pin ('P')
        a.vy = Math.max(a.vy, 0.85);
        particles.emitBurst(hitPos, '#8cf5ff', 10, 5.2, 'spark');
        cb.onSfx('pinBounce', 0.78, hero);
        announce(ctx, a, '핀 충돌 반사!', 'attack');
      }
    }
  }
  return true;
}

function captureInTornado(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity, dx: number, dz: number) {
  if (blockedByShield(ctx, a)) {
    a.cool.set(o, ctx.raceTime + 4.0);
    return;
  }
  const variant = o.variant || 'blue';
  const duration = variant === 'black' ? 2.9 : 3.0;
  a.tornadoTrap = {
    obs: o,
    variant,
    timeLeft: duration,
    duration,
    angle: Math.atan2(dz, dx),
  };
  // Prevent infinite re-capture loop by the same tornado (each racer gets full drama once, then clean passage!)
  a.cool.set(o, ctx.raceTime + (variant === 'black' ? 22.0 : 14.0));
  a.boost = a.miniBoost = a.driftCharge = a.drifting = a.recoil = 0;
  a.hit = 1.0;
  a.stuckTime = 0;
  a.stuckRefS = a.s;

  const isLeader = a === ctx.order[0];
  const hitPos = trackPoint(ctx.course, a.x, a.s, a.y + 0.7);
  ctx.particles.emitWindStreak(hitPos, variant === 'black' ? -1.4 : 1.0, -0.8, 12);
  ctx.particles.emitShockwave(hitPos, variant === 'black' ? '#4e4266' : '#58d8ff');
  ctx.cb.onSfx('tornado', variant === 'black' ? 1.08 : 0.85, isHero(ctx, a));
  announce(
    ctx,
    a,
    variant === 'black' ? '🌪️ 검은 초강력 회오리 흡입!' : '🌀 파란 회오리 3초 정체!',
    variant === 'black' ? 'alarm' : 'electric',
    isLeader,
    true,
  );
  ctx.cb.onSideCut('impact', a);
  if (isHero(ctx, a)) ctx.cb.onImpactShake(0.32, 'storm');
}

function shock(ctx: PhysicsContext, a: RacerState, storm: boolean) {
  if (blockedByShield(ctx, a)) return;
  a.stun = [0, 0.68, 0.95, 1.24][ctx.level];
  a.boost = a.miniBoost = a.driftCharge = 0;
  a.v = Math.max(0.8, a.v * 0.28);
  a.hit = 1.0;
  const pos = trackPoint(ctx.course, a.x, a.s, a.y + 0.65);
  ctx.particles.emitBurst(pos, '#7ceeff', 20, 7.2, 'spark');
  ctx.particles.emitShockwave(pos, '#57d8ff');
  ctx.cb.onSfx('electric', 0.9, storm || isHero(ctx, a));
  announce(ctx, a, storm ? '⚡ 낙뢰 감전!' : '⚡ EMP 감전!', 'electric', storm, true);
  ctx.cb.onSideCut('impact', a);
  if (isHero(ctx, a)) ctx.cb.onImpactShake(0.32, 'storm');
}

function collectPad(ctx: PhysicsContext, a: RacerState, pad: PadEntity, prevLeader: RacerState) {
  a.used.add(pad);
  const pos = trackPoint(ctx.course, a.x, a.s, a.y + 0.4);
  const hero = isHero(ctx, a);
  if (pad.type === 'boost') {
    // v6.0 Requirement #2: 50% Roadster activation probability + cooldown!
    if (!tryTriggerRoadsterEffect(ctx, a)) return;
    const add = [0, 2.0, 3.8, 5.8][ctx.level];
    const dur = [0, 0.72, 0.94, 1.15][ctx.level];
    a.v = Math.min(23.5, a.v + add);
    a.boost = Math.max(a.boost, dur);
    a.drag = 0;
    const gPos = trackPoint(ctx.course, a.x, a.s, 0.08);
    ctx.particles.emitShockwave(pos, '#3fffe0');
    ctx.particles.emitThrusterCloud(gPos, 14, 5.2, true);
    ctx.particles.emitBurst(pos, '#a8f8ff', 12, 6.2, 'spark');
    ctx.cb.onSfx('boost', 0.9, hero);
    announce(ctx, a, '🚀 로드스터 콜드가스 부스터!', 'attack');
    if (hero) {
      ctx.cb.onImpactShake(0.22, 'boost');
      if (a === prevLeader) ctx.cb.onMoment('로드스터 부스터!');
    }
  } else if (pad.type === 'brake') {
    if (blockedByShield(ctx, a)) return;
    a.v = Math.max(2.8, a.v * [1, 0.72, 0.56, 0.42][ctx.level]);
    a.drag = [0, 0.72, 1.05, 1.35][ctx.level];
    a.boost = 0;
    ctx.cb.onSfx('brake', 0.7, hero);
    announce(ctx, a, '감속 함정!', 'alarm');
  } else if (pad.type === 'banana') {
    if (blockedByShield(ctx, a)) return;
    a.slide = a.slideMax = [0, 0.85, 1.1, 1.35][ctx.level];
    a.skid = a.vx >= 0 ? 1 : -1;
    a.vx = a.skid * 5.8;
    a.v = Math.max(3.4, a.v * 0.65);
    a.spinOut = 0.72;
    a.spinDir = a.skid;
    a.boost = 0;
    ctx.particles.emitBurst(pos, '#ffe14d', 12, 4.6, 'smoke');
    ctx.cb.onSfx('banana', 0.85, hero);
    announce(ctx, a, '바나나 360° 스핀!', 'alarm', false, true);
    ctx.cb.onSideCut('impact', a);
  } else if (pad.type === 'electric') {
    shock(ctx, a, false);
  } else if (pad.type === 'roster') {
    // v6.5: Full SpaceX Roadster Hover 360° Skill with billowing tarmac cold-gas vapor burst!
    const targetS = Math.min(LENGTH - 4, a.s + 13.8);
    a.roll = { startS: a.s, endS: targetS, startX: a.x, endX: a.x * 0.45, height: 3.9 };
    a.charge = null;
    a.charged = true;
    a.spinProgress = 0;
    a.v = clamp(Math.max(a.v, 13.0), 12.6, 14.4);
    const groundPos = trackPoint(ctx.course, a.x, a.s, 0.08);
    ctx.particles.emitThrusterCloud(groundPos, 24, 6.4, true);
    ctx.particles.emitShockwave(groundPos, '#7cf8ff');
    ctx.particles.emitShockwave(groundPos, '#ff6854');
    ctx.cb.onSfx('roster', 0.96, hero);
    announce(ctx, a, '🚀 로드스터 360° 스페이스X 호버!', 'electric', hero, true);
    ctx.cb.onSideCut('roll', a);
    if (hero) ctx.cb.onImpactShake(0.24, 'boost');
  }
}

function roll360(ctx: PhysicsContext, a: RacerState): boolean {
  if (a.roll) {
    const r = a.roll;
    a.spinProgress = clamp((a.s - r.startS) / Math.max(0.1, r.endS - r.startS), 0, 1);
    a.y = r.height * sin(PI * a.spinProgress);
    a.x = r.startX + (r.endX - r.startX) * smooth(a.spinProgress);
    // Keep steady readable air speed so spectators clearly witness the full 360° rotation!
    a.v = clamp(a.v, 12.2, 14.2);
    if (Math.random() < 0.45) {
      ctx.particles.emitBurst(trackPoint(ctx.course, a.x, a.s, a.y + 0.5), '#5fffe5', 2, 3.2, 'spark');
    }
    if (a.spinProgress >= 1) {
      a.roll = null;
      a.y = 0;
      a.vy = 0;
      a.miniBoost = 0.52;
      ctx.particles.emitShockwave(trackPoint(ctx.course, a.x, a.s, 0.2), '#ffdf46');
    }
    return true;
  }
  if (a.charge !== null && a.s >= a.charge - 4.2) {
    const targetS = Math.min(LENGTH - 4, a.s + 12.0);
    a.roll = { startS: a.s, endS: targetS, startX: a.x, endX: a.x * 0.45, height: 3.75 };
    a.charge = null;
    a.spinProgress = 0;
    a.v = 13.2;
    const groundPos = trackPoint(ctx.course, a.x, a.s, 0.08);
    ctx.particles.emitThrusterCloud(groundPos, 18, 5.4);
    ctx.particles.emitShockwave(groundPos, '#b5f4ff');
    ctx.cb.onSfx('roster', 0.85, isHero(ctx, a));
    announce(ctx, a, '🌀 360° 로스터 회전 도약!', 'electric', true, true);
    ctx.cb.onSideCut('roll', a);
    return true;
  }
  return false;
}

// =========================================================================
// MAIN FIXED-STEP PHYSICS TICK (1/120s)
// =========================================================================
export function stepPhysics(ctx: PhysicsContext, dt: number) {
  ctx.raceTime += dt;
  stepDynamicTires(ctx, dt);
  const { course, level, racers, obstacles, pads, particles, cb } = ctx;
  const priorOrder = ctx.order;
  const prevLeader = ctx.order[0];
  const crossings: RacerState[] = [];
  let firstGate: RacerState | null = null;
  let earliestFrac = Infinity;

  if (level && !ctx.stormWarned && ctx.raceTime >= ctx.stormAt - 0.92 && ctx.order[ctx.order.length - 1].s < LENGTH - 26) {
    ctx.stormWarned = true;
    cb.onSfx('warning', 0.75, true);
  }
  if (level && ctx.raceTime >= ctx.stormAt) {
    if (ctx.stormWarned) {
      const cands = racers.filter(
        (a) => !a.done && !tyreStop(a) && !a.reverse && !a.roll && a.s > 8 && a.s < LENGTH - 14 && a.stun <= 0,
      );
      if (cands.length) {
        ctx.stormCount++;
        shock(ctx, cands[Math.floor(Math.random() * cands.length)], true);
      }
    }
    ctx.stormWarned = false;
    ctx.stormAt = ctx.raceTime + 6.4 + Math.random() * 3.6;
  }

  // Rubber-band chase & Slipstream Drafting
  const leadS = ctx.order[0]?.s ?? 0;
  for (const a of racers) {
    if (a.done || a.reverse || tyreStop(a) || a.stun > 0) continue;
    const behind = leadS - a.s;
    // Tighter pack rubber-band chase + final spurt after 1st finishes so 1st arrives ~60s and 8th finishes cleanly < limit!
    if (level && a.s > LENGTH * 0.22 && behind > 2.8) {
      const bonus = clamp(behind * 0.19, 0, 4.6) * [0, 0.82, 1, 1.25][level];
      a.v += bonus * dt;
    }
    if (ctx.finishers.length >= 1 && a.v < 11.5) {
      a.v += 2.2 * dt;
    }
    let drafting = false;
    for (const b of racers) {
      if (b === a || b.done) continue;
      const ds = b.s - a.s;
      if (ds > 1.2 && ds < 6.4 && Math.abs(b.x - a.x) < 1.25 && a.v > 6) {
        drafting = true;
        break;
      }
    }
    if (drafting) {
      a.draft = Math.min(1.5, a.draft + dt * 1.4);
      a.v += dt * 1.9;
    } else {
      a.draft = Math.max(0, a.draft - dt * 1.6);
    }
  }

  // Per-racer integration
  for (const a of racers) {
    // =========================================================================
    // v6.0 REQUIREMENT #3: NATURAL POST-FINISH BRAKING & PHYSICALLY PUSHABLE CARS!
    // No magnetic parking lock — when a trailing car rams a stopped finisher, the front car gets shoved forward!
    // =========================================================================
    if (a.done > 0) {
      a.hit = Math.max(0, a.hit - dt);
      a.recoil = Math.max(0, a.recoil - dt);
      a.spinOut = Math.max(0, a.spinOut - dt);
      a.slide = Math.max(0, a.slide - dt);
      a.boost = a.miniBoost = a.driftCharge = a.drifting = 0;

      if (Math.abs(a.v) > 0.04 || Math.abs(a.vx) > 0.04 || a.y > 0) {
        // Real rolling friction (firmer braking right after finish so trailing cars naturally bump & shove parked leaders!)
        const longDrag = a.recoil > 0 ? 0.75 : 2.35;
        const latDrag = a.recoil > 0 ? 1.5 : 3.6;
        a.v *= Math.exp(-longDrag * dt);
        a.vx *= Math.exp(-latDrag * dt);
        if (Math.abs(a.v) < 0.06 && a.recoil <= 0) a.v = 0;
        if (Math.abs(a.vx) < 0.06 && a.recoil <= 0) a.vx = 0;
        a.coastDecel = a.v > 0.35;

        a.s = clamp(a.s + a.v * dt, LENGTH + 0.08, LENGTH + 26.2);
        a.x += a.vx * dt;
        a.wheelAngle += (a.v * dt) / (0.365 * bodySize(LENGTH, racers.length));
        a.vy -= 22 * dt;
        a.y = Math.max(0, a.y + a.vy * dt);
        if (!a.y) a.vy = 0;
        constrainLane(ctx, a, dt);
      } else {
        a.coastDecel = false;
      }
      continue;
    }

    const last = a.s;
    a.hit = Math.max(0, a.hit - dt);
    a.boost = Math.max(0, a.boost - dt);
    a.miniBoost = Math.max(0, a.miniBoost - dt);
    a.drag = Math.max(0, a.drag - dt);
    a.slide = Math.max(0, a.slide - dt);
    a.recoil = Math.max(0, a.recoil - dt);
    a.spinOut = Math.max(0, a.spinOut - dt);
    a.wallGrind = Math.max(0, a.wallGrind - dt);

    // =========================================================================
    // v6.0 REQUIREMENT #1: ACTIVE 3-SECOND TORNADO VORTEX SUCTION & CAPTURE!
    // Blue = holds car swirling in place for 3s; Black = lifts & throws 2.4s backward!
    // v7.1: Strict divider-wall & fork-median separation during BOTH swirling AND release!
    // =========================================================================
    if (a.tornadoTrap) {
      const trap = a.tornadoTrap;
      trap.timeLeft -= dt;
      const prog = 1 - clamp(trap.timeLeft / trap.duration, 0, 1);
      const np = tornadoPos(trap.obs, ctx.raceTime, course);
      const isBlack = trap.variant === 'black';
      trap.angle += (isBlack ? 15.0 : 9.6) * dt;
      const orbitR = isBlack ? 0.48 + 0.65 * prog : 0.38 + 0.46 * sin(PI * prog);
      const sizeNow = bodySize(a.s, racers.length);
      const carRoomNow = 0.14 + sizeNow * 1.02;
      const backDrag = isBlack ? prog * 5.2 : 0;
      a.s = clamp(np.s + sin(trap.angle) * orbitR * 0.65 - backDrag, 3, LENGTH - 3.5);
      // Keep swirling car safely out of any divider span & fork median!
      const wLim = Math.max(0.4, trackWidth(course, a.s) - carRoomNow - 0.1);
      let nextX = clamp(np.x + cos(trap.angle) * orbitR, -wLim, wLim);
      const medHere = trackMedian(course, a.s);
      if (medHere > 0) {
        const br = a.branch || Math.sign(np.x) || 1;
        const minBranchX = medHere + carRoomNow + 0.12;
        if (br * nextX < minBranchX) nextX = br * Math.min(wLim, minBranchX);
      }
      a.x = nextX;
      // Lift cleanly above ground during swirl & enforce hard divider clearance so kart NEVER clips a divider wall!
      const liftCurve = Math.pow(Math.max(0, sin(PI * prog)), 0.62);
      a.y = (isBlack ? 0.85 + 1.85 : 0.65 + 1.15) * liftCurve;
      if (a.y < 1.15) {
        pushClearOfDividerWalls(course, a, carRoomNow);
      }
      a.v = isBlack ? -3.0 : 0;
      a.vx = 0;
      a.vy = 0;
      a.stuckTime = 0;
      a.stuckRefS = a.s;
      a.statusUntil = ctx.raceTime + 0.4;

      if (Math.random() < 0.35) {
        const wp = trackPoint(course, a.x, a.s, a.y + 0.5);
        particles.emitWindStreak(wp, -sin(trap.angle) * 1.5, cos(trap.angle) * 1.5, 2);
      }

      if (trap.timeLeft <= 0) {
        a.tornadoTrap = null;
        a.divider = null;
        a.stuckTime = 0;
        a.stuckRefS = a.s;
        pushClearOfDividerWalls(course, a, carRoomNow);
        if (isBlack) {
          // Black Super-Tornado: Violent 2.4s Backward Storm Blowback!
          a.tornadoPushBack = 2.4;
          a.v = -8.4;
          a.vy = 4.2;
          a.vx = (Math.random() > 0.5 ? 1 : -1) * 4.8;
          a.spinOut = 1.05;
          a.spinDir = Math.sign(trap.obs.spin) || 1;
          announce(ctx, a, '🌪️ 검은 회오리 후방 대폭발! 2.4초 후퇴', 'alarm', a === ctx.order[0], true);
          cb.onSfx('tornado', 1.0, isHero(ctx, a));
        } else {
          // Blue Weak Tornado: Gentle drop right in place!
          a.y = Math.max(0.15, a.y);
          a.vy = 1.2;
          a.v = 3.2;
          a.spinOut = 0.35;
          announce(ctx, a, '🌀 파란 회오리 탈출!', 'electric');
        }
        constrainLane(ctx, a, dt);
      }
      continue;
    }

    // Continuous thick billowing smoke rising from BOTH punctured wheel arches even while stopped!
    if (tyreStop(a)) {
      if (Math.random() < 0.34) {
        const fr = trackFrame(course, a.s);
        for (const side of [-1, 1]) {
          const wp = trackPoint(course, a.x + side * 0.78, a.s, 0.2);
          particles.emitFlatTireSmoke(wp, fr.rx * side * 0.7, fr.rz * side * 0.7, 2, false);
        }
      }
      continue;
    }
    if (a.reverse > 0) {
      backUp(ctx, a, dt);
      a.statusUntil = ctx.raceTime + 0.5;
      if (a.flat > 0 && a.flatSide !== 0 && Math.random() < 0.36) {
        const fr = trackFrame(course, a.s);
        const wZ = (a.flatMask & 2) || (a.flatMask & 8) ? 0.72 : -0.72;
        const wp = trackPoint(course, a.x + a.flatSide * 0.78, a.s + wZ, 0.18);
        particles.emitFlatTireSmoke(wp, fr.rx * a.flatSide * 0.8 + fr.tx * 0.5, fr.rz * a.flatSide * 0.8 + fr.tz * 0.5, 2, false);
      }
      continue;
    }
    if (a.stun > 0) {
      a.stun = Math.max(0, a.stun - dt);
      if (a.flat > 0 && a.flatSide !== 0 && Math.random() < 0.30) {
        const fr = trackFrame(course, a.s);
        const wZ = (a.flatMask & 2) || (a.flatMask & 8) ? 0.72 : -0.72;
        const wp = trackPoint(course, a.x + a.flatSide * 0.78, a.s + wZ, 0.18);
        particles.emitFlatTireSmoke(wp, fr.rx * a.flatSide * 0.65, fr.rz * a.flatSide * 0.65, 2, false);
      }
      continue;
    }

    // Black Super-Tornado 2~3s Backward Gale Blowback Phase!
    if (a.tornadoPushBack > 0) {
      a.tornadoPushBack = Math.max(0, a.tornadoPushBack - dt);
      a.v += (-7.6 - a.v) * Math.min(1, dt * 6.5);
      a.vx *= Math.exp(-2.4 * dt);
      a.s = Math.max(2, a.s + a.v * dt);
      a.x += a.vx * dt;
      a.vy -= 22 * dt;
      a.y = Math.max(0, a.y + a.vy * dt);
      if (!a.y) a.vy = 0;
      a.wheelAngle += (a.v * dt) / (0.365 * bodySize(a.s, racers.length));
      a.stuckTime = 0;
      a.stuckRefS = a.s;
      constrainLane(ctx, a, dt);
      if (Math.random() < 0.35) {
        const fr = trackFrame(course, a.s);
        particles.emitWindStreak(trackPoint(course, a.x, a.s, a.y + 0.45), -fr.tx * 1.8, -fr.tz * 1.8, 2);
      }
      if (a.flat > 0 && a.flatSide !== 0 && a.y < 0.45 && Math.random() < 0.38) {
        const fr = trackFrame(course, a.s);
        const wZ = (a.flatMask & 2) || (a.flatMask & 8) ? 0.72 : -0.72;
        const wp = trackPoint(course, a.x + a.flatSide * 0.78, a.s + wZ, 0.18);
        particles.emitFlatTireSmoke(wp, fr.rx * a.flatSide * 0.8 + fr.tx * 0.6, fr.rz * a.flatSide * 0.8 + fr.tz * 0.6, 2, false);
      }
      if (a.tornadoPushBack <= 0) {
        a.v = 3.8;
        a.status = '폭풍 탈출 · 재가속!';
        a.statusUntil = ctx.raceTime + 0.65;
      }
      continue;
    }

    // v7.0 Calibrated 1-Minute Championship Pace (~57-61s for 1st place across ALL 8 maps with crisp straight-line driving!)
    const MAP_PACE_MUL = [0.85, 0.95, 0.99, 0.86, 0.88, 0.80, 0.69, 0.73];
    const mapPaceMul = MAP_PACE_MUL[course.id] ?? 1.0;
    const baseSpeed =
      (7.45 * mapPaceMul + 1.25 * sin(a.seed + ctx.raceTime * 1.65) - 2.9 * trackSlope(course, a.s)) *
      (a.drag > 0 ? 0.65 : 1) *
      (a.spinOut > 0 ? 0.72 : 1);
    const boostTarget = a.boost > 0 ? baseSpeed + 5.2 : a.miniBoost > 0 ? baseSpeed + 3.1 : baseSpeed;
    if (!a.recoil) {
      a.v += (boostTarget - a.v) * dt * (a.boost > 0 || a.miniBoost > 0 ? 2.4 : 1.45);
    }

    // =========================================================================
    // v7.0 STRAIGHT-LINE LANE-HOLDING + DELIBERATE A/B OBSTACLE-AVOIDANCE STEERING!
    // Default behavior: crisp straight-line driving down the track tangent (zero random side-drifting!).
    // After colliding with an obstacle, driver smoothly cranks steering wheel Left (A: -1) or Right (B: +1)
    // to maneuver cleanly around the obstacle, then straightens back out!
    // =========================================================================
    const bend = trackTurn(course, a.s);
    const isIce = !!course.iceSurface || course.grip <= 0.45;
    const carRoomNow = 0.14 + bodySize(a.s, racers.length) * 1.02;
    const { lo: laneLo, hi: laneHi } = computeSafeLaneBounds(course, a, a.s, carRoomNow, 6.0);

    if (a.recoil > 0) {
      // Preserve real physical rebound trajectory (backward & sideways skid!) during collision recoil!
      a.v *= Math.exp(-1.15 * dt);
      a.vx *= Math.exp(-(isIce ? 0.55 : 1.55) * dt);
    } else if (a.steerTimer > 0 && a.steerDir !== 0) {
      // Active A(-1) / B(+1) avoidance steering maneuver right after obstacle collision!
      a.steerTimer = Math.max(0, a.steerTimer - dt);
      const hitLeftLimit = a.steerDir < 0 && a.x <= laneLo + 0.08;
      const hitRightLimit = a.steerDir > 0 && a.x >= laneHi - 0.08;
      if (hitLeftLimit || hitRightLimit) {
        // Reached safe lane boundary -> straighten immediately so we NEVER steer into a wall/median!
        a.steerTimer = 0;
        a.steerDir = 0;
        a.vx *= Math.exp(-8.5 * dt);
      } else {
        const taper = clamp(a.steerTimer / 0.22, 0.30, 1.0);
        const steerSpeed = isIce ? 3.8 : 4.25;
        const targetVx = a.steerDir * steerSpeed * taper;
        const resp = isIce ? 4.2 : 9.2;
        a.vx += (targetVx - a.vx) * Math.min(1, dt * resp);
      }
      if (a.steerTimer <= 0) a.steerDir = 0;
      a.vx = clamp(a.vx, isIce ? -9.8 : -8.2, isIce ? 9.8 : 8.2);
    } else {
      // Default: Crisp straight-line cruising along the road tangent!
      // Only adjust if approaching a narrowing wall, fork median, or divider boundary!
      let laneAdjustVx = 0;
      if (a.x < laneLo) {
        laneAdjustVx = clamp((laneLo - a.x) * 2.8, 0, 3.6);
      } else if (a.x > laneHi) {
        laneAdjustVx = -clamp((a.x - laneHi) * 2.8, 0, 3.6);
      }

      if (isIce) {
        // Ice Chaos: Still steers straight by default, with authentic low-grip corner centrifugal slide!
        const centrifugal = -bend * clamp(a.v, 0, 18) * 0.42;
        const iceMicroSlip = 0.65 * sin(ctx.raceTime * 2.2 + a.seed * 1.9);
        a.vx += clamp(ctx.raceTime, 0, 1) * (centrifugal + iceMicroSlip + (laneAdjustVx - a.vx) * 0.96) * dt;
        a.vx = clamp(a.vx, -9.6, 9.6);
      } else {
        // Standard Asphalt / Dirt / Neon: Laser-straight tracking (`a.vx -> 0` anywhere inside the road!)
        const straightDamp = 6.4 * course.grip;
        a.vx += (laneAdjustVx - a.vx) * Math.min(1, dt * straightDamp);
        if (Math.abs(a.vx) < 0.04 && laneAdjustVx === 0) a.vx = 0;
        a.vx = clamp(a.vx, -8.2, 8.2);
      }
    }

    // Persistent visual fishtail slip & icy tire spray on Ice Chaos!
    if (isIce && a.y < 0.14 && !a.done) {
      const targetSlip = clamp(a.vx * 0.072 - bend * 0.38, -0.44, 0.44);
      a.iceSlip += (targetSlip - a.iceSlip) * Math.min(1, dt * 6.5);
      if (Math.abs(a.vx) > 1.1 && a.v > 3 && Math.random() < 0.45) {
        const fr = trackFrame(course, a.s);
        const rearPos = trackPoint(course, a.x - Math.sign(a.vx) * 0.5, a.s - 0.9, 0.14);
        particles.emitIceSpray(rearPos, -fr.rx * Math.sign(a.vx) - fr.tx * 0.6, -fr.rz * Math.sign(a.vx) - fr.tz * 0.6, 2);
      }
    } else {
      a.iceSlip *= Math.exp(-8 * dt);
    }

    // Subtle funnel centering aid in Pinball Finale after 1 bounce so all racers flow cleanly across the line!
    if (course.pinballFinish && a.s > LENGTH - 16 && a.pinballBounces >= 1) {
      a.vx += (-a.x * 3.0 - a.vx * 1.9) * dt;
    }

    // KartRider Corner Drift Charge & Mini-Boost (v5.0: ~70% frequency of v4.0)
    const sharpTurn = Math.abs(bend) > 0.28 && a.v > 8.8 && a.y < 0.1 && !a.roll && a.spinOut <= 0 && !a.flat;
    if (sharpTurn) {
      a.drifting = Math.sign(bend);
      a.driftCharge = Math.min(1, a.driftCharge + dt * 0.32 * course.driftBonus);
      if (Math.random() < 0.3) {
        const sparkCol = a.driftCharge > 0.78 ? '#ff9d2e' : '#4ceeff';
        particles.emitDirectionalSparks(trackPoint(course, a.x - a.drifting * 0.55, a.s - 0.8, 0.18), -a.drifting * 0.6, -1, sparkCol, 2);
        if (isHero(ctx, a) && a.driftCharge > 0.45 && Math.random() < 0.08) {
          cb.onSfx('drift', 0.4, true);
        }
      }
    } else {
      if (a.drifting !== 0 && a.driftCharge >= 0.88 && !a.boost) {
        // v6.0 Requirement #2: 50% Roadster activation probability + cooldown!
        if (tryTriggerRoadsterEffect(ctx, a)) {
          a.miniBoost = 0.62;
          a.v = Math.min(23, a.v + 2.6 * course.driftBonus);
          const pos = trackPoint(course, a.x, a.s, 0.35);
          particles.emitShockwave(pos, '#ffad33');
          if (isHero(ctx, a)) {
            cb.onSfx('miniBoost', 0.72, true);
            cb.onImpactShake(0.12, 'boost');
          }
          announce(ctx, a, '드리프트 순간 부스터!', 'attack');
        }
      }
      a.drifting = 0;
      a.driftCharge = Math.max(0, a.driftCharge - dt * 1.6);
    }

    if (a.flatSide && !a.roll) {
      if (a.v > 0 && a.y < 0.14) {
        a.vx += (a.flatSide * (3.65 + 0.52 * sin(14 * ctx.raceTime)) - a.vx) * (1 - Math.exp(-6.5 * dt));
        a.v *= 1 - 0.38 * dt;
      }
      // Continuous thick billowing white-gray smoke + rim friction sparks pouring from the deflated wheel (forward OR pushed backward!)
      if (a.y < 0.45 && Math.random() < 0.42) {
        const fr = trackFrame(course, a.s);
        const wZ = (a.flatMask & 2) || (a.flatMask & 8) ? 0.72 : -0.72;
        const wp = trackPoint(course, a.x + a.flatSide * 0.78, a.s + wZ, 0.18);
        const dirSign = a.v >= 0 ? -0.7 : 0.7;
        particles.emitFlatTireSmoke(wp, fr.rx * a.flatSide * 0.85 + fr.tx * dirSign, fr.rz * a.flatSide * 0.85 + fr.tz * dirSign, 3, false);
      }
      if (a.y < 0.24 && Math.abs(a.v) > 0.5 && Math.random() < 0.24) {
        particles.emitDirectionalSparks(trackPoint(course, a.x + a.flatSide * 0.74, a.s, 0.14), a.flatSide * 0.5, a.v >= 0 ? -0.9 : 0.9, '#ffbb3b', 2);
      }
    }

    a.x += a.vx * dt;
    a.s += a.v * dt;
    constrainLane(ctx, a, dt);
    a.wheelAngle += (a.v * dt) / (0.365 * bodySize(a.s, racers.length));

    // =========================================================================
    // v6.5 STRICT 2-STAGE ANTI-STUCK WATCHDOG
    // Stage 1 (Grounded lateral steering wiggle — ZERO jumping!) resolves 99% of bumper/wall snags on the ground!
    // Stage 2 (Last-resort low hop ONLY if STILL zero net progress for 3.2s mid-track / 4.2s near finish entrance!)
    // =========================================================================
    const nearFinish = a.s > LENGTH - 32;
    if (a.s - a.stuckRefS >= 1.05) {
      a.stuckTime = 0;
      a.stuckRefS = a.s;
    } else if (a.s < a.stuckRefS - 4.2) {
      // Genuine major knockback (Black Tornado / Reverse / Monster Tire) — re-anchor cleanly!
      a.stuckRefS = a.s;
      a.stuckTime = 0;
    } else {
      a.stuckTime += dt;
      // Stage 1: Grounded lateral steering maneuver away from outer edge/snag (NO auto-jump!)
      const wiggleAt = nearFinish ? 1.65 : 1.35;
      if (a.stuckTime >= wiggleAt && a.stuckTime - dt < wiggleAt) {
        const steerDir = Math.abs(a.x) > 0.45 ? -Math.sign(a.x) : a.i % 2 === 0 ? 1 : -1;
        a.vx = steerDir * 6.8;
        a.v = Math.max(a.v, 6.8);
        a.recoil = 0;
        triggerAvoidSteer(a, steerDir, 0.72);
      }
      // Second & third grounded steering pushes near finish before ever considering a hop!
      if (nearFinish && ((a.stuckTime >= 2.75 && a.stuckTime - dt < 2.75) || (a.stuckTime >= 3.85 && a.stuckTime - dt < 3.85))) {
        const steerDir = Math.abs(a.x) > 0.35 ? -Math.sign(a.x) : a.i % 2 === 0 ? -1 : 1;
        a.vx = steerDir * 7.8;
        a.v = Math.max(a.v, 8.2);
        a.recoil = 0;
        triggerAvoidSteer(a, steerDir, 0.78);
      }
      // Stage 2: Strict last-resort emergency hop ONLY if truly wedged with zero net advance (5.0s near finish!)
      const stuckLimit = nearFinish ? 5.0 : 3.2;
      if (a.stuckTime >= stuckLimit) {
        a.stuckTime = 0;
        a.stuckRefS = a.s;
        a.y = Math.max(0.50, a.y);
        a.vy = nearFinish ? 6.2 : 7.8;
        a.v = Math.max(9.6, a.v + 4.4);
        a.vx = clamp(-a.x * 2.2, -5.6, 5.6);
        a.safeUntil = Math.max(a.safeUntil, ctx.raceTime + (nearFinish ? 0.58 : 0.72));
        a.divider = null;
        a.recoil = 0;
        a.drag = 0;
        a.spinOut = 0;
        const escPos = trackPoint(course, a.x, a.s, 0.12);
        particles.emitShockwave(escPos, '#6ef7ff');
        cb.onSfx('jump', 0.72, isHero(ctx, a));
        announce(ctx, a, '긴급 탈출!', 'electric');
      }
    }

    if (level && !ctx.shieldOwner && a.s >= GATE_AT) {
      const frac = last >= GATE_AT ? 0 : (GATE_AT - last) / (a.s - last);
      if (frac < earliestFrac) {
        firstGate = a;
        earliestFrac = frac;
      }
    }

    a.vy -= 22 * dt;
    a.y = Math.max(0, a.y + a.vy * dt);
    if (!a.y) a.vy = 0;

    for (const z of course.ramps) {
      const rampHalfW = Math.min(trackWidth(course, z - 1.6), trackWidth(course, z), 4.6) - 0.32;
      if (Math.abs(a.x) < rampHalfW) {
        // Smoothly drive UP the physical incline of the ramp so karts NEVER clip underneath the ramp slab!
        if (a.s >= z - 3.3 && a.s < z) {
          const rampProg = clamp((a.s - (z - 3.3)) / 3.3, 0, 1);
          const rampTopY = rampProg * 0.78;
          if (a.y < rampTopY) {
            a.y = rampTopY;
            a.vy = Math.max(a.vy, 0);
          }
        }
        if (last < z && a.s >= z) {
          a.y = Math.max(a.y, 0.78);
          // v6.5: 50% chance for Full SpaceX Cold-Gas Rocket Hover Jump vs natural mechanical ramp hop!
          if (tryTriggerRoadsterEffect(ctx, a)) {
            a.vy = 8.4;
            a.miniBoost = Math.max(a.miniBoost, 0.72);
            const gPos = trackPoint(course, a.x, a.s, 0.08);
            particles.emitThrusterCloud(gPos, 24, 6.4, true);
            particles.emitShockwave(gPos, '#c8f8ff');
            particles.emitShockwave(gPos, '#ff6a52');
            cb.onSfx('jump', 0.94, isHero(ctx, a));
            announce(ctx, a, '🚀 로드스터 로켓 점프!', 'electric', isHero(ctx, a));
            if (a === prevLeader) cb.onMoment('로드스터 로켓 점프!');
          } else {
            a.vy = 3.2; // Natural mechanical ramp hop without booster
          }
        }
      }
    }

    // Continuous SpaceX Cold-Gas Tarmac Vapor Carpet, Vertical Column Downwash & Rear-Flank RCS Jet Trail!
    const fullHoverFx = !a.tornadoTrap && (!!a.roll || (a.y > 0.24 && (a.miniBoost > 0 || a.boost > 0)));
    const boostGroundFx = !a.tornadoTrap && !fullHoverFx && a.boost > 0;
    if (fullHoverFx) {
      if (Math.random() < 0.72) {
        const gPos = trackPoint(course, a.x, a.s, 0.08);
        particles.emitThrusterCloud(gPos, 4, 5.2, Math.random() < 0.45);
        const carTop = trackPoint(course, a.x, a.s, a.y + 0.12);
        particles.emitVerticalColumnVapor(carTop, gPos.y, 3);
      }
      if (Math.random() < 0.65) {
        const fr = trackFrame(course, a.s);
        const sideDir = a.vx >= 0 ? -1 : 1;
        const sidePos = trackPoint(course, a.x + sideDir * 0.95, a.s - 0.72, a.y + 0.42);
        particles.emitSideGasJet(sidePos, fr.rx * sideDir, fr.rz * sideDir, 3);
      }
    } else if (boostGroundFx && Math.random() < 0.46) {
      const gPos = trackPoint(course, a.x, a.s - 0.8, 0.08);
      particles.emitThrusterCloud(gPos, 3, 4.0, Math.random() < 0.28);
      if (Math.random() < 0.45) {
        const fr = trackFrame(course, a.s);
        const sideDir = a.vx >= 0 ? -1 : 1;
        const sidePos = trackPoint(course, a.x + sideDir * 0.9, a.s - 0.72, 0.42);
        particles.emitSideGasJet(sidePos, fr.rx * sideDir, fr.rz * sideDir, 2);
      }
    }

    const rolling = !!level && roll360(ctx, a);

    if (level && !rolling) {
      for (const pad of pads) {
        if (Math.abs(a.s - pad.s) > 0.85 || a.used.has(pad) || Math.abs(a.x - pad.x) > pad.half + 0.16 || a.y > 0.85) continue;
        collectPad(ctx, a, pad, prevLeader);
      }
    }

    // =========================================================================
    // v6.1 EXACT CHASSIS-BOX vs OBSTACLE-CIRCLE/SEGMENT SOLID RIGID-BODY SOLVER!
    // Uses true car halfW (1.12*size) × halfL (1.85*size) so front hood NEVER clips!
    // =========================================================================
    const size = bodySize(a.s, racers.length);
    const carHalfW = 1.12 * size;
    const carHalfL = 1.85 * size;
    const rankPos = ctx.order.indexOf(a);
    if (!rolling && !a.tornadoTrap) {
      // Pass A: Continuous Force Zones (Wind 'F', Tornado Suction 'N', Tacks 'T', Reverse Plates 'V')
      for (const o of obstacles) {
        if (o.kind === 'F') {
          if (Math.abs(a.s - o.s) <= o.r && a.y < 1.8) {
            const gust = sin(ctx.raceTime * 2.25 + o.phase);
            const leaderWeight = rankPos === 0 ? 1.55 : rankPos === 1 ? 1.22 : 0.72;
            const blowDir = -o.x;
            const strength = (0.55 + 0.45 * Math.abs(gust)) * leaderWeight;
            a.vx += blowDir * 10.5 * strength * dt;
            if (a.v > 5.0) a.v = Math.max(5.0, a.v - 2.3 * strength * dt);
            if (Math.random() < 0.14) {
              const fr = trackFrame(course, a.s);
              const wp = trackPoint(course, a.x, a.s, a.y + 0.55);
              particles.emitWindStreak(wp, fr.rx * blowDir * 1.4 - fr.tx * 0.5, fr.rz * blowDir * 1.4 - fr.tz * 0.5, 2);
            }
            if (Math.abs(gust) > 0.86 && ctx.raceTime >= (a.cool.get(o) || 0)) {
              a.cool.set(o, ctx.raceTime + 1.8);
              if (isHero(ctx, a)) cb.onSfx('windGust', 0.72, true);
              if (rankPos <= 1) announce(ctx, a, '💨 결승 강풍 역풍!', 'electric', false, false);
            }
          }
          continue;
        }

        if (o.kind === 'N') {
          if (ctx.raceTime < (a.cool.get(o) || 0)) continue;
          const np = tornadoPos(o, ctx.raceTime, course);
          if (Math.abs(a.s - np.s) > 4.8 || a.y > 2.6) continue;
          const dx = a.x - np.x;
          const dz = a.s - np.s;
          const d = Math.hypot(dx, dz * 0.85);
          const pullR = o.variant === 'black' ? 4.4 : 3.5;
          if (d < pullR && d > 0.2) {
            const pullStrength = o.variant === 'black' ? 11.5 : 7.5;
            a.vx -= (dx / d) * pullStrength * dt;
            a.v -= (dz / d) * (pullStrength * 0.35) * dt;
          }
          if (d < o.r + carHalfW * 0.65) {
            captureInTornado(ctx, a, o, dx, dz);
            break;
          }
          continue;
        }

        // Continuous force zones only ('F' Wind, 'N' Tornado); 'V' Reverse Gate is now a 100% solid destructible barrier in Pass B!
        continue;
      }

      // Pass B: 4-Iteration STRICT CHASSIS-BOX vs SOLID OBSTACLE SOLVER (P, B, R, G, C, Destructible V, Dynamic W)!
      const escapeAirborne = ctx.raceTime < a.safeUntil && a.y > 0.35;
      if (!a.tornadoTrap && !a.reverse && !escapeAirborne) {
        for (let pass = 0; pass < 4; pass++) {
          for (const o of obstacles) {
            if (o.kind === 'F' || o.kind === 'N' || o.kind === 'T') continue;

            if (o.kind === 'V') {
              resolveReverseGateContact(ctx, a, o, carHalfW, carHalfL, pass);
              continue;
            }

            if (o.kind === 'W') {
              const tp = tirePos(o, ctx.raceTime, course);
              if (Math.abs(a.s - tp.s) > carHalfL + o.r + 1.0) continue;
              // True 3D vertical overlap check (tire bottom..top vs car bottom..top)
              if (a.y > tp.y + o.r + 0.45 || tp.y - o.r > a.y + 1.35) continue;
              const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, tp.x, tp.s, o.r);
              if (ct) {
                resolveSolidObstacleContact(
                  ctx,
                  a,
                  o,
                  ct,
                  o.dynVx ?? 0,
                  o.dynVs ?? -o.spin,
                  0.92,
                  pass,
                );
              }
              continue;
            }

            if (Math.abs(a.s - o.s) > o.reach + carHalfL + 1.2 || a.y > 1.65) continue;
            const ox = trapX(o, ctx.raceTime, course.id);

            if (o.kind === 'R') {
              // Sample along the rotating blade + center hub against exact car box!
              // Single-arm rotors sample STRICTLY [0..+reach]; Double-arm rotors sample [-reach..+reach]!
              const theta = wheelAngle(o, ctx.raceTime);
              const ux = cos(theta);
              const uz = -sin(theta);
              let bestCt: ContactResult | null = null;
              let bestLever = 0;
              const kMin = o.singleArm ? 0 : -3;
              const kMax = o.singleArm ? 4 : 3;
              const kDiv = o.singleArm ? 4 : 3;
              const hubRad = Math.max(0.18, o.r * 1.15);
              const armRad = Math.max(0.14, o.r * 0.82);
              for (let k = kMin; k <= kMax; k++) {
                const lv = (k / kDiv) * o.reach;
                const bx = ox + ux * lv;
                const bs = o.s + uz * lv;
                const rad = k === 0 ? hubRad : armRad;
                const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, bx, bs, rad);
                if (ct && (!bestCt || ct.pen > bestCt.pen)) {
                  bestCt = ct;
                  bestLever = lv;
                }
              }
              if (bestCt) {
                const tangX = -sin(theta) * o.spin * bestLever;
                const tangZ = -cos(theta) * o.spin * bestLever;
                resolveSolidObstacleContact(ctx, a, o, bestCt, tangX, tangZ, 0.80, pass, bestLever);
              }
            } else if (o.kind === 'B') {
              const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, ox, o.s, o.r);
              if (ct) resolveSolidObstacleContact(ctx, a, o, ct, 0, 0, 1.15, pass);
            } else if (o.kind === 'G') {
              const gateVx = 1.77 * 2.65 * cos(2.65 * ctx.raceTime + course.id);
              const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, ox, o.s, o.r);
              if (ct) resolveSolidObstacleContact(ctx, a, o, ct, gateVx, 0, 0.92, pass);
            } else if (o.kind === 'C') {
              // Pop-Up Safety Traffic Cone (라바콘): only blocks when raised (elev >= 0.35), stops kart for 1.2~1.9s!
              const elev = coneElevation(o, ctx.raceTime);
              if (elev < 0.35) continue;
              const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, ox, o.s, o.r);
              if (ct) {
                const wLim = Math.max(0.3, trackWidth(course, a.s) - 0.65);
                a.x = clamp(a.x + ct.nx * (ct.pen + 0.04), -wLim, wLim);
                a.s = clamp(a.s + ct.nz * (ct.pen + 0.04), 0, LENGTH - 0.01);
                if (pass === 0) {
                  o.hitAnim = 1.0;
                  o.hitDirX = -ct.nx;
                  o.hitDirZ = -ct.nz;
                  if (ctx.raceTime >= (a.cool.get(o) || 0)) {
                    if (blockedByShield(ctx, a)) {
                      a.cool.set(o, ctx.raceTime + 2.2);
                    } else {
                      const stopSec = 1.25 + Math.random() * 0.65; // 1.25 ~ 1.90s halt (1~2s spec!)
                      a.stun = Math.max(a.stun, stopSec);
                      a.v = 0;
                      a.vx = 0;
                      a.boost = a.miniBoost = a.driftCharge = a.drifting = 0;
                      a.hit = 1.0;
                      a.stuckTime = 0;
                      a.stuckRefS = a.s;
                      a.cool.set(o, ctx.raceTime + stopSec + 2.6);
                      // Queue deliberate A/B avoidance steer right after the stun expires so kart steers cleanly around the cone!
                      triggerAvoidSteer(a, pickAvoidSteerDir(course, a, ox, o.r), 0.54 + Math.random() * 0.16);
                      const hitP = trackPoint(course, ct.cx, ct.cs, 0.52);
                      particles.emitBurst(hitP, '#ff6818', 16, 6.2, 'spark');
                      particles.emitShockwave(hitP, '#ff7722');
                      const hero = isHero(ctx, a);
                      cb.onSfx('wallHit', 0.92, hero);
                      if (hero) cb.onImpactShake(0.28, 'hit');
                      announce(ctx, a, `🚧 라바콘 정면 충돌! ${stopSec.toFixed(1)}초 정지`, 'alarm', false, true);
                      cb.onSideCut('impact', a);
                    }
                  }
                }
              }
            } else {
              // Compact Spring-Mounted Pin ('P')
              const ct = boxCircleContact(a.x, a.s, carHalfW, carHalfL, ox, o.s, o.r);
              if (ct) resolveSolidObstacleContact(ctx, a, o, ct, 0, 0, 0.78, pass);
            }
          }
        }
      }
    }

    // Finish Line Crossing -> Record Exact Time & Begin Natural Coasting (Still Physically Pushable!)
    if (a.s >= LENGTH) {
      a.done = ctx.raceTime - dt + ((LENGTH - last) / Math.max(1e-6, a.s - last)) * dt;
      a.coastDecel = true;
      a.boost = a.miniBoost = a.driftCharge = a.drifting = 0;
      a.status = '완주!';
      a.statusUntil = ctx.raceTime + 1.4;
      crossings.push(a);
    }
  }

  // =========================================================================
  // v6.0 REQUIREMENT #3: 5-PASS REAL-WORLD KART-TO-KART RIGID-BODY PHYSICS!
  // Works BOTH mid-race AND post-finish — rear-ending a stopped finisher shoves it forward!
  // =========================================================================
  const isIceTrack = !!course.iceSurface || course.grip <= 0.45;
  const carRestitution = isIceTrack ? 0.84 : 0.72;

  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < racers.length; i++) {
      const a = racers[i];
      if (a.roll || a.tornadoTrap) continue;
      const sizeA = bodySize(a.s, racers.length);
      const halfWa = 1.15 * sizeA;
      const halfLa = 1.90 * sizeA;

      for (let j = i + 1; j < racers.length; j++) {
        const b = racers[j];
        if (b.roll || b.tornadoTrap) continue;
        if (Math.abs(a.y - b.y) > 1.15) continue;

        const sizeB = bodySize(b.s, racers.length);
        const halfWb = 1.15 * sizeB;
        const halfLb = 1.90 * sizeB;

        const dx = a.x - b.x;
        const dz = a.s - b.s;
        const sumW = halfWa + halfWb;
        const sumL = halfLa + halfLb;

        const overlapX = sumW - Math.abs(dx);
        const overlapS = sumL - Math.abs(dz);
        if (overlapX <= 0 || overlapS <= 0) continue;

        // Minimum Penetration Axis (Side-by-Side X vs Nose-to-Tail S!)
        const sideHit = overlapX < overlapS * 0.90;
        const nx = sideHit ? (dx === 0 ? (a.i < b.i ? -1 : 1) : Math.sign(dx)) : 0;
        const nz = sideHit ? 0 : (dz === 0 ? (a.i < b.i ? -1 : 1) : Math.sign(dz));
        const pen = (sideHit ? overlapX : overlapS) + 0.018;

        // Real equal-mass dynamic bodies (finished cars remain 100% pushable!)
        const invA = tyreStop(a) ? 0.65 : 1.0;
        const invB = tyreStop(b) ? 0.65 : 1.0;
        const invSum = invA + invB;

        // 1) Full rigid-body positional separation (both active & finished cars move apart!)
        a.x += nx * pen * (invA / invSum);
        b.x -= nx * pen * (invB / invSum);
        const aMinS = a.done > 0 ? LENGTH + 0.05 : -8;
        const aMaxS = a.done > 0 ? LENGTH + 26.2 : LENGTH - 0.001;
        const bMinS = b.done > 0 ? LENGTH + 0.05 : -8;
        const bMaxS = b.done > 0 ? LENGTH + 26.2 : LENGTH - 0.001;
        a.s = clamp(a.s + nz * pen * (invA / invSum), aMinS, aMaxS);
        b.s = clamp(b.s - nz * pen * (invB / invSum), bMinS, bMaxS);

        // 2) Real Newton's 3rd Law Elastic Momentum Transfer + Authentic Rear-End Forward Shove & Fishtail Wobble!
        if (pass === 0) {
          const rvx = a.vx - b.vx;
          const rvz = a.v - b.v;
          const relVn = rvx * nx + rvz * nz;

          if (relVn < 0) {
            const jImp = (-(1 + carRestitution) * relVn) / invSum;
            const severity = Math.abs(relVn);
            const preAv = a.v;
            const preBv = b.v;

            a.vx = clamp(a.vx + nx * jImp * invA, -11.5, 11.5);
            b.vx = clamp(b.vx - nx * jImp * invB, -11.5, 11.5);
            if (a.guard <= ctx.raceTime || a.done > 0) {
              a.v = clamp(a.v + nz * jImp * invA, a.done > 0 ? -4.5 : a.reverse ? -5.5 : -2.5, 26);
            }
            if (b.guard <= ctx.raceTime || b.done > 0) {
              b.v = clamp(b.v - nz * jImp * invB, b.done > 0 ? -4.5 : b.reverse ? -5.5 : -2.5, 26);
            }

            if (!sideHit) {
              // v6.9 REAR-END IMPACT:
              // - Rear car (back): visibly wobbles side-to-side while decelerating!
              // - Front car (front): minimal wobble, crisp elastic forward launch/shove!
              const back = a.s < b.s ? a : b;
              const front = back === a ? b : a;
              const preBackV = back === a ? preAv : preBv;
              const preFrontV = front === a ? preAv : preBv;

              // Front car: snappy forward spring launch with minimal wobble!
              const forwardLaunch = clamp(
                Math.max(front.v + 2.0, preFrontV + 3.4 + severity * 0.72, preBackV + 2.4),
                4.6,
                24.0,
              );
              front.v = forwardLaunch;
              if (front.y < 0.08 && severity > 1.2) {
                front.vy = Math.max(front.vy, clamp(1.0 + severity * 0.2, 1.0, 2.0));
              }

              // Rear car: pronounced deceleration + loses boost!
              back.v = clamp(Math.min(back.v, Math.max(1.4, preFrontV * 0.62)), -2.5, 18);
              back.boost = 0;
              back.miniBoost = 0;
              if (!back.done) {
                back.drag = Math.max(back.drag, clamp(0.45 + severity * 0.08, 0.45, 0.85));
              }

              if (front.done > 0) {
                // Parked/coasting finisher slides cleanly straight forward!
                front.recoil = Math.max(front.recoil, clamp(0.42 + severity * 0.06, 0.42, 0.68));
                front.coastDecel = true;
              } else {
                // Mid-race front car keeps throttle ON + crisp forward launch carry!
                front.recoil = 0;
                front.miniBoost = Math.max(front.miniBoost, clamp(0.32 + severity * 0.055, 0.32, 0.56));
              }
              if (severity > 0.8) {
                back.recoil = Math.max(back.recoil, clamp(0.24 + severity * 0.04, 0.24, 0.42));
              }

              // Strong fishtail wobble on REAR car; greatly reduced wobble on FRONT car!
              const off = clamp((front.x - back.x) / Math.max(0.2, sumW), -1, 1);
              const wobbleDir = Math.abs(off) > 0.08 ? Math.sign(off) : back.i % 2 === 0 ? 1 : -1;
              // Tiny straight-tracking nudge for front car
              front.vx = clamp(front.vx + wobbleDir * clamp(0.35 + severity * 0.09, 0.35, 1.05), -11.5, 11.5);
              front.slide = front.slideMax = Math.max(front.slide, clamp(0.12 + severity * 0.02, 0.12, 0.22));
              front.skid = wobbleDir;
              front.hit = Math.max(front.hit, clamp(0.22 + severity * 0.03, 0.22, 0.34));

              // Vivid fishtail wobble + sideways shudder for rear car while decelerating!
              back.vx = clamp(back.vx - wobbleDir * clamp(1.8 + severity * 0.44, 1.8, 4.8), -11.5, 11.5);
              back.slide = back.slideMax = Math.max(back.slide, clamp(0.62 + severity * 0.10, 0.62, 1.05));
              back.skid = -wobbleDir;
              back.hit = Math.max(back.hit, clamp(0.85 + severity * 0.14, 0.85, 1.30));
              // Rear car deliberately steers A or B around the front car after recoil; front car launches straight!
              front.steerTimer = 0;
              front.steerDir = 0;
              if (!back.done && severity > 1.2) {
                triggerAvoidSteer(back, pickAvoidSteerDir(course, back, front.x, 1.05, -wobbleDir), 0.42);
              }

              if (severity > 1.0 && Math.min(a.s, b.s) > 6) {
                front.status = front.done > 0 ? '후방 추돌 밀림!' : '앞으로 튕김!';
                front.statusUntil = ctx.raceTime + 0.85;
                if (!back.done) {
                  back.status = '추돌 흔들림 · 감속!';
                  back.statusUntil = ctx.raceTime + 0.9;
                }
              }
            } else if (severity > 1.1) {
              // Side-by-side rub: preserve crisp lateral separation via brief recoil
              const rec = clamp(severity * 0.042, 0.16, 0.34);
              a.recoil = Math.max(a.recoil, rec);
              b.recoil = Math.max(b.recoil, rec);
            }

            if (severity > 1.15 && Math.min(a.s, b.s) > 4) {
              const hitPos = trackPoint(course, (a.x + b.x) * 0.5, (a.s + b.s) * 0.5, 0.45);
              if (a.bodyCool <= ctx.raceTime || b.bodyCool <= ctx.raceTime) {
                const coolDur = severity > 3.5 ? 0.52 : 0.36;
                a.bodyCool = Math.max(a.bodyCool, ctx.raceTime + coolDur);
                b.bodyCool = Math.max(b.bodyCool, ctx.raceTime + coolDur);
                if (sideHit) {
                  a.hit = Math.max(a.hit, clamp(severity * 0.16, 0.35, 0.95));
                  b.hit = Math.max(b.hit, clamp(severity * 0.16, 0.35, 0.95));
                }
                particles.emitBurst(hitPos, isIceTrack ? '#aef4ff' : '#ffd65c', severity > 3.2 ? 14 : 8, 5.2, 'spark');
                if (severity > 3.2) particles.emitShockwave(hitPos, '#ffbe44');
                const heroHit = isHero(ctx, a) || isHero(ctx, b);
                cb.onSfx('bodyBump', clamp(severity * 0.19, 0.48, 0.95), heroHit);
                if (heroHit && severity > 3.0) cb.onImpactShake(0.18, 'hit');
              }

              // Visible rear-end shove callout on hard impacts!
              if (!sideHit && severity > 2.8 && Math.min(a.s, b.s) > 12) {
                const back = a.s < b.s ? a : b;
                const front = back === a ? b : a;
                if (front.done > 0) {
                  front.coastDecel = true;
                  front.status = '후방 추돌 밀림!';
                  front.statusUntil = ctx.raceTime + 0.95;
                } else if (level && !back.done && back.v > 2.5) {
                  cb.onSideCut('impact', back, front);
                  announce(ctx, back, '추돌 흔들림 · 감속!', 'alarm');
                }
              }
            }
          }
        }
      }
    }
  }

  // Final post-collision wall & solid-obstacle containment so cars NEVER get shoved through walls or obstacles!
  for (const a of racers) {
    if (!a.tornadoTrap && !tyreStop(a)) {
      constrainLane(ctx, a, dt);
      if (!a.done && !a.roll && !(ctx.raceTime < a.safeUntil && a.y > 0.35)) {
        const size = bodySize(a.s, racers.length);
        const halfW = 1.12 * size;
        const halfL = 1.85 * size;
        for (const o of obstacles) {
          if (o.kind === 'V') {
            resolveReverseGateContact(ctx, a, o, halfW, halfL, 0);
            continue;
          }
          if (o.kind !== 'P' && o.kind !== 'B' && o.kind !== 'G') continue;
          if (Math.abs(a.s - o.s) > o.r + halfL + 1.0 || a.y > 1.65) continue;
          const ox = trapX(o, ctx.raceTime, course.id);
          const ct = boxCircleContact(a.x, a.s, halfW, halfL, ox, o.s, o.r);
          if (ct) resolveSolidObstacleContact(ctx, a, o, ct, 0, 0, 0.72, 1);
        }
      }
      // Unified tack puncture check AFTER all movement, obstacle rebounds, reverse, tornado blowback & car-to-car shoves!
      checkTackCollisions(ctx, a);
    }
    repairTyres(ctx, a, dt);
  }

  ctx.finishers.push(...crossings.sort((u, v) => u.done - v.done));
  ctx.order = racers
    .slice()
    .sort((u, v) => (u.done && v.done ? u.done - v.done : u.done ? -1 : v.done ? 1 : v.s - u.s));

  if (level && !ctx.shieldOwner) {
    const winner = firstGate || (ctx.order[0]?.s >= GATE_AT ? ctx.order[0] : null);
    if (winner) {
      ctx.shieldOwner = winner;
      winner.shield = true;
      cb.onShieldAwarded(winner);
      announce(ctx, winner, '선착순 방어막 획득!', 'electric', true, true);
    }
  }

  cb.onWatchBattles(priorOrder, crossings);
  cb.onRaceCalls(prevLeader, crossings);

  if (ctx.finishers.length > 0 && ctx.finishers.length === racers.length) {
    cb.onAllFinished();
  }
}
