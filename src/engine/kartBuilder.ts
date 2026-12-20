import * as THREE from 'three';
import type { CourseConfig, RacerState } from '@/types/game';
import { DRIVERS, clamp, smooth, trackBank, trackPoint, trackSlope, trackTurn } from './tracks';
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
const CAR_INK = '#0c141f';
const ALLOY = '#d4e6f5';
const RUBBER = '#11151d';

const hideMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 });
const faceMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const shellTrimMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x4f6480, shininess: 48 });
const ledsMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const helmetVisorMat = new THREE.MeshPhongMaterial({
  color: 0x0f273c,
  emissive: 0x104c75,
  emissiveIntensity: 0.45,
  specular: 0x9df0ff,
  shininess: 110,
  transparent: true,
  opacity: 0.78,
});

// Lazy-loaded Nano Banana 3 textures applied directly onto the 3D karts
let liveryTex: THREE.Texture | null = null;
let emblemTex: THREE.Texture | null = null;
const texLoader = new THREE.TextureLoader();

function getLiveryTexture(): THREE.Texture {
  if (!liveryTex) {
    liveryTex = texLoader.load('/assets/kart/kart-livery-decal.jpg');
    liveryTex.colorSpace = THREE.SRGBColorSpace;
    liveryTex.wrapS = THREE.RepeatWrapping;
    liveryTex.wrapT = THREE.RepeatWrapping;
    liveryTex.repeat.set(1.4, 1.4);
  }
  return liveryTex;
}

function getEmblemTexture(): THREE.Texture {
  if (!emblemTex) {
    emblemTex = texLoader.load('/assets/kart/kart-hero-emblem.jpg');
    emblemTex.colorSpace = THREE.SRGBColorSpace;
  }
  return emblemTex;
}

let enamelMats: THREE.MeshPhongMaterial[] | null = null;
let glazingMat: THREE.MeshPhongMaterial | null = null;
let nitroFlameMat: THREE.MeshBasicMaterial | null = null;
let driftFlameMat: THREE.MeshBasicMaterial | null = null;
let brakeLightMat: THREE.MeshBasicMaterial | null = null;
let emblemMat: THREE.MeshBasicMaterial | null = null;

function ensureKartMaterials() {
  if (enamelMats) return;
  const env = getStudioEnvMap();
  const livery = getLiveryTexture();
  enamelMats = DRIVERS.map(
    (d) =>
      new THREE.MeshPhongMaterial({
        color: d.livery,
        map: livery,
        specular: 0x95b8d9,
        shininess: 92,
        envMap: env,
        combine: THREE.MixOperation,
        reflectivity: 0.28,
      }),
  );
  glazingMat = new THREE.MeshPhongMaterial({
    color: 0x112b42,
    specular: 0xc2f2ff,
    shininess: 110,
    transparent: true,
    opacity: 0.68,
    envMap: env,
    combine: THREE.MixOperation,
    reflectivity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  nitroFlameMat = new THREE.MeshBasicMaterial({
    map: makeCanvasTexture(64, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.18, '#66f7ff');
      g.addColorStop(0.55, '#198cffcc');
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
  brakeLightMat = new THREE.MeshBasicMaterial({ color: '#ff2e2e' });
  emblemMat = new THREE.MeshBasicMaterial({
    map: getEmblemTexture(),
    transparent: false,
  });
}

// Upgraded animal heads with racing goggles & sporty details
function headMesh(id: number): THREE.BufferGeometry {
  const driver = DRIVERS[id];
  return sculpt('head_v2_' + id, (o, line) => {
    const c = driver.coat;
    const d = driver.dark;
    const light = id === 3 ? '#d8a87e' : SNOW;
    o(c, 0, 0.015, 0, 0.815, 0.725, 0.694);
    for (const k of [-1, 1]) {
      o(c, 0.475 * k, -0.127, 0.155, 0.357, 0.379, 0.41, k * 0.16);
      if ([1, 4, 5, 7].includes(id)) {
        o(light, 0.415 * k, -0.214, 0.407, 0.36, 0.251, 0.198, k * 0.25);
        o(light, 0.65 * k, -0.128, 0.318, 0.207, 0.245, 0.135, -k * 0.82, SHARED_GEO.cone);
      }
      if (id === 2 || id === 6) o(d, 0.347 * k, 0.073, 0.537, 0.273, 0.251, 0.141, -k * 0.53);
      if (id === 2) {
        o('#c9c5b8', 0.35 * k, 0.316, 0.492, 0.236, 0.089, 0.099, -k * 0.35);
        o(d, 0.632 * k, 0.041, 0.373, 0.21, 0.157, 0.109, -k * 0.38);
      }
      if (id === 5) {
        o(SNOW, 0.299 * k, 0.035, 0.544, 0.252, 0.279, 0.143, -k * 0.49);
        o('#eee9de', 0.126 * k, -0.016, 0.612, 0.182, 0.188, 0.12, k * 0.35);
      }
      if (id === 1 || id === 4) {
        o(d, k * 0.263, 0.514, 0.446, 0.048, 0.177, 0.041, -k * 0.45);
        for (let j = 0; j < 2; j++) {
          o(d, k * (0.682 - 0.04 * j), 0.06 - j * 0.154, 0.431, 0.139, 0.039, 0.052, k * (0.32 - j * 0.32));
        }
      }
      if (id === 0) o('#f6e8d7', k * 0.107, 0.244, 0.593, 0.122, 0.307, 0.064, k * 0.28);
      if (id === 7) o('#d97742', k * 0.36, 0.381, 0.493, 0.16, 0.083, 0.057, k * 0.46);
      o(light, k * 0.141, -0.171, 0.649, 0.237, 0.17, 0.155, -k * 0.19);
      if ([0, 1, 4, 7].includes(id)) {
        for (let j = 0; j < 2; j++) {
          line(
            '#433025',
            [
              [k * 0.251, -0.171 - j * 0.058, 0.792],
              [k * 0.47, -0.155 - j * 0.084, 0.713],
              [k * 0.697, -0.139 - j * 0.139, 0.546],
            ],
            0.009,
          );
        }
      }
    }
    if (id === 1 || id === 4) o(d, 0, 0.573, 0.406, 0.056, 0.188, 0.058);
    if (id === 5) o(SNOW, 0, 0.147, 0.651, 0.104, 0.247, 0.051);
    o(id === 0 ? '#905e59' : INK, 0, -0.092, 0.81, id === 0 ? 0.095 : 0.123, 0.076, 0.076);
    o('#ffffff', -0.038, -0.062, 0.877, 0.027, 0.012, 0.008);

    // Sporty KartRider Helmet Rim + Goggle Band on Forehead
    o(driver.livery, 0, 0.28, -0.08, 0.84, 0.56, 0.72);
    o(driver.accent, 0, 0.62, -0.04, 0.16, 0.22, 0.58); // Aero helmet fin
    o('#16212e', 0, 0.36, 0.58, 0.72, 0.14, 0.22); // Goggle frame
    for (const k of [-1, 1]) {
      o(driver.accent, k * 0.28, 0.37, 0.68, 0.22, 0.14, 0.09); // Glowing goggle lenses
    }
  });
}

function earMesh(id: number, k: number): THREE.BufferGeometry {
  const driver = DRIVERS[id];
  return sculpt(`ear_v2_${id}_${k}`, (o) => {
    const c = driver.coat;
    const d = driver.dark;
    if (id === 0) {
      o(c, 0, 0.242, 0, 0.156, 0.494, 0.122);
      o('#c28175', 0, 0.294, 0.075, 0.093, 0.365, 0.067);
    } else if ([1, 3, 6].includes(id)) {
      o(id === 6 ? d : c, 0, 0.075, 0, 0.261, 0.262, 0.154);
      o(id === 6 ? '#393538' : d, 0, 0.101, 0.097, 0.16, 0.166, 0.08);
    } else {
      const h = id === 2 ? 0.45 : 0.62;
      o(id === 7 ? d : c, 0, 0.153, 0, 0.295, h, 0.235, 0, SHARED_GEO.cone);
      o(id === 5 ? '#ead6bf' : '#bd8171', 0, 0.138, 0.094, 0.177, h * 0.61, 0.143, 0, SHARED_GEO.cone);
    }
  });
}

export function faceGeo(mood: string, blink: boolean): THREE.BufferGeometry {
  return sculpt(`face_${mood}_${blink ? 1 : 0}`, (o, line) => {
    const sad = mood === 'bad' || mood === 'cry';
    const joy = mood === 'joy';
    const happy = mood === 'happy';
    for (const k of [-1, 1]) {
      const x = k * 0.325;
      const y = 0.11;
      const curve = (col: string, seq: [number, number][], r = 0.026) =>
        line(
          col,
          seq.map(([dx, dy]) => [x + k * dx, y + dy, 0.718]),
          r,
        );
      if (mood === 'stun') {
        const pts: [number, number, number][] = [];
        for (let j = 0; j <= 23; j++) {
          const a = j * 0.59;
          const r = (0.135 * j) / 23;
          pts.push([x + cos(a) * r, y + sin(a) * r, 0.716]);
        }
        o('#fff6d6', x, y, 0.681, 0.159, 0.155, 0.031);
        line('#352325', pts, 0.021);
      } else if (mood === 'cry') {
        curve(INK, [[0.113, 0.105], [-0.09, 0], [0.113, -0.055]], 0.035);
        line(
          '#55b6e7',
          [
            [x, 0.072, 0.748],
            [x * 1.14, -0.057, 0.742],
            [x * 1.28, -0.185, 0.69],
            [x * 1.4, -0.292, 0.629],
          ],
          0.044,
        );
      } else if (blink || happy) {
        curve(INK, [[-0.125, -0.015], [0, happy ? 0.095 : 0.005], [0.126, -0.015]], happy ? 0.036 : 0.025);
      } else {
        const r = joy ? 1.21 : 1;
        o('#fffbeb', x, y, 0.654, 0.141 * r, 0.157 * r, 0.069);
        o(INK, x - k * 0.014, y, 0.698, 0.113 * r, 0.14 * r, 0.055);
        o(joy ? '#ae6d18' : '#644027', x - k * 0.014, y - 0.029, 0.735, 0.088 * r, 0.091 * r, 0.025);
        o('#111214', x - k * 0.014, y + 0.01, 0.748, 0.076 * r, 0.101 * r, 0.025);
        if (joy) {
          for (const a of [0, Math.PI / 2]) o('#ffdf58', x, y, 0.787, 0.028, 0.117, 0.022, a);
          o('#fffde9', x, y, 0.801, 0.048, 0.05, 0.019);
        } else {
          o('#ffffff', x - 0.041, y + 0.068, 0.775, 0.041, 0.044, 0.019);
          o('#f0f8ff', x + 0.043, y - 0.049, 0.773, 0.018, 0.019, 0.016);
        }
      }
      if (mood !== 'stun') {
        if (happy || joy) curve(COAL, [[-0.102, 0.221], [0.005, 0.263], [0.099, 0.23]], 0.021);
        else curve(COAL, [[-0.115, sad ? 0.288 : 0.16], [0.008, sad ? 0.23 : 0.205], [0.107, sad ? 0.177 : 0.235]], 0.026);
      }
    }
    if (joy || happy || mood === 'cry' || mood === 'stun') {
      const w = joy ? 0.203 : happy ? 0.18 : mood === 'cry' ? 0.147 : 0.086;
      o('#321e22', 0, -0.298, 0.762, w, joy ? 0.149 : 0.114, 0.046);
      o('#ef837b', 0, -0.354, 0.799, w * 0.69, joy ? 0.078 : 0.044, 0.026);
      if (happy || joy) o('#fffae7', 0, -0.22, 0.804, w * 0.72, 0.025, 0.015);
    } else if (sad) {
      line(INK, [[-0.166, -0.343, 0.782], [0, -0.254, 0.806], [0.166, -0.343, 0.782]], 0.026);
    } else {
      line(INK, [[0, -0.147, 0.823], [0, -0.228, 0.819]], 0.018);
      for (const k of [-1, 1]) {
        line(INK, [[0, -0.224, 0.821], [k * 0.072, -0.267, 0.815], [k * 0.153, -0.23, 0.807]], 0.02);
      }
    }
  });
}

function buildDriver(id: number, root: THREE.Object3D): THREE.Group {
  const driver = DRIVERS[id];
  const obj = addGroup(root);
  const head = addGroup(obj, 0, 0.37, 0);
  const torso = sculpt('body_v2_' + id, (o) => {
    // Sleek racing suit torso + bright shoulder pads + fluttering scarf collar
    o('#16202e', 0, -0.43, 0, 0.56, 0.56, 0.45);
    o(driver.livery, 0, -0.44, 0.24, 0.4, 0.42, 0.22);
    o(driver.accent, 0, -0.26, 0.02, 0.64, 0.15, 0.5); // Racing collar / scarf ring
    o('#ffe066', 0, -0.35, 0.46, 0.12, 0.12, 0.04); // Chest racing emblem
  });
  addMesh(obj, torso, hideMat);
  addMesh(head, headMesh(id), hideMat);
  const face = addMesh(head, faceGeo('calm', false), faceMat);

  // Fluttering KartRider racing scarf tail
  const scarf = addMesh(obj, SHARED_GEO.cube, driver.accent, 0.16, -0.24, -0.58, 0.18, 0.07, 0.72);
  scarf.rotation.x = 0.14;

  const ears: THREE.Mesh[] = [];
  const arms: THREE.Mesh[] = [];
  for (const k of [-1, 1]) {
    ears.push(addMesh(head, earMesh(id, k), hideMat, k * (id === 0 ? 0.28 : 0.49), id === 0 ? 0.59 : 0.53, -0.09));
    arms.push(addMesh(obj, SHARED_GEO.piece, driver.livery, k * 0.51, -0.5, 0.11, 0.16, 0.29, 0.16));
  }
  obj.userData = { face, head, ears, arms, scarf };
  return obj;
}

// Upgraded aerodynamic Teslarider Kart Body with UV mapping for Nano Banana 3 livery!
const STATIONS: [number, number, number, number][] = [
  [-1.78, 0.54, 0.34, 0.62],
  [-1.62, 0.88, 0.25, 0.76],
  [-1.4, 1.0, 0.19, 0.84],
  [-1.1, 1.04, 0.18, 0.91],
  [-0.85, 1.01, 0.16, 0.92],
  [-0.55, 0.96, 0.15, 0.84],
  [-0.2, 0.9, 0.14, 0.78],
  [0.2, 0.92, 0.14, 0.8],
  [0.65, 0.98, 0.15, 0.83],
  [1.02, 0.99, 0.16, 0.82],
  [1.3, 0.92, 0.17, 0.74],
  [1.56, 0.82, 0.19, 0.62],
  [1.76, 0.62, 0.22, 0.5],
  [1.92, 0.32, 0.24, 0.42],
];

let bonnetGeo: THREE.BufferGeometry | null = null;
let glassGeo: THREE.BufferGeometry | null = null;
let carDetailGeo: THREE.BufferGeometry | null = null;
let carLightsGeo: THREE.BufferGeometry | null = null;
let wheelGeo: THREE.BufferGeometry | null = null;

function ensureKartGeometries() {
  if (bonnetGeo) return;

  // Sculpted wedge body with proper planar UVs for Nano Banana 3 racing livery
  const cross = [
    [0, 0], [0.74, 0.01], [0.94, 0.06], [1, 0.24], [1.02, 0.56],
    [1, 0.76], [0.95, 0.92], [0.85, 0.99], [0.7, 1], [0.5, 0.93], [0.26, 0.92], [0, 0.94],
  ];
  const ring = cross.concat(cross.slice(1, -1).reverse().map(([x, h]) => [-x, h]));
  const v: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = ring.length;
  for (let j = 0; j < STATIONS.length; j++) {
    const [z, w, lo, hi] = STATIONS[j];
    const vv = j / (STATIONS.length - 1);
    for (let i = 0; i < n; i++) {
      const [x, h] = ring[i];
      v.push(x * w, lo + h * (hi - lo), z);
      uv.push(0.5 + x * 0.48, vv);
    }
  }
  for (let j = 0; j < STATIONS.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const end = (STATIONS.length - 1) * n;
  for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, end, end + i, end + i + 1);
  bonnetGeo = new THREE.BufferGeometry();
  bonnetGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  bonnetGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  bonnetGeo.setIndex(idx);
  bonnetGeo.computeVertexNormals();

  // Aerodynamic wrap-around cockpit windshield
  const gv: number[] = [];
  const gidx: number[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 12 - 1;
    gv.push(u * 0.76, 0.72, 0.88 - 0.44 * u * u, u * 0.69, 1.07 - 0.14 * u * u, 0.62 - 0.36 * u * u);
    const k = i * 2;
    if (i) gidx.push(k - 2, k, k - 1, k, k + 1, k - 1);
  }
  glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3));
  glassGeo.setIndex(gidx);
  glassGeo.computeVertexNormals();

  // Upgraded KartRider GT aero kit: front splitter wing, sidepods, rear diffuser, GT rear wing, dual nitro cannons!
  carDetailGeo = sculpt('teslarider_gt_kit_v2', (o, line) => {
    // Carbon undertray + side skirts
    o(CAR_INK, 0, 0.19, 0.04, 1.04, 0.13, 1.78, 0, SHARED_GEO.cube);
    // Cockpit bucket & rollbar
    o('#07101b', 0, 0.81, -0.25, 0.82, 0.14, 1.02);
    o('#182534', 0, 0.99, -0.88, 0.58, 0.42, 0.18);

    // F1/KartRider Front Aero Wing Splitter + Endplates
    o('#111b27', 0, 0.24, 1.88, 2.08, 0.08, 0.36, 0, SHARED_GEO.cube);
    o('#233447', 0, 0.32, 1.82, 1.65, 0.06, 0.24, 0, SHARED_GEO.cube);
    for (const k of [-1, 1]) {
      o('#172536', k * 1.04, 0.36, 1.86, 0.07, 0.3, 0.44, 0, SHARED_GEO.cube);
      // Aerodynamic sculpted sidepods with intake scoops
      o('#152233', k * 0.98, 0.46, 0.02, 0.26, 0.34, 1.38, 0, SHARED_GEO.cube);
      o('#080f18', k * 0.99, 0.48, 0.72, 0.2, 0.22, 0.12, 0, SHARED_GEO.cube);
      // Side mirror & roll cage rails
      line('#26384d', [[k * 0.72, 0.74, 0.34], [k * 0.74, 0.82, -0.22], [k * 0.65, 0.9, -0.78], [k * 0.46, 1.15, -1.0]], 0.046);
    }

    // GT Dual-Strut High Rear Racing Wing Spoiler!
    for (const k of [-1, 1]) {
      o('#1b2a3c', k * 0.56, 1.05, -1.48, 0.07, 0.62, 0.22, 0, SHARED_GEO.cube, -0.18);
      o('#121e2b', k * 1.06, 1.32, -1.58, 0.06, 0.34, 0.52, 0, SHARED_GEO.cube); // Wing endplates
    }
    o('#162435', 0, 1.34, -1.58, 2.12, 0.08, 0.42, 0, SHARED_GEO.cube, 0.12); // Main wing airfoil
    o('#2d435b', 0, 1.44, -1.68, 2.02, 0.05, 0.18, 0, SHARED_GEO.cube, 0.22); // Upper Gurney flap

    // Dual Turbo Nitro Exhaust Cannons (KartRider twin boosters!)
    for (const k of [-1, 1]) {
      const m = o('#27374a', k * 0.52, 0.56, -1.78, 0.22, 0.52, 0.22, 0, SHARED_GEO.disk);
      m.rotation.x = PI / 2;
      const inner = o('#091320', k * 0.52, 0.56, -1.96, 0.16, 0.22, 0.16, 0, SHARED_GEO.disk);
      inner.rotation.x = PI / 2;
    }

    // Rear racing diffuser fins
    o('#101924', 0, 0.24, -1.76, 1.25, 0.16, 0.26, 0, SHARED_GEO.cube);
    for (const dx of [-0.42, -0.14, 0.14, 0.42]) {
      o('#2b3c4f', dx, 0.24, -1.86, 0.04, 0.18, 0.2, 0, SHARED_GEO.cube);
    }
  });

  // Cyber LED Headlight Bar, Side Neon Underglow Strips & Rear Lightbar
  carLightsGeo = sculpt('teslarider_leds_v2', (o, line) => {
    // Signature Teslarider Cyber Front Lightbar
    line('#e8ffff', [[-0.86, 0.68, 1.46], [-0.48, 0.58, 1.76], [0, 0.54, 1.88], [0.48, 0.58, 1.76], [0.86, 0.68, 1.46]], 0.032);
    for (const k of [-1, 1]) {
      // Front wing neon accents
      line('#4df4ff', [[k * 0.96, 0.26, 2.05], [k * 0.35, 0.26, 2.05]], 0.02);
      // Sidepod neon turbo strips
      line('#58f8ff', [[k * 1.12, 0.34, -0.62], [k * 1.12, 0.34, 0.65]], 0.022);
      // Rear spoiler accent neon
      line('#ffcf4a', [[k * 1.07, 1.34, -1.8], [k * 1.07, 1.34, -1.35]], 0.018);
      // Nitro cannon glowing core ring
      o('#3cf5ff', k * 0.52, 0.56, -2.02, 0.14, 0.14, 0.04);
    }
    // Full-width cyber red tail lightbar
    line('#ff4636', [[-0.88, 0.66, -1.62], [-0.45, 0.68, -1.74], [0, 0.69, -1.77], [0.45, 0.68, -1.74], [0.88, 0.66, -1.62]], 0.036);
  });

  // Sporty wide racing slicks with glowing alloy rim ring
  const tyreShape = new THREE.CylinderGeometry(0.365, 0.365, 0.32, 28);
  wheelGeo = sculpt('racing_rims_v2', (o) => {
    o(RUBBER, 0, 0, 0, 1, 1, 1, 0, tyreShape).rotation.z = PI / 2;
    for (const k of [-1, 1]) {
      o('#141f2c', k * 0.16, 0, 0, 0.31, 0.02, 0.31, PI / 2, SHARED_GEO.disk);
      o('#4ef5ff', k * 0.172, 0, 0, 0.285, 0.014, 0.285, PI / 2, SHARED_GEO.disk); // Glowing neon rim accent!
      o('#121b26', k * 0.18, 0, 0, 0.25, 0.018, 0.25, PI / 2, SHARED_GEO.disk);
      o(ALLOY, k * 0.195, 0, 0, 0.08, 0.03, 0.08, PI / 2, SHARED_GEO.disk);
      for (let j = 0; j < 5; j++) {
        const a = (j * PI * 2) / 5;
        o('#c8dff2', k * 0.188, 0.15 * cos(a), 0.15 * sin(a), 0.018, 0.24, 0.036, 0, SHARED_GEO.cube).rotation.x = a;
      }
    }
  });
}

export interface KartUserData {
  driver: THREE.Group;
  shell: THREE.Group;
  tyres: { pivot: THREE.Group; wheel: THREE.Mesh; front: boolean; side: number; bit: number; spray?: THREE.Group }[];
  helm: THREE.Group;
  nitroFlames: THREE.Mesh[];
  driftFlames: THREE.Mesh[];
  brakeBar: THREE.Mesh;
}

export function buildTeslariderKart(id: number, root: THREE.Object3D): THREE.Group {
  ensureKartMaterials();
  ensureKartGeometries();

  const car = addGroup(root);
  const shell = addGroup(car);
  const tyres: KartUserData['tyres'] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const driftFlames: THREE.Mesh[] = [];

  addMesh(shell, bonnetGeo!, enamelMats![id]);
  addMesh(shell, carDetailGeo!, shellTrimMat);
  addMesh(shell, carLightsGeo!, ledsMat);
  addMesh(shell, glassGeo!, glazingMat!);

  // Hood Nano Banana 3 Emblem Plaque
  const badge = addMesh(shell, SHARED_GEO.plane, emblemMat!, 0, 0.69, 1.38, 0.42, 0.42, 1);
  badge.rotation.x = -Math.PI / 2 + 0.22;

  // Dynamic Rear Brake Light Glow Bar
  const brakeBar = addMesh(shell, SHARED_GEO.cube, brakeLightMat!, 0, 0.72, -1.78, 1.32, 0.08, 0.06);
  brakeBar.visible = false;

  // Upgraded 3D Animal Driver
  const driver = buildDriver(id, shell);
  driver.position.set(0, 1.38, -0.26);
  driver.scale.setScalar(0.88);

  // Sporty F1 / Kart Steering Wheel (clearly visible in 1st-Person Cockpit View!)
  const helm = addGroup(shell, 0, 1.03, 0.38);
  helm.rotation.x = -0.36;
  addMesh(helm, SHARED_GEO.torusThin, '#121d28');
  addMesh(helm, SHARED_GEO.cube, '#4df4ff', 0, 0.26, 0.02, 0.1, 0.05, 0.05); // Top center marker!
  addMesh(helm, SHARED_GEO.cube, '#364b61', 0, 0, 0, 0.54, 0.075, 0.045);
  addMesh(helm, SHARED_GEO.cube, '#122638', 0, 0.02, 0.03, 0.22, 0.12, 0.04); // Mini digital dash on wheel

  // 4 Wide Racing Wheels
  for (const k of [-1, 1]) {
    for (const z of [-1.04, 1.08]) {
      const pivot = addGroup(car, k * 0.96, 0.365, z);
      const wheel = addMesh(pivot, wheelGeo!, shellTrimMat);
      tyres.push({ pivot, wheel, front: z > 0, side: k, bit: 1 << tyres.length });
    }
    // Dual Turbo Blue Nitro Exhaust Jet Cones (visible on boost!)
    const flame = addMesh(shell, SHARED_GEO.plane, nitroFlameMat!, k * 0.52, 0.56, -2.95, 0.42, 2.25, 1);
    flame.rotation.x = PI / 2;
    flame.visible = false;
    nitroFlames.push(flame);

    const flameV = addMesh(shell, SHARED_GEO.plane, nitroFlameMat!, k * 0.52, 0.56, -2.95, 0.42, 2.25, 1);
    flameV.rotation.x = PI / 2;
    flameV.rotation.y = PI / 2;
    flameV.visible = false;
    nitroFlames.push(flameV);

    // Drift Orange-Gold Mini-Boost Jet Flames
    const dfl = addMesh(shell, SHARED_GEO.plane, driftFlameMat!, k * 0.52, 0.56, -2.6, 0.34, 1.45, 1);
    dfl.rotation.x = PI / 2;
    dfl.visible = false;
    driftFlames.push(dfl);
  }

  car.userData = { driver, shell, tyres, helm, nitroFlames, driftFlames, brakeBar } satisfies KartUserData;
  return car;
}

export function moodOf(a: RacerState, finishers: RacerState[], prizeList: RacerState[], order: RacerState[], raceTime: number, ready = false): string {
  if (a.done) return a === finishers[0] || prizeList.includes(a) ? 'joy' : 'happy';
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
  const { driver, shell, tyres, helm, nitroFlames, driftFlames, brakeBar } = data;
  const dData = driver.userData as {
    face: THREE.Mesh;
    head: THREE.Group;
    ears: THREE.Mesh[];
    arms: THREE.Mesh[];
    scarf: THREE.Mesh;
  };

  const mood = moodOf(a, finishers, prizeList, order, raceTime, ready);
  const blink = (t + a.seed) % 2.63 < 0.105;
  const stunned = mood === 'stun';
  const sad = mood === 'bad' || mood === 'cry';
  const stride = ready ? t * 2.3 + a.i : t * 17 + a.seed;

  dData.head.rotation.z = stunned ? 0.32 * sin(t * 21) : 0.055 * sin(t * 4 + a.seed);
  dData.head.rotation.x = sad ? 0.14 : stunned ? -0.14 : 0.04 * cos(stride * 0.5);
  dData.head.rotation.y = 0.08 * sin(t * 2 + a.seed);
  dData.face.geometry = faceGeo(mood, blink);

  // Scarf flutters faster with kart speed!
  const speedRatio = clamp(Math.abs(a.v) / 18, 0.15, 1.5);
  dData.scarf.rotation.y = 0.24 * sin(t * (6 + speedRatio * 14) + a.seed);
  dData.scarf.rotation.x = 0.1 + 0.14 * speedRatio + 0.08 * cos(t * 15 + a.seed);

  for (let j = 0; j < 2; j++) {
    const k = j * 2 - 1;
    const bend = stunned ? 0 : sin(stride) * k;
    dData.ears[j].rotation.z = -k * ((a.id === 0 ? 0.16 : 0.43) + (sad ? 0.66 : 0) + 0.09 * cos(stride));
  }

  const steer = ready ? 0 : clamp(a.vx * 0.055 + trackTurn(course, a.s) * 0.34, -0.55, 0.55);
  a.steerVisual += (steer - a.steerVisual) * 0.25;
  helm.rotation.z = -a.steerVisual * 1.75;
  dData.head.rotation.y += a.steerVisual * 0.46;
  dData.head.rotation.x -= ready ? 0.08 : 0.18;
  driver.rotation.z = -a.steerVisual * 0.18;

  for (let j = 0; j < 2; j++) {
    const k = j * 2 - 1;
    dData.arms[j].position.set(0.39 * k, -0.39 - k * 0.08 * a.steerVisual, 0.48);
    dData.arms[j].rotation.set(-1.24, 0, -0.27 * k);
    dData.arms[j].scale.set(0.146, 0.31, 0.154);
  }

  for (const w of tyres) {
    const flat = !!(a.flatMask & w.bit);
    w.pivot.scale.set(flat ? 1.19 : 1, flat ? 0.58 : 1, 1);
    w.pivot.position.y = flat ? 0.21 : 0.365;
    w.pivot.rotation.y = w.front ? a.steerVisual : 0;
    w.wheel.rotation.x = a.wheelAngle || 0;
  }

  const m = reduceMotion ? 0 : 1;
  shell.position.y = m * (ready ? 0.01 * sin(t * 3 + a.id) : 0.014 * sin(a.s * 4.8) + 0.042 * a.hit * cos(t * 32));
  shell.rotation.x = m * (a.boost > 0 || a.miniBoost > 0 ? -0.052 : a.drag > 0 || a.reverse > 0 ? 0.046 : 0);
  shell.rotation.z = m * (-a.steerVisual * 0.12 + (mood === 'stun' ? 0.065 * sin(t * 32) : 0));

  if (a.flat) {
    const stopped = a.flat > 0 && a.flatSide === 0;
    shell.position.y -= stopped ? 0.125 : 0.072;
    shell.rotation.z -= a.flatSide * (0.095 + 0.018 * m * sin(t * 31));
    driver.rotation.z -= a.flatSide * 0.14;
  }

  // Turbo & Drift flames pulse dynamically
  const boosting = !ready && !a.done && a.boost > 0;
  const miniBoosting = !ready && !a.done && !boosting && a.miniBoost > 0;
  const pulse = 0.88 + 0.24 * sin(t * 48 + a.seed);
  for (const f of nitroFlames) {
    f.visible = boosting;
    if (boosting) f.scale.set(0.42 * pulse, 2.35 * pulse, 1);
  }
  for (const f of driftFlames) {
    f.visible = miniBoosting;
    if (miniBoosting) f.scale.set(0.36 * pulse, 1.55 * pulse, 1);
  }
  brakeBar.visible = !ready && (a.drag > 0 || a.reverse > 0 || a.wallGrind > 0 || a.flat > 0);

  // Locate kart in world coordinates (with 80% scale!)
  a.obj.scale.setScalar(size);
  trackPoint(course, a.x, a.s, a.y + 0.016, a.obj.position);
  const heading = ready ? 0 : computeCarHeading(course, a);
  a.obj.rotation.order = 'YXZ';
  a.obj.rotation.set(-Math.atan(trackSlope(course, a.s)), heading, Math.atan(trackBank(course, a.s)));

  if (a.halo) a.halo.visible = !!a.roll;
  if (a.roll && !reduceMotion) {
    a.obj.rotation.y += 2 * PI * smooth(a.spinProgress);
    a.obj.rotation.z += 0.26 * sin(2 * PI * a.spinProgress);
  }
  // KartRider Spin-out (banana / bumper hit)
  if (a.spinOut > 0 && !reduceMotion) {
    a.obj.rotation.y += a.spinDir * a.spinOut * 11.5;
    a.obj.rotation.z += a.spinDir * 0.14 * sin(a.spinOut * 14);
  }
  // KartRider Corner Drift slip angle!
  if (a.drifting !== 0 && !reduceMotion && !a.roll && a.spinOut <= 0) {
    a.obj.rotation.y += a.drifting * 0.24 * clamp(a.driftCharge + 0.35, 0, 1);
    a.obj.rotation.z -= a.drifting * 0.08;
  }
  if (a.slide > 0 && !reduceMotion) {
    const slip = 1 - a.slide / Math.max(0.01, a.slideMax);
    a.obj.rotation.z += a.skid * 0.14 * sin(PI * slip);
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
  const vx = a.vx + trackTurn(course, a.s) * a.v;
  const vz = Math.abs(a.v) < 0.25 ? 0.25 : a.reverse ? Math.abs(a.v) : a.v;
  return Math.atan2(vx, Math.max(2.6, vz));
}
