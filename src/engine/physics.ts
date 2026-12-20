import type {
  CourseConfig,
  ObstacleEntity,
  PadEntity,
  RacerState,
  SkillLevel,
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
  trackBank,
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

// =========================================================================
// REFINED DIVIDER (칸막이) COLLISION: Nose impact vs Side Wall-Grinding
// =========================================================================
function handleDividerCollision(ctx: PhysicsContext, a: RacerState, room: number, dt: number) {
  const { course, raceTime, particles, cb } = ctx;
  const d = dividerAt(course, a.s, 1.25);
  if (!d) {
    a.divider = null;
    return;
  }

  const gap = room + WALL_RADIUS - 0.08;

  // 1) Nose / Front-Tip Impact
  if (a.divider !== d) {
    let bestChannel = 0;
    let hitNose = false;
    let noseX = 0;
    let pushDir = 1;

    for (let j = 1; j < d.lanes; j++) {
      const wx = dividerX(course, d, Math.max(d.start, a.s), j);
      const dist = a.x - wx;
      if (Math.abs(dist) < gap * 0.92 && a.s >= d.start - 0.85 && a.s <= d.start + 0.85 && a.y < 0.75) {
        hitNose = true;
        noseX = wx;
        const preferRight = Math.abs(dist) > 0.06 ? dist > 0 : a.vx >= 0;
        pushDir = preferRight ? 1 : -1;
        bestChannel = preferRight ? j : j - 1;
        break;
      }
      if (a.x > wx) bestChannel = j;
    }

    a.divider = d;
    a.channel = clamp(bestChannel, 0, d.lanes - 1);

    if (hitNose && !a.roll && !a.reverse && a.v > 1.5) {
      a.x = noseX + pushDir * (gap + 0.06);
      a.vx = pushDir * clamp(Math.abs(a.vx) * 0.65 + 4.2, 3.6, 6.8);
      a.v = Math.max(2.6, a.v * 0.62);
      a.hit = Math.max(a.hit, 0.72);
      a.recoil = 0.08;
      a.wallContact = d;
      a.wallCool = raceTime + 0.4;
      a.wallGrind = 0.25;
      a.wallGrindSide = -pushDir;
      const p = trackPoint(course, noseX, d.start, 0.45);
      particles.emitBurst(p, '#ffcc44', 14, 6.0, 'spark');
      particles.emitShockwave(p, '#ffaa2b');
      if (isHero(ctx, a)) {
        cb.onSfx('wallHit', 0.9, true);
        cb.onImpactShake(0.24, 'hit');
      }
      announce(ctx, a, '칸막이 선단 충돌!', 'alarm', false, true);
      return;
    }
  }

  // 2) Side Wall-Grinding (Normal / Tangent Decomposition)
  const approach = Math.min(a.s - d.start, d.end - a.s);
  const effGap = gap * smooth(clamp(1 + approach / 1.1, 0, 1));
  const leftWallIdx = a.channel > 0 ? a.channel : -1;
  const rightWallIdx = a.channel < d.lanes - 1 ? a.channel + 1 : -1;

  const lo = leftWallIdx > 0 ? dividerX(course, d, a.s, leftWallIdx) + effGap : -Infinity;
  const hi = rightWallIdx > 0 ? dividerX(course, d, a.s, rightWallIdx) - effGap : Infinity;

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

    // Requirement #6: Pinball Funnel Wall Rebound right before tiny finish gate!
    if (course.pinballFinish && !a.done && a.s > LENGTH - 18 && a.s < LENGTH - 0.6 && a.v > 3.5 && a.pinballBounces < 3) {
      a.pinballBounces++;
      a.v = -clamp(5.2 + a.v * 0.45, 5.5, 9.5);
      a.recoil = 0.14;
      a.vx = dir * (4.2 + Math.random() * 2.2);
      a.hit = 0.85;
      const p = trackPoint(course, a.x, a.s, 0.42);
      particles.emitBurst(p, '#ff48a4', 14, 6.2, 'spark');
      particles.emitShockwave(p, '#ff48a4');
      cb.onSfx('pinBounce', 0.9, isHero(ctx, a));
      announce(ctx, a, '핀볼 깔때기 튕김!', 'alarm', false, true);
      return;
    }

    a.vx = dir * clamp(Math.abs(a.vx) * 0.62, 1.1, 5.0);
    a.v *= 0.96;
    if (a.v > 4 && Math.random() < 0.42) {
      particles.emitDirectionalSparks(trackPoint(course, a.x, a.s, 0.35), dir, -0.7, '#ffcf5c', 2);
      if (isHero(ctx, a) && ctx.raceTime >= a.wallCool) {
        a.wallCool = ctx.raceTime + 0.5;
        cb.onSfx('wallScrape', 0.5, true);
      }
    }
  }
}

// =========================================================================
// REFINED OBSTACLE IMPACTS
// =========================================================================
function startReverse(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity) {
  a.cool.set(o, Infinity);
  a.reverse = 3.0;
  a.drag = a.slide = a.boost = a.miniBoost = a.hit = a.recoil = a.y = a.vy = a.vx = a.draft = a.driftCharge = 0;
  a.v = -4.8;
  a.reboundRow = null;
  a.vaulted = false;
  const pos = trackPoint(ctx.course, a.x, a.s, 0.45);
  ctx.particles.emitBurst(pos, '#ff4d79', 16, 6.2, 'spark');
  ctx.particles.emitShockwave(pos, '#ff4d79');
  ctx.cb.onSfx('reverse', 0.95, isHero(ctx, a));
  announce(ctx, a, '3초 강제 후진!', 'alarm', false, true);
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

function tyreOnTack(ctx: PhysicsContext, a: RacerState, dx: number, dz: number): { side: number; bit: number } | null {
  const size = bodySize(a.s, ctx.racers.length);
  const wHalf = 0.96 * size;
  const zHalf = 1.08 * size;
  const hitR = 0.46 + 0.24 * size;
  const candidates: { side: number; bit: number; d: number }[] = [];
  let bitIdx = 0;
  for (const side of [-1, 1]) {
    for (const zOff of [-zHalf, zHalf]) {
      const bit = 1 << bitIdx++;
      if (a.flatMask & bit) continue;
      const d = Math.hypot(dx + side * wHalf, dz + zOff);
      if (d < hitR) candidates.push({ side, bit, d });
    }
  }
  candidates.sort((u, v) => u.d - v.d);
  return candidates[0] || null;
}

function puncture(ctx: PhysicsContext, a: RacerState, o: ObstacleEntity, w: { side: number; bit: number }) {
  if (blockedByShield(ctx, a)) {
    a.cool.set(o, Infinity);
    return;
  }
  a.cool.set(o, Infinity);
  a.flatMask |= w.bit;
  const hadLeft = !!(a.flatMask & 3);
  const hadRight = !!(a.flatMask & 12);
  const pos = trackPoint(ctx.course, a.x + w.side * 0.7, a.s, 0.25);
  ctx.particles.emitBurst(pos, '#d8ff5c', 12, 5.2, 'spark');
  ctx.particles.emitBurst(pos, '#5a6368', 8, 2.8, 'smoke');
  ctx.cb.onSfx('puncture', 0.85, isHero(ctx, a));

  if (hadLeft && hadRight) {
    a.flat = 3.0;
    a.flatSide = 0;
    a.v = 0;
    a.vx = 0;
    a.boost = a.miniBoost = a.driftCharge = 0;
    a.hit = 1.0;
    announce(ctx, a, '양쪽 타이어 펑크! 3초 피트스톱', 'alarm', false, true);
    ctx.cb.onSideCut('impact', a);
    if (isHero(ctx, a)) ctx.cb.onImpactShake(0.28, 'hit');
  } else {
    if (!a.flat) a.flat = 3.0;
    a.flatSide = w.side;
    a.hit = 0.72;
    a.boost = 0;
    announce(ctx, a, w.side < 0 ? '좌측 펑크! 3초 쏠림' : '우측 펑크! 3초 쏠림', 'alarm', false, true);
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

function handleObstacleHit(
  ctx: PhysicsContext,
  a: RacerState,
  o: ObstacleEntity,
  dx: number,
  dz: number,
  overlap: number,
  leverArm = 0,
) {
  if (blockedByShield(ctx, a)) {
    a.cool.set(o, Infinity);
    return;
  }
  if (o.kind === 'V') {
    startReverse(ctx, a, o);
    return;
  }

  const { level, course, particles, cb, raceTime } = ctx;
  const dir = dx === 0 ? (a.vx >= 0 ? 1 : -1) : Math.sign(dx);
  const hitPos = trackPoint(course, a.x, a.s, a.y + 0.48);
  const hero = isHero(ctx, a);
  const inPinballEnd = !!course.pinballFinish && a.s > LENGTH - 26;

  a.slide = a.boost = a.miniBoost = a.driftCharge = 0;
  a.drifting = 0;
  a.hit = 1.18;
  a.cool.set(o, 0.88);

  if (o.kind === 'R') {
    const theta = wheelAngle(o, raceTime);
    const tangX = -sin(theta) * o.spin * Math.max(0.9, Math.abs(leverArm));
    const tangZ = -cos(theta) * o.spin * Math.max(0.9, Math.abs(leverArm));
    a.vx = clamp(dir * 4.5 + tangX * 1.45, -10.5, 10.5);
    a.x += dir * (overlap + 0.16);
    if (level > 0 || a.s > LENGTH - 48) {
      const strength = Math.max(1, level);
      a.v = clamp(tangZ * 0.75 - [0, 4.8, 6.8, 8.6][strength], -11, 2);
      a.recoil = 0.14 + 0.03 * strength;
      a.vy = 6.0;
      a.spinOut = 0.52;
      a.spinDir = Math.sign(o.spin) || dir;
      a.safeUntil = raceTime + 0.76;
      a.reboundRow = o.s;
      a.vaulted = false;
      announce(ctx, a, '회전봉 강타 스핀!', 'alarm', false, true);
    } else {
      a.v = Math.max(2.6, a.v * 0.55);
      a.vy = 3.4;
      a.drag = 0.45;
      announce(ctx, a, '회전봉 충돌', 'alarm');
    }
    particles.emitBurst(hitPos, '#ff6836', 18, 7.2, 'spark');
    particles.emitShockwave(hitPos, '#ff8d3b');
    cb.onSfx('crashHeavy', 0.9, hero);
  } else if (o.kind === 'B' || o.kind === 'G') {
    const nLen = Math.hypot(dx, dz) || 1;
    const nx = dx / nLen;
    a.vx = nx * (5.8 + level * 1.2);
    a.x += dir * (overlap + 0.16);
    if (level > 0 || inPinballEnd) {
      // Extra-strong pinball knockback on Pinball Finale maps!
      const pinMul = inPinballEnd && a.pinballBounces < 3 ? 1.32 : 1.0;
      if (inPinballEnd) a.pinballBounces++;
      const strength = Math.max(1, level);
      a.v = -[0, 5.4, 7.6, 9.5][strength] * pinMul;
      a.recoil = 0.13 + 0.03 * strength;
      a.vy = 5.4;
      a.spinOut = 0.45;
      a.spinDir = dir;
      a.safeUntil = raceTime + 0.74;
      a.reboundRow = inPinballEnd ? null : o.s;
      a.vaulted = false;
      announce(ctx, a, inPinballEnd ? '핀볼 범퍼 역튕김!' : o.kind === 'G' ? '결승 게이트 강타!' : '범퍼 탄성 튕김!', 'alarm', false, true);
    } else {
      a.v = Math.max(2.5, a.v * 0.52);
      a.vy = 3.2;
      a.drag = 0.5;
      announce(ctx, a, '범퍼 충돌', 'alarm');
    }
    particles.emitBurst(hitPos, inPinballEnd ? '#ff48a4' : '#ffdd55', 18, 7.0, 'spark');
    particles.emitShockwave(hitPos, inPinballEnd ? '#ff48a4' : '#ff5640');
    cb.onSfx('crashHeavy', 0.85, hero);
  } else {
    // Pinball Pin ('P')
    a.vx = dir * (5.2 + Math.abs(dx) * 2.1);
    a.x += dir * (overlap + 0.12);
    if (inPinballEnd && a.pinballBounces < 3) {
      a.pinballBounces++;
      a.v = -5.6;
      a.recoil = 0.12;
      announce(ctx, a, '핀볼 핀 튕김!', 'attack', false, true);
    } else {
      a.v = Math.max(3.6, a.v * [0.76, 0.72, 0.62, 0.52][level]);
      a.drag = [0, 0.3, 0.48, 0.68][level];
      announce(ctx, a, '핀볼 튕김!', 'attack');
    }
    a.vy = 2.6;
    a.safeUntil = raceTime + 0.36;
    particles.emitBurst(hitPos, '#8cf5ff', 10, 5.2, 'spark');
    cb.onSfx('pinBounce', 0.75, hero);
  }

  cb.onSideCut('impact', a);
  if (hero) cb.onImpactShake(0.28, 'hit');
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
    const add = [0, 2.8, 5.4, 8.6][ctx.level];
    const dur = [0, 1.05, 1.35, 1.65][ctx.level];
    a.v = Math.min(25, a.v + add);
    a.boost = Math.max(a.boost, dur);
    a.drag = 0;
    ctx.particles.emitShockwave(pos, '#3fffe0');
    ctx.particles.emitBurst(pos, '#68f8ff', 12, 6.0, 'spark');
    ctx.cb.onSfx('boost', 0.85, hero);
    announce(ctx, a, '니트로 부스터!', 'attack');
    if (hero) {
      ctx.cb.onImpactShake(0.2, 'boost');
      if (a === prevLeader) ctx.cb.onMoment('니트로 부스터');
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
    const nextRow = ctx.course.rows.find(([s]) => s > a.s + 5)?.[0] ?? Math.min(LENGTH - 12, a.s + 22);
    a.charge = nextRow;
    a.charged = true;
    ctx.particles.emitShockwave(pos, '#5fffe5');
    ctx.cb.onSfx('boost', 0.75, hero);
    announce(ctx, a, '360° 로스터 장착!', 'electric');
  }
}

function roll360(ctx: PhysicsContext, a: RacerState): boolean {
  if (a.roll) {
    const r = a.roll;
    a.spinProgress = clamp((a.s - r.startS) / Math.max(0.1, r.endS - r.startS), 0, 1);
    a.y = r.height * sin(PI * a.spinProgress);
    a.x = r.startX + (r.endX - r.startX) * smooth(a.spinProgress);
    if (a.spinProgress >= 1) {
      a.roll = null;
      a.y = 0;
      a.vy = 0;
      a.miniBoost = 0.8;
      ctx.particles.emitShockwave(trackPoint(ctx.course, a.x, a.s, 0.2), '#5fffe5');
    }
    return true;
  }
  if (a.charge !== null && a.s >= a.charge - 4.2) {
    const targetS = Math.min(LENGTH - 4, a.charge + 5.6);
    a.roll = { startS: a.s, endS: targetS, startX: a.x, endX: a.x * 0.5, height: 3.15 };
    a.charge = null;
    a.spinProgress = 0;
    a.v = Math.max(a.v, 14.2);
    const groundPos = trackPoint(ctx.course, a.x, a.s, 0.08);
    ctx.particles.emitThrusterCloud(groundPos, 18, 5.4);
    ctx.particles.emitShockwave(groundPos, '#b5f4ff');
    ctx.cb.onSfx('roster', 0.85, isHero(ctx, a));
    announce(ctx, a, '360° 로스터 도약!', 'electric', true, true);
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
    if (level && a.s > LENGTH * 0.45 && behind > 4.5) {
      const bonus = clamp(behind * 0.085, 0, 2.4) * [0, 0.7, 1, 1.25][level];
      a.v += bonus * dt;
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
    // REQUIREMENT #1 + P1 FIX: SMOOTH POST-FINISH COASTING INTO F1 PARC FERME GRID (NO OVERLAP!)
    // =========================================================================
    if (a.done > 0) {
      if (a.v > 0.05 || a.y > 0 || a.coastDecel) {
        const rankIdx = Math.max(0, ctx.finishers.indexOf(a));
        const parkRow = Math.floor(rankIdx / 5);
        const parkCol = rankIdx % 5;
        const targetS = LENGTH + 5.2 + parkRow * 4.4;
        const parkX = (parkCol - 2) * 1.28;
        const distLeft = targetS - a.s;

        a.boost = a.miniBoost = a.driftCharge = a.drifting = a.spinOut = a.hit = 0;
        if (distLeft > 0.15) {
          // Smoothly cruise & brake down to exact assigned row/column parking slot!
          const desiredV = clamp(distLeft * 1.85, 0.3, 14);
          a.v += (desiredV - a.v) * Math.min(1, dt * 4.2);
          a.coastDecel = a.v > 0.35;
        } else {
          a.v *= Math.exp(-6.5 * dt);
          a.coastDecel = a.v > 0.25;
        }
        a.vx += ((parkX - a.x) * 3.6 - a.vx * 4.5) * dt;
        a.s = Math.min(LENGTH + 26, a.s + a.v * dt);
        a.x += a.vx * dt;
        a.wheelAngle += (a.v * dt) / (0.365 * bodySize(LENGTH, racers.length));
        a.vy -= 22 * dt;
        a.y = Math.max(0, a.y + a.vy * dt);
        if (!a.y) a.vy = 0;
        constrainLane(ctx, a, dt);
        if (distLeft <= 0.2 && a.v <= 0.12 && a.y === 0) {
          a.v = 0;
          a.vx = 0;
          a.coastDecel = false;
        }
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

    if (tyreStop(a)) continue;
    if (a.reverse > 0) {
      backUp(ctx, a, dt);
      a.statusUntil = ctx.raceTime + 0.5;
      continue;
    }
    if (a.stun > 0) {
      a.stun = Math.max(0, a.stun - dt);
      continue;
    }

    const baseSpeed =
      (10.6 + 1.65 * sin(a.seed + ctx.raceTime * 1.75) - 4.1 * trackSlope(course, a.s)) *
      (a.drag > 0 ? 0.54 : 1) *
      (a.spinOut > 0 ? 0.62 : 1);
    const boostTarget = a.boost > 0 ? baseSpeed + 6.4 : a.miniBoost > 0 ? baseSpeed + 3.8 : baseSpeed;
    if (!a.recoil) {
      a.v += (boostTarget - a.v) * dt * (a.boost > 0 || a.miniBoost > 0 ? 2.4 : 1.45);
    }

    const bend = trackTurn(course, a.s);
    const bankForce = trackBank(course, a.s) * 28;
    const gripDamp = 1.15 * course.grip;
    a.vx += clamp(ctx.raceTime, 0, 1) * (4.1 * sin(ctx.raceTime * 2.15 + a.seed) - bankForce - a.vx * gripDamp) * dt;

    // Anti-deadlock subtle centering aid in Pinball Finale after 3 bounces so every racer can finish!
    if (course.pinballFinish && a.s > LENGTH - 16 && a.pinballBounces >= 3) {
      a.vx += (-a.x * 2.6 - a.vx * 1.8) * dt;
    }

    // KartRider Corner Drift Charge & Mini-Boost ("순간 부스터")
    const sharpTurn = Math.abs(bend) > 0.24 && a.v > 8.0 && a.y < 0.1 && !a.roll && a.spinOut <= 0 && !a.flat;
    if (sharpTurn) {
      a.drifting = Math.sign(bend);
      a.driftCharge = Math.min(1, a.driftCharge + dt * 0.74 * course.driftBonus);
      if (Math.random() < 0.34) {
        const sparkCol = a.driftCharge > 0.65 ? '#ff9d2e' : '#4ceeff';
        particles.emitDirectionalSparks(trackPoint(course, a.x - a.drifting * 0.55, a.s - 0.8, 0.18), -a.drifting * 0.6, -1, sparkCol, 2);
        if (isHero(ctx, a) && a.driftCharge > 0.35 && Math.random() < 0.08) {
          cb.onSfx('drift', 0.4, true);
        }
      }
    } else {
      if (a.drifting !== 0 && a.driftCharge >= 0.62 && !a.boost) {
        a.miniBoost = 0.85;
        a.v = Math.min(24, a.v + 3.6 * course.driftBonus);
        const pos = trackPoint(course, a.x, a.s, 0.35);
        particles.emitShockwave(pos, '#ffad33');
        if (isHero(ctx, a)) {
          cb.onSfx('miniBoost', 0.75, true);
          cb.onImpactShake(0.14, 'boost');
        }
        announce(ctx, a, '드리프트 순간 부스터!', 'attack');
      }
      a.drifting = 0;
      a.driftCharge = Math.max(0, a.driftCharge - dt * 1.4);
    }

    if (a.flatSide && a.v > 0 && a.y < 0.14 && !a.roll) {
      a.vx += (a.flatSide * (3.65 + 0.52 * sin(14 * ctx.raceTime)) - a.vx) * (1 - Math.exp(-6.5 * dt));
      a.v *= 1 - 0.38 * dt;
      if (Math.random() < 0.22) {
        particles.emitDirectionalSparks(trackPoint(course, a.x + a.flatSide * 0.7, a.s, 0.16), a.flatSide * 0.5, -0.9, '#ffbb3b', 2);
      }
    }

    a.x += a.vx * dt;
    a.s += a.v * dt;
    constrainLane(ctx, a, dt);
    a.wheelAngle += (a.v * dt) / (0.365 * bodySize(a.s, racers.length));

    if (a.reboundRow !== null && a.v > 0 && !a.vaulted && a.s >= a.reboundRow - 3.35) {
      a.vaulted = true;
      a.y = Math.max(0.32, a.y);
      a.vy = 8.9;
      a.status = '회피 점프!';
      a.statusUntil = ctx.raceTime + 0.65;
      const gPos = trackPoint(course, a.x, a.s, 0.08);
      particles.emitThrusterCloud(gPos, 14, 4.6);
      particles.emitShockwave(gPos, '#c4f6ff');
      cb.onSfx('jump', 0.8, isHero(ctx, a));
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
      if (last < z && a.s >= z && Math.abs(a.x) < Math.min(trackWidth(course, z - 1.6), trackWidth(course, z), 4.6) - 0.44) {
        a.y = 0.34;
        a.vy = 7.45; // Higher SpaceX Cold-Gas Thruster Hover Jump!
        a.miniBoost = Math.max(a.miniBoost, 0.6);
        const gPos = trackPoint(course, a.x, a.s, 0.08);
        particles.emitThrusterCloud(gPos, 20, 5.8);
        particles.emitShockwave(gPos, '#c8f8ff');
        cb.onSfx('jump', 0.85, isHero(ctx, a));
        if (a === prevLeader) cb.onMoment('로켓 점프!');
      }
    }

    // Continuous SpaceX Cold-Gas Tarmac Vapor Plume & Side RCS Gas Trail while airborne!
    if ((a.y > 0.14 || a.roll) && Math.random() < 0.55) {
      const gPos = trackPoint(course, a.x, a.s, 0.08);
      particles.emitThrusterCloud(gPos, 3, 3.6);
      if (Math.random() < 0.5) {
        const fr = trackFrame(course, a.s);
        const sideDir = a.vx >= 0 ? -1 : 1;
        const sidePos = trackPoint(course, a.x + sideDir * 0.9, a.s, a.y + 0.35);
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

    // Obstacles (pure local curved track coordinates dx = a.x - ox, dz = a.s - os!)
    const size = bodySize(a.s, racers.length);
    if (!rolling && !a.stun && ctx.raceTime >= a.safeUntil) {
      for (const o of obstacles) {
        if (!level && (o.kind === 'V' || o.kind === 'T')) continue;
        if (Math.abs(a.s - o.s) > o.reach + 2.1 || a.y > 1.18 || ctx.raceTime < (a.cool.get(o) || 0)) continue;
        let dx = a.x - trapX(o, ctx.raceTime, course.id);
        let dz = a.s - o.s;
        if (o.kind === 'T') {
          const w = tyreOnTack(ctx, a, dx, dz);
          if (w) puncture(ctx, a, o, w);
          if (tyreStop(a)) break;
          continue;
        }
        let lever = 0;
        if (o.kind === 'R') {
          const theta = wheelAngle(o, ctx.raceTime);
          const vx = cos(theta);
          const vz = -sin(theta);
          lever = clamp(dx * vx + dz * vz, -o.reach, o.reach);
          dx -= vx * lever;
          dz -= vz * lever;
        }
        const r = (o.kind === 'R' ? 0.32 : o.r) + size;
        const d = Math.hypot(dx, dz * 0.78);
        if (d < r && a.reboundRow !== o.s) {
          handleObstacleHit(ctx, a, o, dx, dz, r - d, lever);
          break;
        }
      }
    }

    // Finish Line Crossing -> Record Exact Time & Begin Smooth Coasting Deceleration!
    if (a.s >= LENGTH) {
      a.done = ctx.raceTime - dt + ((LENGTH - last) / Math.max(1e-6, a.s - last)) * dt;
      a.coastDecel = true;
      a.boost = a.miniBoost = a.driftCharge = a.drifting = 0;
      a.status = '완주!';
      a.statusUntil = ctx.raceTime + 1.4;
      crossings.push(a);
    }
  }

  // Kart-to-Kart Collisions (80% scaled!)
  for (let i = 0; i < racers.length; i++) {
    const a = racers[i];
    if (a.done || a.roll || a.reverse || tyreStop(a) || a.stun > 0) continue;
    for (let j = i + 1; j < racers.length; j++) {
      const b = racers[j];
      if (b.done || b.roll || b.reverse || tyreStop(b) || b.stun > 0) continue;
      if (Math.abs(a.s - b.s) > 2.6 || Math.abs(a.y - b.y) > 1.0) continue;
      const dx = a.x - b.x;
      const dz = a.s - b.s;
      const d = Math.hypot(dx, dz) || 0.001;
      const cosine = dz / d;
      const gap = ((bodySize(a.s, racers.length) + bodySize(b.s, racers.length)) * 1.01) / Math.sqrt(1 - 0.56 * cosine * cosine);
      if (d >= gap) continue;

      const nx = dx / d;
      const nz = dz / d;
      const push = (gap - d) * 0.52;
      a.x += nx * push;
      b.x -= nx * push;
      a.s = clamp(a.s + nz * push, 0, LENGTH - 0.0001);
      b.s = clamp(b.s - nz * push, 0, LENGTH - 0.0001);

      const impulse = Math.min(0, (a.vx - b.vx) * nx + (a.v - b.v) * nz) * 0.82;
      a.vx -= nx * impulse;
      b.vx += nx * impulse;

      if (level && impulse < -4.2 && Math.abs(nz) > 0.62 && Math.min(a.s, b.s) > 14) {
        const back = a.s < b.s ? a : b;
        if (back.safeUntil <= ctx.raceTime && back.bodyCool <= ctx.raceTime && back.v > 5) {
          back.bodyCool = ctx.raceTime + 1.75;
          if (!blockedByShield(ctx, back)) {
            back.v *= [1, 0.8, 0.66, 0.54][level];
            back.drag = 0.28 + 0.09 * level;
            back.boost = 0;
            back.hit = 0.52;
            particles.emitBurst(trackPoint(course, (a.x + b.x) * 0.5, (a.s + b.s) * 0.5, 0.4), '#ffd65c', 9, 4.2, 'spark');
            cb.onSfx('bodyBump', 0.6, isHero(ctx, back));
            cb.onSideCut('impact', back, back === a ? b : a);
            announce(ctx, back, '몸싸움 감속!', 'alarm');
          }
        }
      }
      if (a.v >= 0 && a.guard <= ctx.raceTime) a.v = clamp(a.v - nz * impulse, 1.8, 25);
      if (b.v >= 0 && b.guard <= ctx.raceTime) b.v = clamp(b.v + nz * impulse, 1.8, 25);
    }
  }

  for (const a of racers) {
    if (!a.done && !tyreStop(a)) constrainLane(ctx, a, dt);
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
