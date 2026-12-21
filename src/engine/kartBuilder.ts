import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CourseConfig, RacerState } from '@/types/game';
import { DRIVERS, clamp, smooth, trackBank, trackPoint, trackSlope, trackTurn, trackYaw } from './tracks';
import {
  SHARED_GEO,
  addGroup,
  addMesh,
  getStudioEnvMap,
  makeCanvasTexture,
  sculpt,
} from './geometry';

const { sin, cos, PI } = Math;

const SNOW = '#fffdf9';
const INK = '#221717';
const COAL = '#2f201f';
const CAR_INK = '#0d141d';
const RUBBER = '#11151d';

const hideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.06 });
const faceMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const shellTrimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.62 });
const ledsMat = new THREE.MeshBasicMaterial({ vertexColors: true });

let enamelMats: THREE.MeshPhysicalMaterial[] | null = null;
let glazingMat: THREE.MeshPhysicalMaterial | null = null;
let nitroFlameMat: THREE.MeshBasicMaterial | null = null;
let driftFlameMat: THREE.MeshBasicMaterial | null = null;
let thrusterJetMat: THREE.MeshBasicMaterial | null = null;
let thrusterVaporMat: THREE.MeshBasicMaterial | null = null;
let sideGasJetMat: THREE.MeshBasicMaterial | null = null;
let sideGasVaporMat: THREE.MeshBasicMaterial | null = null;
let headlightFlareMat: THREE.MeshBasicMaterial | null = null;
let groundCloudMat: THREE.MeshBasicMaterial | null = null;
let crimsonGlowMat: THREE.MeshBasicMaterial | null = null;
let nozzleCoreMat: THREE.MeshBasicMaterial | null = null;
let brakeLightMat: THREE.MeshBasicMaterial | null = null;

let jetOuterGeo: THREE.CylinderGeometry | null = null;
let jetCoreGeo: THREE.CylinderGeometry | null = null;
let sideJetConeGeo: THREE.CylinderGeometry | null = null;
let groundDiscGeo: THREE.PlaneGeometry | null = null;

// Cached Blender 5.3.0 Showroom Tesla Roadster 2.0 / Überturbine + 8 Pixar Animal Drivers GLB prototypes
interface PendingBlenderKart {
  car: THREE.Group;
  id: number;
  chassisSlot: THREE.Group;
}
let blenderLoadStarted = false;
let blenderChassisProto: THREE.Group | null = null;
let blenderWheelProto: THREE.Group | null = null;
const blenderDriverProtos: (THREE.Group | null)[] = new Array(DRIVERS.length).fill(null);
const blenderDriverLoading = new Set<number>();
const pendingBlenderKarts = new Set<PendingBlenderKart>();
const pendingBlenderDrivers = new Set<{ car: THREE.Group; id: number }>();

function ensureKartMaterials() {
  if (enamelMats) return;
  const env = getStudioEnvMap();
  // Pure showroom Tesla Metallic Clearcoat / Brushed Stainless / Satin Pearl Paint Finish!
  enamelMats = DRIVERS.map(
    (d) =>
      new THREE.MeshPhysicalMaterial({
        color: d.livery,
        roughness: d.id === 2 ? 0.16 : 0.2, // Cyber silver extra brushed stainless sheen!
        metalness: d.id === 2 ? 0.84 : 0.62,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMap: env,
        envMapIntensity: 1.4,
      }),
  );
  glazingMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1726,
    roughness: 0.08,
    metalness: 0.15,
    transmission: 0.15,
    transparent: true,
    opacity: 0.78,
    envMap: env,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  nitroFlameMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(64, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.2, '#62f9ff');
      g.addColorStop(0.58, '#1788ffcc');
      g.addColorStop(1, '#0944ff00');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  driftFlameMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(64, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fff9c4');
      g.addColorStop(0.28, '#ffae2b');
      g.addColorStop(0.65, '#ff4500bb');
      g.addColorStop(1, '#ff1e0000');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // SpaceX Cold-Gas Vertical Thruster Mach-Diamond Inner Core (blinding white-hot -> icy cyan)
  thrusterJetMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(64, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.18, '#f0fcff');
      g.addColorStop(0.5, '#8ee6ffdd');
      g.addColorStop(0.84, '#5ec4ff66');
      g.addColorStop(1, '#3a88cc00');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Mach shock-diamond bright pulses along the high-pressure column
      for (let k = 0; k < 5; k++) {
        const cy = 22 + k * 42;
        const dg = c.createRadialGradient(w / 2, cy, 2, w / 2, cy, 20);
        dg.addColorStop(0, 'rgba(255,255,255,0.92)');
        dg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = dg;
        c.fillRect(0, cy - 22, w, 44);
      }
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // SpaceX Cold-Gas Outer Volumetric White Vapor Column (NormalBlending so it pops even on bright daylight tracks!)
  thrusterVaporMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(128, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0.98)');
      g.addColorStop(0.18, 'rgba(242,250,255,0.92)');
      g.addColorStop(0.62, 'rgba(225,244,255,0.78)');
      g.addColorStop(0.88, 'rgba(210,236,252,0.44)');
      g.addColorStop(1, 'rgba(200,230,250,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Turbulent vertical cold-gas vapor streaks & wisps
      for (let i = 0; i < 42; i++) {
        const sx = Math.random() * w;
        const sy = Math.random() * h;
        const rw = 6 + Math.random() * 14;
        const rh = 24 + Math.random() * 54;
        const sg = c.createRadialGradient(sx, sy, 1, sx, sy, rh * 0.5);
        sg.addColorStop(0, i % 3 === 0 ? 'rgba(255,255,255,0.52)' : 'rgba(185,226,248,0.28)');
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = sg;
        c.fillRect(sx - rw, sy - rh * 0.5, rw * 2, rh);
      }
    }),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // SpaceX Side Attitude-Control Horizontal Cold-Gas Core Plume
  sideGasJetMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(256, 64, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#ffffffff');
      g.addColorStop(0.22, '#e2f7ffdd');
      g.addColorStop(0.62, '#a8dcf577');
      g.addColorStop(1, '#7ab8dd00');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // SpaceX Side Horizontal Billowing White Vapor Stream (NormalBlending for high visibility!)
  sideGasVaporMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(256, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.28, 'rgba(238,249,255,0.82)');
      g.addColorStop(0.68, 'rgba(214,238,252,0.46)');
      g.addColorStop(1, 'rgba(195,228,248,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Soft tapered vertical alpha falloff + puffy gas eddies
      for (let i = 0; i < 28; i++) {
        const px = 16 + Math.random() * (w - 40);
        const py = 24 + Math.random() * (h - 48);
        const pr = 14 + Math.random() * 24;
        const pg = c.createRadialGradient(px, py, 2, px, py, pr);
        pg.addColorStop(0, 'rgba(255,255,255,0.48)');
        pg.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = pg;
        c.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Blazing Cyber-LED Full-Width Headlight Overdrive Flare!
  headlightFlareMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(256, 64, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.48);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(230,250,255,0.88)');
      g.addColorStop(0.7, 'rgba(110,228,255,0.36)');
      g.addColorStop(1, 'rgba(90,210,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Billowing Ground-Impact Cold-Gas Vapor Carpet Texture
  groundCloudMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(256, 256, (c, w, h) => {
      const blobs: [number, number, number, number][] = [
        [128, 128, 112, 0.88],
        [76, 108, 68, 0.68],
        [180, 112, 68, 0.68],
        [114, 72, 64, 0.62],
        [146, 180, 66, 0.62],
        [82, 168, 54, 0.54],
        [176, 164, 54, 0.54],
      ];
      for (const [cx, cy, r, a] of blobs) {
        const bg = c.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        bg.addColorStop(0, `rgba(255,255,255,${a})`);
        bg.addColorStop(0.52, `rgba(234,247,255,${a * 0.68})`);
        bg.addColorStop(0.84, `rgba(204,234,250,${a * 0.22})`);
        bg.addColorStop(1, 'rgba(190,225,245,0)');
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
      }
    }),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Dramatic Crimson-Orange Stage Backlight Flare shining through the billowing smoke (matches reference image!)
  crimsonGlowMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(128, 128, (c, w, h) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(255,248,236,1)');
      g.addColorStop(0.28, 'rgba(255,112,86,0.92)');
      g.addColorStop(0.62, 'rgba(255,40,36,0.42)');
      g.addColorStop(1, 'rgba(255,20,20,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  nozzleCoreMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  });
  brakeLightMat = new THREE.MeshBasicMaterial({ color: '#ff2424' });

  // Shared Volumetric Cone Geometries for 4 Vertical Jets + Side RCS Plume
  jetOuterGeo = new THREE.CylinderGeometry(0.11, 0.44, 1, 14, 1, true);
  jetOuterGeo.translate(0, -0.5, 0); // Anchor cleanly at top nozzle (y=0) -> shoots down to y=-1!
  jetCoreGeo = new THREE.CylinderGeometry(0.055, 0.21, 1, 10, 1, true);
  jetCoreGeo.translate(0, -0.5, 0);
  sideJetConeGeo = new THREE.CylinderGeometry(0.055, 0.36, 4.4, 12, 1, true);
  sideJetConeGeo.rotateZ(PI / 2); // Align along -X axis
  sideJetConeGeo.translate(-2.2, 0, 0);
  groundDiscGeo = new THREE.PlaneGeometry(1, 1);
  groundDiscGeo.rotateX(-PI / 2);
}

// =========================================================================
// REQUIREMENT #9: 8 COMPLETELY DISTINCT 3D ANIMAL DRIVER SILHOUETTES!
// (Each animal has unique head shape, snout, ears, and signature racing gear — NO generic blob helmet!)
// =========================================================================
function headMesh(id: number): THREE.BufferGeometry {
  const driver = DRIVERS[id];
  return sculpt('distinct_head_v3_' + id, (o, line) => {
    const c = driver.coat;
    const d = driver.dark;

    if (id === 0) {
      // 0: 토끼 (RABBIT) — Slim oval bunny face, puffy cheeks, pink nose, cute buck teeth, goggles on forehead!
      o(c, 0, 0.04, 0, 0.72, 0.78, 0.68);
      for (const k of [-1, 1]) {
        o('#fff5eb', k * 0.34, -0.14, 0.36, 0.32, 0.28, 0.28);
        o('#ff9eb5', k * 0.44, -0.1, 0.52, 0.14, 0.09, 0.06); // Blush
      }
      o('#ff7b9c', 0, -0.06, 0.76, 0.1, 0.07, 0.08); // Pink bunny nose
      o('#ffffff', 0, -0.26, 0.74, 0.16, 0.13, 0.06, 0, SHARED_GEO.cube); // Buck teeth!
      // Slim cyan racing goggles band on forehead (keeps tall bunny ears 100% exposed!)
      o('#182838', 0, 0.42, 0.52, 0.62, 0.11, 0.18);
      for (const k of [-1, 1]) o('#4cf5ff', k * 0.22, 0.42, 0.62, 0.18, 0.12, 0.08);
    } else if (id === 1) {
      // 1: 호랑이 (TIGER) — Wide fierce jaw, big spiky cheek mane tufts, bold black 王 forehead stripes!
      o(c, 0, 0.02, 0, 0.88, 0.74, 0.72);
      for (const k of [-1, 1]) {
        // Spiky tiger cheek ruff spikes!
        o(SNOW, k * 0.76, -0.12, 0.18, 0.28, 0.26, 0.16, -k * 0.9, SHARED_GEO.cone);
        o(c, k * 0.84, 0.08, 0.12, 0.24, 0.24, 0.14, -k * 1.15, SHARED_GEO.cone);
        o(SNOW, k * 0.24, -0.2, 0.64, 0.3, 0.22, 0.22); // Strong tiger muzzle pads
        // Bold cheek stripes
        for (let j = 0; j < 2; j++) o(d, k * 0.74, 0.14 - j * 0.18, 0.36, 0.2, 0.055, 0.08, k * 0.22, SHARED_GEO.cube);
      }
      // Classic King (王) Forehead Stripes!
      o(d, 0, 0.48, 0.56, 0.07, 0.3, 0.07, 0, SHARED_GEO.cube);
      o(d, 0, 0.58, 0.54, 0.38, 0.06, 0.07, 0, SHARED_GEO.cube);
      o(d, 0, 0.42, 0.6, 0.32, 0.06, 0.07, 0, SHARED_GEO.cube);
      o('#2b1814', 0, -0.1, 0.86, 0.16, 0.1, 0.1);
      // Sporty orange racing visor shade
      o('#141c24', 0, 0.32, 0.64, 0.72, 0.08, 0.18, 0, SHARED_GEO.cube);
    } else if (id === 2) {
      // 2: 너구리 (RACCOON) — Pointed fox-like tapered snout, big black bandit mask, BACKWARDS RACING CAP!
      o(c, 0, 0.0, 0, 0.82, 0.68, 0.68);
      // Pointed tapered raccoon snout!
      o('#e8eff5', 0, -0.16, 0.76, 0.34, 0.24, 0.46, 0, SHARED_GEO.cone, PI / 2);
      o(INK, 0, -0.14, 1.0, 0.11, 0.09, 0.09); // Tip nose
      // Iconic black bandit mask
      for (const k of [-1, 1]) {
        o(d, k * 0.34, 0.08, 0.54, 0.34, 0.26, 0.16, -k * 0.38);
        o('#e2eaf2', k * 0.56, -0.14, 0.26, 0.28, 0.26, 0.22);
      }
      // Backwards Ice-Blue Street Racing Cap (with rear brim sticking out the back!)
      o('#2986e8', 0, 0.46, -0.02, 0.68, 0.34, 0.64);
      o('#63f3ff', 0, 0.38, -0.68, 0.58, 0.07, 0.52, 0, SHARED_GEO.cube, -0.12); // Backwards cap visor!
    } else if (id === 3) {
      // 3: 곰 (BEAR) — Broad heavy square-round bear head, prominent big round snout, AVIATOR PILOT GOGGLES!
      o(c, 0, 0.06, 0, 0.94, 0.86, 0.84);
      // Big prominent bear muzzle!
      o('#deb083', 0, -0.16, 0.76, 0.42, 0.34, 0.34);
      o('#2b150e', 0, -0.04, 1.04, 0.18, 0.12, 0.11); // Big bear nose
      // Classic crimson-brass aviator pilot goggles resting on wide forehead!
      o('#3a1b15', 0, 0.48, 0.58, 0.86, 0.14, 0.16, 0, SHARED_GEO.cube);
      for (const k of [-1, 1]) {
        o('#e8a938', k * 0.28, 0.48, 0.7, 0.24, 0.22, 0.12);
        o('#72e8ff', k * 0.28, 0.48, 0.75, 0.17, 0.15, 0.07);
      }
    } else if (id === 4) {
      // 4: 고양이 (CAT) — Sleek narrow angular cat face, 6 crisp long whiskers, MINI GOLD CROWN + PRO HEADSET!
      o(c, 0, 0.0, 0, 0.78, 0.66, 0.64);
      for (const k of [-1, 1]) {
        o(SNOW, k * 0.2, -0.18, 0.58, 0.24, 0.17, 0.16);
        for (let j = 0; j < 3; j++) {
          line('#3d291a', [[k * 0.36, -0.12 - j * 0.07, 0.62], [k * 0.88, -0.08 - j * 0.12, 0.5]], 0.015);
        }
      }
      o('#ff7c8c', 0, -0.1, 0.76, 0.09, 0.06, 0.07);
      // Stylish Mini Gold Crown tilted on top!
      o('#ffcf33', 0, 0.74, 0.06, 0.32, 0.18, 0.32, 0, SHARED_GEO.disk);
      for (const ang of [0, 1.25, 2.5, 3.75, 5.0]) {
        o('#ffe86b', cos(ang) * 0.22, 0.89, 0.06 + sin(ang) * 0.22, 0.09, 0.2, 0.09, 0, SHARED_GEO.cone);
      }
      // Mic boom headset on right side
      line('#263242', [[0.76, 0.04, 0.1], [0.68, -0.14, 0.5], [0.34, -0.22, 0.72]], 0.025);
      o('#4df5ff', 0.32, -0.22, 0.74, 0.06, 0.06, 0.06);
    } else if (id === 5) {
      // 5: 허스키 (HUSKY) — Elongated wolf muzzle, sharp dark V-mask, COOL CYBER VISOR SUNGLASSES!
      o(d, 0, 0.06, -0.04, 0.8, 0.76, 0.72);
      o(SNOW, 0, -0.1, 0.28, 0.74, 0.54, 0.54);
      // Long husky wolf snout!
      o(SNOW, 0, -0.16, 0.78, 0.34, 0.25, 0.5, 0, SHARED_GEO.cube);
      o('#1a222e', 0, -0.07, 1.06, 0.14, 0.1, 0.1);
      // Forehead white diamond blaze
      o(SNOW, 0, 0.36, 0.62, 0.16, 0.28, 0.08);
      // Sleek Futuristic Wrap-Around Cobalt Cyber Sunglasses!
      o('#13294d', 0, 0.15, 0.68, 0.86, 0.24, 0.16, 0, SHARED_GEO.cube);
      o('#5cf7ff', 0, 0.15, 0.76, 0.78, 0.15, 0.05, 0, SHARED_GEO.cube);
    } else if (id === 6) {
      // 6: 판다 (PANDA) — Extra-chubby round marshmallow cheeks, huge iconic black oval eye patches, NEON HEADBAND!
      o(SNOW, 0, 0.02, 0, 0.92, 0.8, 0.78);
      for (const k of [-1, 1]) {
        o(SNOW, k * 0.56, -0.16, 0.22, 0.44, 0.38, 0.36); // Super chubby cheeks
        o(d, k * 0.34, 0.1, 0.6, 0.32, 0.36, 0.16, -k * 0.35); // Huge iconic panda eye patches!
      }
      o(d, 0, -0.1, 0.82, 0.16, 0.1, 0.1);
      // Aurora-Mint Athletic Racing Headband + trailing ribbon!
      o('#18e0c2', 0, 0.44, 0.02, 0.88, 0.14, 0.78, 0, SHARED_GEO.disk);
      o('#b4ff57', 0, 0.46, 0.74, 0.24, 0.12, 0.08, 0, SHARED_GEO.cube);
    } else {
      // 7: 여우 (FOX) — Sharp sleek triangular fox face, long pointed orange-white snout, CORAL SCOUTER VISOR!
      o(c, 0, 0.0, 0, 0.76, 0.68, 0.68);
      for (const k of [-1, 1]) {
        o(SNOW, k * 0.56, -0.16, 0.24, 0.36, 0.26, 0.22, -k * 0.6, SHARED_GEO.cone); // Flared fluffy white fox cheeks!
      }
      // Sharp elongated fox snout!
      o(c, 0, -0.14, 0.78, 0.32, 0.22, 0.56, 0, SHARED_GEO.cone, PI / 2);
      o(SNOW, 0, -0.22, 0.74, 0.28, 0.14, 0.44, 0, SHARED_GEO.cone, PI / 2);
      o(INK, 0, -0.12, 1.08, 0.1, 0.08, 0.08);
      // High-tech Coral Scouter Eyepiece over left eye!
      o('#ff4f8b', 0.34, 0.14, 0.66, 0.34, 0.24, 0.1, 0, SHARED_GEO.cube);
      o('#ffe066', 0.62, 0.14, 0.38, 0.12, 0.14, 0.44, 0, SHARED_GEO.cube);
    }
  });
}

function earMesh(id: number, k: number): THREE.BufferGeometry {
  const driver = DRIVERS[id];
  return sculpt(`distinct_ear_v3_${id}_${k}`, (o) => {
    const c = driver.coat;
    const d = driver.dark;
    if (id === 0) {
      // Rabbit: GIANT tall iconic upright ears!
      o(c, 0, 0.56, 0, 0.19, 0.96, 0.15);
      o('#ff9bb3', 0, 0.58, 0.08, 0.11, 0.76, 0.08);
    } else if (id === 3 || id === 6) {
      // Bear & Panda: Chunky wide round ears
      o(id === 6 ? d : c, 0, 0.12, 0, 0.34, 0.34, 0.18);
      o(id === 6 ? '#333a42' : d, 0, 0.12, 0.1, 0.2, 0.2, 0.09);
    } else if (id === 1) {
      // Tiger: Medium rounded striped ears
      o(c, 0, 0.1, 0, 0.28, 0.28, 0.16);
      o(d, 0, 0.14, -0.06, 0.22, 0.16, 0.12);
      o('#ffe0b5', 0, 0.1, 0.09, 0.15, 0.15, 0.08);
    } else if (id === 7) {
      // Fox: HUGE oversized flared triangular ears with iconic black tips!
      o(c, 0, 0.32, 0, 0.4, 0.88, 0.26, 0, SHARED_GEO.cone);
      o(d, 0, 0.66, 0, 0.18, 0.34, 0.16, 0, SHARED_GEO.cone);
      o(SNOW, 0, 0.26, 0.12, 0.22, 0.55, 0.14, 0, SHARED_GEO.cone);
    } else if (id === 5) {
      // Husky: Tall sharp wolf ears
      o(d, 0, 0.28, 0, 0.28, 0.72, 0.22, 0, SHARED_GEO.cone);
      o('#f0dec8', 0, 0.24, 0.09, 0.16, 0.46, 0.12, 0, SHARED_GEO.cone);
    } else if (id === 4) {
      // Cat: Crisp sleek triangular ears
      o(c, 0, 0.24, 0, 0.3, 0.64, 0.22, 0, SHARED_GEO.cone);
      o('#ff9ca8', 0, 0.22, 0.09, 0.17, 0.4, 0.12, 0, SHARED_GEO.cone);
    } else {
      // Raccoon: Wide alert ears peeking out from cap sides
      o(c, 0, 0.2, 0, 0.3, 0.52, 0.2, 0, SHARED_GEO.cone);
      o(d, 0, 0.2, 0.08, 0.18, 0.32, 0.11, 0, SHARED_GEO.cone);
    }
  });
}

export function faceGeo(mood: string, blink: boolean): THREE.BufferGeometry {
  return sculpt(`face_v3_${mood}_${blink ? 1 : 0}`, (o, line) => {
    const sad = mood === 'bad' || mood === 'cry';
    const joy = mood === 'joy';
    const happy = mood === 'happy';
    for (const k of [-1, 1]) {
      const x = k * 0.31;
      const y = 0.12;
      const curve = (col: string, seq: [number, number][], r = 0.026) =>
        line(
          col,
          seq.map(([dx, dy]) => [x + k * dx, y + dy, 0.72]),
          r,
        );
      if (mood === 'stun') {
        const pts: [number, number, number][] = [];
        for (let j = 0; j <= 20; j++) {
          const a = j * 0.62;
          const r = (0.13 * j) / 20;
          pts.push([x + cos(a) * r, y + sin(a) * r, 0.72]);
        }
        o('#fff6d6', x, y, 0.69, 0.15, 0.15, 0.03);
        line('#352325', pts, 0.02);
      } else if (mood === 'cry') {
        curve(INK, [[0.11, 0.1], [-0.08, 0], [0.11, -0.05]], 0.034);
        line('#55b6e7', [[x, 0.07, 0.75], [x * 1.15, -0.08, 0.74], [x * 1.3, -0.25, 0.67]], 0.042);
      } else if (blink || happy) {
        curve(INK, [[-0.12, -0.015], [0, happy ? 0.095 : 0.005], [0.12, -0.015]], happy ? 0.036 : 0.024);
      } else {
        const r = joy ? 1.18 : 1;
        o('#fffbeb', x, y, 0.66, 0.135 * r, 0.15 * r, 0.065);
        o(INK, x - k * 0.012, y, 0.705, 0.108 * r, 0.135 * r, 0.052);
        o('#ffffff', x - 0.038, y + 0.062, 0.76, 0.04, 0.042, 0.02);
      }
      if (mood !== 'stun') {
        if (happy || joy) curve(COAL, [[-0.1, 0.22], [0, 0.26], [0.1, 0.23]], 0.022);
        else curve(COAL, [[-0.11, sad ? 0.28 : 0.17], [0, sad ? 0.23 : 0.21], [0.1, sad ? 0.18 : 0.24]], 0.025);
      }
    }
    if (joy || happy || mood === 'cry' || mood === 'stun') {
      const w = joy ? 0.18 : happy ? 0.16 : 0.13;
      o('#321e22', 0, -0.3, 0.76, w, joy ? 0.14 : 0.1, 0.045);
      o('#ef837b', 0, -0.35, 0.8, w * 0.65, 0.06, 0.025);
    } else if (sad) {
      line(INK, [[-0.15, -0.34, 0.78], [0, -0.26, 0.81], [0.15, -0.34, 0.78]], 0.025);
    } else {
      line(INK, [[-0.11, -0.25, 0.81], [0, -0.29, 0.82], [0.11, -0.25, 0.81]], 0.022);
    }
  });
}

function buildDriver(id: number, root: THREE.Object3D): THREE.Group {
  const driver = DRIVERS[id];
  const obj = addGroup(root);
  const head = addGroup(obj, 0, 0.38, 0);
  const torso = sculpt('distinct_body_v3_' + id, (o) => {
    const bulk = id === 3 || id === 6 ? 1.15 : id === 0 || id === 4 ? 0.9 : 1.0;
    o('#141c28', 0, -0.43, 0, 0.56 * bulk, 0.56, 0.45 * bulk);
    o(driver.livery, 0, -0.44, 0.24, 0.4 * bulk, 0.42, 0.22);
    o(driver.accent, 0, -0.25, 0.02, 0.64 * bulk, 0.14, 0.5 * bulk);
    // Distinct animal tail peeking out the back of the cockpit!
    if (id === 0) {
      o('#ffffff', 0, -0.58, -0.46, 0.24, 0.24, 0.24); // Fluffy bunny cotton tail
    } else if (id === 2 || id === 7) {
      o(driver.coat, 0, -0.46, -0.68, 0.24, 0.24, 0.62, 0, SHARED_GEO.piece, 0.35);
      o(id === 7 ? SNOW : driver.dark, 0, -0.35, -0.96, 0.22, 0.22, 0.26);
    }
  });
  addMesh(obj, torso, hideMat);
  addMesh(head, headMesh(id), hideMat);
  const face = addMesh(head, faceGeo('calm', false), faceMat);
  if (id === 5) face.visible = false; // Husky wears sleek wrap-around cyber sunglasses!

  const scarf = addMesh(obj, SHARED_GEO.cube, driver.accent, 0.18, -0.24, -0.58, 0.16, 0.06, 0.68);
  scarf.rotation.x = 0.14;

  const ears: THREE.Mesh[] = [];
  const arms: THREE.Mesh[] = [];
  for (const k of [-1, 1]) {
    const earX = id === 0 ? 0.26 : id === 7 ? 0.52 : id === 3 || id === 6 ? 0.54 : 0.46;
    const earY = id === 0 ? 0.62 : id === 3 || id === 6 ? 0.62 : 0.56;
    const ear = addMesh(head, earMesh(id, k), hideMat, k * earX, earY, -0.06);
    if (id === 7) ear.rotation.z = -k * 0.42; // Flared wide fox ears!
    if (id === 0) ear.rotation.z = -k * 0.12;
    ears.push(ear);
    arms.push(addMesh(obj, SHARED_GEO.piece, driver.livery, k * 0.5, -0.5, 0.12, 0.15, 0.29, 0.16));
  }
  obj.userData = { face, head, ears, arms, scarf };
  return obj;
}

// =========================================================================
// REQUIREMENT #11: TRUE TESLA CYBERTRUCK / ROADSTER PLAID 3D KART DESIGN!
// Sharp stainless/metallic angular wedge, full-width razor Cyber LED lightbar,
// clean 3D metallic "T" emblem crest (zero black rectangle!), panoramic glass,
// Tesla Aero Turbine rims, and electric-blue plasma thrusters!
// =========================================================================
const TESLA_STATIONS: [number, number, number, number][] = [
  [-1.82, 0.88, 0.3, 0.72], // Crisp flat Cybertruck rear tailgate
  [-1.56, 1.0, 0.22, 0.84], // Sharp rear haunch
  [-1.18, 1.06, 0.17, 0.91], // Muscular rear fender
  [-0.78, 1.02, 0.15, 0.88], // Cockpit shoulder
  [-0.25, 0.94, 0.14, 0.78], // Low slung waist
  [0.35, 0.96, 0.14, 0.8], // Front fender peak
  [0.95, 1.02, 0.16, 0.78], // Front wheel arch
  [1.42, 0.94, 0.18, 0.64], // Sharp descending Cyber hood!
  [1.76, 0.84, 0.2, 0.49], // Razor Tesla nose leading edge
  [1.94, 0.74, 0.23, 0.42], // Wide chisel Cybertruck front bumper!
];

let bonnetGeo: THREE.BufferGeometry | null = null;
let glassGeo: THREE.BufferGeometry | null = null;
let carDetailGeo: THREE.BufferGeometry | null = null;
let carLightsGeo: THREE.BufferGeometry | null = null;
let wheelGeo: THREE.BufferGeometry | null = null;

function ensureKartGeometries() {
  if (bonnetGeo) return;

  // Angular faceted Cybertruck / Roadster wedge chassis!
  const cross = [
    [0, 0], [0.84, 0.01], [0.98, 0.14], [1.02, 0.56],
    [0.96, 0.88], [0.84, 1.0], [0.46, 0.97], [0, 0.98],
  ];
  const ring = cross.concat(cross.slice(1, -1).reverse().map(([x, h]) => [-x, h]));
  const v: number[] = [];
  const idx: number[] = [];
  const n = ring.length;
  for (let j = 0; j < TESLA_STATIONS.length; j++) {
    const [z, w, lo, hi] = TESLA_STATIONS[j];
    for (let i = 0; i < n; i++) {
      const [x, h] = ring[i];
      v.push(x * w, lo + h * (hi - lo), z);
    }
  }
  for (let j = 0; j < TESLA_STATIONS.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const end = (TESLA_STATIONS.length - 1) * n;
  for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, end, end + i, end + i + 1);
  bonnetGeo = new THREE.BufferGeometry();
  bonnetGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  bonnetGeo.setIndex(idx);
  bonnetGeo.computeVertexNormals();

  // Tesla Roadster Frameless Panoramic Curved Windshield
  const gv: number[] = [];
  const gidx: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 10 - 1;
    gv.push(u * 0.78, 0.74, 0.96 - 0.34 * u * u, u * 0.7, 1.08 - 0.12 * u * u, 0.56 - 0.28 * u * u);
    const k = i * 2;
    if (i) gidx.push(k - 2, k, k - 1, k, k + 1, k - 1);
  }
  glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3));
  glassGeo.setIndex(gidx);
  glassGeo.computeVertexNormals();

  // Clean Tesla Cyber-Plaid Aero Details + 3D Sculpted Metallic "T" Emblem (NO black square!)
  carDetailGeo = sculpt('tesla_plaid_kit_v3', (o) => {
    // Matte obsidian battery-pack floorpan + side aero blades
    o(CAR_INK, 0, 0.16, 0.04, 1.88, 0.12, 3.55, 0, SHARED_GEO.cube);
    // Matte carbon front aero lip splitter
    o('#101720', 0, 0.2, 1.92, 1.86, 0.07, 0.34, 0, SHARED_GEO.cube);
    // Clean minimalist interior cabin tub + sculpted Tesla bucket headrest
    o('#0a1018', 0, 0.76, -0.22, 0.84, 0.14, 1.04);
    o('#17212e', 0, 0.96, -0.92, 0.58, 0.44, 0.16, 0, SHARED_GEO.cube, -0.14);

    // Cybertruck-inspired sharp black geometric wheel arch flares & side skirts
    for (const k of [-1, 1]) {
      o('#0f1620', k * 1.02, 0.44, 0.0, 0.14, 0.28, 1.48, 0, SHARED_GEO.cube);
      o('#0d141d', k * 0.98, 0.62, 1.06, 0.2, 0.1, 0.82, 0, SHARED_GEO.cube);
      o('#0d141d', k * 0.98, 0.64, -1.04, 0.2, 0.1, 0.82, 0, SHARED_GEO.cube);
      // Sleek Tesla Roadster Fastback Buttresses behind cockpit!
      o('#162230', k * 0.62, 0.96, -1.16, 0.12, 0.26, 0.92, 0, SHARED_GEO.cube, -0.26);
    }

    // Active Low-Profile Tesla Plaid Carbon Rear Spoiler (clean, futuristic, NOT clunky!)
    for (const k of [-1, 1]) {
      o('#141e2b', k * 0.58, 1.02, -1.62, 0.07, 0.42, 0.18, 0, SHARED_GEO.cube, -0.22);
    }
    o('#101824', 0, 1.22, -1.72, 1.92, 0.06, 0.32, 0, SHARED_GEO.cube, 0.1);

    // Clean 3D Sculpted Metallic "T" Tesla-inspired Emblem right on the front hood!
    o('#e6f2ff', 0, 0.67, 1.44, 0.34, 0.025, 0.055, 0, SHARED_GEO.cube, 0.24); // Top curved T bar
    o('#e6f2ff', 0, 0.62, 1.56, 0.075, 0.025, 0.24, 0, SHARED_GEO.cube, 0.24); // Vertical T stem
    o('#3eefff', 0, 0.68, 1.38, 0.38, 0.018, 0.025, 0, SHARED_GEO.cube, 0.24); // Floating arc above T!

    // Rear Plaid Diffuser + Flush Electric Plasma Thruster Vents (pure EV!)
    o('#0d141d', 0, 0.26, -1.84, 1.52, 0.22, 0.18, 0, SHARED_GEO.cube);
    for (const dx of [-0.48, -0.16, 0.16, 0.48]) {
      o('#263547', dx, 0.24, -1.9, 0.04, 0.2, 0.14, 0, SHARED_GEO.cube);
    }
  });

  // Iconic Tesla Full-Width Razor-Thin Cyber LED Lightbar (Front White + Rear Red + EV Plasma Glow)
  carLightsGeo = sculpt('tesla_leds_v3', (o, line) => {
    // Signature Cybertruck / Model Y Juniper Full-Width Razor Front LED Blade!
    o('#ffffff', 0, 0.47, 1.94, 1.56, 0.045, 0.04, 0, SHARED_GEO.cube);
    o('#8af4ff', 0, 0.45, 1.95, 1.62, 0.02, 0.03, 0, SHARED_GEO.cube);

    // Signature Full-Width Razor Crimson Rear LED Lightbar!
    o('#ff2a2a', 0, 0.72, -1.82, 1.68, 0.055, 0.04, 0, SHARED_GEO.cube);

    // Sleek EV Side Underglow Strip & Dual Rectangular Electric Plasma Boost Vents
    for (const k of [-1, 1]) {
      line('#45efff', [[k * 1.09, 0.24, -0.68], [k * 1.09, 0.24, 0.68]], 0.018);
      o('#44f5ff', k * 0.46, 0.46, -1.86, 0.36, 0.11, 0.05, 0, SHARED_GEO.cube); // EV plasma vent!
    }
  });

  // Signature Tesla Aero Turbine 5-Blade Wheel Covers + Red Performance Caliper Glow!
  const tyreShape = new THREE.CylinderGeometry(0.365, 0.365, 0.32, 28);
  wheelGeo = sculpt('tesla_aero_wheels_v3', (o) => {
    o(RUBBER, 0, 0, 0, 1, 1, 1, 0, tyreShape).rotation.z = PI / 2;
    for (const k of [-1, 1]) {
      o('#171e28', k * 0.16, 0, 0, 0.31, 0.022, 0.31, PI / 2, SHARED_GEO.disk);
      o('#2b3847', k * 0.172, 0, 0, 0.275, 0.016, 0.275, PI / 2, SHARED_GEO.disk);
      // Subtle crimson Tesla Performance brake caliper arc inside rim
      o('#e82438', k * 0.176, 0.06, -0.09, 0.015, 0.14, 0.08, 0, SHARED_GEO.cube);
      // 5 Swept Dark-Metallic Aero Turbine Blades
      for (let j = 0; j < 5; j++) {
        const a = (j * PI * 2) / 5;
        const blade = o('#9bb2c7', k * 0.184, 0.14 * cos(a), 0.14 * sin(a), 0.016, 0.23, 0.055, 0, SHARED_GEO.cube);
        blade.rotation.x = a + 0.28;
      }
      o('#dce9f5', k * 0.194, 0, 0, 0.072, 0.026, 0.072, PI / 2, SHARED_GEO.disk);
    }
  });
}

export interface KartUserData {
  driver: THREE.Group;
  shell: THREE.Group;
  tyres: { pivot: THREE.Group; wheel: THREE.Object3D; front: boolean; side: number; bit: number }[];
  helm: THREE.Object3D;
  nitroFlames: THREE.Mesh[];
  driftFlames: THREE.Mesh[];
  jumpJets: THREE.Group[];
  sideJet: THREE.Group;
  headlightFlare: THREE.Group;
  brakeBar: THREE.Object3D;
}

// World-Space Billowing Tarmac Ground-Impact Cold-Gas Cloud (stays flat on asphalt below hovering Roadster!)
export function createGroundThrusterCloud(root: THREE.Object3D): THREE.Group {
  ensureKartMaterials();
  const group = addGroup(root);
  const discA = new THREE.Mesh(groundDiscGeo!, groundCloudMat!);
  discA.position.y = 0.08;
  discA.scale.setScalar(5.8);
  group.add(discA);

  const discB = new THREE.Mesh(groundDiscGeo!, groundCloudMat!);
  discB.position.y = 0.16;
  discB.scale.setScalar(4.4);
  group.add(discB);

  // Raised billowing smoke puffs ringing the tarmac impact zone
  const puffs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * PI * 2;
    const puff = new THREE.Mesh(SHARED_GEO.plane, groundCloudMat!);
    puff.position.set(cos(ang) * 1.45, 0.58 + (i % 2) * 0.24, sin(ang) * 1.45);
    puff.rotation.y = ang + PI / 2;
    puff.scale.set(2.35, 1.55, 1);
    group.add(puff);
    puffs.push(puff);
  }

  // Twin Crimson-White Backlit Glow Orbs shining through the billowing smoke (signature photo look!)
  const glowGroup = addGroup(group, 0, 0.72, 0);
  for (const gx of [-0.62, 0.62]) {
    const g1 = new THREE.Mesh(SHARED_GEO.plane, crimsonGlowMat!);
    g1.position.set(gx, 0, 0);
    g1.scale.setScalar(1.65);
    glowGroup.add(g1);
    const g2 = new THREE.Mesh(SHARED_GEO.plane, crimsonGlowMat!);
    g2.position.set(gx, 0, 0);
    g2.rotation.y = PI / 2;
    g2.scale.setScalar(1.65);
    glowGroup.add(g2);
  }

  group.userData = { discA, discB, puffs, glowGroup };
  group.visible = false;
  return group;
}

function applyBlenderAssetsToKart(car: THREE.Group, id: number, chassisSlot: THREE.Group) {
  if (!blenderChassisProto || !blenderWheelProto) return;
  ensureKartMaterials();
  const env = getStudioEnvMap();
  const data = car.userData as KartUserData | undefined;
  if (!data) return;

  // Replace fallback chassis with Blender 5.3.0 Tesla Roadster PBR mesh
  chassisSlot.clear();
  const chassisClone = blenderChassisProto.clone(true);
  let yokeNode: THREE.Object3D | null = null;
  let brakeNode: THREE.Object3D | null = null;

  chassisClone.traverse((child) => {
    if (child.name === 'Tesla_Yoke_Pivot') {
      yokeNode = child;
      child.rotation.order = 'XYZ';
    }
    if (child.name === 'Tesla_Brake_Glow') {
      brakeNode = child;
      child.visible = false;
    }
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const origMat = mesh.material as THREE.Material | undefined;
      const matName = origMat?.name || '';
      if (matName.startsWith('TeslaPaint')) {
        mesh.material = enamelMats![id];
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      } else if (matName.startsWith('TintedGlass')) {
        mesh.material = glazingMat!;
        mesh.castShadow = false;
      } else if (matName.startsWith('BrakeGlow')) {
        mesh.material = brakeLightMat!;
        mesh.castShadow = false;
      } else if (origMat && 'envMap' in origMat) {
        const std = origMat as THREE.MeshStandardMaterial;
        if (!std.envMap) {
          std.envMap = env;
          std.envMapIntensity = matName.startsWith('ChromeTrim') ? 1.6 : 1.15;
          std.needsUpdate = true;
        }
        mesh.castShadow = !matName.startsWith('Led');
        mesh.receiveShadow = true;
      }
    }
  });
  chassisSlot.add(chassisClone);

  if (yokeNode) data.helm = yokeNode;
  if (brakeNode) data.brakeBar = brakeNode;

  // Seat 3D animal driver snugly inside the sculpted Blender Roadster cockpit
  const dData = data.driver.userData as { isBlenderDriver?: boolean };
  if (dData?.isBlenderDriver) {
    data.driver.position.set(0, 1.32, -0.16);
    data.driver.scale.setScalar(0.96);
  } else {
    data.driver.position.set(0, 1.25, -0.18);
    data.driver.scale.setScalar(0.86);
  }

  // Upgrade all 4 wheels to Blender 10-spoke Überturbine wheels + Red Calipers
  for (const w of data.tyres) {
    w.pivot.clear();
    w.pivot.position.x = w.side * 0.99;
    const wheelClone = blenderWheelProto.clone(true);
    wheelClone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const std = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (std && 'envMap' in std && !std.envMap) {
          std.envMap = env;
          std.envMapIntensity = 1.25;
          std.needsUpdate = true;
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    w.pivot.add(wheelClone);
    w.wheel = wheelClone;
  }
}

function applyBlenderDriverToKart(car: THREE.Group, id: number) {
  const proto = blenderDriverProtos[id];
  if (!proto) return;
  const data = car.userData as KartUserData | undefined;
  if (!data?.driver) return;
  const env = getStudioEnvMap();

  data.driver.clear();
  const clone = proto.clone(true);
  let headPivot: THREE.Object3D | null = null;
  const arms: THREE.Object3D[] = [];
  const eyes: THREE.Object3D[] = [];

  clone.traverse((child) => {
    if (child.name === 'Driver_Head_Pivot') {
      headPivot = child;
      child.rotation.order = 'YXZ';
    } else if (child.name === 'Driver_Arm_L' || child.name === 'Driver_Arm_R') {
      arms.push(child);
    } else if (child.name === 'Lid_L' || child.name === 'Lid_R') {
      eyes.push(child);
    }
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      const matName = mat?.name || '';
      if (mat && 'envMap' in mat) {
        if (matName.startsWith('GoggleLens')) {
          mat.transparent = true;
          mat.opacity = 0.64;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.05;
          mat.envMap = env;
          mat.envMapIntensity = 1.6;
          mat.needsUpdate = true;
          mesh.castShadow = false;
        } else {
          const glossy =
            matName.startsWith('HelmetPaint') ||
            matName.startsWith('GoggleFrame') ||
            matName.startsWith('Eye') ||
            matName.startsWith('NoseGloss') ||
            matName.startsWith('ChromePart') ||
            matName.startsWith('SuitDark');
          if (glossy && !mat.envMap) {
            mat.envMap = env;
            mat.envMapIntensity = matName.startsWith('HelmetPaint') ? 1.45 : 1.2;
            mat.needsUpdate = true;
          }
          mesh.castShadow = !matName.startsWith('SuitNeon') && !matName.startsWith('EyeSpark');
          mesh.receiveShadow = true;
        }
      }
    }
  });

  data.driver.add(clone);
  data.driver.position.set(0, 1.32, -0.16);
  data.driver.scale.setScalar(0.96);
  data.driver.userData = {
    isBlenderDriver: true,
    face: null,
    head: headPivot || clone,
    ears: [],
    eyes,
    arms,
    scarf: null,
  };
}

function ensureBlenderDriverLoaded(id: number) {
  if (typeof window === 'undefined' || blenderDriverProtos[id] || blenderDriverLoading.has(id)) return;
  blenderDriverLoading.add(id);
  const loader = new GLTFLoader();
  loader
    .loadAsync(`/assets/drivers3d/driver-${id}.glb`)
    .then((gltf) => {
      blenderDriverProtos[id] = gltf.scene;
      for (const entry of Array.from(pendingBlenderDrivers)) {
        if (!entry.car.parent) {
          pendingBlenderDrivers.delete(entry);
          continue;
        }
        if (entry.id === id) {
          applyBlenderDriverToKart(entry.car, id);
          pendingBlenderDrivers.delete(entry);
        }
      }
    })
    .catch((err) => {
      console.warn(`Blender driver-${id}.glb load failed, keeping fallback:`, err);
    });
}

function startLoadingBlenderKartAssets() {
  if (blenderLoadStarted || typeof window === 'undefined') return;
  blenderLoadStarted = true;
  const loader = new GLTFLoader();
  Promise.all([
    loader.loadAsync('/assets/kart/teslarider-chassis.glb'),
    loader.loadAsync('/assets/kart/teslarider-wheel.glb'),
  ])
    .then(([chassisGltf, wheelGltf]) => {
      blenderChassisProto = chassisGltf.scene;
      blenderWheelProto = wheelGltf.scene;
      for (const entry of pendingBlenderKarts) {
        if (entry.car.parent) {
          applyBlenderAssetsToKart(entry.car, entry.id, entry.chassisSlot);
        }
      }
      pendingBlenderKarts.clear();
    })
    .catch((err) => {
      console.warn('Blender GLB kart load failed, keeping procedural fallback:', err);
      pendingBlenderKarts.clear();
    });
}

export function buildTeslariderKart(id: number, root: THREE.Object3D): THREE.Group {
  ensureKartMaterials();
  ensureKartGeometries();
  startLoadingBlenderKartAssets();

  const car = addGroup(root);
  const shell = addGroup(car);
  const chassisSlot = addGroup(shell);
  const tyres: KartUserData['tyres'] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const driftFlames: THREE.Mesh[] = [];
  const jumpJets: THREE.Group[] = [];

  // Instant procedural fallback (swapped seamlessly to Blender PBR GLB as soon as ready)
  addMesh(chassisSlot, bonnetGeo!, enamelMats![id]);
  addMesh(chassisSlot, carDetailGeo!, shellTrimMat);
  addMesh(chassisSlot, carLightsGeo!, ledsMat);
  addMesh(chassisSlot, glassGeo!, glazingMat!);

  const brakeBar: THREE.Object3D = addMesh(chassisSlot, SHARED_GEO.cube, brakeLightMat!, 0, 0.72, -1.85, 1.72, 0.1, 0.05);
  brakeBar.visible = false;

  // Distinct 3D Animal Driver
  const driver = buildDriver(id, shell);
  driver.position.set(0, 1.38, -0.22);
  driver.scale.setScalar(0.88);

  // Fallback Tesla Yoke Steering Wheel (replaced by Blender Tesla_Yoke_Pivot once GLB mounts)
  const helm: THREE.Object3D = addGroup(chassisSlot, 0, 1.03, 0.42);
  helm.rotation.x = -0.34;
  addMesh(helm, SHARED_GEO.cube, '#121b26', 0, -0.18, 0, 0.56, 0.065, 0.05);
  addMesh(helm, SHARED_GEO.cube, '#121b26', -0.27, 0.02, 0, 0.07, 0.36, 0.055);
  addMesh(helm, SHARED_GEO.cube, '#121b26', 0.27, 0.02, 0, 0.07, 0.36, 0.055);
  addMesh(helm, SHARED_GEO.cube, '#364b61', 0, -0.02, 0, 0.5, 0.075, 0.045);
  addMesh(helm, SHARED_GEO.cube, '#0b1826', 0, 0.04, 0.03, 0.24, 0.14, 0.04);
  addMesh(helm, SHARED_GEO.cube, '#4df4ff', 0, 0.04, 0.055, 0.2, 0.09, 0.01);

  for (const k of [-1, 1]) {
    for (const z of [-1.04, 1.08]) {
      const pivot = addGroup(car, k * 0.99, 0.365, z);
      const wheel: THREE.Object3D = addMesh(pivot, wheelGeo!, shellTrimMat);
      tyres.push({ pivot, wheel, front: z > 0, side: k, bit: 1 << tyres.length });
    }
    // Electric-Blue Plasma Boost Plumes (aligned with Blender rear EV plasma thruster vents!)
    const flame = addMesh(shell, SHARED_GEO.plane, nitroFlameMat!, k * 0.44, 0.47, -2.92, 0.44, 2.25, 1);
    flame.rotation.x = PI / 2;
    flame.visible = false;
    nitroFlames.push(flame);

    const flameV = addMesh(shell, SHARED_GEO.plane, nitroFlameMat!, k * 0.44, 0.47, -2.92, 0.44, 2.25, 1);
    flameV.rotation.x = PI / 2;
    flameV.rotation.y = PI / 2;
    flameV.visible = false;
    nitroFlames.push(flameV);

    const dfl = addMesh(shell, SHARED_GEO.plane, driftFlameMat!, k * 0.44, 0.47, -2.55, 0.36, 1.45, 1);
    dfl.rotation.x = PI / 2;
    dfl.visible = false;
    driftFlames.push(dfl);
  }

  // SpaceX Roadster 4 Volumetric Underbody Vertical Cold-Gas Thruster Columns (front-L/R, rear-L/R)!
  // Each column has: outer billowing white vapor cone + bright Mach-diamond inner core + luminous underbody nozzle bulb!
  for (const k of [-1, 1]) {
    for (const z of [-1.0, 1.02]) {
      const jetGroup = addGroup(shell, k * 0.70, 0.14, z);
      const outerCone = new THREE.Mesh(jetOuterGeo!, thrusterVaporMat!);
      jetGroup.add(outerCone);
      const innerCore = new THREE.Mesh(jetCoreGeo!, thrusterJetMat!);
      jetGroup.add(innerCore);
      // Crossed vertical vapor sheets for ultra-crisp silhouette from every camera angle!
      const p1 = addMesh(jetGroup, SHARED_GEO.plane, thrusterVaporMat!, 0, -0.5, 0, 0.66, 1.0, 1);
      const p2 = addMesh(jetGroup, SHARED_GEO.plane, thrusterJetMat!, 0, -0.5, 0, 0.42, 1.0, 1);
      p2.rotation.y = PI / 2;
      void p1;
      const nozzleBulb = addMesh(jetGroup, SHARED_GEO.sphere, nozzleCoreMat!, 0, -0.02, 0, 0.18, 0.12, 0.18);
      void nozzleBulb;
      jetGroup.visible = false;
      jumpJets.push(jetGroup);
    }
  }

  // SpaceX Rear-Flank Horizontal Attitude-Control Cold-Gas Vapor Plume (matches photo's iconic sideways jet!)
  const sideJet = addGroup(shell, -1.04, 0.44, -0.84);
  const sCone = new THREE.Mesh(sideJetConeGeo!, sideGasVaporMat!);
  sideJet.add(sCone);
  const sj1 = addMesh(sideJet, SHARED_GEO.plane, sideGasVaporMat!, -2.25, 0, 0, 4.6, 0.98, 1);
  const sj2 = addMesh(sideJet, SHARED_GEO.plane, sideGasJetMat!, -2.15, 0, 0, 4.2, 0.56, 1);
  sj2.rotation.x = PI / 2;
  const sNozzle = addMesh(sideJet, SHARED_GEO.sphere, nozzleCoreMat!, -0.05, 0, 0, 0.16, 0.16, 0.16);
  void sj1;
  void sNozzle;
  sideJet.visible = false;

  // Blazing Cyber-LED Full-Width Front Headlight Overdrive Lightbar + Starburst Flares!
  const headlightFlare = addGroup(shell, 0, 0.47, 1.98);
  addMesh(headlightFlare, SHARED_GEO.plane, headlightFlareMat!, 0, 0, 0.02, 2.35, 0.52, 1);
  for (const hx of [-0.66, 0.66]) {
    const hOrb = addMesh(headlightFlare, SHARED_GEO.plane, headlightFlareMat!, hx, 0.03, 0.05, 0.92, 0.72, 1);
    void hOrb;
  }
  headlightFlare.visible = false;

  car.userData = {
    driver,
    shell,
    tyres,
    helm,
    nitroFlames,
    driftFlames,
    jumpJets,
    sideJet,
    headlightFlare,
    brakeBar,
  } satisfies KartUserData;

  if (blenderChassisProto && blenderWheelProto) {
    applyBlenderAssetsToKart(car, id, chassisSlot);
  } else {
    // Prune any detached karts before registering
    for (const entry of pendingBlenderKarts) {
      if (!entry.car.parent) pendingBlenderKarts.delete(entry);
    }
    pendingBlenderKarts.add({ car, id, chassisSlot });
  }

  ensureBlenderDriverLoaded(id);
  if (blenderDriverProtos[id]) {
    applyBlenderDriverToKart(car, id);
  } else {
    for (const entry of pendingBlenderDrivers) {
      if (!entry.car.parent) pendingBlenderDrivers.delete(entry);
    }
    pendingBlenderDrivers.add({ car, id });
  }
  return car;
}

export function moodOf(a: RacerState, finishers: RacerState[], prizeList: RacerState[], order: RacerState[], raceTime: number, ready = false): string {
  if (a.done) return a === finishers[0] || prizeList.includes(a) ? 'joy' : 'happy';
  if (a.tornadoTrap || a.tornadoPushBack > 0) return 'stun';
  if (a.reverse || a.flat) return 'cry';
  if (a.stun > 0 || a.spinOut > 0) return 'stun';
  if (a.hit > 0) return 'cry';
  if (a.roll) return 'joy';
  if (a.drag > 0 || a.slide > 0) return 'bad';
  if (a.boost > 0 || a.miniBoost > 0 || a.guard > raceTime || (a.shield && raceTime < a.statusUntil)) return 'joy';
  if (!ready && a === order[0]) return 'happy';
  return 'calm';
}

export function moodLabel(mood: string): string {
  const map: Record<string, string> = {
    joy: '부스터 질주!',
    happy: '선두 질주 중',
    calm: '집중 주행',
    bad: '위기 감속!',
    cry: '충돌 위기!',
    stun: '스핀 아웃!',
  };
  return map[mood] || '주행 중';
}

function blinkEyes(eyes: THREE.Object3D[] | undefined, time: number, reduceMotion: boolean) {
  const phase = time % 2.63;
  const blink = !reduceMotion && phase < 0.14;
  if (eyes) {
    const openness = blink ? 0.06 + 0.94 * Math.abs(1 - phase / 0.07) : 1;
    for (const eye of eyes) eye.scale.y = openness;
  }
  return blink;
}

// Short poses between turns of the garage display. Never affect racing physics.
export function poseGarageDriver(car: THREE.Object3D, id: number, t: number, reduceMotion: boolean) {
  const driver = (car.userData as KartUserData).driver.userData;
  if (!driver.isBlenderDriver) return;
  const head = driver.head as THREE.Object3D;
  blinkEyes(driver.eyes, t + id, reduceMotion);
  const beat = reduceMotion ? 0 : Math.max(0, sin(t * 1.6 + id)) ** 4;
  const tilt = id === 4 ? 0.24 : id % 2 ? -0.08 : 0.08;
  const nod = id === 1 ? 0.17 : id === 32 ? -0.16 : 0.06;
  head.rotation.set(beat * nod, reduceMotion ? 0 : 0.13 * sin(t * 1.3 + id), beat * tilt);
}

export function animateKart(
  a: RacerState,
  course: CourseConfig,
  t: number,
  raceTime: number,
  ready: boolean,
  size: number,
  finishers: RacerState[],
  prizeList: RacerState[],
  order: RacerState[],
  reduceMotion: boolean,
): string {
  const data = a.obj.userData as KartUserData;
  const { driver, shell, tyres, helm, nitroFlames, driftFlames, jumpJets, sideJet, headlightFlare, brakeBar } = data;
  const dData = driver.userData as {
    isBlenderDriver?: boolean;
    face: THREE.Mesh | null;
    head: THREE.Object3D;
    ears: THREE.Mesh[];
    eyes?: THREE.Object3D[];
    arms: THREE.Object3D[];
    scarf: THREE.Mesh | null;
  };

  const mood = moodOf(a, finishers, prizeList, order, raceTime, ready);
  const blink = blinkEyes(dData.eyes, t + a.seed, reduceMotion);
  const stunned = mood === 'stun';
  const sad = mood === 'bad' || mood === 'cry';
  const stride = ready ? t * 2.3 + a.i : t * 17 + a.seed;

  dData.head.rotation.z = stunned ? 0.32 * sin(t * 21) : 0.055 * sin(t * 4 + a.seed);
  dData.head.rotation.x = sad ? 0.14 : stunned ? -0.14 : 0.04 * cos(stride * 0.5);
  dData.head.rotation.y = 0.08 * sin(t * 2 + a.seed);
  if (dData.face && dData.face.visible) dData.face.geometry = faceGeo(mood, blink);

  const speedRatio = clamp(Math.abs(a.v) / 18, 0.12, 1.5);
  if (dData.scarf) {
    dData.scarf.rotation.y = 0.24 * sin(t * (5 + speedRatio * 14) + a.seed);
    dData.scarf.rotation.x = 0.1 + 0.14 * speedRatio + 0.08 * cos(t * 15 + a.seed);
  }

  for (let j = 0; j < dData.ears.length; j++) {
    const k = j * 2 - 1;
    const baseZ = a.id === 0 ? 0.12 : a.id === 7 ? 0.42 : 0.22;
    dData.ears[j].rotation.z = -k * (baseZ + (sad ? 0.35 : 0) + 0.08 * cos(stride));
  }

  const avoidSteer = !ready && !a.done && a.steerTimer > 0 && a.recoil <= 0 ? a.steerDir * 0.42 : 0;
  const steer = ready ? 0 : clamp(a.vx * 0.065 + avoidSteer + trackTurn(course, a.s) * 0.24, -0.62, 0.62);
  a.steerVisual += (steer - a.steerVisual) * 0.25;
  helm.rotation.z = -a.steerVisual * 1.75;
  dData.head.rotation.y += a.steerVisual * 0.46;
  dData.head.rotation.x -= ready ? 0.05 : 0.12;
  driver.rotation.z = -a.steerVisual * 0.18;

  if (dData.isBlenderDriver) {
    for (let j = 0; j < dData.arms.length; j++) {
      const k = j === 0 ? -1 : 1;
      dData.arms[j].rotation.x = k * a.steerVisual * 0.22;
      dData.arms[j].rotation.z = -a.steerVisual * 0.14;
    }
  } else {
    for (let j = 0; j < dData.arms.length; j++) {
      const k = j * 2 - 1;
      dData.arms[j].position.set(0.39 * k, -0.39 - k * 0.08 * a.steerVisual, 0.48);
      dData.arms[j].rotation.set(-1.24, 0, -0.27 * k);
      dData.arms[j].scale.set(0.146, 0.31, 0.154);
    }
  }

  for (const w of tyres) {
    const flat = !!(a.flatMask & w.bit);
    if (flat) {
      // Visibly deflated, flattened & bulging flat tire dragging wobbling on its rim!
      const bulge = 1 + 0.08 * sin(t * 28 + a.seed);
      w.pivot.scale.set(1.42 * bulge, 0.40, 1.24 * bulge);
      w.pivot.position.y = 0.145;
      w.pivot.rotation.y = w.front ? a.steerVisual : 0;
      w.pivot.rotation.z = w.side * (0.16 + 0.14 * sin(t * 24 + a.seed));
    } else {
      w.pivot.scale.set(1, 1, 1);
      w.pivot.position.y = 0.365;
      w.pivot.rotation.y = w.front ? a.steerVisual : 0;
      w.pivot.rotation.z = 0;
    }
    w.wheel.rotation.x = a.wheelAngle || 0;
  }

  const m = reduceMotion ? 0 : 1;
  const impactPitch = a.hit > 0 ? clamp(a.hit * 0.14 * sin(t * 28), -0.18, 0.18) : 0;
  const impactRoll = a.hit > 0 ? clamp(a.hit * 0.18 * cos(t * 24), -0.22, 0.22) : 0;
  shell.position.y = m * (ready ? 0.01 * sin(t * 3 + a.id) : 0.012 * sin(a.s * 4.8) + 0.065 * a.hit * cos(t * 34));
  shell.rotation.x =
    m *
    ((a.boost > 0 || a.miniBoost > 0 ? -0.055 : a.drag > 0 || a.reverse > 0 || a.coastDecel ? 0.055 : 0) +
      impactPitch +
      (a.recoil > 0 && a.v < 0 ? -0.09 : 0));
  shell.rotation.z = m * (-a.steerVisual * 0.12 + impactRoll + (mood === 'stun' ? 0.075 * sin(t * 32) : 0));

  if (a.flat) {
    const stopped = a.flat > 0 && a.flatSide === 0;
    const frontFlat = !!(a.flatMask & 10);
    const rearFlat = !!(a.flatMask & 5);
    // Pronounced chassis droop sagging heavily onto the deflated tire(s) with rhythmic limp wobble!
    shell.position.y -= stopped ? 0.19 : 0.13 + 0.025 * m * Math.abs(sin(t * 19));
    shell.rotation.z -= a.flatSide * (0.18 + 0.042 * m * sin(t * 26));
    if (frontFlat && !rearFlat) shell.rotation.x += 0.085;
    else if (rearFlat && !frontFlat) shell.rotation.x -= 0.085;
    driver.rotation.z -= a.flatSide * 0.22;
  }

  const boosting = !ready && !a.done && a.boost > 0;
  const miniBoosting = !ready && !a.done && !boosting && a.miniBoost > 0;
  const pulse = 0.88 + 0.24 * sin(t * 48 + a.seed);
  for (const f of nitroFlames) {
    f.visible = boosting;
    if (boosting) f.scale.set(0.58 * pulse, 3.35 * pulse, 1);
  }
  for (const f of driftFlames) {
    f.visible = miniBoosting;
    if (miniBoosting) f.scale.set(0.42 * pulse, 1.85 * pulse, 1);
  }

  // =========================================================================
  // v6.5 ENHANCED TESLA ROADSTER SPACEX COLD-GAS SKILL VISUALS (Reference Image Faithful!)
  // Full 4-column tarmac-reaching cold-gas pillars + rear-flank RCS jet + blazing headlights + billowing tarmac cloud!
  // =========================================================================
  const fullHoverSkill = !ready && !a.tornadoTrap && (!!a.roll || (a.y > 0.22 && (a.miniBoost > 0 || a.boost > 0)));
  const boostHoverWash = !ready && !a.tornadoTrap && !fullHoverSkill && (boosting || (miniBoosting && a.y < 0.22));
  const showThrusters = fullHoverSkill || boostHoverWash;

  if (boostHoverWash && !reduceMotion) {
    // Subtle magnetic cold-gas hover lift during ground Roadster Nitro Boost!
    shell.position.y += boosting ? 0.14 : 0.06;
  }

  // Dynamically extend all 4 vertical columns cleanly ALL THE WAY DOWN to the tarmac!
  const groundReach = fullHoverSkill ? clamp(a.y / Math.max(0.45, size) + 0.55, 1.65, 6.2) : boosting ? 0.85 : 0.45;
  const jetRadiusScale = fullHoverSkill ? 1.18 : boosting ? 0.78 : 0.56;
  for (let j = 0; j < jumpJets.length; j++) {
    const jet = jumpJets[j];
    jet.visible = showThrusters;
    if (showThrusters) {
      const flicker = 0.88 + 0.24 * sin(t * 64 + a.seed + j * 1.9);
      jet.scale.set(jetRadiusScale * flicker, groundReach * (0.94 + 0.12 * flicker), jetRadiusScale * flicker);
    }
  }

  // Prominent Horizontal Rear-Flank RCS Cold-Gas Plume!
  const showSideJet = fullHoverSkill || boosting;
  sideJet.visible = showSideJet;
  if (showSideJet) {
    const sFlicker = 0.84 + 0.32 * sin(t * 52 + a.seed);
    const sDir = a.vx >= 0 ? -1 : 1;
    const lenMul = fullHoverSkill ? 1.18 : 0.82;
    sideJet.position.x = sDir * 1.04;
    sideJet.scale.set(sDir * lenMul * sFlicker, (0.85 + 0.25 * sFlicker) * lenMul, 0.95);
  }

  // Blazing Cyber-LED Full-Width Front Headlight Overdrive Flare!
  if (headlightFlare) {
    const flareOn = fullHoverSkill || boosting || miniBoosting;
    headlightFlare.visible = flareOn;
    if (flareOn) {
      const fPulse = fullHoverSkill ? 1.12 + 0.18 * sin(t * 36 + a.seed) : 0.85 + 0.15 * sin(t * 30);
      headlightFlare.scale.set(fPulse, fPulse, 1);
    }
  }

  // Dedicated World-Ground Billowing Tarmac Smoke Carpet directly beneath the 4 vertical columns!
  const groundCloud = a.shadow?.userData?.groundCloud as THREE.Group | undefined;
  if (groundCloud) {
    const cloudOn = fullHoverSkill || boosting;
    groundCloud.visible = cloudOn;
    if (cloudOn) {
      trackPoint(course, a.x, a.s, 0.04, groundCloud.position);
      groundCloud.rotation.y = trackYaw(course, a.s);
      const cd = groundCloud.userData as {
        discA: THREE.Mesh;
        discB: THREE.Mesh;
        puffs: THREE.Mesh[];
        glowGroup: THREE.Group;
      };
      const baseCloud = fullHoverSkill ? 1.15 + clamp(a.y * 0.16, 0, 0.45) : 0.72;
      const cPulse = 0.94 + 0.12 * sin(t * 24 + a.seed);
      groundCloud.scale.setScalar(baseCloud * size * cPulse);
      cd.discA.rotation.y = t * 1.4 + a.seed;
      cd.discB.rotation.y = -t * 1.9 + a.seed;
      for (let pi = 0; pi < cd.puffs.length; pi++) {
        const pf = cd.puffs[pi];
        const pfPulse = 0.86 + 0.24 * sin(t * 16 + pi * 1.3 + a.seed);
        pf.scale.set(2.35 * pfPulse, (fullHoverSkill ? 1.75 : 1.05) * pfPulse, 1);
      }
      cd.glowGroup.visible = fullHoverSkill;
      if (fullHoverSkill) {
        const gPulse = 0.88 + 0.28 * sin(t * 42 + a.seed);
        cd.glowGroup.scale.setScalar(gPulse);
      }
    }
  }

  // Brake light glows brightly during post-finish braking deceleration too!
  brakeBar.visible = !ready && (a.coastDecel || a.drag > 0 || a.reverse > 0 || a.wallGrind > 0 || a.flat > 0);

  a.obj.scale.setScalar(size);
  trackPoint(course, a.x, a.s, Math.max(0, a.y) + 0.045, a.obj.position);
  const heading = ready ? trackYaw(course, a.s) : computeCarHeading(course, a);
  a.obj.rotation.order = 'YXZ';
  a.obj.rotation.set(-Math.atan(trackSlope(course, a.s)), heading, Math.atan(trackBank(course, a.s)));

  if (a.halo) {
    a.halo.visible = !!a.roll;
    if (a.roll) {
      a.halo.scale.setScalar(2.05 + 0.18 * sin(t * 16));
      a.halo.rotation.z = t * 8;
    }
  }
  if (a.roll && !reduceMotion) {
    // SpaceX Hover 360° Yaw Spin — keeps all 4 roaring vertical cold-gas pillars blasting straight into the tarmac cloud!
    const u = smooth(a.spinProgress);
    a.obj.rotation.y += 2 * PI * u;
    a.obj.rotation.z += 0.18 * sin(2 * PI * a.spinProgress);
    a.obj.rotation.x -= 0.22 * sin(PI * a.spinProgress);
  }
  if (a.tornadoTrap && !reduceMotion) {
    // Dramatic swirling & banked vortex suction rotation inside Blue/Black Tornado!
    a.obj.rotation.y += a.tornadoTrap.angle * (a.tornadoTrap.variant === 'black' ? 1.45 : 1.0);
    a.obj.rotation.z += 0.42 * sin(a.tornadoTrap.angle * 0.7);
    a.obj.rotation.x += 0.34 * cos(a.tornadoTrap.angle * 0.6);
  }
  if (a.spinOut > 0 && !reduceMotion) {
    a.obj.rotation.y += a.spinDir * a.spinOut * 11.5;
    a.obj.rotation.z += a.spinDir * 0.14 * sin(a.spinOut * 14);
  }
  if (a.drifting !== 0 && !reduceMotion && !a.roll && a.spinOut <= 0 && !a.done) {
    a.obj.rotation.y += a.drifting * 0.24 * clamp(a.driftCharge + 0.35, 0, 1);
    a.obj.rotation.z -= a.drifting * 0.08;
  }
  // Persistent fishtail yaw & counter-steer visual slip on Ice tracks!
  if (Math.abs(a.iceSlip) > 0.01 && !reduceMotion && !a.roll && a.spinOut <= 0) {
    a.obj.rotation.y += a.iceSlip;
    a.obj.rotation.z -= a.iceSlip * 0.16;
  }
  if (a.slide > 0 && !reduceMotion) {
    // Vivid damped fishtail yaw + body-roll wobble when rear-ended or slipping forward!
    const decay = clamp(a.slide / Math.max(0.01, a.slideMax), 0, 1);
    const wave = sin(t * 26 + a.seed);
    a.obj.rotation.y += a.skid * 0.34 * decay * wave;
    a.obj.rotation.z += a.skid * 0.24 * decay * wave;
    a.obj.rotation.x -= 0.075 * decay;
  }
  if (a.y > 0 && !reduceMotion) {
    a.obj.rotation.x -= clamp(a.vy * 0.038, -0.28, 0.3);
  }
  if (a.field) {
    a.field.visible = !a.done && (a.shield || raceTime < a.guard);
    a.field.scale.setScalar(
      a.shield ? 1 + 0.035 * sin(t * 6) : 1 + 0.42 * (1 - clamp((a.guard - raceTime) / 0.64, 0, 1)),
    );
  }

  return mood;
}

export function computeCarHeading(course: CourseConfig, a: RacerState): number {
  const vz = Math.abs(a.v) < 0.25 ? 0.25 : a.reverse ? Math.abs(a.v) : a.v;
  const effVx = Math.abs(a.vx) < 0.08 ? 0 : a.vx;
  const localYaw = Math.atan2(effVx, Math.max(2.8, vz));
  return trackYaw(course, a.s) + localYaw;
}
