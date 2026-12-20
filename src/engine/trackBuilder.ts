import * as THREE from 'three';
import type { CourseConfig, ObstacleEntity, PadEntity, PadType } from '@/types/game';
import {
  LENGTH,
  WALL_RADIUS,
  dividerX,
  trackBank,
  trackCx,
  trackHeight,
  trackMedian,
  trackPoint,
  trackSlope,
  trackWidth,
} from './tracks';
import { SHARED_GEO, addGroup, addMesh, getMaterial, makeCanvasTexture } from './geometry';

const { sin, cos, PI } = Math;

export const ROTOR_SPECS: Record<'S' | 'M' | 'L', [number, number, string]> = {
  S: [1.34, 2.85, '#ff9130'],
  M: [2.28, 1.96, '#ff532f'],
  L: [3.79, 1.28, '#f02051'],
};

export const GATE_AT = 41.6; // 32 * 1.3

export interface BuiltTrackResult {
  obstacles: ObstacleEntity[];
  pads: PadEntity[];
  gate: THREE.Group;
  ownedResources: { dispose: () => void }[];
}

export function buildCourseTrack(
  course: CourseConfig,
  scene: THREE.Scene,
  trackGroup: THREE.Group,
  level: number,
  prevOwned: { dispose: () => void }[],
): BuiltTrackResult {
  for (const r of prevOwned) r.dispose();
  trackGroup.clear();

  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T): T => {
    owned.push(item);
    return item;
  };
  const decal = (t: THREE.Texture) =>
    keep(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));

  // Theme Sky Background Gradient + Fog
  const skyTex = keep(
    makeCanvasTexture(512, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, course.skyTop);
      g.addColorStop(0.65, course.skyBottom);
      g.addColorStop(1, course.fog);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      if (course.theme === 'cosmic' || course.theme === 'neon' || course.theme === 'grandprix') {
        for (let i = 0; i < 220; i++) {
          const x = Math.random() * w;
          const y = Math.random() * h * 0.72;
          const r = 0.6 + Math.random() * 1.6;
          c.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.65})`;
          c.beginPath();
          c.arc(x, y, r, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'village' || course.theme === 'ice') {
        // Soft sunlit clouds
        c.fillStyle = 'rgba(255,255,255,0.22)';
        for (let i = 0; i < 12; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 80 + Math.random() * 180, 40 + Math.random() * 65, 14 + Math.random() * 18, 0, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'volcano') {
        // Glowing ash embers
        for (let i = 0; i < 120; i++) {
          c.fillStyle = `rgba(255,${100 + Math.floor(Math.random() * 120)},30,${0.4 + Math.random() * 0.5})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.2, 0, PI * 2);
          c.fill();
        }
      }
    }),
  );
  scene.background = skyTex;
  scene.fog = new THREE.FogExp2(course.fog, course.theme === 'village' ? 0.0022 : 0.0038);

  // Ribbon builder helper
  const ribbon = (
    leftFn: (s: number) => number,
    rightFn: (s: number) => number,
    y: number | [number, number],
    material: THREE.Material | string,
    start = -8.34,
    end = LENGTH + 26,
    uvRepeat = 8,
  ) => {
    const steps = Math.max(24, Math.round((end - start) * 1.15));
    const v: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const y0 = Array.isArray(y) ? y[0] : y;
    const y1 = Array.isArray(y) ? y[1] : y;
    for (let i = 0; i <= steps; i++) {
      const s = start + ((end - start) * i) / steps;
      const a = trackPoint(course, leftFn(s), s, y0);
      const b = trackPoint(course, rightFn(s), s, y1);
      v.push(a.x, a.y, a.z, b.x, b.y, b.z);
      const vv = (i / steps) * uvRepeat;
      uv.push(0, vv, 1, vv);
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k, k - 1, k, k + 1, k - 1);
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, getMaterial(material));
    trackGroup.add(m);
    return m;
  };

  // KartRider-style asphalt road texture with crisp racing lines & edge curbs!
  const asphaltTex = keep(
    makeCanvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = course.trackColor;
      c.fillRect(0, 0, w, h);
      // Subtle surface grain
      c.fillStyle = 'rgba(255,255,255,0.04)';
      for (let i = 0; i < 400; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 6);
      // Center dashed racing stripe
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.fillRect(w * 0.485, 16, w * 0.03, 96);
      c.fillRect(w * 0.485, 144, w * 0.03, 96);
      // Side racing lane lines
      c.fillStyle = course.railColor + '88';
      c.fillRect(22, 0, 5, h);
      c.fillRect(w - 27, 0, 5, h);
      // KartRider Red/White or Themed Checker Curbs along both edges!
      for (let row = 0; row < 4; row++) {
        c.fillStyle = row % 2 === 0 ? course.curbA : course.curbB;
        c.fillRect(0, row * 64, 18, 64);
        c.fillRect(w - 18, row * 64, 18, 64);
      }
    }),
  );
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  const asphaltMat = keep(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: course.theme === 'ice' ? 0.18 : 0.56,
      metalness: course.theme === 'ice' ? 0.25 : 0.08,
      side: THREE.DoubleSide,
    }),
  );

  // Forked Road Assembly
  const darkSideMat = keep(new THREE.MeshBasicMaterial({ color: '#132030', side: THREE.DoubleSide }));
  let from = -8.34;
  for (const [begin, end] of course.forks) {
    ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, begin, 14);
    for (const k of [-1, 1]) {
      const inner = (s: number) => k * trackMedian(course, s);
      const outer = (s: number) => k * trackWidth(course, s);
      ribbon(k < 0 ? outer : inner, k < 0 ? inner : outer, 0, asphaltMat, begin, end, 12);
      ribbon(inner, inner, [-0.88, 0.42], darkSideMat, begin, end);
      const lip = (s: number) => k * (trackMedian(course, s) + 0.18);
      ribbon(k < 0 ? lip : inner, k < 0 ? inner : lip, 0.42, getMaterial(k < 0 ? '#2ce6df' : '#ffae49', false), begin, end);
    }
    from = end;
  }
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, LENGTH + 25, 14);

  // Guardrails & Glowing Neon Side Rails
  for (const k of [-1, 1]) {
    const wall = ribbon(
      (s) => k * trackWidth(course, s),
      (s) => k * trackWidth(course, s),
      [-0.75, 0.58],
      darkSideMat,
    );
    wall.userData.rail = k;
    const topRail = ribbon(
      (s) => k * trackWidth(course, s),
      (s) => k * (trackWidth(course, s) + 0.22),
      0.58,
      getMaterial(course.railColor, false),
    );
    topRail.userData.rail = k;
  }

  // Start Line & Finish Line Checkered Strips
  const checker = makeCanvasTexture(256, 64, (c, w, h) => {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 16; x++) {
        c.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#121822';
        c.fillRect(x * (w / 16), y * (h / 2), w / 16, h / 2);
      }
    }
  });
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.03, decal(checker), -1.1, 1.1, 1);
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.03, decal(checker), LENGTH - 1.4, LENGTH + 1.4, 1);

  // Start & Finish Grand Gantry Arches
  const buildGantry = (s: number, word: string, accent: string, isFinish: boolean) => {
    const w = trackWidth(course, s) + 0.5;
    const g = addGroup(trackGroup);
    g.position.copy(trackPoint(course, 0, s));
    if (isFinish) g.userData.finishPost = true;
    for (const k of [-1, 1]) {
      addMesh(g, SHARED_GEO.cube, '#182436', k * w, 2.7, 0, 0.5, 5.4, 0.5);
      addMesh(g, SHARED_GEO.cube, getMaterial(accent, false), k * w, 3.1, 0.28, 0.16, 4.4, 0.1);
    }
    const signTex = makeCanvasTexture(512, 96, (c, sw, sh) => {
      c.fillStyle = '#0d1626';
      c.fillRect(0, 0, sw, sh);
      c.strokeStyle = accent;
      c.lineWidth = 6;
      c.strokeRect(4, 4, sw - 8, sh - 8);
      c.fillStyle = '#ffffff';
      c.font = '900 54px "Arial Black", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(word, sw / 2, sh / 2 + 2);
    });
    const banner = addMesh(g, SHARED_GEO.cube, keep(new THREE.MeshBasicMaterial({ map: keep(signTex) })), 0, 5.1, 0, w * 2 + 0.8, 1.15, 0.36);
    banner.userData.finishPost = isFinish;
  };
  buildGantry(0.5, 'START · TESLARIDER', '#4ef5ff', false);
  buildGantry(LENGTH, 'FINISH · GOAL', '#ffdf46', true);

  // First-Pass Shield Gate
  const gate = addGroup(trackGroup);
  const gw = trackWidth(course, GATE_AT) + 0.2;
  gate.position.copy(trackPoint(course, 0, GATE_AT));
  for (const k of [-1, 1]) {
    addMesh(gate, SHARED_GEO.disk, '#182a3b', k * gw, 1.9, 0, 0.28, 3.8, 0.28);
    addMesh(gate, SHARED_GEO.disk, getMaterial('#5fffe5', false), k * gw, 3.85, 0, 0.34, 0.26, 0.34);
  }
  const gateBeam = addMesh(
    gate,
    SHARED_GEO.cube,
    keep(new THREE.MeshBasicMaterial({ color: '#58ffe8', transparent: true, opacity: 0.32 })),
    0,
    1.85,
    0,
    gw * 2,
    2.6,
    0.12,
  );
  gateBeam.position.y = 1.8;
  gate.visible = !!level;

  // Jump Ramps with Glowing Chevrons
  const rampTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#182436';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffdf46';
    c.lineWidth = 14;
    for (let y = 26; y <= 106; y += 36) {
      c.beginPath();
      c.moveTo(18, y + 18);
      c.lineTo(w / 2, y - 10);
      c.lineTo(w - 18, y + 18);
      c.stroke();
    }
  });
  const rampMat = keep(new THREE.MeshBasicMaterial({ map: keep(rampTex) }));
  for (const z of course.ramps) {
    const rw = Math.min(trackWidth(course, z - 1.6), trackWidth(course, z), 4.6) * 1.82;
    const r = addMesh(trackGroup, SHARED_GEO.cube, rampMat, 0, 0, 0, rw, 0.24, 3.8);
    r.position.copy(trackPoint(course, 0, z - 1.5, 0.36));
    r.rotation.order = 'YXZ';
    r.rotation.set(-0.24 - Math.atan(trackSlope(course, z)), 0, Math.atan(trackBank(course, z)));
  }

  // Curved Dividers (칸막이)
  const tapeTex = keep(
    makeCanvasTexture(96, 256, (c) => {
      c.fillStyle = '#152233';
      c.fillRect(0, 0, 96, 256);
      c.fillStyle = '#ffbc37';
      for (let y = -96; y < 340; y += 128) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(96, y + 56);
        c.lineTo(96, y + 122);
        c.lineTo(0, y + 66);
        c.fill();
      }
      c.fillStyle = '#fff5b8';
      c.fillRect(0, 0, 8, 256);
      c.fillRect(88, 0, 8, 256);
    }),
  );
  tapeTex.wrapT = THREE.RepeatWrapping;
  const divCap = keep(new THREE.MeshBasicMaterial({ map: tapeTex, side: THREE.DoubleSide }));
  const divBase = keep(new THREE.MeshBasicMaterial({ color: '#1b2631', side: THREE.DoubleSide }));
  const divBand = keep(new THREE.MeshBasicMaterial({ color: '#ffb944', side: THREE.DoubleSide }));

  for (const d of course.dividers) {
    for (let j = 1; j < d.lanes; j++) {
      const edge = (k: number) => (s: number) => dividerX(course, d, s, j) + k * WALL_RADIUS;
      ribbon(edge(-1), edge(1), 0.92, divCap, d.start, d.end, 2.5);
      for (const k of [-1, 1]) {
        const xFn = edge(k);
        ribbon(xFn, xFn, [-0.04, 0.92], divBase, d.start, d.end);
        const stripe = edge(k * 1.03);
        ribbon(stripe, stripe, [0.56, 0.76], divBand, d.start, d.end);
      }
      // Illuminated bumper nose posts at start & end of each divider
      for (const z of [d.start, d.end]) {
        const post = addGroup(trackGroup);
        post.position.copy(trackPoint(course, dividerX(course, d, z, j), z));
        addMesh(post, SHARED_GEO.disk, '#101d29', 0, 0.49, 0, 0.27, 0.98, 0.27);
        addMesh(post, SHARED_GEO.disk, getMaterial('#ffb031', false), 0, 0.64, 0, 0.29, 0.34, 0.29);
        addMesh(post, SHARED_GEO.disk, getMaterial('#fff7c0', false), 0, 1.0, 0, 0.24, 0.1, 0.24);
      }
    }
  }

  // Build Obstacles
  const obstacles: ObstacleEntity[] = [];
  for (const [s, kind, ...xs] of course.rows) {
    for (const x of xs) {
      const obj = addGroup(trackGroup);
      obj.position.copy(trackPoint(course, x, s));
      obj.rotation.order = 'ZXY';
      obj.rotation.set(-Math.atan(trackSlope(course, s)), 0, Math.atan(trackBank(course, s)));
      if (kind === 'P') {
        addMesh(obj, SHARED_GEO.disk, '#f3f7ff', 0, 0.66, 0, 0.44, 1.32, 0.44);
        addMesh(obj, SHARED_GEO.disk, getMaterial(course.trimColor, false), 0, 0.96, 0, 0.49, 0.26, 0.49);
        addMesh(obj, SHARED_GEO.sphere, '#ffffff', 0, 1.38, 0, 0.44, 0.44, 0.44);
        obstacles.push({ kind: 'P', s, x, r: 0.56, reach: 0.56, spin: 0, phase: 0, obj });
      } else if (kind === 'B') {
        addMesh(obj, SHARED_GEO.disk, '#192537', 0, 0.56, 0, 1.12, 1.12, 1.12);
        addMesh(obj, SHARED_GEO.disk, getMaterial('#ff5640', false), 0, 0.72, 0, 1.18, 0.34, 1.18);
        addMesh(obj, SHARED_GEO.disk, getMaterial('#ffdf5c', false), 0, 1.14, 0, 0.76, 0.12, 0.76);
        obstacles.push({ kind: 'B', s, x, r: 1.18, reach: 1.18, spin: 0, phase: 0, obj });
      } else {
        const [reach, spin, col] = ROTOR_SPECS[kind];
        addMesh(obj, SHARED_GEO.disk, '#182436', 0, 0.72, 0, 0.48, 1.44, 0.48);
        addMesh(obj, SHARED_GEO.cube, getMaterial(col, false), 0, 0.66, 0, reach * 2, 0.34, 0.34);
        addMesh(obj, SHARED_GEO.sphere, getMaterial('#ffe866', false), 0, 1.5, 0, 0.32, 0.32, 0.32);
        const dir = (obstacles.length % 2 === 0 ? 1 : -1) * spin;
        obstacles.push({ kind: 'R', s, x, r: 0.34, reach, spin: dir, phase: obstacles.length * 1.1, obj });
      }
    }
  }

  // Final End-Zone Sweeping Gate / Rotor
  const endS = LENGTH - 14.5;
  const endKind = course.end[2];
  const endObj = addGroup(trackGroup);
  endObj.position.copy(trackPoint(course, 0, endS));
  if (endKind === 'G') {
    addMesh(endObj, SHARED_GEO.cube, '#1c2938', 0, 0.62, 0, 2.05, 1.12, 0.68);
    addMesh(endObj, SHARED_GEO.cube, getMaterial('#ff4f5a', false), 0, 0.84, 0, 2.1, 0.28, 0.72);
    obstacles.push({ kind: 'G', s: endS, x: 0, r: 1.08, reach: 1.08, spin: 0, phase: 0, obj: endObj });
  } else {
    const [reach, spin, col] = ROTOR_SPECS.S;
    addMesh(endObj, SHARED_GEO.disk, '#182436', 0, 0.72, 0, 0.44, 1.4, 0.44);
    addMesh(endObj, SHARED_GEO.cube, getMaterial(col, false), 0, 0.66, 0, reach * 2, 0.32, 0.32);
    obstacles.push({ kind: 'R', s: endS, x: 0, r: 0.34, reach, spin, phase: 0.6, obj: endObj });
  }

  // Reverse Traps (빨간 ◀◀ 3초 후진)
  const revTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#360c18';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ff4b72';
    c.lineWidth = 10;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#ff6b8b';
    c.font = '900 54px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('◀◀', w / 2, h / 2);
  });
  const revMat = keep(new THREE.MeshBasicMaterial({ map: keep(revTex) }));
  for (const [s, x] of course.reverseRows) {
    const obj = addGroup(trackGroup);
    obj.position.copy(trackPoint(course, x, s));
    obj.rotation.order = 'ZXY';
    obj.rotation.set(-Math.atan(trackSlope(course, s)), 0, Math.atan(trackBank(course, s)));
    addMesh(obj, SHARED_GEO.cube, revMat, 0, 0.56, 0, 1.56, 0.96, 0.34);
    obj.visible = !!level;
    obstacles.push({ kind: 'V', s, x, r: 0.92, reach: 0.92, spin: 0, phase: 0, plate: true, obj });
  }

  // Green Thumbtacks (연두색 ▲ 압핀)
  for (const [s, ...xs] of course.tackRows) {
    for (const x of xs) {
      const obj = addGroup(trackGroup);
      obj.position.copy(trackPoint(course, x, s));
      obj.rotation.order = 'ZXY';
      obj.rotation.set(-Math.atan(trackSlope(course, s)), 0, Math.atan(trackBank(course, s)));
      addMesh(obj, SHARED_GEO.disk, '#182121', 0, 0.072, 0, 0.52, 0.133, 0.52);
      addMesh(obj, SHARED_GEO.disk, getMaterial('#c5fc2e', false), 0, 0.153, 0, 0.485, 0.068, 0.485);
      addMesh(obj, SHARED_GEO.disk, '#384321', 0, 0.212, 0, 0.35, 0.081, 0.35);
      addMesh(obj, SHARED_GEO.cone, '#eeffff', 0, 0.606, 0, 0.205, 0.83, 0.205);
      const ring = addMesh(obj, SHARED_GEO.hoop, getMaterial('#d8ff5c', false), 0, 0.068, 0, 0.64, 0.64, 1);
      ring.rotation.x = -PI / 2;
      obj.visible = !!level;
      obstacles.push({ kind: 'T', s, x, r: 0.44, reach: 0.44, spin: 0, phase: 0, obj });
    }
  }

  // Build Interactive Track Pads (Boost, Brake, Banana, Electric, 360° Roster)
  const pads: PadEntity[] = [];
  const boostTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#073b3a';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3affdd';
    c.lineWidth = 14;
    for (let y = 30; y <= 105; y += 36) {
      c.beginPath();
      c.moveTo(16, y + 18);
      c.lineTo(w / 2, y - 10);
      c.lineTo(w - 16, y + 18);
      c.stroke();
    }
  });
  const brakeTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#3b1014';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ff6a5b';
    c.lineWidth = 12;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#ff8575';
    c.fillRect(28, h / 2 - 9, w - 56, 18);
  });
  const boostMat = decal(boostTex);
  const brakeMat = decal(brakeTex);

  const addPad = (type: PadType, s: number, x: number, half = 1.2) => {
    const obj = addGroup(trackGroup);
    obj.position.copy(trackPoint(course, x, s, 0.05));
    obj.rotation.order = 'ZXY';
    obj.rotation.set(-Math.atan(trackSlope(course, s)), 0, Math.atan(trackBank(course, s)));
    if (type === 'boost' || type === 'brake') {
      const m = addMesh(obj, SHARED_GEO.plane, type === 'boost' ? boostMat : brakeMat, 0, 0.02, 0, half * 2, 2.7, 1);
      m.rotation.x = -PI / 2;
    } else if (type === 'banana') {
      const b = addGroup(obj, 0, 0.34, 0);
      addMesh(b, SHARED_GEO.cone, '#ffe135', 0, 0.25, 0, 0.42, 0.72, 0.42);
      addMesh(b, SHARED_GEO.cube, '#4d3210', 0, 0.62, 0, 0.12, 0.18, 0.12);
      obj.userData.spinItem = b;
    } else if (type === 'electric') {
      const e = addGroup(obj, 0, 0.48, 0);
      addMesh(e, SHARED_GEO.sphere, getMaterial('#5ae9ff', false), 0, 0, 0, 0.36, 0.36, 0.36);
      const r = addMesh(e, SHARED_GEO.hoop, getMaterial('#ffffff', false), 0, 0, 0, 0.58, 0.58, 1);
      r.rotation.x = PI / 3;
      obj.userData.spinItem = e;
    } else if (type === 'roster') {
      const r = addGroup(obj, 0, 0.56, 0);
      addMesh(r, SHARED_GEO.hoop, getMaterial('#5fffe5', false), 0, 0, 0, 0.68, 0.68, 1);
      addMesh(r, SHARED_GEO.sphere, getMaterial('#ffdf46', false), 0, 0, 0, 0.32, 0.32, 0.32);
      obj.userData.spinItem = r;
    }
    obj.visible = !!level;
    pads.push({ type, s, x, half, obj });
  };

  // Standard strategic pads + KartRider Boost Chains!
  const stdBoostS = [24, 78, 128, 184, 218];
  for (const s of stdBoostS) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    const x = med > 0 ? (med + w) * 0.5 * (s % 2 === 0 ? 1 : -1) : 0;
    addPad('boost', s, x, 1.35);
  }
  for (const [s, x] of course.boostChains) {
    addPad('boost', s, x, 1.3);
  }
  // 360° Roster pickups placed ahead of obstacle rows
  for (const s of [44, 104, 162]) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    const x = med > 0 ? -(med + w) * 0.5 : (s % 8 === 4 ? -1.8 : 1.8);
    addPad('roster', s, x, 1.0);
  }
  // Bananas, Brakes & Electric pickups scattered nicely
  const hazardSpots: [PadType, number, number][] = [
    ['banana', 56, -2.1],
    ['brake', 88, 1.9],
    ['electric', 118, -1.6],
    ['banana', 152, 2.0],
    ['brake', 176, -1.8],
    [course.end[0], LENGTH - 24, -1.6],
    [course.end[1], LENGTH - 19, 1.6],
  ];
  for (const [tp, s, rawX] of hazardSpots) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    let x = rawX;
    if (med > 0) x = Math.sign(rawX || 1) * (med + (w - med) * 0.5);
    else x = Math.max(-(w - 1.5), Math.min(w - 1.5, rawX));
    addPad(tp, s, x, 1.05);
  }

  // Distinct Theme Environmental Scenery (KartRider World Vibes!)
  buildThemeScenery(course, trackGroup);

  return { obstacles, pads, gate, ownedResources: owned };
}

function buildThemeScenery(course: CourseConfig, root: THREE.Group) {
  const count = 42;
  for (let i = 0; i < count; i++) {
    const s = 4 + (i / count) * (LENGTH + 14);
    const side = i % 2 === 0 ? -1 : 1;
    const w = trackWidth(course, s);
    const dist = w + 3.2 + ((i * 7) % 9);
    const px = trackCx(course, s) + side * dist;
    const py = trackHeight(course, s, side * w) - 1.2;

    if (course.theme === 'village') {
      // Bright KartRider Village houses & cypress trees
      if (i % 3 === 0) {
        const h = 3.5 + (i % 4) * 1.4;
        addMesh(root, SHARED_GEO.cube, i % 2 ? '#f5efe6' : '#ffe8c2', px, py + h / 2, s, 3.6, h, 3.6);
        addMesh(root, SHARED_GEO.cone, i % 2 ? '#e04f3e' : '#2c77d1', px, py + h + 1.3, s, 2.9, 2.6, 2.9);
      } else {
        addMesh(root, SHARED_GEO.disk, '#6b492b', px, py + 1.4, s, 0.35, 2.8, 0.35);
        addMesh(root, SHARED_GEO.cone, '#2fa859', px, py + 4.0, s, 1.7, 4.4, 1.7);
      }
    } else if (course.theme === 'jungle') {
      // Tall jungle palms & glowing totems
      addMesh(root, SHARED_GEO.disk, '#593c23', px, py + 2.5, s, 0.38, 5.2, 0.38);
      addMesh(root, SHARED_GEO.sphere, '#269454', px, py + 5.6, s, 2.4, 1.3, 2.4);
    } else if (course.theme === 'neon') {
      // Cyber skyscraper towers with glowing cyan/magenta neon bands
      const h = 8 + (i % 5) * 4.5;
      addMesh(root, SHARED_GEO.cube, '#11162b', px, py + h / 2 - 4, s, 3.8, h, 3.8);
      addMesh(root, SHARED_GEO.cube, getMaterial(i % 2 ? '#00f5ff' : '#ff2f92', false), px, py + h - 4.4, s, 3.95, 0.45, 3.95);
    } else if (course.theme === 'desert') {
      // Desert sandstone pyramids & mesas
      const h = 5 + (i % 4) * 2.8;
      addMesh(root, SHARED_GEO.cone, i % 2 ? '#d98f4a' : '#b86832', px, py + h / 2 - 1, s, h * 0.85, h, h * 0.85);
    } else if (course.theme === 'ice') {
      // Crystalline glacier spires & snow peaks
      const h = 6 + (i % 5) * 2.6;
      addMesh(root, SHARED_GEO.cone, i % 2 ? '#a5ecff' : '#e6faff', px, py + h / 2 - 1, s, 2.2, h, 2.2);
    } else if (course.theme === 'volcano') {
      // Basalt volcanic pillars + glowing lava cores
      const h = 6 + (i % 4) * 3.0;
      addMesh(root, SHARED_GEO.cone, '#241819', px, py + h / 2 - 2, s, 2.9, h, 2.9);
      addMesh(root, SHARED_GEO.sphere, getMaterial('#ff5e14', false), px, py + h - 2.1, s, 0.85, 0.55, 0.85);
    } else if (course.theme === 'cosmic') {
      // Floating space rings & mini planets
      const yOff = 2 + (i % 5) * 2.5;
      addMesh(root, SHARED_GEO.sphere, i % 2 ? '#5942cc' : '#1fa3c9', px, py + yOff, s, 1.9, 1.9, 1.9);
      const ring = addMesh(root, SHARED_GEO.hoop, getMaterial('#80f4ff', false), px, py + yOff, s, 3.2, 3.2, 1);
      ring.rotation.set(1.1, 0.4, 0.3);
    } else {
      // Grand Prix Stadium light towers & grandstand banners
      const h = 9.5;
      addMesh(root, SHARED_GEO.disk, '#263244', px, py + h / 2, s, 0.32, h, 0.32);
      addMesh(root, SHARED_GEO.cube, getMaterial('#fff6c7', false), px, py + h + 0.3, s, 2.2, 0.7, 0.6);
    }
  }
}
