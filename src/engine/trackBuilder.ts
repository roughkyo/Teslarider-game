import * as THREE from 'three';
import type { CourseConfig, ObstacleEntity, PadEntity, PadType } from '@/types/game';
import {
  LENGTH,
  WALL_RADIUS,
  dividerX,
  trackBank,
  trackFrame,
  trackMedian,
  trackPoint,
  trackSlope,
  trackWidth,
  trackYaw,
} from './tracks';
import { SHARED_GEO, addGroup, addMesh, getMaterial, makeCanvasTexture } from './geometry';

const { PI } = Math;

export const ROTOR_SPECS: Record<'S' | 'M' | 'L', [number, number, string]> = {
  S: [1.42, 3.05, '#ff9130'],
  M: [2.25, 2.25, '#ff532f'],
  L: [3.45, 1.55, '#f02051'],
};

export const GATE_AT = 41.6;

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

      if (course.theme === 'cosmic' || course.theme === 'neon' || course.theme === 'grandprix') {
        for (let i = 0; i < 240; i++) {
          c.fillStyle = `rgba(255,255,255,${0.32 + Math.random() * 0.65})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h * 0.72, 0.5 + Math.random() * 1.5, 0, PI * 2);
          c.fill();
        }
        // Subtle stadium light haze near horizon
        const haze = c.createRadialGradient(w * 0.5, h * 0.85, 20, w * 0.5, h * 0.85, w * 0.55);
        haze.addColorStop(0, 'rgba(110, 210, 255, 0.16)');
        haze.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = haze;
        c.fillRect(0, 0, w, h);
      } else if (course.theme === 'village' || course.theme === 'ice' || course.theme === 'jungle') {
        c.fillStyle = 'rgba(255,255,255,0.26)';
        for (let i = 0; i < 16; i++) {
          c.beginPath();
          c.ellipse(Math.random() * w, 65 + Math.random() * 175, 42 + Math.random() * 72, 12 + Math.random() * 18, 0, 0, PI * 2);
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
        for (let i = 0; i < 140; i++) {
          c.fillStyle = `rgba(255,${90 + Math.floor(Math.random() * 130)},26,${0.4 + Math.random() * 0.55})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.3, 0, PI * 2);
          c.fill();
        }
      }
    }),
  );
  scene.background = skyTex;
  scene.fog = new THREE.FogExp2(course.fog, course.theme === 'village' ? 0.0018 : 0.003);

  // Curved 3D Ribbon Builder
  const ribbon = (
    leftFn: (s: number) => number,
    rightFn: (s: number) => number,
    y: number | [number, number],
    material: THREE.Material | string,
    start = -12,
    end = LENGTH + 28,
    uvRepeat = 14,
  ) => {
    const steps = Math.max(36, Math.round((end - start) * 1.55));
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

  // =========================================================================
  // 2. HIGH-RESOLUTION F1 CIRCUIT TARMAC (512x512) WITH RUBBER GROOVE & FIA LINES
  // =========================================================================
  const asphaltTex = keep(
    makeCanvasTexture(512, 512, (c, w, h) => {
      // Base deep F1 circuit tarmac
      c.fillStyle = course.theme === 'ice' ? '#4c6d85' : course.theme === 'desert' ? '#493c35' : '#262b33';
      c.fillRect(0, 0, w, h);

      // Realistic asphalt aggregate grain noise
      for (let i = 0; i < 4200; i++) {
        const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
        c.fillStyle = shade;
        c.fillRect(Math.random() * w, Math.random() * h, 2, 2 + Math.random() * 5);
      }

      // Subtle weathered asphalt seams
      c.strokeStyle = 'rgba(0,0,0,0.16)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(w * 0.33, 0); c.lineTo(w * 0.33, h);
      c.moveTo(w * 0.67, 0); c.lineTo(w * 0.67, h);
      c.stroke();

      // Dark Rubberized F1 Racing-Line Tire Grooves (two realistic parallel dark rubber bands!)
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

      // Subtle F1 center guide ticks
      c.fillStyle = 'rgba(255,255,255,0.15)';
      for (let y = 16; y < h; y += 64) {
        c.fillRect(w * 0.495, y, w * 0.01, 28);
      }

      // Crisp FIA Solid White Track-Limit Edge Lines (inset inside the rumble curbs!)
      c.fillStyle = '#f2f6fa';
      c.fillRect(28, 0, 10, h);
      c.fillRect(w - 38, 0, 10, h);

      // Serrated FIA Rumble Curbs (High-contrast red/white or themed apex strips!)
      const curbStep = 64;
      for (let row = 0; row < h / curbStep; row++) {
        c.fillStyle = row % 2 === 0 ? course.curbA : course.curbB;
        c.fillRect(0, row * curbStep, 26, curbStep);
        c.fillRect(w - 26, row * curbStep, 26, curbStep);
        // Subtle 3D bevel shadow between curb blocks
        c.fillStyle = 'rgba(0,0,0,0.28)';
        c.fillRect(0, row * curbStep, 26, 4);
        c.fillRect(w - 26, row * curbStep, 26, 4);
      }
    }),
  );
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.anisotropy = 8;

  const asphaltMat = keep(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: course.theme === 'ice' ? 0.2 : 0.62,
      metalness: course.theme === 'ice' ? 0.22 : 0.08,
      side: THREE.DoubleSide,
    }),
  );

  // =========================================================================
  // 3. F1 PAINTED RUNOFF APRONS & FIA SPONSOR BARRIER WALLS!
  // (Paul Ricard / Yas Marina / Silverstone style high-grip runoff bands!)
  // =========================================================================
  const runoffTex = keep(
    makeCanvasTexture(256, 256, (c, w, h) => {
      const base =
        course.theme === 'village'
          ? '#1e5e46'
          : course.theme === 'jungle'
            ? '#1c4d35'
            : course.theme === 'desert'
              ? '#8c5a37'
              : course.theme === 'ice'
                ? '#6f9eb8'
                : course.theme === 'volcano'
                  ? '#381614'
                  : '#142033';
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      // Iconic F1 diagonal high-friction painted runoff stripes!
      c.strokeStyle =
        course.theme === 'volcano'
          ? 'rgba(255, 108, 36, 0.36)'
          : course.theme === 'desert'
            ? 'rgba(255, 206, 98, 0.28)'
            : 'rgba(82, 198, 255, 0.24)';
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

  // Build Main Track Surface + Forked Islands
  let from = -12;
  for (const [begin, end] of course.forks) {
    ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, begin, 18);
    for (const k of [-1, 1]) {
      const inner = (s: number) => k * trackMedian(course, s);
      const outer = (s: number) => k * trackWidth(course, s);
      ribbon(k < 0 ? outer : inner, k < 0 ? inner : outer, 0, asphaltMat, begin, end, 14);
      ribbon(inner, inner, [-0.88, 0.52], barrierMat, begin, end, 10);
      const lip = (s: number) => k * (trackMedian(course, s) + 0.24);
      ribbon(k < 0 ? lip : inner, k < 0 ? inner : lip, [0.06, 0.14], curbMat, begin, end, 18);
    }
    from = end;
  }
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0, asphaltMat, from, LENGTH + 28, 22);

  // Build Raised 3D F1 Curbs + Wide Runoff Aprons + FIA Tecpro Barriers on Both Sides!
  const runoffExtra = 2.6;
  for (const k of [-1, 1]) {
    // Raised 3D rumble curb right along track edge
    const curbInner = (s: number) => k * (trackWidth(course, s) - 0.12);
    const curbOuter = (s: number) => k * (trackWidth(course, s) + 0.42);
    ribbon(k < 0 ? curbOuter : curbInner, k < 0 ? curbInner : curbOuter, [0.03, 0.12], curbMat, -12, LENGTH + 28, 65);

    // Wide painted F1 runoff shoulder outside the curb
    const apronOuter = (s: number) => k * (trackWidth(course, s) + runoffExtra);
    ribbon(k < 0 ? apronOuter : curbOuter, k < 0 ? curbOuter : apronOuter, -0.02, runoffMat, -12, LENGTH + 28, 28);

    // FIA Sponsor Barrier Wall at outer edge of runoff (also provides concrete edge depth)
    const wall = ribbon(apronOuter, apronOuter, [-0.85, 0.92], barrierMat, -12, LENGTH + 28, 42);
    wall.userData.rail = k;

    // Glowing Circuit Top Rail Strip along barrier
    const capOuter = (s: number) => k * (trackWidth(course, s) + runoffExtra + 0.22);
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
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.035, decal(checker), -0.9, 0.9, 1);
  ribbon((s) => -trackWidth(course, s), (s) => trackWidth(course, s), 0.035, decal(checker), LENGTH - 1.3, LENGTH + 1.3, 1);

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
    if (isFinish) g.userData.finishPost = true;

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
    const banner = addMesh(g, SHARED_GEO.cube, keep(new THREE.MeshBasicMaterial({ map: keep(signTex) })), 0, 5.85, 0.39, spanW * 0.94, 1.05, 0.08);
    banner.userData.finishPost = isFinish;

    // Signature FIA 5-Pod F1 Starting Signal Lights hanging under Start Gantry!
    if (isStart) {
      for (let i = -2; i <= 2; i++) {
        addMesh(g, SHARED_GEO.cube, '#0f1620', i * 1.15, 4.82, 0.2, 0.58, 0.95, 0.32);
        addMesh(g, SHARED_GEO.sphere, getMaterial('#ff2b3a', false), i * 1.15, 4.64, 0.38, 0.18, 0.18, 0.1);
        addMesh(g, SHARED_GEO.sphere, getMaterial('#ff2b3a', false), i * 1.15, 5.0, 0.38, 0.18, 0.18, 0.1);
      }
    }
  };
  buildF1Gantry(0.8, 'F1 GRAND PRIX · START', '#4ef5ff', true, false);
  buildF1Gantry(LENGTH, course.pinballFinish ? 'PINBALL GOAL!' : 'F1 FINISH · CHECKERED', '#ffdf46', false, true);

  // Mid-Track F1 Sponsor Truss Footbridges (adds massive sense of speed in 1st & 3rd person!)
  for (const [bs, label] of [
    [LENGTH * 0.28, 'SECTOR 1 · TESLARIDER'],
    [LENGTH * 0.56, 'SECTOR 2 · TURBO ZONE'],
    [LENGTH * 0.82, 'FINAL SECTOR · ROULETTE'],
  ] as [number, string][]) {
    const bw = trackWidth(course, bs) + runoffExtra + 0.3;
    const br = addGroup(trackGroup);
    alignOnTrack(br, bs, 0, 0);
    for (const k of [-1, 1]) {
      addMesh(br, SHARED_GEO.cube, '#1c293a', k * bw, 3.85, 0, 0.48, 7.7, 0.9);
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
  // 7. OBSTACLES + DENSE FINAL ROTOR ROULETTE + PINBALL FINALE
  // =========================================================================
  const obstacles: ObstacleEntity[] = [];
  const addRotor = (s: number, x: number, sizeKind: 'S' | 'M' | 'L', spinDir: number, phaseOffset: number) => {
    const [reach, spin, col] = ROTOR_SPECS[sizeKind];
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    const rotorBar = addGroup(obj, 0, 0, 0);
    addMesh(obj, SHARED_GEO.disk, '#182436', 0, 0.72, 0, 0.44, 1.44, 0.44);
    addMesh(rotorBar, SHARED_GEO.cube, getMaterial(col, false), 0, 0.66, 0, reach * 2, 0.34, 0.34);
    addMesh(obj, SHARED_GEO.sphere, getMaterial('#ffe866', false), 0, 1.5, 0, 0.3, 0.3, 0.3);
    obj.userData.rotorBar = rotorBar;
    obstacles.push({ kind: 'R', s, x, r: 0.32, reach, spin: spinDir * spin, phase: phaseOffset, obj });
  };

  const addBumper = (s: number, x: number, r = 1.15, col = '#ff5640') => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.disk, '#192537', 0, 0.56, 0, r, 1.12, r);
    addMesh(obj, SHARED_GEO.disk, getMaterial(col, false), 0, 0.72, 0, r * 1.06, 0.36, r * 1.06);
    addMesh(obj, SHARED_GEO.disk, getMaterial('#ffdf5c', false), 0, 1.14, 0, r * 0.68, 0.12, r * 0.68);
    obstacles.push({ kind: 'B', s, x, r, reach: r, spin: 0, phase: 0, obj });
  };

  const addPin = (s: number, x: number) => {
    const obj = addGroup(trackGroup);
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.disk, '#f3f7ff', 0, 0.66, 0, 0.44, 1.32, 0.44);
    addMesh(obj, SHARED_GEO.disk, getMaterial(course.trimColor, false), 0, 0.96, 0, 0.49, 0.26, 0.49);
    addMesh(obj, SHARED_GEO.sphere, '#ffffff', 0, 1.38, 0, 0.44, 0.44, 0.44);
    obstacles.push({ kind: 'P', s, x, r: 0.56, reach: 0.56, spin: 0, phase: 0, obj });
  };

  for (const [s, kind, ...xs] of course.rows) {
    for (const x of xs) {
      if (kind === 'P') addPin(s, x);
      else if (kind === 'B') addBumper(s, x);
      else addRotor(s, x, kind, obstacles.length % 2 === 0 ? 1 : -1, obstacles.length * 1.1);
    }
  }

  // Dense Final Rotor Roulette Gauntlet on ALL 8 Maps
  const finalRotors: [number, 'S' | 'M' | 'L', number][] = [
    [LENGTH - 44, 'M', -0.45],
    [LENGTH - 44, 'M', 0.45],
    [LENGTH - 35, 'L', 0],
    [LENGTH - 27, 'S', -0.52],
    [LENGTH - 27, 'S', 0.52],
    [LENGTH - 19, 'M', 0],
    [LENGTH - 11.5, 'S', -0.32],
    [LENGTH - 11.5, 'S', 0.32],
  ];
  finalRotors.forEach(([s, sz, frac], idx) => {
    const w = trackWidth(course, s);
    const x = frac * Math.max(2.2, w - 1.1);
    addRotor(s, x, sz, idx % 2 === 0 ? 1 : -1, idx * 0.95 + course.id * 0.7);
  });

  if (course.pinballFinish) {
    addBumper(LENGTH - 6.2, -2.1, 1.05, '#ff358b');
    addBumper(LENGTH - 6.2, 2.1, 1.05, '#ff358b');
    addBumper(LENGTH - 15.0, -3.4, 1.15, '#ff358b');
    addBumper(LENGTH - 15.0, 3.4, 1.15, '#ff358b');
    for (const [ps, px] of [
      [LENGTH - 23.0, -2.5],
      [LENGTH - 23.0, 0],
      [LENGTH - 23.0, 2.5],
      [LENGTH - 15.2, -1.2],
      [LENGTH - 15.2, 1.2],
      [LENGTH - 8.2, 0],
    ]) {
      addPin(ps, px);
    }
  } else {
    const endS = LENGTH - 6.8;
    const endObj = addGroup(trackGroup);
    alignOnTrack(endObj, endS, 0, 0);
    addMesh(endObj, SHARED_GEO.cube, '#1c2938', 0, 0.62, 0, 1.95, 1.1, 0.65);
    addMesh(endObj, SHARED_GEO.cube, getMaterial('#ff4f5a', false), 0, 0.84, 0, 2.0, 0.28, 0.68);
    obstacles.push({ kind: 'G', s: endS, x: 0, r: 1.02, reach: 1.02, spin: 0, phase: 0, obj: endObj });
  }

  // Reverse Traps & Green Thumbtacks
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
    alignOnTrack(obj, s, x, 0);
    addMesh(obj, SHARED_GEO.cube, revMat, 0, 0.56, 0, 1.56, 0.96, 0.34);
    obj.visible = !!level;
    obstacles.push({ kind: 'V', s, x, r: 0.92, reach: 0.92, spin: 0, phase: 0, plate: true, obj });
  }

  for (const [s, ...xs] of course.tackRows) {
    for (const x of xs) {
      const obj = addGroup(trackGroup);
      alignOnTrack(obj, s, x, 0);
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

  // Interactive Track Pads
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
    alignOnTrack(obj, s, x, 0.05);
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

  for (const s of [24, 78, 128, 184, 206]) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    const x = med > 0 ? (med + w) * 0.5 * (s % 2 === 0 ? 1 : -1) : 0;
    addPad('boost', s, x, 1.35);
  }
  for (const [s, x] of course.boostChains) addPad('boost', s, x, 1.3);
  for (const s of [44, 104, 162]) {
    const w = trackWidth(course, s);
    const med = trackMedian(course, s);
    const x = med > 0 ? -(med + w) * 0.5 : s % 8 === 4 ? -1.8 : 1.8;
    addPad('roster', s, x, 1.0);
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
    else x = Math.max(-(w - 1.5), Math.min(w - 1.5, rawX));
    addPad(tp, s, x, 1.05);
  }

  // =========================================================================
  // 8. RICH F1 CIRCUIT ENVIRONMENT: GRANDSTANDS, PIT GARAGES, FLOODLIGHTS & LANDMARKS!
  // =========================================================================
  buildF1CircuitArchitecture(course, trackGroup, keep, runoffExtra);

  return { obstacles, pads, gate, ownedResources: owned };
}

function buildF1CircuitArchitecture(
  course: CourseConfig,
  root: THREE.Group,
  keep: <T extends { dispose: () => void }>(item: T) => T,
  runoffExtra: number,
) {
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
      c.fillStyle = course.theme === 'village' ? '#ece5d8' : '#121b2b';
      c.fillRect(0, 0, w, h);
      for (let y = 14; y < h - 14; y += 26) {
        for (let x = 12; x < w - 12; x += 24) {
          c.fillStyle =
            course.theme === 'village'
              ? '#4b6c8c'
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

  // Helper: Multi-tier Covered F1 Grandstand!
  const placeGrandstand = (s: number, side: number) => {
    const w = trackWidth(course, s) + runoffExtra + 4.4;
    const gs = addGroup(root);
    gs.position.copy(trackPoint(course, side * w, s, -0.3));
    gs.rotation.y = trackYaw(course, s) + (side > 0 ? -PI / 2 : PI / 2);

    // Tiered seating block + vibrant cheering crowd texture
    addMesh(gs, SHARED_GEO.cube, '#1c2738', 0, 1.4, -1.6, 13.5, 2.8, 3.8);
    const tier = addMesh(gs, SHARED_GEO.cube, crowdMat, 0, 2.35, 0.35, 13.2, 2.9, 1.6);
    tier.rotation.x = -0.38;
    // Cantilevered F1 Stadium Canopy Roof + Support Struts + Glowing Trim
    addMesh(gs, SHARED_GEO.cube, '#e6eef7', 0, 5.4, -0.4, 14.2, 0.28, 5.4);
    addMesh(gs, SHARED_GEO.cube, getMaterial(course.curbA, false), 0, 5.25, 2.25, 14.2, 0.22, 0.14);
    for (const px of [-5.8, 0, 5.8]) {
      addMesh(gs, SHARED_GEO.cube, '#364a63', px, 2.8, -3.1, 0.34, 5.4, 0.34);
    }
  };

  // Helper: F1 Pit Garage Building along Start/Finish Straight!
  const placePitBuilding = (s: number, side: number) => {
    const w = trackWidth(course, s) + runoffExtra + 5.2;
    const pb = addGroup(root);
    pb.position.copy(trackPoint(course, side * w, s, -0.2));
    pb.rotation.y = trackYaw(course, s) + (side > 0 ? -PI / 2 : PI / 2);
    addMesh(pb, SHARED_GEO.cube, '#1b2636', 0, 2.4, -1.4, 16.5, 4.8, 4.6);
    addMesh(pb, SHARED_GEO.cube, '#dbe6f2', 0, 4.95, -1.1, 17.0, 0.45, 5.2);
    addMesh(pb, SHARED_GEO.cube, getMaterial('#4ef5ff', false), 0, 4.72, 1.52, 16.8, 0.16, 0.08);
    // 5 illuminated F1 Team Pit Bays
    for (let i = -2; i <= 2; i++) {
      addMesh(pb, SHARED_GEO.cube, '#0a111c', i * 3.0, 1.35, 0.94, 2.2, 2.4, 0.12);
      addMesh(pb, SHARED_GEO.cube, getMaterial('#ffdf46', false), i * 3.0, 2.68, 0.98, 2.1, 0.14, 0.06);
    }
  };

  // Place iconic F1 Grandstands & Pit Building near Start, Mid-Circuit, and Finish!
  placePitBuilding(4, -1);
  placeGrandstand(4, 1);
  placeGrandstand(LENGTH * 0.48, -1);
  placeGrandstand(LENGTH - 6, -1);
  placeGrandstand(LENGTH - 6, 1);

  // Place F1 Stadium Floodlight Pylons + Distance Boards + Rich Theme Landmarks along the whole circuit
  const count = 48;
  for (let i = 0; i < count; i++) {
    const s = 12 + (i / count) * (LENGTH - 18);
    const side = i % 2 === 0 ? -1 : 1;
    const w = trackWidth(course, s) + runoffExtra;

    // F1 High-Mast Stadium Floodlight Towers every 4th interval!
    if (i % 4 === 0) {
      const lt = addGroup(root);
      lt.position.copy(trackPoint(course, side * (w + 1.4), s, 0));
      lt.rotation.y = trackYaw(course, s) + (side > 0 ? -PI / 2 : PI / 2);
      addMesh(lt, SHARED_GEO.disk, '#2a374a', 0, 4.4, 0, 0.22, 8.8, 0.22);
      const head = addMesh(lt, SHARED_GEO.cube, '#1c2838', 0, 8.9, 0.4, 2.2, 0.72, 0.4);
      head.rotation.x = 0.35;
      const bulb = addMesh(lt, SHARED_GEO.cube, getMaterial('#fff8db', false), 0, 8.82, 0.62, 1.95, 0.52, 0.1);
      bulb.rotation.x = 0.35;
    }

    // Rich Theme-Specific Landmarks kept cleanly back from track edges (zero intrusion on curves!)
    const dist = w + 8.8 + ((i * 7) % 10);
    const pt = trackPoint(course, side * dist, s, -1.2);
    const fr = trackFrame(course, s);

    if (course.theme === 'village') {
      if (i % 3 === 0) {
        const h = 5.5 + (i % 4) * 2.1;
        const bldg = addMesh(root, SHARED_GEO.cube, facadeMat, pt.x, pt.y + h / 2, pt.z, 4.6, h, 4.4);
        bldg.rotation.y = fr.yaw;
        addMesh(root, SHARED_GEO.cube, '#d9573f', pt.x, pt.y + h + 0.35, pt.z, 4.9, 0.7, 4.7).rotation.y = fr.yaw;
      } else {
        addMesh(root, SHARED_GEO.disk, '#6b492b', pt.x, pt.y + 1.6, pt.z, 0.35, 3.2, 0.35);
        addMesh(root, SHARED_GEO.sphere, '#2b9c54', pt.x, pt.y + 4.1, pt.z, 2.0, 2.3, 2.0);
      }
    } else if (course.theme === 'jungle') {
      addMesh(root, SHARED_GEO.disk, '#593c23', pt.x, pt.y + 2.8, pt.z, 0.4, 5.6, 0.4);
      addMesh(root, SHARED_GEO.sphere, '#218a4e', pt.x, pt.y + 6.0, pt.z, 2.8, 1.5, 2.8);
      addMesh(root, SHARED_GEO.sphere, '#37b568', pt.x + 0.7, pt.y + 6.9, pt.z, 1.7, 1.0, 1.7);
    } else if (course.theme === 'neon') {
      const h = 10 + (i % 5) * 4.8;
      const bldg = addMesh(root, SHARED_GEO.cube, facadeMat, pt.x, pt.y + h / 2 - 4, pt.z, 4.6, h, 4.6);
      bldg.rotation.y = fr.yaw;
      addMesh(root, SHARED_GEO.cube, getMaterial(i % 2 ? '#00f5ff' : '#ff2f92', false), pt.x, pt.y + h - 4.2, pt.z, 4.8, 0.45, 4.8).rotation.y = fr.yaw;
    } else if (course.theme === 'desert') {
      const h = 6 + (i % 4) * 3.2;
      addMesh(root, SHARED_GEO.cone, i % 2 ? '#d98f4a' : '#b86832', pt.x, pt.y + h / 2 - 1, pt.z, h * 0.85, h, h * 0.85);
    } else if (course.theme === 'ice') {
      const h = 7 + (i % 5) * 3.0;
      addMesh(root, SHARED_GEO.cone, i % 2 ? '#a5ecff' : '#e6faff', pt.x, pt.y + h / 2 - 1, pt.z, 2.6, h, 2.6);
    } else if (course.theme === 'volcano') {
      const h = 7 + (i % 4) * 3.2;
      addMesh(root, SHARED_GEO.cone, '#241819', pt.x, pt.y + h / 2 - 2, pt.z, 3.2, h, 3.2);
      addMesh(root, SHARED_GEO.sphere, getMaterial('#ff5e14', false), pt.x, pt.y + h - 2.1, pt.z, 0.95, 0.6, 0.95);
    } else if (course.theme === 'cosmic') {
      const yOff = 2.5 + (i % 5) * 2.4;
      addMesh(root, SHARED_GEO.sphere, i % 2 ? '#5942cc' : '#1fa3c9', pt.x, pt.y + yOff, pt.z, 2.0, 2.0, 2.0);
      const ring = addMesh(root, SHARED_GEO.hoop, getMaterial('#80f4ff', false), pt.x, pt.y + yOff, pt.z, 3.4, 3.4, 1);
      ring.rotation.set(1.1, 0.4, 0.3);
    } else {
      const h = 9 + (i % 4) * 3.5;
      addMesh(root, SHARED_GEO.cube, facadeMat, pt.x, pt.y + h / 2 - 2, pt.z, 4.4, h, 4.4).rotation.y = fr.yaw;
      addMesh(root, SHARED_GEO.cube, getMaterial('#ffdf47', false), pt.x, pt.y + h - 1.9, pt.z, 4.6, 0.38, 4.6).rotation.y = fr.yaw;
    }
  }
}
