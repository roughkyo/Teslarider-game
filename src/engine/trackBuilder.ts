import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CourseConfig, ObstacleEntity, PadEntity, PadType, TrackCollider } from '@/types/game';
import {
  LENGTH,
  WALL_RADIUS,
  clamp,
  dividerAt,
  dividerX,
  trackBank,
  trackFrame,
  trackMedian,
  trackPoint,
  trackSlope,
  trackWidth,
  trackYaw,
} from './tracks';
import { SHARED_GEO, addGroup, addMesh, getMaterial, getStudioEnvMap, makeCanvasTexture } from './geometry';

const { PI } = Math;

export const ROTOR_SPECS: Record<'S' | 'M' | 'L', [number, number, string]> = {
  S: [1.05, 3.1, '#ff9130'],
  M: [1.58, 2.35, '#ff532f'],
  L: [2.32, 1.65, '#f02051'],
};

export const GATE_AT = 41.6;

export interface OccluderEntry {
  group: THREE.Object3D;
  meshes: THREE.Mesh[];
  materials: THREE.Material[];
  opacity: number;
}

export interface BuiltTrackResult {
  obstacles: ObstacleEntity[];
  pads: PadEntity[];
  gate: THREE.Group;
  colliders: TrackCollider[];
  occluders: OccluderEntry[];
  ownedResources: { dispose: () => void }[];
}

// =========================================================================
// BLENDER 5.3.0 PBR 3D OBSTACLE GLB CACHE & ASYNC UPGRADER (12 Assets!)
// =========================================================================
type BlenderObsKey =
  | 'rotor'
  | 'rotorSingle'
  | 'bumper'
  | 'pin'
  | 'cone'
  | 'reverse'
  | 'tack'
  | 'gate'
  | 'banana'
  | 'tire'
  | 'tornadoBlue'
  | 'tornadoBlack'
  | 'windfan'
  | 'rosterBolt';
interface PendingObsUpgrade {
  key: BlenderObsKey;
  holder: THREE.Group;
  reach?: number;
  radius?: number;
  scale?: number;
  tintColor?: string;
}

const OBS_GLB_PATHS: Record<BlenderObsKey, string> = {
  rotor: '/assets/obstacles/obs-rotor.glb',
  rotorSingle: '/assets/obstacles/obs-rotor-single.glb',
  bumper: '/assets/obstacles/obs-bumper.glb',
  pin: '/assets/obstacles/obs-pin.glb',
  cone: '/assets/obstacles/obs-cone.glb',
  reverse: '/assets/obstacles/obs-reverse.glb',
  tack: '/assets/obstacles/obs-tack.glb',
  gate: '/assets/obstacles/obs-gate.glb',
  banana: '/assets/obstacles/obs-banana.glb',
  tire: '/assets/obstacles/obs-tire.glb',
  tornadoBlue: '/assets/obstacles/obs-tornado-blue.glb',
  tornadoBlack: '/assets/obstacles/obs-tornado-black.glb',
  windfan: '/assets/obstacles/obs-windfan.glb',
  rosterBolt: '/assets/obstacles/obs-roster-bolt.glb',
};

let obsLoadStarted = false;
const obsProtos: Partial<Record<BlenderObsKey, THREE.Group>> = {};
const pendingObsUpgrades = new Set<PendingObsUpgrade>();

function applyBlenderObstacle(entry: PendingObsUpgrade) {
  const proto = obsProtos[entry.key];
  if (!proto || !entry.holder.parent) return;
  const env = getStudioEnvMap();
  entry.holder.clear();
  const clone = proto.clone(true);
  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mat && 'envMap' in mat) {
        if (entry.tintColor && (mat.name.startsWith('BumperNeon') || mat.name.startsWith('RotorPlasma'))) {
          const tinted = mat.clone();
          tinted.color.set(entry.tintColor);
          tinted.emissive.set(entry.tintColor);
          tinted.envMap = env;
          tinted.envMapIntensity = 1.2;
          mesh.material = tinted;
        } else if (!mat.envMap) {
          mat.envMap = env;
          mat.envMapIntensity = 1.25;
          mat.needsUpdate = true;
        }
        if (mat.name.startsWith('RevGlass') || mat.name.startsWith('Vortex')) {
          mat.transparent = true;
          mat.opacity = mat.name.startsWith('VortexBlueMist') ? 0.52 : mat.name.startsWith('VortexWhite') ? 0.72 : 0.78;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
        } else if (mat.name.startsWith('SuperTornado')) {
          mat.transparent = true;
          mat.opacity = mat.name.startsWith('SuperTornadoRim') ? 0.88 : 0.96;
          mat.side = THREE.DoubleSide;
        }
      }
      mesh.castShadow = entry.key !== 'tornadoBlue';
      mesh.receiveShadow = true;
    }
  });

  if (entry.key === 'rotor' || entry.key === 'rotorSingle') {
    const sMul = entry.scale ?? 1.0;
    const baseXZ = 0.76 * sMul;
    clone.scale.set(baseXZ, 0.82 * sMul, baseXZ);
    const arm = clone.getObjectByName('Rotor_Arm_Unit');
    if (arm && entry.reach) {
      arm.scale.x = entry.reach / baseXZ;
      entry.holder.userData.rotorBar = arm;
    }
  } else if (entry.key === 'reverse') {
    entry.holder.userData.parts = clone.children;
    entry.holder.userData.lastHP = undefined;
    for (const piece of clone.children) {
      piece.userData.rest = piece.position.clone();
      if (piece.name.startsWith('Crack_')) piece.visible = false;
    }
  } else if (entry.key === 'bumper' && entry.radius) {
    const sMul = entry.scale ?? 1.0;
    clone.scale.set(entry.radius, 0.82 * sMul, entry.radius);
  } else if (entry.key === 'pin') {
    clone.scale.setScalar(0.70 * (entry.scale ?? 1.0));
  } else if (entry.key === 'cone') {
    clone.scale.setScalar(0.95 * (entry.scale ?? 1.0));
  } else if (entry.key === 'gate') {
    clone.scale.setScalar(0.74 * (entry.scale ?? 1.0));
  } else if (entry.key === 'banana') {
    // Grounded flat on the asphalt (NEVER floating or spinning in mid-air!)
    clone.scale.setScalar(1.08);
  } else if (entry.key === 'tire') {
    clone.scale.setScalar(0.78 * (entry.scale ?? 1.0));
    entry.holder.userData.tireMesh = clone;
  } else if (entry.key === 'tornadoBlue') {
    clone.scale.setScalar(0.86 * (entry.scale ?? 1.0));
    entry.holder.userData.tornadoMesh = clone;
  } else if (entry.key === 'tornadoBlack') {
    clone.scale.setScalar(0.94 * (entry.scale ?? 1.0));
    entry.holder.userData.tornadoMesh = clone;
  } else if (entry.key === 'windfan') {
    clone.scale.setScalar(1.12);
    const blades = clone.getObjectByName('Fan_Blades_Unit');
    if (blades) entry.holder.userData.fanBlades = blades;
  } else if (entry.key === 'rosterBolt') {
    clone.scale.setScalar(1.08);
  }
  entry.holder.add(clone);
}

// Each exported part has a local origin at its centre. Always derive transforms
// from the rest pose so rapid hits, async loads and restarts cannot accumulate drift.
export function updateReverseBarrier(o: ObstacleEntity, dt: number, reduced: boolean) {
  const pivot = o.obj.userData.revPivot as THREE.Group;
  const hp = o.hp ?? 3;
  const impact = reduced ? 0 : o.hitAnim ?? 0;
  if (!hp) o.breakAnim = Math.min(1, (o.breakAnim ?? 0) + dt / (reduced ? 0.14 : 0.74));
  const t = hp ? 0 : o.breakAnim ?? 0;
  pivot.visible = t < 1;
  pivot.rotation.x = hp ? (3 - hp) * 0.044 + Math.sin(impact * 13) * impact * 0.1 : 0;
  if (!pivot.visible) return;
  const parts = pivot.userData.parts as THREE.Object3D[] | undefined;
  if (!parts) {
    pivot.scale.y = 1 - t;
    return;
  }
  if (pivot.userData.lastHP === hp && hp > 0) return;
  pivot.userData.lastHP = hp;
  pivot.scale.y = 1;
  for (const [index, piece] of parts.entries()) {
    const name = piece.name;
    if (name.startsWith('Cell_')) {
      piece.visible = Number(name.slice(5)) < hp;
      continue;
    }
    if (name.startsWith('Crack_')) {
      piece.visible = hp > 0 && hp <= (name === 'Crack_1' ? 2 : 1);
      continue;
    }
    const rest = piece.userData.rest as THREE.Vector3;
    const shard = name.startsWith('Shard_');
    const direction = rest.x < -0.117 ? -1 : 1;
    const split = shard && hp <= 1 ? 1 : 0;
    piece.position.copy(rest);
    piece.position.x += split * direction * 0.026;
    piece.position.z += split * Math.sin(index * 3.8) * 0.026;
    piece.rotation.set(0, 0, 0);
    piece.scale.setScalar(split ? 0.957 : 1);
    if (hp) continue;
    // Local ballistic trajectories, with a short ground bounce and a final dissolve.
    if (!reduced) {
      const u = (index * 0.618034) % 1;
      const lift = rest.y + (1.4 + u * 2.5) * t - 5.9 * t * t;
      piece.position.x += direction * (0.85 + u * 1.42) * t;
      piece.position.y = lift < 0.07 ? 0.07 + Math.abs(lift - 0.07) * 0.13 : lift;
      piece.position.z += (o.hitDirZ || 1) * (0.46 + 1.24 * (1 - u)) * t;
      piece.rotation.set((u - 0.36) * 8 * t, direction * t * 3, (shard ? 5 : 2) * direction * t);
    }
    piece.scale.multiplyScalar(reduced ? 1 - t : Math.min(1, (1 - t) * 3.2));
  }
}

function startLoadingBlenderObstacles() {
  if (obsLoadStarted || typeof window === 'undefined') return;
  obsLoadStarted = true;
  const loader = new GLTFLoader();
  (Object.keys(OBS_GLB_PATHS) as BlenderObsKey[]).forEach((key) => {
    loader
      .loadAsync(OBS_GLB_PATHS[key])
      .then((gltf) => {
        obsProtos[key] = gltf.scene;
        for (const item of Array.from(pendingObsUpgrades)) {
          if (!item.holder.parent) {
            pendingObsUpgrades.delete(item);
            continue;
          }
          if (item.key === key) {
            applyBlenderObstacle(item);
            pendingObsUpgrades.delete(item);
          }
        }
      })
      .catch((err) => console.warn(`Obstacle GLB ${key} failed:`, err));
  });
}

function mountBlenderObstacle(entry: PendingObsUpgrade) {
  startLoadingBlenderObstacles();
  if (obsProtos[entry.key]) {
    applyBlenderObstacle(entry);
  } else {
    for (const old of Array.from(pendingObsUpgrades)) {
      if (!old.holder.parent) pendingObsUpgrades.delete(old);
    }
    pendingObsUpgrades.add(entry);
  }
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
  const colliders: TrackCollider[] = [];
  const occluders: OccluderEntry[] = [];
  const keep = <T extends { dispose: () => void }>(item: T): T => {
    owned.push(item);
    return item;
  };
  const registerOccluder = (group: THREE.Object3D) => {
    const meshes: THREE.Mesh[] = [];
    const materials: THREE.Material[] = [];
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const src = mesh.material;
        if (src && !Array.isArray(src)) {
          const cloned = keep(src.clone());
          mesh.material = cloned;
          materials.push(cloned);
        }
        meshes.push(mesh);
      }
    });
    if (meshes.length) {
      occluders.push({ group, meshes, materials, opacity: 1 });
    }
  };
  const decal = (t: THREE.Texture) =>
    keep(new THREE.MeshBasicMaterial({ map: keep(t), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));

  // =========================================================================
  // 1. REALISTIC F1 ATMOSPHERE SKYBOX & FOG
  // =========================================================================
  const skyTex = keep(
    makeCanvasTexture(512, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, course.skyTop);
      g.addColorStop(0.55, course.skyBottom);
      g.addColorStop(1, course.fog);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      if (course.theme === 'cosmic') {
        // Mario Kart Rainbow Road: Vibrant Multi-Color Cosmic Nebula & Starfield!
        const neb1 = c.createRadialGradient(w * 0.3, h * 0.32, 12, w * 0.3, h * 0.32, w * 0.45);
        neb1.addColorStop(0, 'rgba(255, 62, 198, 0.36)');
        neb1.addColorStop(0.5, 'rgba(92, 54, 230, 0.2)');
        neb1.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = neb1;
        c.fillRect(0, 0, w, h);
        const neb2 = c.createRadialGradient(w * 0.75, h * 0.58, 12, w * 0.75, h * 0.58, w * 0.42);
        neb2.addColorStop(0, 'rgba(56, 245, 255, 0.32)');
        neb2.addColorStop(0.5, 'rgba(255, 214, 72, 0.14)');
        neb2.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = neb2;
        c.fillRect(0, 0, w, h);
        const starCols = ['#ffffff', '#ff8af5', '#78f7ff', '#ffea70'];
        for (let i = 0; i < 320; i++) {
          c.fillStyle = starCols[i % starCols.length];
          c.globalAlpha = 0.35 + Math.random() * 0.65;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h * 0.82, 0.6 + Math.random() * 1.8, 0, PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      } else if (course.theme === 'haunted') {
        // Haunted Midnight Mansion: Eerie Full Moon + Ghostly Violet Clouds + Stars!
        for (let i = 0; i < 160; i++) {
          c.fillStyle = `rgba(210, 235, 255, ${0.25 + Math.random() * 0.6})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h * 0.65, 0.6 + Math.random() * 1.3, 0, PI * 2);
          c.fill();
        }
        const moon = c.createRadialGradient(w * 0.74, h * 0.24, 14, w * 0.74, h * 0.24, 88);
        moon.addColorStop(0, 'rgba(246, 255, 212, 0.96)');
        moon.addColorStop(0.32, 'rgba(215, 255, 168, 0.75)');
        moon.addColorStop(0.52, 'rgba(130, 88, 220, 0.25)');
        moon.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = moon;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(128, 72, 210, 0.22)';
        for (let i = 0; i < 14; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 120 + Math.random() * 180, 52 + Math.random() * 80, 14 + Math.random() * 18, 0, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'grandprix') {
        // Cyberpunk Neo-Tokyo Night Sky + Neon Magenta/Cyan Horizon Haze!
        for (let i = 0; i < 180; i++) {
          c.fillStyle = `rgba(200,240,255,${0.25 + Math.random() * 0.6})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h * 0.65, 0.5 + Math.random() * 1.4, 0, PI * 2);
          c.fill();
        }
        const hazeL = c.createRadialGradient(w * 0.25, h * 0.85, 20, w * 0.25, h * 0.85, w * 0.55);
        hazeL.addColorStop(0, 'rgba(255, 42, 158, 0.28)');
        hazeL.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = hazeL;
        c.fillRect(0, 0, w, h);
        const hazeR = c.createRadialGradient(w * 0.75, h * 0.85, 20, w * 0.75, h * 0.85, w * 0.55);
        hazeR.addColorStop(0, 'rgba(0, 240, 255, 0.24)');
        hazeR.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = hazeR;
        c.fillRect(0, 0, w, h);
      } else if (course.theme === 'ice') {
        // Glacier Ice Chaos: Shimmering Arctic Aurora Borealis Ribbons!
        for (let band = 0; band < 3; band++) {
          const aur = c.createLinearGradient(0, 40 + band * 45, w, 160 + band * 35);
          aur.addColorStop(0, 'rgba(30, 255, 200, 0)');
          aur.addColorStop(0.35, band % 2 === 0 ? 'rgba(64, 255, 210, 0.32)' : 'rgba(110, 175, 255, 0.28)');
          aur.addColorStop(0.7, 'rgba(170, 110, 255, 0.22)');
          aur.addColorStop(1, 'rgba(30, 255, 200, 0)');
          c.fillStyle = aur;
          c.fillRect(0, 45 + band * 44, w, 48);
        }
        c.fillStyle = 'rgba(255,255,255,0.22)';
        for (let i = 0; i < 12; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 140 + Math.random() * 140, 44 + Math.random() * 68, 10 + Math.random() * 16, 0, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'village') {
        // Sakura Village: Bright Daylight Clouds + Floating Pink Cherry Blossom Petals!
        c.fillStyle = 'rgba(255,255,255,0.34)';
        for (let i = 0; i < 16; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 65 + Math.random() * 165, 42 + Math.random() * 72, 12 + Math.random() * 18, 0, 0, PI * 2);
          c.fill();
        }
        for (let i = 0; i < 65; i++) {
          c.fillStyle = 'rgba(255, 175, 210, 0.55)';
          c.beginPath();
          c.ellipse(Math.random() * w, Math.random() * h * 0.85, 3.2, 1.8, Math.random() * PI, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'jungle') {
        // Tropical Coral Cove: Turquoise Sky + Bright Tropical Sun + White Trade-Wind Clouds!
        const sun = c.createRadialGradient(w * 0.28, h * 0.22, 8, w * 0.28, h * 0.22, 95);
        sun.addColorStop(0, 'rgba(255, 252, 215, 0.95)');
        sun.addColorStop(0.4, 'rgba(255, 232, 130, 0.42)');
        sun.addColorStop(1, 'rgba(255, 220, 120, 0)');
        c.fillStyle = sun;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,0.32)';
        for (let i = 0; i < 15; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 75 + Math.random() * 175, 46 + Math.random() * 74, 14 + Math.random() * 20, 0, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'desert') {
        const sun = c.createRadialGradient(w * 0.72, h * 0.35, 10, w * 0.72, h * 0.35, 110);
        sun.addColorStop(0, 'rgba(255,244,196,0.9)');
        sun.addColorStop(0.4, 'rgba(255,168,76,0.45)');
        sun.addColorStop(1, 'rgba(255,120,40,0)');
        c.fillStyle = sun;
        c.fillRect(0, 0, w, h);
      } else if (course.theme === 'volcano') {
        for (let i = 0; i < 180; i++) {
          c.fillStyle = `rgba(255,${75 + Math.floor(Math.random() * 145)},22,${0.42 + Math.random() * 0.55})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 0, PI * 2);
          c.fill();
        }
      }
    }),
  );
  scene.background = skyTex;
  scene.fog = new THREE.FogExp2(course.fog, course.theme === 'village' ? 0.0018 : 0.003);

  // Curved 3D Ribbon Builder (Cross-section subdivided so banked/hilly curves NEVER bow above karts!)
  const ribbon = (
    leftFn: (s: number) => number,
    rightFn: (s: number) => number,
    y: number | [number, number],
    material: THREE.Material | string,
    start = -12,
    end = LENGTH + 28,
    uvRepeat = 14,
    widthSegs = 1,
  ) => {
    const steps = Math.max(40, Math.round((end - start) * 2.1));
    const cols = widthSegs + 1;
    const v: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const y0 = Array.isArray(y) ? y[0] : y;
    const y1 = Array.isArray(y) ? y[1] : y;
    for (let i = 0; i <= steps; i++) {
      const s = start + ((end - start) * i) / steps;
      const lx = leftFn(s);
      const rx = rightFn(s);
      const vv = (i / steps) * uvRepeat;
      for (let c = 0; c <= widthSegs; c++) {
        const u = c / widthSegs;
        const xHere = lx + (rx - lx) * u;
        const yHere = y0 + (y1 - y0) * u;
        const p = trackPoint(course, xHere, s, yHere);
        v.push(p.x, p.y, p.z);
        uv.push(u, vv);
      }
      if (i) {
        const rowPrev = (i - 1) * cols;
        const rowCurr = i * cols;
        for (let c = 0; c < widthSegs; c++) {
          const a = rowPrev + c;
          const b = rowCurr + c;
          const d = rowPrev + c + 1;
          const e = rowCurr + c + 1;
          idx.push(a, b, d, b, e, d);
        }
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

  // =========================================================================
  // 2. 8 RADICALLY DISTINCT THEME ROAD SURFACES (512x512 Procedural PBR!)
  // =========================================================================
  const isIceTheme = course.theme === 'ice';
  const isRainbowTheme = course.theme === 'cosmic';
  const isCyberTheme = course.theme === 'grandprix';
  const asphaltTex = keep(
    makeCanvasTexture(512, 512, (c, w, h) => {
      if (isIceTheme) {
        // 2: Glossy Glacial Ice-Sheet Road Texture
        const bg = c.createLinearGradient(0, 0, w, 0);
        bg.addColorStop(0, '#5fb8e2');
        bg.addColorStop(0.24, '#8de0ff');
        bg.addColorStop(0.5, '#b8f2ff');
        bg.addColorStop(0.76, '#8de0ff');
        bg.addColorStop(1, '#5fb8e2');
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) {
          c.fillStyle = Math.random() > 0.45 ? 'rgba(255,255,255,0.22)' : 'rgba(25,115,165,0.12)';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 8);
        }
        for (let i = 0; i < 40; i++) {
          c.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.48)' : 'rgba(22,98,148,0.28)';
          c.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
          const x0 = 40 + Math.random() * (w - 80);
          const y0 = Math.random() * h;
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x0 + (Math.random() - 0.5) * 95, y0 + 28 + Math.random() * 85);
          c.lineTo(x0 + (Math.random() - 0.5) * 140, y0 + 68 + Math.random() * 95);
          c.stroke();
        }
        c.fillStyle = 'rgba(255,255,255,0.48)';
        for (let y = 16; y < h; y += 64) c.fillRect(w * 0.494, y, w * 0.012, 26);
      } else if (isRainbowTheme) {
        // 6: Mario Kart Rainbow Road — Iridescent 7-Band Prismatic Glass Skyway!
        const rb = c.createLinearGradient(28, 0, w - 28, 0);
        rb.addColorStop(0.0, '#ff3366');
        rb.addColorStop(0.17, '#ff9922');
        rb.addColorStop(0.34, '#ffee33');
        rb.addColorStop(0.5, '#33ee88');
        rb.addColorStop(0.67, '#22ccff');
        rb.addColorStop(0.84, '#6655ff');
        rb.addColorStop(1.0, '#ee44ff');
        c.fillStyle = rb;
        c.fillRect(0, 0, w, h);
        // Glass prism tile grid & sparkling cosmic starlight!
        c.strokeStyle = 'rgba(255,255,255,0.34)';
        c.lineWidth = 3;
        for (let y = 0; y < h; y += 64) {
          c.beginPath();
          c.moveTo(28, y);
          c.lineTo(w - 28, y);
          c.stroke();
        }
        for (let x = 28; x <= w - 28; x += (w - 56) / 7) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, h);
          c.stroke();
        }
        for (let i = 0; i < 36; i++) {
          c.fillStyle = 'rgba(255,255,255,0.68)';
          const sx = 44 + Math.random() * (w - 88);
          const sy = Math.random() * h;
          c.beginPath();
          c.arc(sx, sy, 2 + Math.random() * 3.5, 0, PI * 2);
          c.fill();
        }
      } else if (course.theme === 'jungle') {
        // 1: Tropical Coral & Mayan Ancient Stone-Plank Temple Road!
        c.fillStyle = '#9e7c52';
        c.fillRect(0, 0, w, h);
        for (let row = 0; row < 16; row++) {
          const y = row * 32;
          c.fillStyle = row % 2 === 0 ? '#a88459' : '#947149';
          c.fillRect(28, y, w - 56, 30);
          c.fillStyle = 'rgba(42, 26, 12, 0.35)';
          c.fillRect(28, y + 30, w - 56, 2);
          // Carved Mayan stone seams
          const splitX = row % 2 === 0 ? w * 0.5 : w * 0.33;
          c.fillRect(splitX, y, 2, 32);
          if (row % 2 === 1) c.fillRect(w * 0.67, y, 2, 32);
        }
        // Subtle turquoise moss & golden sand speckles
        for (let i = 0; i < 900; i++) {
          c.fillStyle = i % 9 === 0 ? 'rgba(46, 214, 180, 0.22)' : 'rgba(255, 232, 180, 0.12)';
          c.fillRect(32 + Math.random() * (w - 64), Math.random() * h, 3, 3);
        }
      } else if (course.theme === 'desert') {
        // 3: Egyptian Sandstone & Packed Golden Desert Clay Road!
        const dg = c.createLinearGradient(0, 0, w, 0);
        dg.addColorStop(0, '#96653c');
        dg.addColorStop(0.5, '#b8834d');
        dg.addColorStop(1, '#96653c');
        c.fillStyle = dg;
        c.fillRect(0, 0, w, h);
        // Wind-blown golden sand wave bands
        for (let y = 0; y < h; y += 28) {
          c.strokeStyle = 'rgba(255, 224, 152, 0.24)';
          c.lineWidth = 6;
          c.beginPath();
          c.moveTo(28, y);
          c.bezierCurveTo(w * 0.35, y - 10, w * 0.65, y + 10, w - 28, y);
          c.stroke();
        }
        // Egyptian gold center-line hieroglyph dashes
        c.fillStyle = 'rgba(255, 214, 92, 0.62)';
        for (let y = 16; y < h; y += 64) c.fillRect(w * 0.488, y, w * 0.024, 30);
      } else if (course.theme === 'haunted') {
        // 4: Haunted Midnight Gothic Purple-Slate Cobblestone Flagstones!
        c.fillStyle = '#2d2440';
        c.fillRect(0, 0, w, h);
        for (let row = 0; row < 12; row++) {
          const y = row * (h / 12);
          const cols = 6;
          const cw = (w - 56) / cols;
          const off = (row % 2) * (cw * 0.5);
          for (let col = -1; col <= cols; col++) {
            const bx = 28 + col * cw + off;
            c.fillStyle = (row + col) % 3 === 0 ? '#3a2e52' : '#251d36';
            c.fillRect(bx + 3, y + 3, cw - 6, h / 12 - 6);
          }
        }
        // Eerie glowing ghostly chartreuse/violet center rune dashes
        c.fillStyle = 'rgba(136, 255, 76, 0.58)';
        for (let y = 18; y < h; y += 64) c.fillRect(w * 0.49, y, w * 0.02, 26);
      } else if (course.theme === 'volcano') {
        // 5: Charred Volcanic Basalt Road with Glowing Molten Orange Lava Fissures!
        c.fillStyle = '#1e1616';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) {
          c.fillStyle = Math.random() > 0.5 ? 'rgba(255,140,80,0.06)' : 'rgba(0,0,0,0.22)';
          c.fillRect(Math.random() * w, Math.random() * h, 3, 3);
        }
        // Glowing molten orange-gold lava cracks crisscrossing the volcanic asphalt!
        for (let i = 0; i < 18; i++) {
          const x0 = 42 + Math.random() * (w - 84);
          const y0 = Math.random() * h;
          const x1 = x0 + (Math.random() - 0.5) * 110;
          const y1 = y0 + 25 + Math.random() * 85;
          c.strokeStyle = 'rgba(255, 92, 16, 0.72)';
          c.lineWidth = 5;
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x1, y1);
          c.stroke();
          c.strokeStyle = 'rgba(255, 224, 96, 0.9)';
          c.lineWidth = 1.8;
          c.stroke();
        }
        c.fillStyle = 'rgba(255, 190, 64, 0.42)';
        for (let y = 16; y < h; y += 64) c.fillRect(w * 0.493, y, w * 0.014, 28);
      } else if (isCyberTheme) {
        // 7: Rain-Slicked Cyberpunk Neo-Tokyo Neon Circuit Highway!
        c.fillStyle = '#131829';
        c.fillRect(0, 0, w, h);
        // Subtle cyber hex/circuit grid lines
        c.strokeStyle = 'rgba(0, 245, 255, 0.14)';
        c.lineWidth = 2;
        for (let y = 0; y < h; y += 64) {
          c.beginPath();
          c.moveTo(28, y);
          c.lineTo(w - 28, y);
          c.stroke();
        }
        // Twin glowing neon magenta & cyan cyber lane strips!
        c.fillStyle = '#00f5ff';
        c.fillRect(w * 0.32, 0, 6, h);
        c.fillStyle = '#ff2b9c';
        c.fillRect(w * 0.68 - 6, 0, 6, h);
        // Center neon white-gold dash
        c.fillStyle = 'rgba(255, 232, 92, 0.72)';
        for (let y = 12; y < h; y += 48) c.fillRect(w * 0.494, y, w * 0.012, 24);
      } else {
        // 0: Sakura Village Grand Prix — Crisp F1 Tarmac + Scattered Pink Sakura Petals!
        c.fillStyle = '#2a303a';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 3600; i++) {
          c.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
          c.fillRect(Math.random() * w, Math.random() * h, 2, 2 + Math.random() * 4);
        }
        const drawGroove = (cx: number, widthPx: number) => {
          const gr = c.createLinearGradient(cx - widthPx, 0, cx + widthPx, 0);
          gr.addColorStop(0, 'rgba(8,10,14,0)');
          gr.addColorStop(0.5, 'rgba(8,10,14,0.34)');
          gr.addColorStop(1, 'rgba(8,10,14,0)');
          c.fillStyle = gr;
          c.fillRect(cx - widthPx, 0, widthPx * 2, h);
        };
        drawGroove(w * 0.36, 48);
        drawGroove(w * 0.64, 48);
        // Delicate pink cherry-blossom petals blown along the asphalt edges!
        for (let i = 0; i < 46; i++) {
          const side = i % 2 === 0 ? 44 + Math.random() * 72 : w - 116 + Math.random() * 72;
          c.fillStyle = i % 3 === 0 ? 'rgba(255, 206, 226, 0.72)' : 'rgba(255, 148, 192, 0.65)';
          c.beginPath();
          c.ellipse(side, Math.random() * h, 4.5, 2.5, Math.random() * PI, 0, PI * 2);
          c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,0.22)';
        for (let y = 16; y < h; y += 64) c.fillRect(w * 0.495, y, w * 0.01, 28);
      }

      // Crisp FIA Solid Edge Lines (inset inside the rumble curbs!)
      c.fillStyle = isRainbowTheme ? '#ffffff' : isCyberTheme ? '#00f5ff' : '#f2f6fa';
      c.fillRect(28, 0, 10, h);
      c.fillRect(w - 38, 0, 10, h);

      // Serrated Rumble Curbs
      const curbStep = 64;
      for (let row = 0; row < h / curbStep; row++) {
        c.fillStyle = row % 2 === 0 ? course.curbA : course.curbB;
        c.fillRect(0, row * curbStep, 26, curbStep);
        c.fillRect(w - 26, row * curbStep, 26, curbStep);
        c.fillStyle = 'rgba(0,0,0,0.22)';
        c.fillRect(0, row * curbStep, 26, 4);
        c.fillRect(w - 26, row * curbStep, 26, 4);
      }
    }),
  );
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.anisotropy = 8;

  const asphaltMat = keep(
    isIceTheme || isRainbowTheme
      ? new THREE.MeshPhysicalMaterial({
          map: asphaltTex,
          roughness: isRainbowTheme ? 0.14 : 0.08,
          metalness: isRainbowTheme ? 0.24 : 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          emissive: isRainbowTheme ? new THREE.Color('#302050') : new THREE.Color('#000000'),
          emissiveIntensity: isRainbowTheme ? 0.45 : 0,
          envMap: getStudioEnvMap(),
          envMapIntensity: 1.4,
          side: THREE.DoubleSide,
        })
      : isCyberTheme
        ? new THREE.MeshStandardMaterial({
            map: asphaltTex,
            roughness: 0.24,
            metalness: 0.36,
            envMap: getStudioEnvMap(),
            envMapIntensity: 1.15,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            map: asphaltTex,
            roughness: course.theme === 'desert' || course.theme === 'jungle' ? 0.78 : 0.62,
            metalness: 0.08,
            side: THREE.DoubleSide,
          }),
  );

  // =========================================================================
  // 3. DISTINCT THEME RUNOFF APRONS & FIA SPONSOR BARRIER WALLS!
  // =========================================================================
  const runoffTex = keep(
    makeCanvasTexture(256, 256, (c, w, h) => {
      const base =
        course.theme === 'village'
          ? '#2c7d48'
          : course.theme === 'jungle'
            ? '#0e8594'
            : course.theme === 'desert'
              ? '#c48342'
              : course.theme === 'ice'
                ? '#78b8d6'
                : course.theme === 'haunted'
                  ? '#251542'
                  : course.theme === 'volcano'
                    ? '#6b1909'
                    : course.theme === 'cosmic'
                      ? '#170f42'
                      : '#141730';
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      c.strokeStyle =
        course.theme === 'village'
          ? 'rgba(255, 180, 210, 0.34)'
          : course.theme === 'jungle'
            ? 'rgba(115, 252, 232, 0.35)'
            : course.theme === 'haunted'
              ? 'rgba(136, 255, 76, 0.28)'
              : course.theme === 'volcano'
                ? 'rgba(255, 138, 26, 0.62)'
                : course.theme === 'cosmic'
                  ? 'rgba(255, 92, 224, 0.42)'
                  : course.theme === 'desert'
                    ? 'rgba(255, 226, 132, 0.32)'
                    : 'rgba(0, 245, 255, 0.32)';
      c.lineWidth = 18;
      for (let y = -h; y < h * 2; y += 54) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y + 84);
        c.stroke();
      }
    }),
  );
  runoffTex.wrapS = THREE.RepeatWrapping;
  runoffTex.wrapT = THREE.RepeatWrapping;
  const runoffMat = keep(
    new THREE.MeshStandardMaterial({ map: runoffTex, roughness: 0.78, side: THREE.DoubleSide }),
  );

  // FIA Trackside Sponsor / Tecpro Barrier Texture
  const barrierTex = keep(
    makeCanvasTexture(512, 128, (c, w, h) => {
      c.fillStyle = '#141c28';
      c.fillRect(0, 0, w, h);
      // Upper colored FIA Tecpro band
      c.fillStyle = course.curbA;
      c.fillRect(0, 0, w * 0.5, 34);
      c.fillStyle = '#f2f6fa';
      c.fillRect(w * 0.5, 0, w * 0.5, 34);
      // Lower metallic barrier panel with TESLARIDER F1 racing branding
      c.fillStyle = '#1a2638';
      c.fillRect(0, 38, w, 82);
      c.fillStyle = course.railColor;
      c.fillRect(0, 114, w, 14);
      c.fillStyle = '#e8f4ff';
      c.font = 'italic 900 34px "Arial Black", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('TESLARIDER · F1 GP', w * 0.5, 78);
    }),
  );
  barrierTex.wrapS = THREE.RepeatWrapping;
  barrierTex.wrapT = THREE.RepeatWrapping;
  const barrierMat = keep(
    new THREE.MeshStandardMaterial({ map: barrierTex, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }),
  );

  // 3D Raised Beveled F1 Apex Curbs
  const curbTex = keep(
    makeCanvasTexture(64, 256, (c, w, h) => {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 === 0 ? course.curbA : course.curbB;
        c.fillRect(0, i * 64, w, 64);
      }
    }),
  );
  curbTex.wrapT = THREE.RepeatWrapping;
  const curbMat = keep(new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.5, side: THREE.DoubleSide }));

  // Build Main Track Surface + Forked Islands (6-column subdivided width so surface matches physics to <5mm!)
  let from = -12;
  for (const [begin, end] of course.forks) {
    ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, begin, 18, 6);
    for (const k of [-1, 1]) {
      const inner = (s: number) => k * trackMedian(course, s);
      const outer = (s: number) => k * trackWidth(course, s);
      ribbon(k < 0 ? outer : inner, k < 0 ? inner : outer, 0, asphaltMat, begin, end, 14, 4);
      ribbon(inner, inner, [-0.88, 0.52], barrierMat, begin, end, 10);
      const lip = (s: number) => k * (trackMedian(course, s) + 0.24);
      ribbon(k < 0 ? lip : inner, k < 0 ? inner : lip, [0.06, 0.14], curbMat, begin, end, 18);
    }
    from = end;
  }
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, LENGTH + 28, 22, 6);

  // Build Raised 3D F1 Curbs + Curvature-Safe Runoff Aprons + FIA Tecpro Barriers (NEVER fold over on inner corners!)
  const runoffExtra = 2.6;
  const safeSideOffset = (s: number, k: number, extra: number) => {
    const w = trackWidth(course, s);
    const fr = trackFrame(course, s);
    const innerK = k * fr.curvature;
    if (innerK <= 0.002) return k * (w + extra);
    // Keep (w + offset) * innerK <= 0.84 so inner runoff & barrier walls NEVER fold across the racing lane!
    const maxR = Math.max(w + 0.45, 0.84 / innerK);
    return k * Math.min(w + extra, maxR);
  };
  for (const k of [-1, 1]) {
    // Raised 3D rumble curb right along track edge
    const curbInner = (s: number) => k * (trackWidth(course, s) - 0.12);
    const curbOuter = (s: number) => safeSideOffset(s, k, 0.42);
    ribbon(k < 0 ? curbOuter : curbInner, k < 0 ? curbInner : curbOuter, [0.03, 0.12], curbMat, -12, LENGTH + 28, 65);

    // Wide painted F1 runoff shoulder outside the curb (smoothly narrows at sharp inner apexes!)
    const apronOuter = (s: number) => safeSideOffset(s, k, runoffExtra);
    ribbon(k < 0 ? apronOuter : curbOuter, k < 0 ? curbOuter : apronOuter, -0.04, runoffMat, -12, LENGTH + 28, 28, 2);

    // FIA Sponsor Barrier Wall at outer edge of runoff (also provides concrete edge depth)
    const wall = ribbon(apronOuter, apronOuter, [-0.85, 0.92], barrierMat, -12, LENGTH + 28, 42);
    wall.userData.rail = k;

    // Glowing Circuit Top Rail Strip along barrier
    const capOuter = (s: number) => safeSideOffset(s, k, runoffExtra + 0.22);
    const topRail = ribbon(
      k < 0 ? capOuter : apronOuter,
      k < 0 ? apronOuter : capOuter,
      0.92,
      getMaterial(course.railColor, false),
      -12,
      LENGTH + 28,
      20,
    );
    topRail.userData.rail = k;
  }

  // Helper to orient objects flush with curved track tangent
  const alignOnTrack = (obj: THREE.Object3D, s: number, x: number, y = 0) => {
    obj.position.copy(trackPoint(course, x, s, y));
    obj.rotation.order = 'YXZ';
    obj.rotation.set(-Math.atan(trackSlope(course, s)), trackYaw(course, s), Math.atan(trackBank(course, s)));
  };

  // =========================================================================
  // 4. F1 CHECKERED LINES + STAGGERED STARTING GRID BOXES!
  // =========================================================================
  const checker = makeCanvasTexture(256, 64, (c, w, h) => {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 16; x++) {
        c.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#10151d';
        c.fillRect(x * (w / 16), y * (h / 2), w / 16, h / 2);
      }
    }
  });
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.035, decal(checker), -0.9, 0.9, 1, 4);
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.035, decal(checker), LENGTH - 1.3, LENGTH + 1.3, 1, 4);

  // Painted F1 Starting Grid Boxes right behind the start line!
  const gridTex = makeCanvasTexture(256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 6;
    const cols = 4;
    const cellW = w / cols;
    for (let i = 0; i < cols; i++) {
      const x0 = i * cellW + 10;
      const y0 = i % 2 === 0 ? 18 : 42;
      c.beginPath();
      c.moveTo(x0, y0 + 55);
      c.lineTo(x0, y0);
      c.lineTo(x0 + cellW - 20, y0);
      c.lineTo(x0 + cellW - 20, y0 + 55);
      c.stroke();
    }
  });
  ribbon((s) => -trackWidth(course, s) * 0.85, (s) => trackWidth(course, s) * 0.85, 0.03, decal(gridTex), -5.6, -1.6, 1);

  // =========================================================================
  // 5. FIA 5-RED-LIGHT START GANTRY TRUSS + FINISH GANTRY + OVERHEAD BRIDGES
  // =========================================================================
  const buildF1Gantry = (s: number, word: string, accent: string, isStart: boolean, isFinish: boolean) => {
    const w = trackWidth(course, s) + runoffExtra + 0.35;
    const g = addGroup(trackGroup);
    alignOnTrack(g, s, 0, 0);
    g.userData.gantryHalfWidth = w;
    g.userData.finishPost = isFinish;

    // Metallic lattice steel support pylons
    for (const k of [-1, 1]) {
      addMesh(g, SHARED_GEO.cube, '#1c2635', k * w, 3.1, 0, 0.56, 6.2, 0.56);
      addMesh(g, SHARED_GEO.cube, '#354861', k * w, 3.1, 0.32, 0.24, 5.4, 0.16);
      addMesh(g, SHARED_GEO.cube, getMaterial(accent, false), k * w, 3.4, 0.42, 0.14, 4.6, 0.08);
    }

    // Overhead Steel Truss Deck
    const spanW = Math.max(8.5, w * 2 + 1.0);
    addMesh(g, SHARED_GEO.cube, '#152030', 0, 5.85, 0, spanW, 0.52, 0.72);
    const signTex = makeCanvasTexture(512, 96, (c, sw, sh) => {
      c.fillStyle = '#0c1422';
      c.fillRect(0, 0, sw, sh);
      c.fillStyle = accent;
      c.fillRect(0, 0, sw, 10);
      c.fillRect(0, sh - 10, sw, 10);
      c.fillStyle = '#ffffff';
      c.font = 'italic 900 44px "Arial Black", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(word, sw / 2, sh / 2 + 2);
    });
    addMesh(g, SHARED_GEO.cube, keep(new THREE.MeshBasicMaterial({ map: keep(signTex) })), 0, 5.85, 0.39, spanW * 0.94, 1.05, 0.08);

    // Signature FIA 5-Pod F1 Starting Signal Lights hanging under Start Gantry!
    if (isStart) {
      for (let i = -2; i <= 2; i++) {
        addMesh(g, SHARED_GEO.cube, '#0f1620', i * 1.15, 4.82, 0.2, 0.58, 0.95, 0.32);
        addMesh(g, SHARED_GEO.sphere, getMaterial('#ff2b3a', false), i * 1.15, 4.64, 0.38, 0.18, 0.18, 0.1);
        addMesh(g, SHARED_GEO.sphere, getMaterial('#ff2b3a', false), i * 1.15, 5.0, 0.38, 0.18, 0.18, 0.1);
      }
    }
    registerOccluder(g);
    for (const k of [-1, 1]) {
      const p = trackPoint(course, k * w, s, 0);
      colliders.push({ wx: p.x, wz: p.z, radius: 0.62, sHint: s, kind: 'pillar' });
    }
  };
  buildF1Gantry(0.8, 'F1 GRAND PRIX · START', '#4ef5ff', true, false);
  buildF1Gantry(LENGTH, course.pinballFinish ? 'PINBALL GOAL!' : 'F1 FINISH · CHECKERED', '#ffdf46', false, true);

  // Mid-Track F1 Sponsor Truss Footbridges (registered as occluders so they fade when blocking camera!)
  for (const [bs, label] of [
    [LENGTH * 0.28, 'SECTOR 1 · TESLARIDER'],
    [LENGTH * 0.56, 'SECTOR 2 · TURBO ZONE'],
    [LENGTH * 0.82, 'FINAL SECTOR · ROULETTE'],
  ] as [number, string][]) {
    const bw = trackWidth(course, bs) + runoffExtra + 0.3;
    const br = addGroup(trackGroup);
    alignOnTrack(br, bs, 0, 0);
    br.userData.gantryHalfWidth = bw;
    for (const k of [-1, 1]) {
      addMesh(br, SHARED_GEO.cube, '#1c293a', k * bw, 3.85, 0, 0.48, 7.7, 0.9);
      const p = trackPoint(course, k * bw, bs, 0);
      colliders.push({ wx: p.x, wz: p.z, radius: 0.62, sHint: bs, kind: 'pillar' });
    }
    const bSpan = bw * 2 + 0.8;
    addMesh(br, SHARED_GEO.cube, '#132030', 0, 7.35, 0, bSpan, 0.88, 1.05);
    const bTex = makeCanvasTexture(512, 64, (c, sw, sh) => {
      c.fillStyle = '#0e1a2b';
      c.fillRect(0, 0, sw, sh);
      c.fillStyle = course.curbA;
      c.fillRect(0, sh - 8, sw, 8);
      c.fillStyle = '#eef7ff';
      c.font = 'italic 900 30px "Arial Black", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, sw / 2, sh / 2 - 2);
    });
    addMesh(br, SHARED_GEO.cube, keep(new THREE.MeshBasicMaterial({ map: keep(bTex) })), 0, 7.35, 0.56, bSpan * 0.94, 0.76, 0.06);
    registerOccluder(br);
  }

  // =========================================================================
  // 6. AUTOMATIC FIA CORNER CHEVRON BOARDS (>>>) ON SHARP BENDS & HAIRPINS!
  // =========================================================================
  const chevRightTex = makeCanvasTexture(128, 64, (c, w, h) => {
    c.fillStyle = '#11161f';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffdf38';
    c.lineWidth = 10;
    for (let x = 22; x <= 98; x += 38) {
      c.beginPath();
      c.moveTo(x - 12, 12);
      c.lineTo(x + 12, h / 2);
      c.lineTo(x - 12, h - 12);
      c.stroke();
    }
  });
  const chevMat = keep(new THREE.MeshBasicMaterial({ map: keep(chevRightTex) }));
  for (let s = 18; s < LENGTH - 18; s += 8) {
    const fr = trackFrame(course, s);
    if (Math.abs(fr.curvature) > 0.032) {
      // Place chevron signboard on the OUTSIDE edge of the corner!
      const outerSide = fr.curvature > 0 ? -1 : 1;
      const w = trackWidth(course, s) + runoffExtra + 0.15;
      const sign = addGroup(trackGroup);
      alignOnTrack(sign, s, outerSide * w, 1.32);
      sign.rotation.y += outerSide > 0 ? -PI / 2 : PI / 2;
      addMesh(sign, SHARED_GEO.cube, chevMat, 0, 0, 0, 2.6, 1.05, 0.14);
      addMesh(sign, SHARED_GEO.cube, '#1c2635', 0, -0.75, 0, 0.18, 0.9, 0.18);
    }
  }

  // First-Pass Shield Gate
  const gate = addGroup(trackGroup);
  const gw = trackWidth(course, GATE_AT) + 0.2;
  alignOnTrack(gate, GATE_AT, 0, 0);
  for (const k of [-1, 1]) {
    addMesh(gate, SHARED_GEO.disk, '#182a3b', k * gw, 1.9, 0, 0.28, 3.8, 0.28);
    addMesh(gate, SHARED_GEO.disk, getMaterial('#5fffe5', false), k * gw, 3.85, 0, 0.34, 0.26, 0.34);
  }
  addMesh(
    gate,
    SHARED_GEO.cube,
    keep(new THREE.MeshBasicMaterial({ color: '#58ffe8', transparent: true, opacity: 0.28 })),
    0,
    1.85,
    0,
    gw * 2,
    2.6,
    0.12,
  );
  gate.visible = !!level;

  // Jump Ramps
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
    alignOnTrack(r, z - 1.5, 0, 0.36);
    r.rotation.x -= 0.24;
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
      for (const z of [d.start, d.end]) {
        const post = addGroup(trackGroup);
        alignOnTrack(post, z, dividerX(course, d, z, j), 0);
        addMesh(post, SHARED_GEO.disk, '#101d29', 0, 0.49, 0, 0.27, 0.98, 0.27);
        addMesh(post, SHARED_GEO.disk, getMaterial('#ffb031', false), 0, 0.64, 0, 0.29, 0.34, 0.29);
        addMesh(post, SHARED_GEO.disk, getMaterial('#fff7c0', false), 0, 1.0, 0, 0.24, 0.1, 0.24);
      }
    }
  }

  // =========================================================================
  // 7. IRREGULAR COMPACT OBSTACLES + EDGE-GUARD ANTI-CHEESE + SINGLE/DOUBLE 360° ROTORS!
  // =========================================================================
  // Deterministic seeded PRNG per course so spacing & left/right asymmetry stay thrilling & unpredictable!
  let rngState = (course.id + 1) * 2654435761;
  const rand = () => {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const obstacles: ObstacleEntity[] = [];
  const addRotor = (
    s: number,
    x: number,
    sizeKind: 'S' | 'M' | 'L',
    spinDir: number,
    phaseOffset: number,
    singleArm = false,
    scaleMul = 1.0,
  ) => {
    const [baseReach, spin, col] = ROTOR_SPECS[sizeKind];
    const reach = (singleArm ? baseReach * 1.12 : baseReach) * scaleMul;
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    const rotorBar = addGroup(obj, 0, 0, 0);
    addMesh(obj, SHARED_GEO.disk, '#182436', 0, 0.58 * scaleMul, 0, 0.34 * scaleMul, 1.16 * scaleMul, 0.34 * scaleMul);
    if (singleArm) {
      addMesh(rotorBar, SHARED_GEO.cube, getMaterial(col, false), reach * 0.5, 0.54 * scaleMul, 0, reach, 0.24 * scaleMul, 0.24 * scaleMul);
    } else {
      addMesh(rotorBar, SHARED_GEO.cube, getMaterial(col, false), 0, 0.54 * scaleMul, 0, reach * 2, 0.24 * scaleMul, 0.24 * scaleMul);
    }
    addMesh(obj, SHARED_GEO.sphere, getMaterial('#ffe866', false), 0, 1.24 * scaleMul, 0, 0.24 * scaleMul, 0.24 * scaleMul, 0.24 * scaleMul);
    obj.userData.rotorBar = rotorBar;
    mountBlenderObstacle({ key: singleArm ? 'rotorSingle' : 'rotor', holder: obj, reach, scale: scaleMul, tintColor: col });
    obstacles.push({
      kind: 'R',
      singleArm,
      s,
      x,
      r: 0.26 * scaleMul,
      reach,
      spin: spinDir * spin,
      phase: phaseOffset,
      obj,
    });
  };

  const addBumper = (s: number, x: number, r = 0.76, col = '#ff5640', scaleMul = 1.0) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.disk, '#192537', 0, 0.44 * scaleMul, 0, r, 0.88 * scaleMul, r);
    addMesh(obj, SHARED_GEO.disk, getMaterial(col, false), 0, 0.58 * scaleMul, 0, r * 1.06, 0.28 * scaleMul, r * 1.06);
    addMesh(obj, SHARED_GEO.disk, getMaterial('#ffdf5c', false), 0, 0.90 * scaleMul, 0, r * 0.66, 0.1 * scaleMul, r * 0.66);
    mountBlenderObstacle({ key: 'bumper', holder: obj, radius: r, scale: scaleMul, tintColor: col });
    obstacles.push({ kind: 'B', s, x, r, reach: r, spin: 0, phase: 0, obj });
  };

  const addPin = (s: number, x: number, scaleMul = 1.0) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.disk, '#f3f7ff', 0, 0.48 * scaleMul, 0, 0.30 * scaleMul, 0.96 * scaleMul, 0.30 * scaleMul);
    addMesh(obj, SHARED_GEO.disk, getMaterial(course.trimColor, false), 0, 0.68 * scaleMul, 0, 0.34 * scaleMul, 0.18 * scaleMul, 0.34 * scaleMul);
    addMesh(obj, SHARED_GEO.sphere, '#ffffff', 0, 1.02 * scaleMul, 0, 0.30 * scaleMul, 0.30 * scaleMul, 0.30 * scaleMul);
    mountBlenderObstacle({ key: 'pin', holder: obj, scale: scaleMul });
    obstacles.push({ kind: 'P', s, x, r: 0.38 * scaleMul, reach: 0.38 * scaleMul, spin: 0, phase: 0, obj });
  };

  const addTornado = (s: number, variant: 'blue' | 'black', spd: number, ph: number, scaleMul = 1.0) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, 0, 0);
    const fallbackCol = variant === 'black' ? '#1c1f29' : '#35b4ff';
    const cone = addMesh(
      obj,
      SHARED_GEO.cone,
      keep(new THREE.MeshBasicMaterial({ color: fallbackCol, transparent: true, opacity: variant === 'black' ? 0.85 : 0.58 })),
      0,
      1.6 * scaleMul,
      0,
      (variant === 'black' ? 1.25 : 1.08) * scaleMul,
      3.2 * scaleMul,
      (variant === 'black' ? 1.25 : 1.08) * scaleMul,
    );
    cone.rotation.x = PI;
    obj.userData.tornadoMesh = obj;
    mountBlenderObstacle({ key: variant === 'black' ? 'tornadoBlack' : 'tornadoBlue', holder: obj, scale: scaleMul });
    obstacles.push({
      kind: 'N',
      variant,
      s,
      x: 0,
      r: (variant === 'black' ? 1.20 : 1.06) * scaleMul,
      reach: 8.5,
      spin: spd,
      phase: ph,
      obj,
    });
  };

  // Base course rows: mix single-arm & double-arm 360° rotors irregularly, clamped cleanly inside trackWidth & away from divider walls!
  const clampRowX = (sAt: number, rawX: number, pad = 0.68) => {
    const wHere = trackWidth(course, sAt);
    const medHere = trackMedian(course, sAt);
    const hi = Math.max(0.5, wHere - pad);
    let x = rawX;
    if (medHere > 0) {
      const side = rawX >= 0 ? 1 : -1;
      const lo = Math.min(hi, medHere + pad);
      x = side * Math.max(lo, Math.min(hi, Math.abs(rawX)));
    } else {
      x = Math.max(-hi, Math.min(hi, rawX));
    }
    const div = dividerAt(course, sAt, 1.45);
    if (div) {
      const clearWall = pad + WALL_RADIUS + 0.38;
      for (let j = 1; j < div.lanes; j++) {
        const wx = dividerX(course, div, clamp(sAt, div.start, div.end), j);
        if (Math.abs(x - wx) < clearWall) {
          const leftChLo = j > 1 ? dividerX(course, div, clamp(sAt, div.start, div.end), j - 1) + clearWall : -hi;
          const leftChHi = wx - clearWall;
          const rightChLo = wx + clearWall;
          const rightChHi = j < div.lanes - 1 ? dividerX(course, div, clamp(sAt, div.start, div.end), j + 1) - clearWall : hi;
          const preferRight = x >= wx;
          if (preferRight && rightChHi >= rightChLo) {
            x = Math.min(rightChHi, Math.max(rightChLo, x));
          } else if (leftChHi >= leftChLo) {
            x = Math.min(leftChHi, Math.max(leftChLo, x));
          } else if (rightChHi >= rightChLo) {
            x = Math.min(rightChHi, Math.max(rightChLo, x));
          }
        }
      }
    }
    return x;
  };
  // Hoisted interactive pads array so ALL obstacles & items share one universal zero-overlap spatial guard!
  const pads: PadEntity[] = [];

  const obsFootprintR = (o: ObstacleEntity): number => {
    if (o.kind === 'R') return o.reach + 0.32; // Full 360° rotor arm sweep circle!
    if (o.kind === 'V') return 1.05; // Full 1.76m destructible reverse barrier width
    if (o.kind === 'B') return o.r + 0.30;
    if (o.kind === 'C') return o.r + 0.35;
    if (o.kind === 'T') return o.r + 0.32;
    if (o.kind === 'G') return 1.85; // Moving finish gate sweep corridor
    return o.r + 0.28; // Pin ('P')
  };

  const padFootprintR = (type: PadType, half: number): number => {
    if (type === 'boost' || type === 'brake') return Math.max(1.35, half + 0.25);
    if (type === 'roster') return 1.25; // Blender 3D Lightning Medallion + glowing halo ring
    return 1.02; // Banana / EMP orb
  };

  // Universal spatial check: guarantees ZERO overlap between obstacles, rotors, items, pads, ramps & divider walls!
  const isSpotClear = (sAt: number, xAt: number, myR: number, padGap = 0.32): boolean => {
    if (sAt < 12 || sAt > LENGTH - 5.5) return false;
    if (course.ramps.some((rz) => Math.abs(sAt - (rz - 1.5)) < 4.2)) return false;
    const div = dividerAt(course, sAt, 1.35);
    if (div) {
      const sC = clamp(sAt, div.start, div.end);
      for (let j = 1; j < div.lanes; j++) {
        const wx = dividerX(course, div, sC, j);
        if (Math.abs(xAt - wx) < myR + WALL_RADIUS + 0.18) return false;
      }
    }
    for (const o of obstacles) {
      if (o.kind === 'F' || o.kind === 'N' || o.kind === 'W') continue;
      if (o.kind === 'G') {
        if (Math.abs(sAt - o.s) < myR + 1.4) return false;
        continue;
      }
      const minD = myR + obsFootprintR(o) + padGap;
      if (Math.hypot(sAt - o.s, xAt - o.x) < minD) return false;
    }
    for (const p of pads) {
      const minD = myR + padFootprintR(p.type, p.half) + padGap + 0.15;
      if (Math.hypot(sAt - p.s, xAt - p.x) < minD) return false;
    }
    return true;
  };

  const findCleanSpot = (
    sPref: number,
    xPref: number,
    myR: number,
    edgePad = 0.72,
    padGap = 0.32,
  ): { s: number; x: number } | null => {
    const x0 = clampRowX(sPref, xPref, edgePad);
    if (isSpotClear(sPref, x0, myR, padGap)) return { s: sPref, x: x0 };

    const dsList = [0, 3.0, -3.0, 5.6, -5.6, 8.2, -8.2, 11.0, -11.0, 14.0, -14.0];
    const dxList = [0, 2.2, -2.2, 3.8, -3.8, -xPref * 2];
    for (const ds of dsList) {
      const candS = clamp(sPref + ds, 14, LENGTH - 8.5);
      for (const dx of dxList) {
        if (ds === 0 && dx === 0) continue;
        const candX = clampRowX(candS, xPref + dx, edgePad);
        if (isSpotClear(candS, candX, myR, padGap)) return { s: candS, x: candX };
      }
    }
    return null;
  };

  for (const [s, kind, ...xs] of course.rows) {
    for (const x of xs) {
      const jitterS = s + (rand() - 0.5) * 3.2;
      const myR = kind === 'P' ? 0.66 : kind === 'B' ? 1.02 : ROTOR_SPECS[kind][0] + 0.32;
      const spot = findCleanSpot(jitterS, x, myR, kind === 'P' ? 0.65 : 0.75, 0.25);
      if (!spot) continue;
      if (kind === 'P') addPin(spot.s, spot.x);
      else if (kind === 'B') addBumper(spot.s, spot.x, 0.72);
      else {
        const useSingle = rand() < 0.48;
        addRotor(spot.s, spot.x, kind, rand() < 0.5 ? 1 : -1, rand() * PI * 2, useSingle);
      }
    }
  }

  // Pop-Up Safety Traffic Cone (라바콘) rising smoothly UP out of a recessed road hatch and retracting DOWN!
  const addPopupCone = (s: number, x: number, phase: number, speed = 1.05, scaleMul = 1.0) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0.01);
    // Recessed asphalt slot pit + orange hazard warning ring flush on road surface
    addMesh(obj, SHARED_GEO.disk, '#18202c', 0, 0.012, 0, 0.56 * scaleMul, 0.02, 0.56 * scaleMul);
    const hatchRing = addMesh(
      obj,
      SHARED_GEO.hoop,
      getMaterial('#ff621a', false),
      0,
      0.025,
      0,
      0.56 * scaleMul,
      0.56 * scaleMul,
      1,
    );
    hatchRing.rotation.x = -PI / 2;

    // Animated vertical lift holder for Blender obs-cone.glb
    const coneLift = addGroup(obj, 0, 0, 0);
    addMesh(coneLift, SHARED_GEO.cube, '#f24c0a', 0, 0.04, 0, 0.82 * scaleMul, 0.08 * scaleMul, 0.82 * scaleMul);
    addMesh(coneLift, SHARED_GEO.cone, '#ff540c', 0, 0.62 * scaleMul, 0, 0.34 * scaleMul, 1.16 * scaleMul, 0.34 * scaleMul);
    addMesh(coneLift, SHARED_GEO.disk, getMaterial('#f2f7ff', false), 0, 0.84 * scaleMul, 0, 0.18 * scaleMul, 0.14 * scaleMul, 0.18 * scaleMul);
    addMesh(coneLift, SHARED_GEO.disk, getMaterial('#f2f7ff', false), 0, 0.56 * scaleMul, 0, 0.24 * scaleMul, 0.14 * scaleMul, 0.24 * scaleMul);
    mountBlenderObstacle({ key: 'cone', holder: coneLift, scale: scaleMul });

    obj.userData.coneLift = coneLift;
    obj.userData.coneHatchRing = hatchRing;
    obstacles.push({
      kind: 'C',
      s,
      x,
      r: 0.44 * scaleMul,
      reach: 0.44 * scaleMul,
      spin: speed,
      phase,
      obj,
    });
  };

  // Helper to guarantee we NEVER stack two obstacles/rotors/items into the same spot while guarding BOTH sides!
  const hasObstacleNear = (sCheck: number, xCheck: number, minDs = 3.2, minDx = 2.0): boolean => {
    const myR = Math.max(0.85, minDx * 0.45);
    if (!isSpotClear(sCheck, xCheck, myR, 0.28)) return true;
    for (const o of obstacles) {
      if (o.kind === 'F' || o.kind === 'N' || o.kind === 'W') continue;
      if (Math.abs(o.s - sCheck) < minDs && Math.abs(o.x - xCheck) < minDx) return true;
    }
    return false;
  };

  // v6.5: FULL-LENGTH LEFT & RIGHT SIDE-EDGE + IRREGULAR MID-TRACK OBSTACLES!
  // Consistently guards BOTH outer left & right walls (±(w - 0.72)) so edge-hugging is NEVER a free pass!
  let curS = 16 + rand() * 3.5;
  let stepIdx = 0;
  while (curS < LENGTH - 58) {
    const w = trackWidth(course, curS);
    const med = trackMedian(course, curS);
    const isNearRamp = course.ramps.some((rz) => Math.abs(rz - curS) < 5.0);
    const inDivider = !!dividerAt(course, curS, 3.2);
    if (!isNearRamp && !inDivider) {
      // Flush against outer guardrails (±(w - 0.38)) so wall-hugging is blocked WITHOUT creating dead-end V-pockets!
      const sideEdge = Math.max(1.35, w - 0.38);
      if (med > 0) {
        // Forked section: guard BOTH outer guardrails & inner median flanks (skip last 12m before fork merge!)
        const branchW = w - med;
        const nearForkMerge = course.forks.some(([, endS]) => Math.abs(endS - curS) < 12);
        if (branchW > 3.1 && !nearForkMerge) {
          const outerPos = Math.max(med + 1.05, w - 0.40);
          const innerPos = med + branchW * 0.44;
          if (stepIdx % 2 === 0) {
            if (!hasObstacleNear(curS, -outerPos)) addBumper(curS, -outerPos, 0.62, '#ff6d38', 0.82);
            if (!hasObstacleNear(curS + 2.2, outerPos)) addPin(curS + 2.2, outerPos, 0.85);
            if (!hasObstacleNear(curS + 3.4, -innerPos)) addPin(curS + 3.4, -innerPos, 0.82);
          } else {
            if (!hasObstacleNear(curS, outerPos)) addBumper(curS, outerPos, 0.62, '#ff6d38', 0.82);
            if (!hasObstacleNear(curS + 2.2, -outerPos)) addPin(curS + 2.2, -outerPos, 0.85);
            if (!hasObstacleNear(curS + 3.4, innerPos)) addPin(curS + 3.4, innerPos, 0.82);
          }
        }
      } else {
        const pattern = stepIdx % 5;
        const flip = stepIdx % 2 === 0 ? 1 : -1;
        if (pattern === 0) {
          // Twin Outer Side-Wall Guard Bumpers (Left + staggered Right right along guardrails!)
          if (!hasObstacleNear(curS, -sideEdge)) addBumper(curS, -sideEdge, 0.64, '#ff6d38', 0.84);
          if (!hasObstacleNear(curS + 2.6 + rand() * 1.8, sideEdge)) addBumper(curS + 2.6 + rand() * 1.8, sideEdge, 0.62, '#ff358b', 0.82);
        } else if (pattern === 1) {
          // Asymmetric Single-Arm 360° Edge Rotor sweeping inward from guardrail + Opposite Side Bumper!
          const rX = flip * (sideEdge - 0.25);
          if (!hasObstacleNear(curS, rX, 3.8, 2.4)) addRotor(curS, rX, 'S', -flip, rand() * PI * 2, true, 0.86);
          if (!hasObstacleNear(curS + 2.4, -flip * sideEdge)) addBumper(curS + 2.4, -flip * sideEdge, 0.60, '#ff6d38', 0.82);
        } else if (pattern === 2) {
          // Both-Sides Guard Pins + Irregular Center Slalom Pin!
          if (!hasObstacleNear(curS, -sideEdge)) addPin(curS, -sideEdge, 0.86);
          if (!hasObstacleNear(curS + 1.8, sideEdge)) addPin(curS + 1.8, sideEdge, 0.86);
          const midX = (rand() - 0.5) * (w * 0.58);
          if (!hasObstacleNear(curS + 3.8, midX)) addPin(curS + 3.8, midX, 0.86);
        } else if (pattern === 3) {
          // Off-center Mixed Double/Single Rotor + BOTH Left & Right Side Edge Bumpers/Pins!
          const offX = flip * (0.22 + rand() * 0.28) * (w - 1.1);
          if (!hasObstacleNear(curS, offX, 4.0, 2.4)) {
            addRotor(curS, offX, rand() < 0.62 ? 'S' : 'M', flip, rand() * PI * 2, rand() < 0.55, 0.86);
          }
          if (!hasObstacleNear(curS + 2.6, -flip * sideEdge)) addBumper(curS + 2.6, -flip * sideEdge, 0.62, '#ff358b', 0.82);
          if (!hasObstacleNear(curS + 4.4, flip * sideEdge)) addPin(curS + 4.4, flip * sideEdge, 0.85);
        } else {
          // Twin Staggered Edge Bumpers + Opposite Side Inward Single-Arm Sweeper!
          if (!hasObstacleNear(curS, -sideEdge)) addPin(curS, -sideEdge, 0.86);
          if (!hasObstacleNear(curS + 2.0, sideEdge)) addBumper(curS + 2.0, sideEdge, 0.60, '#ff6d38', 0.82);
          const rX = -flip * (sideEdge - 0.35);
          if (!hasObstacleNear(curS + 4.2, rX, 3.8, 2.4)) addRotor(curS + 4.2, rX, 'S', flip, rand() * PI * 2, true, 0.84);
        }
      }
    }
    // Crisp irregular longitudinal spacing (8.2m .. 13.4m) so BOTH outer sides stay genuinely guarded!
    curS += 8.2 + rand() * 5.2;
    stepIdx++;
  }

  // v6.7 POP-UP TRAFFIC CONES (라바콘): Placed primarily along sparse Left & Right Outer Sides!
  // Rises from beneath the asphalt & drops back down; colliding freezes movement for 1~2 seconds!
  let coneS = 22 + rand() * 5.0;
  let coneIdx = 0;
  while (coneS < LENGTH - 20) {
    const w = trackWidth(course, coneS);
    const med = trackMedian(course, coneS);
    const isNearRamp = course.ramps.some((rz) => Math.abs(rz - coneS) < 5.5);
    const inDivider = !!dividerAt(course, coneS, 3.6);
    const nearForkMerge = course.forks.some(([, endS]) => Math.abs(endS - coneS) < 12);
    if (!isNearRamp && !inDivider && !nearForkMerge) {
      const side = coneIdx % 2 === 0 ? -1 : 1;
      const candidateSides = [side, -side];
      for (const sd of candidateSides) {
        const edgeX = sd * Math.max(1.3, w - 0.52);
        if (med > 0 && Math.abs(edgeX) < med + 1.1) continue;
        // Fill outer-side gaps where no existing obstacle is within 4.6m longitudinally!
        if (!hasObstacleNear(coneS, edgeX, 4.6, 2.2)) {
          const isNearGoal = coneS > LENGTH - 55;
          addPopupCone(
            coneS,
            edgeX,
            coneIdx * 1.45 + course.id * 0.8,
            0.95 + (coneIdx % 3) * 0.14,
            isNearGoal ? 0.84 : 0.96,
          );
          break;
        }
      }
    }
    coneS += 11.5 + rand() * 6.5;
    coneIdx++;
  }

  // BALANCED MINIATURIZED FINAL GAUNTLET (v6.4: Tuned by Difficulty Tier so ALL 8 maps finish within limit!)
  const isYangpago = course.id === 1;
  const isEasy = course.difficulty === 'easy';
  const isNormal = course.difficulty === 'normal';
  const finalRotors: [number, 'S' | 'M' | 'L', number, boolean][] = isEasy
    ? [
        [LENGTH - 50.0, 'S', -0.66, true],
        [LENGTH - 36.5, 'S', 0.44, false],
        [LENGTH - 22.0, 'S', -0.26, true],
      ]
    : isYangpago || isNormal
      ? [
          [LENGTH - 52.0, 'S', -0.68, true],
          [LENGTH - 42.0, 'S', 0.45, false],
          [LENGTH - 31.5, 'S', -0.22, true],
          [LENGTH - 21.0, 'S', 0.62, true],
        ]
      : [
          [LENGTH - 53.5, 'M', -0.74, true],
          [LENGTH - 44.0, 'S', 0.48, false],
          [LENGTH - 34.5, 'S', -0.18, true],
          [LENGTH - 25.0, 'S', 0.72, true],
          [LENGTH - 16.5, 'S', -0.44, true],
        ];
  finalRotors.forEach(([baseS, sz, frac, isSingle], idx) => {
    const s = baseS + (rand() - 0.5) * 1.5;
    const w = trackWidth(course, s);
    const x = frac * Math.max(1.2, w - 0.78);
    const nearScale = s > LENGTH - 28 ? 0.52 : 0.62;
    const spot = findCleanSpot(s, x, ROTOR_SPECS[sz][0] * nearScale + 0.35, 0.72, 0.22);
    if (spot) addRotor(spot.s, spot.x, sz, idx % 2 === 0 ? 1 : -1, rand() * PI * 2, isSingle, nearScale);
  });

  // Finish-Entrance Mini 360° Single-Arm Rotor (ONLY on Pinball maps so standard maps don't double-stack with Gate 'G'!)
  if (course.pinballFinish) {
    const gateRotorS = LENGTH - 6.8;
    addRotor(
      gateRotorS,
      0,
      'S',
      course.id % 2 === 0 ? 1 : -1,
      course.id * 1.1,
      true, // Always sleek single-arm 360° gate on pinball finish!
      0.48,
    );
  }

  // Compact Mini Final-Sector Bumpers (guarding BOTH left & right outer edges all the way to final sprint!)
  const finalBumpers: [number, number][] = isEasy
    ? [
        [LENGTH - 47.0, 0.88],
        [LENGTH - 39.0, -0.88],
        [LENGTH - 28.0, 0.86],
        [LENGTH - 19.0, -0.84],
      ]
    : isYangpago || isNormal
      ? [
          [LENGTH - 49.0, 0.88],
          [LENGTH - 41.0, -0.88],
          [LENGTH - 31.0, 0.86],
          [LENGTH - 22.0, -0.84],
        ]
      : [
          [LENGTH - 50.0, 0.90],
          [LENGTH - 42.0, -0.88],
          [LENGTH - 33.5, 0.88],
          [LENGTH - 24.5, -0.86],
          [LENGTH - 17.5, 0.82],
        ];
  for (const [baseS, frac] of finalBumpers) {
    const bs = baseS + (rand() - 0.5) * 1.4;
    const w = trackWidth(course, bs);
    // Outer-edge bumpers sit flush against guardrail (±(w - 0.34)) so they bounce cars inward cleanly (zero V-pocket!)
    const xPos = Math.abs(frac) > 0.7 ? Math.sign(frac) * Math.max(1.2, w - 0.34) : frac * Math.max(1.1, w - 0.65);
    if (isSpotClear(bs, xPos, 0.76, 0.22)) addBumper(bs, xPos, 0.46, '#ff358b', 0.60);
  }

  // Compact Mini Final-Sector Pins (nimble slalom bollards guarding both outer edges & mid lanes!)
  const finalPins: [number, number][] = isEasy
    ? [
        [LENGTH - 44.0, -0.88],
        [LENGTH - 34.0, 0.86],
        [LENGTH - 23.0, -0.84],
        [LENGTH - 14.5, 0.80],
      ]
    : isYangpago || isNormal
      ? [
          [LENGTH - 45.0, -0.88],
          [LENGTH - 36.0, 0.88],
          [LENGTH - 26.5, -0.86],
          [LENGTH - 17.5, 0.82],
        ]
      : [
          [LENGTH - 46.5, -0.90],
          [LENGTH - 38.5, 0.88],
          [LENGTH - 29.5, -0.35],
          [LENGTH - 21.0, -0.86],
          [LENGTH - 13.5, 0.80],
        ];
  for (const [baseS, frac] of finalPins) {
    const ps = baseS + (rand() - 0.5) * 1.3;
    const w = trackWidth(course, ps);
    const xPos = Math.abs(frac) > 0.7 ? Math.sign(frac) * Math.max(1.1, w - 0.30) : frac * Math.max(1.0, w - 0.62);
    if (isSpotClear(ps, xPos, 0.56, 0.22)) addPin(ps, xPos, 0.60);
  }

  // =========================================================================
  // v6.4 PASSABLE FINAL TRAPS: 1~2 Compact Oncoming Tires + 3 Balanced Tornadoes!
  // =========================================================================
  const tireLanes = isYangpago || isEasy || isNormal ? [0.0] : [-0.40, 0.40];
  tireLanes.forEach((laneFrac, idx) => {
    const startS = LENGTH - 16 - idx * 20;
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, startS, 0, 0.46);
    const wheel = addMesh(obj, SHARED_GEO.disk, '#181c22', 0, 0, 0, 0.46, 0.34, 0.46);
    wheel.rotation.z = PI / 2;
    const rim = addMesh(obj, SHARED_GEO.disk, getMaterial('#ff384c', false), 0, 0, 0, 0.28, 0.38, 0.28);
    rim.rotation.z = PI / 2;
    obj.userData.tireMesh = obj;
    mountBlenderObstacle({ key: 'tire', holder: obj, scale: 0.66 });
    obstacles.push({
      kind: 'W',
      s: LENGTH - 6,
      x: laneFrac,
      r: 0.46,
      reach: 52,
      spin: 11.0 + idx * 1.3,
      phase: idx * 24.0 + course.id * 3.1,
      obj,
    });
  });

  // 3 Balanced Roaming Blender Tornadoes — ALWAYS placed on completely divider-free, ramp-free open road!
  const placedTornadoS: number[] = [];
  const findClearTornadoS = (preferredS: number, variant: 'blue' | 'black'): number => {
    const backClear = variant === 'black' ? 11.2 : 6.8;
    const frontClear = 6.8;
    const isClear = (cand: number): boolean => {
      if (cand < 28 || cand > LENGTH - 18) return false;
      for (const d of course.dividers) {
        if (cand + frontClear >= d.start && cand - backClear <= d.end) return false;
      }
      if (course.ramps.some((rz) => Math.abs(rz - cand) < 5.5)) return false;
      if (placedTornadoS.some((ps) => Math.abs(ps - cand) < 22)) return false;
      return true;
    };
    if (isClear(preferredS)) {
      placedTornadoS.push(preferredS);
      return preferredS;
    }
    for (let delta = 2; delta <= 64; delta += 2) {
      for (const sign of [1, -1]) {
        const cand = preferredS + sign * delta;
        if (isClear(cand)) {
          placedTornadoS.push(cand);
          return cand;
        }
      }
    }
    placedTornadoS.push(preferredS);
    return preferredS;
  };
  addTornado(findClearTornadoS(86, 'blue'), 'blue', 1.15, 0.6 + course.id * 0.9, 0.92);
  addTornado(findClearTornadoS(146, 'black'), 'black', -1.32, 2.3 + course.id * 1.2, 0.90);
  addTornado(findClearTornadoS(LENGTH - 28, 'blue'), 'blue', 1.38, 1.1 + course.id * 0.7, 0.68);

  // Trackside Giant Wind-Turbine Blowers ('F')
  [
    [LENGTH - 31, -1, 0.3],
    [LENGTH - 13, 1, 2.2],
  ].forEach(([ws, side, ph]) => {
    const w = trackWidth(course, ws) + 1.05;
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, ws, side * w, 0);
    obj.rotation.y += side > 0 ? -PI / 2 : PI / 2;
    addMesh(obj, SHARED_GEO.disk, '#2c394a', 0, 1.35, 0, 1.25, 0.72, 1.25).rotation.x = PI / 2;
    const blades = addGroup(obj, 0, 1.35, 0.38);
    addMesh(blades, SHARED_GEO.cube, getMaterial('#ffdf46', false), 0, 0, 0, 2.1, 0.22, 0.08);
    addMesh(blades, SHARED_GEO.cube, getMaterial('#ffdf46', false), 0, 0, 0, 0.22, 2.1, 0.08);
    obj.userData.fanBlades = blades;
    mountBlenderObstacle({ key: 'windfan', holder: obj });
    obstacles.push({
      kind: 'F',
      s: ws,
      x: side,
      r: 13.0,
      reach: 15.0,
      spin: 12.0,
      phase: ph + course.id * 0.8,
      obj,
    });
  });

  if (course.pinballFinish) {
    // Cleanly set outer funnel bumpers on Pinball maps (wide center opening for smooth passage!)
    const wFunnel = trackWidth(course, LENGTH - 13.5);
    if (isSpotClear(LENGTH - 13.5, -(wFunnel - 0.55), 0.74, 0.2)) addBumper(LENGTH - 13.5, -(wFunnel - 0.55), 0.44, '#ff358b', 0.58);
    if (isSpotClear(LENGTH - 13.5, wFunnel - 0.55, 0.74, 0.2)) addBumper(LENGTH - 13.5, wFunnel - 0.55, 0.44, '#ff358b', 0.58);
    const pL = findCleanSpot(LENGTH - 21.0, -2.0, 0.56, 0.55, 0.2);
    if (pL) addPin(pL.s, pL.x, 0.58);
    const pR = findCleanSpot(LENGTH - 21.0, 2.0, 0.56, 0.55, 0.2);
    if (pR) addPin(pR.s, pR.x, 0.58);
  } else {
    const endS = LENGTH - 5.6;
    const endObj = addGroup(trackGroup);
    alignOnTrack(endObj, endS, 0, 0);
    addMesh(endObj, SHARED_GEO.cube, '#1c2938', 0, 0.36, 0, 0.96, 0.64, 0.38);
    addMesh(endObj, SHARED_GEO.cube, getMaterial('#ff4f5a', false), 0, 0.50, 0, 1.0, 0.16, 0.40);
    mountBlenderObstacle({ key: 'gate', holder: endObj, scale: 0.66 });
    obstacles.push({ kind: 'G', s: endS, x: 0, r: 0.46, reach: 0.46, spin: 0, phase: 0, obj: endObj });
  }

  // Reverse Traps (Blender 3D Holographic Gate) & Titanium Thumbtacks (Blender 3D Spike)!
  const revTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#202d3d';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ed6b25';
    c.lineWidth = 10;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#ffe69b';
    c.font = '900 54px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('◀◀', w / 2, h / 2);
  });
  const revMat = keep(new THREE.MeshBasicMaterial({ map: keep(revTex) }));
  const allReverseRows: [number, number][] = [
    ...course.reverseRows,
    [LENGTH - 43, (course.id % 2 === 0 ? 1 : -1) * Math.min(2.2, trackWidth(course, LENGTH - 43) * 0.5)],
  ];
  for (const [rawS, rawX] of allReverseRows) {
    const spot = findCleanSpot(rawS, rawX, 1.05, 1.0, 0.30);
    if (!spot) continue;
    const { s, x } = spot;
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    const pivot = addGroup(obj);
    obj.userData.revPivot = pivot;
    addMesh(pivot, SHARED_GEO.cube, revMat, 0, 0.56, 0, 1.56, 0.96, 0.34);
    mountBlenderObstacle({ key: 'reverse', holder: pivot });
    obj.visible = !!level;
    obstacles.push({
      kind: 'V',
      s,
      x,
      r: 0.88,
      reach: 0.88,
      spin: 0,
      phase: 0,
      plate: true,
      hp: 3,
      maxHp: 3,
      breakAnim: 0,
      obj,
    });
  }

  const addTack = (s: number, x: number) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.disk, '#182121', 0, 0.072, 0, 0.52, 0.133, 0.52);
    addMesh(obj, SHARED_GEO.disk, getMaterial('#c5fc2e', false), 0, 0.153, 0, 0.485, 0.068, 0.485);
    addMesh(obj, SHARED_GEO.disk, '#384321', 0, 0.212, 0, 0.35, 0.081, 0.35);
    addMesh(obj, SHARED_GEO.cone, '#eeffff', 0, 0.606, 0, 0.205, 0.83, 0.205);
    const ring = addMesh(obj, SHARED_GEO.hoop, getMaterial('#d8ff5c', false), 0, 0.068, 0, 0.64, 0.64, 1);
    ring.rotation.x = -PI / 2;
    mountBlenderObstacle({ key: 'tack', holder: obj });
    obj.visible = !!level;
    obstacles.push({ kind: 'T', s, x, r: 0.44, reach: 0.44, spin: 0, phase: 0, obj });
  };

  const allTackRows: [number, ...number[]][] = [
    ...course.tackRows,
    [LENGTH - 50, -2.0, 2.0],
  ];
  for (const [rawS, ...xs] of allTackRows) {
    for (const rawX of xs) {
      const spot = findCleanSpot(rawS, rawX, 0.76, 0.68, 0.25);
      if (spot) addTack(spot.s, spot.x);
    }
  }

  // Interactive Track Pads (guaranteed zero overlap with any obstacle, rotor, divider, ramp, or other item!)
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

  const addPad = (type: PadType, sPref: number, xPref: number, half = 1.2) => {
    const myR = padFootprintR(type, half);
    const spot = findCleanSpot(sPref, xPref, myR, Math.min(1.15, half), 0.35);
    if (!spot) return;
    const { s, x } = spot;
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, type === 'banana' ? 0.01 : 0.05);
    if (type === 'boost' || type === 'brake') {
      const m = addMesh(obj, SHARED_GEO.plane, type === 'boost' ? boostMat : brakeMat, 0, 0.02, 0, half * 2, 2.7, 1);
      m.rotation.x = -PI / 2;
    } else if (type === 'banana') {
      // Grounded flat on the asphalt (KartRider style — NEVER hovering or spinning in mid-air!)
      obj.rotation.y += ((s * 1.73 + x * 0.91) % (PI * 2));
      const b = addGroup(obj, 0, 0, 0);
      addMesh(b, SHARED_GEO.cone, '#ffe135', 0, 0.18, 0, 0.36, 0.42, 0.36);
      addMesh(b, SHARED_GEO.cube, '#4d7a14', 0, 0.42, 0, 0.09, 0.14, 0.09);
      mountBlenderObstacle({ key: 'banana', holder: obj });
    } else if (type === 'electric') {
      const e = addGroup(obj, 0, 0.48, 0);
      addMesh(e, SHARED_GEO.sphere, getMaterial('#5ae9ff', false), 0, 0, 0, 0.36, 0.36, 0.36);
      const r = addMesh(e, SHARED_GEO.hoop, getMaterial('#ffffff', false), 0, 0, 0, 0.58, 0.58, 1);
      r.rotation.x = PI / 3;
      obj.userData.spinItem = e;
    } else if (type === 'roster') {
      // Intuitive Blender 3D Electric-Blue Lightning Medallion Power-Up + glowing ground pickup ring!
      const groundHalo = addMesh(obj, SHARED_GEO.hoop, getMaterial('#38b6ff', false), 0, 0.03, 0, 0.96, 0.96, 1);
      groundHalo.rotation.x = -PI / 2;
      const groundCore = addMesh(obj, SHARED_GEO.hoop, getMaterial('#ffdf46', false), 0, 0.035, 0, 0.62, 0.62, 1);
      groundCore.rotation.x = -PI / 2;

      const r = addGroup(obj, 0, 0.44, 0);
      // Lightweight fallback emblem until Blender GLB mounts
      const fbDisc = addMesh(r, SHARED_GEO.disk, getMaterial('#1588ff', false), 0, 0.52, 0, 0.68, 0.16, 0.68);
      fbDisc.rotation.x = PI / 2;
      addMesh(r, SHARED_GEO.cube, getMaterial('#ffffff', false), 0, 0.52, 0, 0.24, 0.72, 0.24);
      mountBlenderObstacle({ key: 'rosterBolt', holder: r });
      obj.userData.spinItem = r;
    }
    obj.visible = !!level;
    pads.push({ type, s, x, half, obj });
  };

  // Boost pads (reduced density) + 5 Mid/Late-Track 360° Roster Items clearly spread across the course!
  for (const s of [96]) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    const x = med > 0 ? (med + w) * 0.5 * (course.id % 2 === 0 ? 1 : -1) : 0;
    addPad('boost', s, x, 1.25);
  }
  course.boostChains.forEach(([s, x], idx) => {
    if (idx % 3 === 0) addPad('boost', s, x, 1.2);
  });
  // v6.2: Place 5 glowing 360° Roster Items along mid & late track so spectators clearly enjoy 360° aerial flips!
  const rosterSpots: [number, number][] = [
    [36, -0.45],
    [76, 0.42],
    [118, 0.0],
    [158, -0.52],
    [198, 0.36],
  ];
  for (const [rs, frac] of rosterSpots) {
    const w = trackWidth(course, rs);
    const med = trackMedian(course, rs);
    const x =
      med > 0
        ? (frac >= 0 ? 1 : -1) * (med + (w - med) * 0.5)
        : clampRowX(rs, frac * Math.max(1.5, w - 1.2), 1.05);
    addPad('roster', rs, x, 1.15);
  }
  const hazardSpots: [PadType, number, number][] = [
    ['banana', 56, -2.1],
    ['brake', 88, 1.9],
    ['electric', 118, -1.6],
    ['banana', 152, 2.0],
    ['brake', 176, -1.8],
    [course.end[0], LENGTH - 30, -1.5],
    [course.end[1], LENGTH - 22, 1.5],
  ];
  for (const [tp, s, rawX] of hazardSpots) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    let x = rawX;
    if (med > 0) x = Math.sign(rawX || 1) * (med + (w - med) * 0.5);
    else x = clampRowX(s, rawX, 1.15);
    addPad(tp, s, x, 1.05);
  }

  // Leave a clear tyre path down the middle, even at the narrowest finish.
  // Search only after all existing items have claimed their original positions.
  const addFinishTack = (distance: number, side: number) => {
    for (const offset of [0, -0.7, 0.7, -1.4, 1.4, -2.1, 2.1]) {
      const s = LENGTH - distance + offset;
      if (s > LENGTH - 8 || obstacles.some((o) => o.kind === 'T' && Math.abs(o.s - s) < 3.1)) continue;
      for (const lane of [1.7, 2.12, 1.48]) {
        const x = clampRowX(s, side * lane, 0.68);
        if (x * side >= 1.43 && isSpotClear(s, x, 0.76, 0.25)) {
          addTack(s, x);
          return;
        }
      }
    }
  };
  const firstSide = course.id % 2 === 0 ? 1 : -1;
  addFinishTack(20, firstSide);
  addFinishTack(14.4, -firstSide);
  addFinishTack(9.4, firstSide);

  // =========================================================================
  // 8. RICH F1 CIRCUIT ENVIRONMENT WITH TRACK CLEARANCE GUARD, COLLIDERS & OCCLUDERS!
  // =========================================================================
  buildF1CircuitArchitecture(course, trackGroup, keep, runoffExtra, colliders, registerOccluder);

  return { obstacles, pads, gate, colliders, occluders, ownedResources: owned };
}

function buildF1CircuitArchitecture(
  course: CourseConfig,
  root: THREE.Group,
  keep: <T extends { dispose: () => void }>(item: T) => T,
  runoffExtra: number,
  colliders: TrackCollider[],
  registerOccluder: (group: THREE.Object3D) => void,
) {
  // Pre-sample full curved track centerline so NO building EVER intrudes onto another curve/lane!
  const trackSamples: { x: number; z: number; clearR: number }[] = [];
  const tmpPt = new THREE.Vector3();
  for (let ts = -8; ts <= LENGTH + 22; ts += 2.2) {
    trackPoint(course, 0, ts, 0, tmpPt);
    trackSamples.push({ x: tmpPt.x, z: tmpPt.z, clearR: trackWidth(course, ts) + runoffExtra + 1.4 });
  }
  const isClearOfTrack = (wx: number, wz: number, footprintR: number): boolean => {
    for (let i = 0; i < trackSamples.length; i++) {
      const sp = trackSamples[i];
      const dx = wx - sp.x;
      const dz = wz - sp.z;
      const minD = sp.clearR + footprintR;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };

  // Spectator crowd texture for F1 Grandstands!
  const crowdTex = keep(
    makeCanvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#1b2433';
      c.fillRect(0, 0, w, h);
      const colors = ['#ff4d5a', '#4cf5ff', '#ffdf46', '#ffffff', '#ff8b3d', '#62ff9e'];
      for (let row = 0; row < 6; row++) {
        c.fillStyle = '#263447';
        c.fillRect(0, row * 21 + 14, w, 5);
        for (let col = 4; col < w; col += 11) {
          c.fillStyle = colors[(row * 7 + col) % colors.length];
          c.fillRect(col, row * 21 + 4, 7, 9);
        }
      }
    }),
  );
  const crowdMat = keep(new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.7 }));

  // Building window facade texture
  const facadeTex = keep(
    makeCanvasTexture(128, 256, (c, w, h) => {
      c.fillStyle = course.theme === 'village' ? '#ece5d8' : course.theme === 'ice' ? '#b8e8fa' : '#121b2b';
      c.fillRect(0, 0, w, h);
      for (let y = 14; y < h - 14; y += 26) {
        for (let x = 12; x < w - 12; x += 24) {
          c.fillStyle =
            course.theme === 'village'
              ? '#4b6c8c'
              : course.theme === 'ice'
                ? '#4ea8d6'
                : (x + y) % 3 === 0
                  ? '#53f6ff'
                  : (x + y) % 5 === 0
                    ? '#ffdb4d'
                    : '#21344d';
          c.fillRect(x, y, 14, 16);
        }
      }
    }),
  );
  const facadeMat = keep(new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.55 }));

  // Helper: Multi-tier Covered F1 Grandstand (clearance-guarded + collider + camera occluder!)
  const placeGrandstand = (s: number, side: number) => {
    const w = trackWidth(course, s) + runoffExtra + 5.2;
    const worldPt = trackPoint(course, side * w, s, -0.3);
    if (!isClearOfTrack(worldPt.x, worldPt.z, 3.2)) return;
    const gs = addGroup(root);
    gs.position.copy(worldPt);
    gs.rotation.y = trackYaw(course, s) + (side > 0 ? -PI / 2 : PI / 2);

    addMesh(gs, SHARED_GEO.cube, '#1c2738', 0, 1.4, -1.6, 13.5, 2.8, 3.8);
    const tier = addMesh(gs, SHARED_GEO.cube, crowdMat, 0, 2.35, 0.35, 13.2, 2.9, 1.6);
    tier.rotation.x = -0.38;
    addMesh(gs, SHARED_GEO.cube, '#e6eef7', 0, 5.4, -0.4, 14.2, 0.28, 5.4);
    addMesh(gs, SHARED_GEO.cube, getMaterial(course.curbA, false), 0, 5.25, 2.25, 14.2, 0.22, 0.14);
    for (const px of [-5.8, 0, 5.8]) {
      addMesh(gs, SHARED_GEO.cube, '#364a63', px, 2.8, -3.1, 0.34, 5.4, 0.34);
    }
    registerOccluder(gs);
    colliders.push({ wx: worldPt.x, wz: worldPt.z, radius: 3.4, sHint: s, kind: 'stand' });
  };

  // Helper: F1 Pit Garage Building along Start/Finish Straight!
  const placePitBuilding = (s: number, side: number) => {
    const w = trackWidth(course, s) + runoffExtra + 5.8;
    const worldPt = trackPoint(course, side * w, s, -0.2);
    if (!isClearOfTrack(worldPt.x, worldPt.z, 3.5)) return;
    const pb = addGroup(root);
    pb.position.copy(worldPt);
    pb.rotation.y = trackYaw(course, s) + (side > 0 ? -PI / 2 : PI / 2);
    addMesh(pb, SHARED_GEO.cube, '#1b2636', 0, 2.4, -1.4, 16.5, 4.8, 4.6);
    addMesh(pb, SHARED_GEO.cube, '#dbe6f2', 0, 4.95, -1.1, 17.0, 0.45, 5.2);
    addMesh(pb, SHARED_GEO.cube, getMaterial('#4ef5ff', false), 0, 4.72, 1.52, 16.8, 0.16, 0.08);
    for (let i = -2; i <= 2; i++) {
      addMesh(pb, SHARED_GEO.cube, '#0a111c', i * 3.0, 1.35, 0.94, 2.2, 2.4, 0.12);
      addMesh(pb, SHARED_GEO.cube, getMaterial('#ffdf46', false), i * 3.0, 2.68, 0.98, 2.1, 0.14, 0.06);
    }
    registerOccluder(pb);
    colliders.push({ wx: worldPt.x, wz: worldPt.z, radius: 3.6, sHint: s, kind: 'building' });
  };

  // Place iconic F1 Grandstands & Pit Building near Start, Mid-Circuit, and Finish!
  placePitBuilding(4, -1);
  placeGrandstand(4, 1);
  placeGrandstand(LENGTH * 0.48, -1);
  placeGrandstand(LENGTH - 6, -1);
  placeGrandstand(LENGTH - 6, 1);

  // Place Trackside Chicane Safety Bolsters OUTSIDE the curb on the runoff (NEVER pinches cars!)
  for (let s = 26; s < LENGTH - 22; s += 26) {
    const fr = trackFrame(course, s);
    if (Math.abs(fr.curvature) > 0.024) {
      const innerSide = fr.curvature > 0 ? 1 : -1;
      const w = trackWidth(course, s) + 1.35;
      const block = addGroup(root);
      const bp = trackPoint(course, innerSide * w, s, 0);
      block.position.copy(bp);
      block.rotation.y = fr.yaw;
      addMesh(block, SHARED_GEO.disk, course.theme === 'ice' ? '#9ae8ff' : '#253244', 0, 0.55, 0, 0.62, 1.1, 0.62);
      addMesh(block, SHARED_GEO.disk, getMaterial(course.curbA, false), 0, 0.85, 0, 0.68, 0.24, 0.68);
      colliders.push({ wx: bp.x, wz: bp.z, radius: 0.62, sHint: s, kind: 'pillar' });
    }
  }

  // Place F1 Stadium Floodlight Pylons + Sightline-Safe Theme Landmarks along the whole circuit!
  const count = 48;
  for (let i = 0; i < count; i++) {
    const s = 12 + (i / count) * (LENGTH - 18);
    const side = i % 2 === 0 ? -1 : 1;
    const w = trackWidth(course, s) + runoffExtra;
    const fr = trackFrame(course, s);

    // F1 High-Mast Stadium Floodlight Towers every 4th interval (clearance checked!)
    if (i % 4 === 0) {
      const lpt = trackPoint(course, side * (w + 1.6), s, 0);
      if (isClearOfTrack(lpt.x, lpt.z, 0.5)) {
        const lt = addGroup(root);
        lt.position.copy(lpt);
        lt.rotation.y = fr.yaw + (side > 0 ? -PI / 2 : PI / 2);
        addMesh(lt, SHARED_GEO.disk, '#2a374a', 0, 4.4, 0, 0.22, 8.8, 0.22);
        const head = addMesh(lt, SHARED_GEO.cube, '#1c2838', 0, 8.9, 0.4, 2.2, 0.72, 0.4);
        head.rotation.x = 0.35;
        const bulb = addMesh(lt, SHARED_GEO.cube, getMaterial('#fff8db', false), 0, 8.82, 0.62, 1.95, 0.52, 0.1);
        bulb.rotation.x = 0.35;
        registerOccluder(lt);
        colliders.push({ wx: lpt.x, wz: lpt.z, radius: 0.45, sHint: s, kind: 'pillar' });
      }
    }

    // Avoid placing tall buildings on tight inner curve apexes so camera sightlines stay open!
    const isInnerApex = Math.abs(fr.curvature) > 0.026 && Math.sign(fr.curvature) === side;
    const dist = w + (isInnerApex ? 13.5 : 10.2) + ((i * 7) % 10);
    const pt = trackPoint(course, side * dist, s, -1.2);
    if (!isClearOfTrack(pt.x, pt.z, 3.0)) continue;

    const landmark = addGroup(root);
    landmark.position.copy(pt);

    if (course.theme === 'village') {
      // 0: Sakura Cherry Blossom Trees + Mediterranean Sunlit Villas!
      if (i % 3 === 0) {
        const h = 5.5 + (i % 4) * 2.0;
        const bldg = addMesh(landmark, SHARED_GEO.cube, facadeMat, 0, h / 2, 0, 4.6, h, 4.4);
        bldg.rotation.y = fr.yaw;
        addMesh(landmark, SHARED_GEO.cube, '#e36452', 0, h + 0.35, 0, 4.9, 0.7, 4.7).rotation.y = fr.yaw;
      } else {
        addMesh(landmark, SHARED_GEO.disk, '#6b4932', 0, 1.9, 0, 0.36, 3.8, 0.36);
        addMesh(landmark, SHARED_GEO.sphere, '#ffb7d5', 0, 4.4, 0, 2.3, 2.0, 2.3);
        addMesh(landmark, SHARED_GEO.sphere, '#ffe3f0', 0.9, 5.1, 0.4, 1.5, 1.3, 1.5);
        addMesh(landmark, SHARED_GEO.sphere, '#ff8eb8', -0.8, 4.0, -0.5, 1.4, 1.2, 1.4);
      }
    } else if (course.theme === 'jungle') {
      // 1: Mayan Stepped Stone Temples + Lush Tropical Palms & Coral Outcrops!
      if (i % 3 === 0) {
        addMesh(landmark, SHARED_GEO.cube, '#a88a5e', 0, 1.2, 0, 6.2, 2.4, 6.2).rotation.y = fr.yaw;
        addMesh(landmark, SHARED_GEO.cube, '#bfa071', 0, 3.1, 0, 4.4, 1.6, 4.4).rotation.y = fr.yaw;
        addMesh(landmark, SHARED_GEO.cube, '#d6b685', 0, 4.5, 0, 2.6, 1.2, 2.6).rotation.y = fr.yaw;
        addMesh(landmark, SHARED_GEO.sphere, getMaterial('#38f5d6', false), 0, 5.5, 0, 0.75, 0.75, 0.75);
      } else {
        addMesh(landmark, SHARED_GEO.disk, '#6b4a2b', 0, 3.0, 0, 0.38, 6.0, 0.38);
        addMesh(landmark, SHARED_GEO.sphere, '#1ea866', 0, 6.2, 0, 3.1, 1.2, 3.1);
        addMesh(landmark, SHARED_GEO.sphere, '#40d684', 0.9, 6.9, 0.3, 1.8, 0.9, 1.8);
        addMesh(landmark, SHARED_GEO.sphere, '#ff785a', -1.4, 0.9, 1.1, 1.2, 1.1, 1.2);
      }
    } else if (course.theme === 'haunted') {
      // 4: Spooky Gothic Clocktowers + Glowing Jack-o'-Lanterns + Crooked Haunted Trees!
      if (i % 2 === 0) {
        const h = 8.5 + (i % 4) * 2.8;
        addMesh(landmark, SHARED_GEO.cube, '#221738', 0, h / 2 - 1, 0, 4.0, h, 4.0).rotation.y = fr.yaw;
        addMesh(landmark, SHARED_GEO.cone, '#461b7a', 0, h + 1.4, 0, 3.2, 4.6, 3.2);
        addMesh(landmark, SHARED_GEO.sphere, getMaterial('#8eff47', false), 0, h - 2.2, 2.05, 0.75, 0.75, 0.22);
      } else {
        addMesh(landmark, SHARED_GEO.disk, '#211829', 0, 2.4, 0, 0.36, 4.8, 0.36);
        addMesh(landmark, SHARED_GEO.sphere, getMaterial('#ff7b1c', false), 0, 1.1, 1.2, 1.35, 1.1, 1.35);
        addMesh(landmark, SHARED_GEO.cube, '#2a7520', 0, 2.2, 1.2, 0.28, 0.45, 0.28);
        addMesh(landmark, SHARED_GEO.cone, '#381e59', 0, 5.4, 0, 2.1, 3.2, 2.1);
      }
    } else if (course.theme === 'desert') {
      // 3: Giant Egyptian Pyramids + Golden-Tipped Obelisks!
      if (i % 3 === 0) {
        const h = 9.5 + (i % 3) * 3.0;
        addMesh(landmark, SHARED_GEO.cone, '#d99a4a', 0, h / 2 - 1, 0, h * 0.92, h, h * 0.92);
        addMesh(landmark, SHARED_GEO.cone, getMaterial('#ffe066', false), 0, h - 1.5, 0, h * 0.16, h * 0.18, h * 0.16);
      } else {
        const h = 7.5 + (i % 4) * 2.2;
        addMesh(landmark, SHARED_GEO.cube, '#c48342', 0, h / 2 - 1, 0, 1.5, h, 1.5);
        addMesh(landmark, SHARED_GEO.cone, getMaterial('#ffdb5c', false), 0, h - 0.5, 0, 1.1, 1.6, 1.1);
      }
    } else if (course.theme === 'ice') {
      // 2: Crystalline Glacier Spires + Frosted Arctic Pine Trees!
      const h = 7.5 + (i % 5) * 2.8;
      addMesh(landmark, SHARED_GEO.cone, i % 2 ? '#8ce4ff' : '#ddf7ff', 0, h / 2 - 1, 0, 2.8, h, 2.8);
      addMesh(landmark, SHARED_GEO.cone, '#f5fdff', 1.4, h * 0.32, 0.9, 1.6, h * 0.55, 1.6);
    } else if (course.theme === 'volcano') {
      // 5: Obsidian Volcano Peaks with Glowing Magma Craters & Fire Pillars!
      const h = 8.0 + (i % 4) * 3.2;
      addMesh(landmark, SHARED_GEO.cone, '#1f1415', 0, h / 2 - 2, 0, 3.6, h, 3.6);
      addMesh(landmark, SHARED_GEO.sphere, getMaterial('#ff5e14', false), 0, h - 2.1, 0, 1.15, 0.72, 1.15);
      addMesh(landmark, SHARED_GEO.sphere, getMaterial('#ffe14d', false), 0, h - 1.8, 0, 0.65, 0.45, 0.65);
    } else if (course.theme === 'cosmic') {
      // 6: Mario Kart Rainbow Road — Ringed Saturn Planets + Floating Rainbow Star Hoops!
      const yOff = 2.8 + (i % 5) * 2.2;
      const pCols = ['#ff42c6', '#38f2ff', '#ffdf46', '#72ff68', '#8a54ff'];
      addMesh(landmark, SHARED_GEO.sphere, pCols[i % pCols.length], 0, yOff, 0, 2.2, 2.2, 2.2);
      const ring = addMesh(landmark, SHARED_GEO.hoop, getMaterial(pCols[(i + 2) % pCols.length], false), 0, yOff, 0, 3.8, 3.8, 1);
      ring.rotation.set(1.1, 0.4, 0.3);
    } else {
      // 7: Cyberpunk Neo-Tokyo Skyscrapers with Glowing Neon Magenta/Cyan Hologram Strips!
      const h = 10.5 + (i % 5) * 3.8;
      const bldg = addMesh(landmark, SHARED_GEO.cube, facadeMat, 0, h / 2 - 3, 0, 4.8, h, 4.8);
      bldg.rotation.y = fr.yaw;
      const neonCol = i % 2 === 0 ? '#00f5ff' : '#ff2b9c';
      addMesh(landmark, SHARED_GEO.cube, getMaterial(neonCol, false), 0, h - 3.1, 0, 5.1, 0.48, 5.1).rotation.y = fr.yaw;
      addMesh(landmark, SHARED_GEO.cube, getMaterial(i % 2 === 0 ? '#ff2b9c' : '#ffea54', false), 0, h * 0.48, 2.48, 3.4, 1.8, 0.16).rotation.y = fr.yaw;
    }

    registerOccluder(landmark);
    colliders.push({ wx: pt.x, wz: pt.z, radius: 2.5, sHint: s, kind: 'building' });
  }
}
