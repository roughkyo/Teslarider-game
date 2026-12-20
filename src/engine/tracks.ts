import * as THREE from 'three';
import type { CourseConfig, DividerSpec, DriverProfile } from '@/types/game';

export const STRETCH = 1.3;
export const LENGTH = 192 * STRETCH; // 249.6 units
export const DEFAULT_FINISH_HALF = 2.85;
export const WALL_RADIUS = 0.215;

// 80% scale for karts & characters
export const KART_SCALE_FACTOR = 0.8;

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (u: number) => u * u * (3 - 2 * u);

export const DRIVERS: DriverProfile[] = [
  {
    id: 0,
    species: '토끼',
    finishName: '펄 화이트 에디션',
    livery: '#edf4fa',
    accent: '#28e7ff',
    coat: '#f5eadb',
    dark: '#b3897a',
    portraitUrl: '/assets/drivers/driver-0-rabbit.jpg',
  },
  {
    id: 1,
    species: '호랑이',
    finishName: '솔라 오렌지 플레이드',
    livery: '#ff6b1a',
    accent: '#ffe047',
    coat: '#f59c3d',
    dark: '#2b1b12',
    portraitUrl: '/assets/drivers/driver-1-tiger.jpg',
  },
  {
    id: 2,
    species: '너구리',
    finishName: '사이버 실버 터보',
    livery: '#7aa4c4',
    accent: '#63f3ff',
    coat: '#9eb0c2',
    dark: '#232e3b',
    portraitUrl: '/assets/drivers/driver-2-raccoon.jpg',
  },
  {
    id: 3,
    species: '곰',
    finishName: '크림슨 레드 퓨리',
    livery: '#d92648',
    accent: '#ffad5c',
    coat: '#9e623d',
    dark: '#422316',
    portraitUrl: '/assets/drivers/driver-3-bear.jpg',
  },
  {
    id: 4,
    species: '고양이',
    finishName: '선셋 골드 로드스터',
    livery: '#f5bd2e',
    accent: '#fff199',
    coat: '#ebca7a',
    dark: '#573c20',
    portraitUrl: '/assets/drivers/driver-4-cat.jpg',
  },
  {
    id: 5,
    species: '허스키',
    finishName: '코발트 블루 스톰',
    livery: '#2e54e6',
    accent: '#63e9ff',
    coat: '#b8c8db',
    dark: '#28384f',
    portraitUrl: '/assets/drivers/driver-5-husky.jpg',
  },
  {
    id: 6,
    species: '판다',
    finishName: '오로라 민트 하이퍼',
    livery: '#18c9b0',
    accent: '#b4ff57',
    coat: '#f5f7f5',
    dark: '#181c22',
    portraitUrl: '/assets/drivers/driver-6-panda.jpg',
  },
  {
    id: 7,
    species: '여우',
    finishName: '코랄 핑크 에어로',
    livery: '#ff5d87',
    accent: '#ffdf6b',
    coat: '#e86f33',
    dark: '#331d19',
    portraitUrl: '/assets/drivers/driver-7-fox.jpg',
  },
];

export const EXAMPLE_LISTS = [
  '지민, 서준, 하린, 도윤, 수아, 시우, 유진, 민재',
  '10101, 10102, 10103, 10104, 10105, 10106, 10107, 10108',
  '1모둠, 2모둠, 3모둠, 4모둠, 5모둠, 6모둠',
  '토끼, 호랑이, 너구리, 불곰, 고양이, 허스키, 판다, 여우',
];

function mkDividers(raw: [number, number, number, number][]): DividerSpec[] {
  return raw.map(([start, end, lanes, bend]) => ({ start, end, lanes, bend }));
}

// =========================================================================
// 8 KARTRIDER-STYLE TRUE 2D/3D CURVED TRACKS
// (90° L-bends, 180° hairpins, spiral bends, chicane S-turns & Pinball Finale!)
// =========================================================================
export const COURSES: CourseConfig[] = [
  // 0: Village Bridge — Classic KartRider 90° L-bends + U-turn Hairpin + Fast Chicane!
  {
    id: 0,
    name: '우리모둠 영광의 레이서',
    subtitle: '빌리지 운명의 다리 · 직각 코너와 U턴 헤어핀',
    theme: 'village',
    badge: 'VILLAGE',
    skyTop: '#1658b5',
    skyBottom: '#78ccff',
    fog: '#89cff7',
    trackColor: '#37424f',
    curbA: '#ff4242',
    curbB: '#f7f9fc',
    railColor: '#48e5d8',
    trimColor: '#ff9642',
    grip: 1.0,
    driftBonus: 1.08,
    waypoints: [
      [0, 0], [0, 32], [-28, 42], [-46, 22], [-66, 38], [-64, 78],
      [-26, 92], [18, 86], [34, 118], [8, 148], [-22, 152], [-18, 188], [0, 214],
    ],
    h: [0, 0, 2, 4, 2, -2, -3, 0, 3, 2, -1, 0, 0],
    width: [
      [8, 5.8], [24, 8.6], [42, 4.8], [62, 9.2], [82, 4.6], [105, 8.2],
      [126, 4.8], [148, 9.4], [170, 5.0], [195, 8.8], [218, 6.2], [238, 4.4],
    ],
    forks: [],
    ramps: [76, 158],
    rows: [
      [34, 'P', -1.6, 1.6], [58, 'M', -3, 3], [92, 'B', -2, 1.8],
      [118, 'L', 0], [146, 'S', -2.4, 2.4], [176, 'P', -3, 0, 3],
    ],
    end: ['banana', 'electric', 'S'],
    dividers: mkDividers([
      [14, 26, 2, 1.1], [44, 52, 2, -1.0], [100, 108, 2, -0.9],
      [150, 160, 2, 1.1], [166, 174, 3, 0.55],
    ]),
    reverseRows: [[68, -1.5], [134, 1.5], [188, -1.7]],
    tackRows: [
      [72, -2.4, 0.95], [86, -1.4, 0, 3.5], [138, -2.8, 1.8], [164, -3.2, 2.2],
    ],
    boostChains: [[48, -2.2], [126, 2.0], [194, 0]],
    toneOffset: 0,
  },

  // 1: Jungle Pinball Twin Islands — PINBALL FINALE BOTTLENECK! (Requirement #6)
  {
    id: 1,
    name: '양파고의 어리둥절저리둥절',
    subtitle: '핀볼 정글 섬 · 튕겨 나오는 초협소 핀볼 결승선!',
    theme: 'jungle',
    badge: 'PINBALL!',
    skyTop: '#0b4a42',
    skyBottom: '#4cb994',
    fog: '#296e62',
    trackColor: '#374c45',
    curbA: '#ffbf2b',
    curbB: '#1d4f3c',
    railColor: '#a7e363',
    trimColor: '#ff9645',
    grip: 0.95,
    driftBonus: 1.05,
    pinballFinish: true,
    finishHalf: 1.32,
    waypoints: [
      [0, 0], [0, 28], [26, 48], [16, 80], [-22, 86], [-42, 114],
      [-14, 144], [28, 138], [46, 168], [18, 196], [-12, 206], [0, 232], [0, 256],
    ],
    h: [0, 0, -2, -4, -3, -5, -5, -2, -1, -2, -1, 0, 0],
    width: [
      [8, 5.8], [22, 4.4], [38, 9.5], [54, 11.4], [72, 5.0], [92, 8.6],
      [116, 11.2], [138, 4.8], [160, 10.6], [186, 8.8], [206, 9.6], [228, 7.8], [244, 1.45],
    ],
    forks: [[38, 66, 3.2], [156, 188, 3.5]],
    ramps: [84, 142],
    rows: [
      [30, 'P', -3.6, 0, 3.6], [50, 'S', -5.8, 5.8], [74, 'B', -2.4, 2.4],
      [102, 'P', -4.8, -1.6, 1.6, 4.8], [124, 'L', 0],
      [150, 'P', -3.8, 0, 3.8], [174, 'M', -6.2, 6.2],
    ],
    end: ['brake', 'banana', 'G'],
    dividers: mkDividers([
      [13, 24, 2, -0.75], [78, 84, 2, 0.55], [90, 98, 3, -0.58], [130, 138, 2, 1.1],
    ]),
    reverseRows: [[60, 4.8], [112, -1.7], [166, -5.4]],
    tackRows: [
      [64, -5.0, 3.2], [95, -5.0, -0.7, 0.7], [139, -2.4, -1.0, 2.8], [184, -5.2, 4.6],
    ],
    boostChains: [[53, -6.0], [53, 6.0], [170, -6.0], [198, 0]],
    toneOffset: 2,
  },

  // 2: Neon Cyber Chaos — Tight 90° Factory Box Turns + Double Spiral Hairpin!
  {
    id: 2,
    name: '혼돈의 카오스!',
    subtitle: '네온 팩토리 서킷 · 직각 연쇄 회전과 3중 아레나',
    theme: 'neon',
    badge: 'CYBER',
    skyTop: '#06081a',
    skyBottom: '#1c1248',
    fog: '#121036',
    trackColor: '#1f283b',
    curbA: '#00f5ff',
    curbB: '#ff2f92',
    railColor: '#4cf4ff',
    trimColor: '#ff42b0',
    grip: 1.05,
    driftBonus: 1.16,
    waypoints: [
      [0, 0], [0, 30], [34, 34], [38, 70], [4, 74], [4, 108],
      [-36, 112], [-40, 152], [0, 162], [32, 184], [12, 214], [-18, 218], [-12, 248],
    ],
    h: [0, 0, 1, 2, 0, -2, -3, -2, 1, 2, 1, 0, 0],
    width: [
      [8, 5.8], [24, 7.6], [38, 4.4], [56, 11.4], [74, 4.8], [96, 11.6],
      [118, 5.2], [142, 4.5], [166, 11.6], [190, 6.6], [212, 7.4], [238, 4.5],
    ],
    forks: [],
    ramps: [80, 148],
    rows: [
      [30, 'S', 0], [54, 'L', -4.5, 4.5], [72, 'S', -2.4, 2.4],
      [104, 'M', -5.2, 0, 5.2], [124, 'L', 0], [164, 'S', -3.8, 0, 3.8],
      [182, 'M', -5.6, 0, 5.6],
    ],
    end: ['electric', 'brake', 'S'],
    dividers: mkDividers([
      [12, 24, 2, 0.95], [34, 40, 2, -0.55], [60, 68, 2, 1.4],
      [86, 92, 2, -0.75], [131, 142, 2, 0.85], [186, 194, 3, 0.5],
    ]),
    reverseRows: [[42, 2.6], [93, -1.6], [154, 1.5]],
    tackRows: [
      [61, -4.0, 2.4], [98, -4.8, -0.9, 0.5, 4.2], [135, -2.5, 1.5], [174, -3.8, 2.6],
    ],
    boostChains: [[46, 0], [116, -3.4], [172, 3.4], [196, 0]],
    toneOffset: -2,
  },

  // 3: Desert Pyramid Split — Wide sweeping Canyon Switchback + Twin Forks!
  {
    id: 3,
    name: '갈림길 눈치게임 대작전!',
    subtitle: '사막 피라미드 협곡 · 대각선 급커브와 쌍둥이 분기',
    theme: 'desert',
    badge: 'DESERT',
    skyTop: '#7a2b1c',
    skyBottom: '#ffab52',
    fog: '#c97642',
    trackColor: '#695242',
    curbA: '#ffca45',
    curbB: '#7a331d',
    railColor: '#ffd166',
    trimColor: '#4bd4db',
    grip: 0.88,
    driftBonus: 1.12,
    waypoints: [
      [0, 0], [0, 34], [-30, 58], [-12, 92], [32, 108], [44, 144],
      [6, 162], [-34, 174], [-28, 208], [10, 224], [24, 250], [4, 272], [0, 294],
    ],
    h: [0, 0, 2, 3, 1, -2, -3, -1, 2, 3, 1, 0, 0],
    width: [
      [8, 5.8], [22, 8.6], [42, 11.4], [68, 12.8], [94, 10.8], [112, 5.0],
      [134, 5.0], [154, 11.8], [178, 12.6], [198, 9.8], [216, 6.8], [238, 4.2],
    ],
    forks: [[28, 106, 6.0], [134, 200, 5.8]],
    ramps: [118],
    rows: [
      [44, 'S', -7.8], [44, 'P', 7.2], [69, 'M', -8.6, 8.6], [94, 'B', -6.0, 6.0],
      [126, 'M', 0], [152, 'S', -7.5, 7.5], [178, 'P', -9.0, -6.8], [178, 'M', 8.4],
    ],
    end: ['banana', 'brake', 'G'],
    dividers: mkDividers([
      [12, 23, 3, -0.46], [110, 116, 2, 0.8],
    ]),
    reverseRows: [[57, -8.0], [88, 7.8], [164, -8.0], [190, 6.8]],
    tackRows: [
      [61, -7.8, 8.8], [82, -8.2, -7.0, 8.0], [104, -3.0, 3.6], [139, -5.0, 3.0, 4.4],
    ],
    boostChains: [[77, -8.2], [77, 8.2], [169, 8.2], [196, 0]],
    toneOffset: 4,
  },

  // 4: Ice Glacier — Dramatic KartRider Ice Broken Glacier Hairpin Drift Loop!
  {
    id: 4,
    name: '1등만 아니면 되!',
    subtitle: '아이스 부서진 빙산 · 180° 빙판 연속 헤어핀 드리프트',
    theme: 'ice',
    badge: 'ICE',
    skyTop: '#103864',
    skyBottom: '#99e3ff',
    fog: '#70b7db',
    trackColor: '#567891',
    curbA: '#70f8ff',
    curbB: '#eef9ff',
    railColor: '#c2f2ff',
    trimColor: '#ff8a5b',
    grip: 0.46,
    driftBonus: 1.28,
    waypoints: [
      [0, 0], [0, 32], [36, 48], [46, 24], [74, 42], [68, 82],
      [24, 96], [-18, 86], [-42, 116], [-16, 148], [26, 158], [12, 192], [-10, 218],
    ],
    h: [0, 0, -1, -4, -5, -1, 3, 2, -3, -2, 1, 1, 0],
    width: [
      [8, 5.8], [22, 4.6], [44, 8.8], [66, 4.5], [90, 9.2], [110, 4.8],
      [132, 9.2], [154, 5.0], [176, 9.6], [196, 5.4], [218, 6.8], [238, 4.2],
    ],
    forks: [[82, 104, 2.1], [164, 186, 2.3]],
    ramps: [68, 146],
    rows: [
      [29, 'S', -1.9, 1.9], [52, 'L', 0], [91, 'S', -4.4, 4.4], [111, 'P', -1.5, 1.5],
      [128, 'M', -3.4, 3.4], [158, 'B', 0], [175, 'S', -4.8, 4.8],
    ],
    end: ['brake', 'electric', 'S'],
    dividers: mkDividers([
      [13, 23, 2, 0.8], [34, 44, 2, -0.7], [59, 65, 2, 0.65],
      [115, 122, 3, -0.42], [135, 143, 2, 1.05], [190, 198, 2, -0.88],
    ]),
    reverseRows: [[75, 1.9], [99, -4.0], [183, 4.1]],
    tackRows: [
      [84, -2.3, 3.2], [106, -2.5, 1.0, 2.4], [136, -3.5, 2.4], [163, -1.8, 1.6],
    ],
    boostChains: [[47, -2.4], [126, 0], [195, -1.5]],
    toneOffset: -4,
  },

  // 5: Magma Volcano — Sharp Zig-Zag Mountain Hairpins + 3 High Jumps!
  {
    id: 5,
    name: '발바닥 불났다, 튀어!',
    subtitle: '마그마 용암 협곡 · 지그재그 급회전과 3단 점프',
    theme: 'volcano',
    badge: 'VOLCANO',
    skyTop: '#240709',
    skyBottom: '#b83214',
    fog: '#4d140c',
    trackColor: '#2d2424',
    curbA: '#ff6a00',
    curbB: '#ffdf40',
    railColor: '#ff7b24',
    trimColor: '#ffda47',
    grip: 0.92,
    driftBonus: 1.22,
    waypoints: [
      [0, 0], [0, 34], [-38, 52], [-4, 82], [38, 98], [8, 130],
      [-36, 146], [-12, 180], [30, 196], [10, 226], [-20, 240], [-4, 266], [0, 286],
    ],
    h: [0, 2, 5, 2, -4, -7, -3, 3, 6, 1, -3, -1, 0],
    width: [
      [8, 5.8], [24, 8.8], [40, 4.8], [58, 10.4], [76, 4.6], [96, 9.6],
      [114, 4.8], [134, 11.0], [154, 5.0], [174, 10.2], [194, 5.2], [220, 6.8], [238, 4.3],
    ],
    forks: [[118, 146, 3.2]],
    ramps: [46, 104, 176],
    rows: [
      [30, 'B', -2.4, 2.4], [58, 'M', -3.5, 3.5], [84, 'P', -3, 0, 3],
      [130, 'S', -6.0, 6.0], [160, 'L', 0], [190, 'B', -2.5, 2.5],
    ],
    end: ['electric', 'banana', 'G'],
    dividers: mkDividers([
      [14, 26, 2, -1.05], [64, 73, 2, 0.9], [90, 99, 3, -0.52], [150, 156, 2, 0.78],
    ]),
    reverseRows: [[77, 1.4], [140, -5.8], [186, -1.8]],
    tackRows: [
      [52, -3.0, 2.2], [96, -2.5, 1.5, 3.6], [168, -4.0, 1.9],
    ],
    boostChains: [[41, 0], [99, 0], [134, 6.0], [170, 0]],
    toneOffset: 5,
  },

  // 6: Cosmic Orbital — Grand Orbital Spiral Sweep + 3-Lane Hyper Boost Road!
  {
    id: 6,
    name: '우주 끝까지 폭주기관차!',
    subtitle: '코스믹 오비탈 · 거대 궤도 대선회와 초고속 부스터',
    theme: 'cosmic',
    badge: 'SPACE',
    skyTop: '#030816',
    skyBottom: '#0c234a',
    fog: '#061229',
    trackColor: '#233246',
    curbA: '#3ef6ff',
    curbB: '#a46bff',
    railColor: '#67f2ff',
    trimColor: '#c278ff',
    grip: 0.78,
    driftBonus: 1.24,
    waypoints: [
      [0, 0], [0, 36], [34, 58], [58, 96], [34, 134], [-10, 146],
      [-48, 128], [-62, 166], [-34, 202], [12, 214], [38, 240], [12, 268], [0, 290],
    ],
    h: [0, 1, 4, 7, 4, -1, -4, -1, 3, 6, 3, 1, 0],
    width: [
      [8, 6.0], [26, 9.6], [44, 5.4], [64, 11.8], [82, 5.2], [102, 11.2],
      [122, 5.0], [142, 12.0], [162, 5.6], [182, 11.2], [202, 6.6], [238, 4.5],
    ],
    forks: [[48, 76, 3.6], [128, 156, 3.9]],
    ramps: [36, 112, 184],
    rows: [
      [28, 'S', -2.8, 2.8], [62, 'M', -6.6, 6.6], [94, 'L', 0],
      [142, 'P', -7.0, -5.0, 5.0, 7.0], [172, 'M', -4.0, 4.0],
    ],
    end: ['banana', 'electric', 'S'],
    dividers: mkDividers([
      [13, 24, 3, 0.7], [82, 90, 2, -0.95], [102, 109, 3, 0.5], [162, 169, 2, 1.0],
    ]),
    reverseRows: [[56, 6.2], [100, -2.5], [148, -6.6]],
    tackRows: [
      [68, -6.2, 6.2], [90, -3.2, 0.8, 3.8], [166, -3.8, 2.6],
    ],
    boostChains: [[31, 0], [60, -6.5], [107, 0], [140, 6.5], [178, 0]],
    toneOffset: -5,
  },

  // 7: Tower of Last Place — PINBALL FINALE BOTTLENECK + Grand Prix Clover Hairpins! (Requirement #6)
  {
    id: 7,
    name: '꼴등의 탑',
    subtitle: '미드나잇 핀볼 타워 · 바늘구멍 결승선 대역전 서바이벌!',
    theme: 'grandprix',
    badge: 'PINBALL!',
    skyTop: '#070d1c',
    skyBottom: '#1d2d52',
    fog: '#0f1a33',
    trackColor: '#2a303c',
    curbA: '#ffdf38',
    curbB: '#181e2a',
    railColor: '#ffdf47',
    trimColor: '#3ef2d6',
    grip: 1.1,
    driftBonus: 1.3,
    pinballFinish: true,
    finishHalf: 1.28,
    waypoints: [
      [0, 0], [0, 32], [-34, 46], [-48, 82], [-12, 98], [28, 86],
      [50, 120], [20, 152], [-24, 158], [-40, 192], [-8, 214], [14, 236], [0, 264],
    ],
    h: [0, 0, 2, 4, 2, -2, -1, 3, 5, 3, 1, 0, 0],
    width: [
      [8, 6.2], [24, 9.4], [40, 4.8], [58, 11.4], [76, 4.8], [96, 10.4],
      [114, 5.0], [134, 11.8], [154, 5.2], [174, 11.0], [198, 9.6], [228, 8.2], [244, 1.4],
    ],
    forks: [[46, 70, 3.4], [156, 180, 3.5]],
    ramps: [82, 140],
    rows: [
      [30, 'P', -2.6, 0, 2.6], [58, 'S', -6.2, 6.2], [94, 'M', -3.6, 3.6],
      [118, 'L', 0], [134, 'B', -3.5, 3.5], [170, 'M', -6.4, 6.4],
    ],
    end: ['electric', 'brake', 'G'],
    dividers: mkDividers([
      [14, 26, 3, 0.65], [74, 80, 2, -0.9], [100, 109, 3, 0.55],
      [146, 154, 2, -1.0], [186, 194, 3, 0.52],
    ]),
    reverseRows: [[64, -6.0], [112, 2.1], [176, 6.1]],
    tackRows: [
      [52, -5.8, 5.8], [88, -3.4, 0, 3.4], [126, -4.2, 2.2], [164, -6.0, 6.0],
    ],
    boostChains: [[38, 0], [77, 0], [122, -3.4], [122, 3.4], [194, 0]],
    toneOffset: 3,
  },
];

// =========================================================================
// ARC-LENGTH PARAMETERIZED 2D CURVED TRACK CACHE (Fast O(1) lookup!)
// =========================================================================
interface CurveFrame {
  x: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  yaw: number;
  curvature: number;
}

interface CompiledTrackCurve {
  samples: CurveFrame[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const CURVE_SAMPLES = 512;
const S_MIN = -14;
const S_MAX = LENGTH + 34;
const compiledCurves = new Map<number, CompiledTrackCurve>();

function catmull1D(vals: number[], tNorm: number): number {
  const maxIdx = vals.length - 1;
  const scaled = clamp(tNorm * maxIdx, 0, maxIdx - 0.0001);
  const i = Math.floor(scaled);
  const u = scaled - i;
  const a = vals[Math.max(0, i - 1)];
  const b = vals[i];
  const c = vals[i + 1];
  const d = vals[Math.min(maxIdx, i + 2)];
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

function getCompiledCurve(course: CourseConfig): CompiledTrackCurve {
  const cached = compiledCurves.get(course.id);
  if (cached) return cached;

  const xs = course.waypoints.map((p) => p[0]);
  const zs = course.waypoints.map((p) => p[1]);

  // First dense pass to compute true arc length from [0..1]
  const N = 600;
  const rawX: number[] = [];
  const rawZ: number[] = [];
  const cumLen: number[] = [0];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const px = catmull1D(xs, u);
    const pz = catmull1D(zs, u);
    rawX.push(px);
    rawZ.push(pz);
    if (i > 0) {
      cumLen.push(cumLen[i - 1] + Math.hypot(px - rawX[i - 1], pz - rawZ[i - 1]));
    }
  }
  const totalLen = cumLen[N] || 1;
  // Scale world coordinates uniformly so arc-length [0..LENGTH] matches exact 1:1 racing units!
  const scale = LENGTH / totalLen;

  const sampleAtArc = (s: number): [number, number] => {
    if (s <= 0) {
      const dx = (rawX[1] - rawX[0]) * scale;
      const dz = (rawZ[1] - rawZ[0]) * scale;
      const len = Math.hypot(dx, dz) || 1;
      return [rawX[0] * scale + (dx / len) * s, rawZ[0] * scale + (dz / len) * s];
    }
    if (s >= LENGTH) {
      const dx = (rawX[N] - rawX[N - 1]) * scale;
      const dz = (rawZ[N] - rawZ[N - 1]) * scale;
      const len = Math.hypot(dx, dz) || 1;
      const over = s - LENGTH;
      return [rawX[N] * scale + (dx / len) * over, rawZ[N] * scale + (dz / len) * over];
    }
    const target = s / scale;
    let lo = 0;
    let hi = N;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= target) lo = mid;
      else hi = mid;
    }
    const span = Math.max(1e-6, cumLen[hi] - cumLen[lo]);
    const frac = (target - cumLen[lo]) / span;
    return [
      (rawX[lo] + (rawX[hi] - rawX[lo]) * frac) * scale,
      (rawZ[lo] + (rawZ[hi] - rawZ[lo]) * frac) * scale,
    ];
  };

  const samples: CurveFrame[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const s = S_MIN + ((S_MAX - S_MIN) * i) / CURVE_SAMPLES;
    const [x, z] = sampleAtArc(s);
    const [x0, z0] = sampleAtArc(s - 0.6);
    const [x1, z1] = sampleAtArc(s + 0.6);
    const dtx = x1 - x0;
    const dtz = z1 - z0;
    const tLen = Math.hypot(dtx, dtz) || 1;
    const tx = dtx / tLen;
    const tz = dtz / tLen;
    // Right normal perpendicular to forward tangent T=(tx, tz) in XZ (Y-up: T x Up = (-tz, 0, tx), right=+X when T=+Z -> R=(tz, 0, -tx))
    // Wait: when T=(0, +1) (+Z forward), Right (+X) = (+1, 0) = (tz, -tx)! Let's verify: (1, 0). Correct!
    const rx = tz;
    const rz = -tx;
    const yaw = Math.atan2(tx, tz);

    // Curvature signed rate of turning (positive = turning right, negative = turning left)
    const [xp, zp] = sampleAtArc(s - 2.4);
    const [xn, zn] = sampleAtArc(s + 2.4);
    const yawPrev = Math.atan2(x - xp, z - zp);
    const yawNext = Math.atan2(xn - x, zn - z);
    let dyaw = yawNext - yawPrev;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const curvature = clamp(dyaw / 4.8, -0.35, 0.35);

    if (s >= 0 && s <= LENGTH) {
      const w = trackWidth(course, s) + 2;
      minX = Math.min(minX, x - w);
      maxX = Math.max(maxX, x + w);
      minZ = Math.min(minZ, z - w);
      maxZ = Math.max(maxZ, z + w);
    }

    samples.push({ x, z, tx, tz, rx, rz, yaw, curvature });
  }

  const compiled: CompiledTrackCurve = { samples, minX, maxX, minZ, maxZ };
  compiledCurves.set(course.id, compiled);
  return compiled;
}

export function getTrackBounds(course: CourseConfig): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const c = getCompiledCurve(course);
  return { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ };
}

export function trackFrame(course: CourseConfig, s: number): CurveFrame {
  const { samples } = getCompiledCurve(course);
  const u = clamp((s - S_MIN) / (S_MAX - S_MIN), 0, 1) * CURVE_SAMPLES;
  const i = Math.min(CURVE_SAMPLES - 1, Math.floor(u));
  const f = u - i;
  const a = samples[i];
  const b = samples[i + 1];
  let dy = b.yaw - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const yaw = a.yaw + dy * f;
  const tx = Math.sin(yaw);
  const tz = Math.cos(yaw);
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    tx,
    tz,
    rx: tz,
    rz: -tx,
    yaw,
    curvature: a.curvature + (b.curvature - a.curvature) * f,
  };
}

export function sampleSpline(values: number[], s: number): number {
  return catmull1D(values, clamp(s / LENGTH, 0, 1));
}

export function trackWidth(course: CourseConfig, s: number): number {
  const fHalf = course.finishHalf ?? DEFAULT_FINISH_HALF;
  const w = course.width;
  let a = w[0];
  if (s <= a[0]) return a[1];
  for (let i = 1; i < w.length; i++) {
    const b = w[i];
    if (s <= b[0]) return a[1] + (b[1] - a[1]) * smooth((s - a[0]) / (b[0] - a[0]));
    a = b;
  }
  if (s >= LENGTH) return Math.max(fHalf, 3.6); // Open runoff zone after finish line for smooth braking stop!
  return a[1] + (fHalf - a[1]) * smooth(clamp((s - a[0]) / (LENGTH - 1.5 - a[0]), 0, 1));
}

export function trackMedian(course: CourseConfig, s: number): number {
  for (const [start, end, peak] of course.forks) {
    if (s <= start || s >= end) continue;
    const ramp = Math.min(21, (end - start) * 0.43);
    return peak * smooth(Math.min(1, (s - start) / ramp, (end - s) / ramp));
  }
  return 0;
}

export function trackYaw(course: CourseConfig, s: number): number {
  return trackFrame(course, s).yaw;
}

export function trackHill(course: CourseConfig, s: number): number {
  return sampleSpline(course.h, s);
}

export function trackSlope(course: CourseConfig, s: number): number {
  return trackHill(course, s + 0.5) - trackHill(course, s - 0.5);
}

// Signed turn rate used for KartRider drift trigger & steering!
export function trackTurn(course: CourseConfig, s: number): number {
  return trackFrame(course, s).curvature * 6.4;
}

export function trackBank(course: CourseConfig, s: number): number {
  return clamp(-trackFrame(course, s).curvature * 0.95, -0.14, 0.14);
}

export function trackHeight(course: CourseConfig, s: number, x: number): number {
  return trackHill(course, s) + trackBank(course, s) * x;
}

export function trackPoint(course: CourseConfig, x: number, s: number, y = 0, out = new THREE.Vector3()): THREE.Vector3 {
  const fr = trackFrame(course, s);
  return out.set(fr.x + fr.rx * x, trackHeight(course, s, x) + y, fr.z + fr.rz * x);
}

// Find closest station s for a world (wx, wz) point — powers instant curved minimap clicking! (Requirement #7)
export function nearestStationToWorld(course: CourseConfig, wx: number, wz: number): number {
  const { samples } = getCompiledCurve(course);
  let bestS = 0;
  let bestD2 = Infinity;
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const s = S_MIN + ((S_MAX - S_MIN) * i) / CURVE_SAMPLES;
    if (s < 0 || s > LENGTH) continue;
    const fr = samples[i];
    const d2 = (fr.x - wx) ** 2 + (fr.z - wz) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestS = s;
    }
  }
  return bestS;
}

export function dividerAt(course: CourseConfig, s: number, margin = 0): DividerSpec | undefined {
  return course.dividers.find((d) => s >= d.start - margin && s <= d.end + margin);
}

export function dividerX(course: CourseConfig, d: DividerSpec, s: number, j: number): number {
  const u = clamp((s - d.start) / (d.end - d.start), 0, 1);
  return trackWidth(course, s) * ((2 * j) / d.lanes - 1) + d.bend * Math.sin(Math.PI * (u - 0.5));
}

export function dividerSlopeX(course: CourseConfig, d: DividerSpec, s: number, j: number): number {
  const eps = 0.25;
  return (dividerX(course, d, s + eps, j) - dividerX(course, d, s - eps, j)) / (2 * eps);
}

// 80% scale applied cleanly to both visual mesh size and physical collision radius
export function bodySize(s: number, racerCount: number): number {
  const init = Math.min(0.955, 4.62 / Math.max(1, racerCount));
  const raw = init + (0.796 - init) * clamp(s / 26, 0, 1);
  return raw * KART_SCALE_FACTOR;
}
