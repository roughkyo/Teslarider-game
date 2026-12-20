import * as THREE from 'three';
import type { CourseConfig, DividerSpec, DriverProfile } from '@/types/game';

export const STRETCH = 1.3;
export const LENGTH = 192 * STRETCH; // 249.6 units
export const FINISH_HALF = 2.85;
export const WALL_RADIUS = 0.215;

// User requirement #2: 80% scale for karts & characters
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
    coat: '#f1e4d4',
    dark: '#9b7b6c',
    portraitUrl: '/assets/drivers/driver-0-rabbit.jpg',
  },
  {
    id: 1,
    species: '호랑이',
    finishName: '솔라 오렌지 GT',
    livery: '#ff6b1a',
    accent: '#ffe047',
    coat: '#f59c3d',
    dark: '#352219',
    portraitUrl: '/assets/drivers/driver-1-tiger.jpg',
  },
  {
    id: 2,
    species: '너구리',
    finishName: '아이스 블루 터보',
    livery: '#3c9bff',
    accent: '#82f7ff',
    coat: '#a5b5c4',
    dark: '#2b3642',
    portraitUrl: '/assets/drivers/driver-2-raccoon.jpg',
  },
  {
    id: 3,
    species: '곰',
    finishName: '크림슨 레드 퓨리',
    livery: '#d92648',
    accent: '#ffad5c',
    coat: '#ad6d47',
    dark: '#4e2b1d',
    portraitUrl: '/assets/drivers/driver-3-bear.jpg',
  },
  {
    id: 4,
    species: '고양이',
    finishName: '선셋 골드 에어로',
    livery: '#f7bc28',
    accent: '#fff199',
    coat: '#e5be70',
    dark: '#5e4326',
    portraitUrl: '/assets/drivers/driver-4-cat.jpg',
  },
  {
    id: 5,
    species: '허스키',
    finishName: '코발트 블루 스톰',
    livery: '#3556e3',
    accent: '#63e9ff',
    coat: '#b8c8db',
    dark: '#2d3d54',
    portraitUrl: '/assets/drivers/driver-5-husky.jpg',
  },
  {
    id: 6,
    species: '판다',
    finishName: '오로라 민트 하이퍼',
    livery: '#18c9b0',
    accent: '#b4ff57',
    coat: '#f3f5f2',
    dark: '#1d2228',
    portraitUrl: '/assets/drivers/driver-6-panda.jpg',
  },
  {
    id: 7,
    species: '여우',
    finishName: '코랄 핑크 드리프트',
    livery: '#ff5d87',
    accent: '#ffdf6b',
    coat: '#e47238',
    dark: '#38221e',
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

export const COURSES: CourseConfig[] = [
  // 0: Village Sunny Highway (Renewed KartRider Village vibe)
  {
    id: 0,
    name: '우리모둠 영광의 레이서',
    subtitle: '빌리지 고가 하이웨이 · 연속 S자 드리프트',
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
    driftBonus: 1.05,
    x: [0, 0, -8, -11, -2, 10, 11, 1, -10, -9, 2, 0, 0],
    h: [0, 0, 1, 3, 1, -3, -4, 0, 3, 1, -2, 0, 0],
    width: [
      [8, 5.7], [20, 8.7], [35, 4.3], [55, 9.1], [71, 4.15], [82, 6.9],
      [94, 4.25], [111, 9.5], [130, 4.4], [145, 7.45], [159, 4.25],
      [175, 9.4], [192, 4.2], [205, 7.65], [214, 4.55], [222, 6.2], [231, 3.8], [237, 4.9],
    ],
    forks: [],
    ramps: [76, 161],
    rows: [
      [34, 'P', -1.6, 1.6], [57, 'M', -3, 3], [92, 'B', -2, 1.5],
      [113, 'L', 0], [143, 'S', -2.3, 2.3], [178, 'P', -3, 0, 3], [200, 'M', 0],
    ],
    end: ['banana', 'electric', 'S'],
    dividers: mkDividers([
      [14, 28, 2, 1.2], [41, 50, 2, -1.05], [98, 105, 2, -0.98],
      [148, 158, 2, 1.16], [166, 174, 3, 0.58], [205, 216, 2, -0.86],
    ]),
    reverseRows: [[67, -1.5], [130, 1.5], [190, -1.7]],
    tackRows: [
      [72, -2.43, 0.95], [86, -1.38, 0, 3.7], [138, -3, 1.88],
      [153, -3.58, 1.72, 3.1], [173, -5.5, 0.7],
    ],
    boostChains: [[47, -2.4], [122, 2.2], [220, 0]],
    toneOffset: 0,
  },

  // 1: Jungle Pinball Twin Islands
  {
    id: 1,
    name: '양파고의 어리둥절저리둥절',
    subtitle: '에메랄드 정글 · 핀볼 계단과 쌍둥이 섬',
    theme: 'jungle',
    badge: 'JUNGLE',
    skyTop: '#0b4a42',
    skyBottom: '#4cb994',
    fog: '#296e62',
    trackColor: '#374c45',
    curbA: '#ffbf2b',
    curbB: '#1d4f3c',
    railColor: '#a7e363',
    trimColor: '#ff9645',
    grip: 0.95,
    driftBonus: 1.0,
    x: [0, 0, -2, -3, -3, 2, 4, 4, 0, -3, -3, 0, 0],
    h: [0, 0, -3, -3, -3, -6, -6, -6, -2, -2, -2, 0, 0],
    width: [
      [8, 5.7], [19, 4.1], [32, 9.4], [39, 7.9], [51, 11.7], [63, 8.15],
      [75, 4.3], [89, 8.5], [101, 7.15], [111, 4.6], [124, 11.35], [140, 4.2],
      [153, 8.7], [162, 7.8], [177, 11.5], [190, 8.15], [201, 5.35],
      [211, 8.2], [224, 4.68], [231, 5.8], [239, 3.7],
    ],
    forks: [[37, 65, 3.2], [158, 194, 3.7]],
    ramps: [84, 143],
    rows: [
      [29, 'P', -4, 0, 4], [49, 'S', -6, 6], [72, 'B', -2.6, 2.6],
      [101, 'P', -5.4, -1.8, 1.8, 5.4], [122, 'L', 0],
      [151, 'P', -4, 0, 4], [177, 'M', -6.6, 6.6], [202, 'B', -3, 0, 3],
    ],
    end: ['brake', 'banana', 'G'],
    dividers: mkDividers([
      [13, 24, 2, -0.76], [77, 82, 2, 0.56], [90, 98, 3, -0.62],
      [130, 139, 2, 1.18], [207, 217, 3, -0.43],
    ]),
    reverseRows: [[60, 5], [110, -1.75], [165, -5.7]],
    tackRows: [
      [64, -5.2, 3.27], [95, -5.6, -0.68, 0.7], [105, -2.2, 2.6],
      [139, -2.42, -1.04, 2.83], [186, -5.66, 4.83],
    ],
    boostChains: [[53, -6.2], [53, 6.2], [172, -6.4], [223, 0]],
    toneOffset: 2,
  },

  // 2: Neon Cyber Colosseum
  {
    id: 2,
    name: '혼돈의 카오스!',
    subtitle: '네온 사이버 시티 · 원형 경기장 3연전',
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
    driftBonus: 1.12,
    x: [0, 0, 0, 0, -3, -5, -5, -4, 3, 5, 4, 0, 0],
    h: [0, 0, 0, 0, -3, -4, -4, -3, 1, 1, 1, 0, 0],
    width: [
      [8, 5.7], [18, 7.65], [30, 3.9], [42, 7.55], [54, 11.9], [63, 8.1],
      [76, 4.7], [85, 3.75], [96, 7.65], [109, 12.05], [117, 7.4], [125, 9.8],
      [141, 3.9], [151, 6.35], [157, 4.6], [166, 9.4], [172, 7.7], [181, 12.1],
      [191, 6.3], [199, 8.3], [210, 4.05], [222, 7.3], [232, 3.85], [238, 4.8],
    ],
    forks: [],
    ramps: [81, 149],
    rows: [
      [30, 'S', 0], [53, 'L', -4.7, 4.7], [72, 'S', -2.45, 2.45],
      [107, 'M', -5.65, 0, 5.65], [124, 'L', 0], [164, 'S', -3.8, 0, 3.8],
      [180, 'M', -6, 0, 6], [199, 'L', 0],
    ],
    end: ['electric', 'brake', 'S'],
    dividers: mkDividers([
      [12, 24, 2, 1], [34, 39, 2, -0.53], [60, 67, 2, 1.53],
      [86, 90, 2, -0.81], [97, 102, 3, 0.37], [131, 144, 2, 0.88],
      [185, 192, 3, 0.5], [206, 216, 2, -0.91],
    ]),
    reverseRows: [[42, 2.7], [93, -1.65], [154, 1.55]],
    tackRows: [
      [61, -4.11, 2.42], [98, -5, -0.9, 0.48, 4.5], [135, -2.55, 1.5],
      [140, -2.92, -1.54, 2], [174, -3.9, 2.77],
    ],
    boostChains: [[46, 0], [116, -3.5], [173, 3.5], [221, 0]],
    toneOffset: -2,
  },

  // 3: Desert Pyramid Twin Roads
  {
    id: 3,
    name: '갈림길 눈치게임 대작전!',
    subtitle: '사막 피라미드 · 두 번 갈라지는 쌍둥이 도로',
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
    driftBonus: 1.08,
    x: [0, 0, 1, 2, 2, 1, -2, -3, -3, -1, 0, 0, 0],
    h: [0, 0, 1, 2, 1, -2, -3, -1, 2, 3, 1, 0, 0],
    width: [
      [8, 5.7], [18, 8.6], [27, 4.9], [43, 11.5], [54, 9.75], [69, 13.25],
      [80, 9.75], [93, 11.2], [109, 4.55], [119, 8.45], [131, 4.65], [151, 11.95],
      [161, 9.7], [176, 12.95], [187, 9.85], [197, 10.6], [208, 5.35],
      [215, 7.9], [224, 4.6], [232, 6.1], [240, 3.5],
    ],
    forks: [[26, 109, 6.25], [132, 207, 6.1]],
    ramps: [118],
    rows: [
      [44, 'S', -8.21], [44, 'P', 7.35], [69, 'M', -9.1, 9.1], [95, 'B', -6.4, 6.4],
      [127, 'M', 0], [151, 'S', -7.9, 7.9], [178, 'P', -9.5, -7.1], [178, 'M', 8.91],
      [200, 'B', -4.9, 4.9],
    ],
    end: ['banana', 'brake', 'G'],
    dividers: mkDividers([
      [12, 22.8, 3, -0.46], [110, 116, 2, 0.83], [209, 217, 2, -1.26],
    ]),
    reverseRows: [[57, -8.35], [88, 8.13], [164, -8.38], [192, 7.1]],
    tackRows: [
      [61, -8.15, 9.34], [82, -8.76, -7.38, 8.35], [104, -3, 3.7],
      [139, -5.22, 3.16, 4.54], [187, -7.98, 8.53],
    ],
    boostChains: [[77, -8.5], [77, 8.5], [169, 8.5], [222, 0]],
    toneOffset: 4,
  },

  // 4: Ice Glacier Canyon (Low grip super drift!)
  {
    id: 4,
    name: '1등만 아니면 되!',
    subtitle: '아이스 글레이셔 · 빙판 초드리프트 협곡',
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
    grip: 0.45,
    driftBonus: 1.25,
    x: [0, 0, 9, 9, -3, -4, 6, 4, -8, -9, -1, 0, 0],
    h: [0, 0, -1, -5, -5, 0, 4, 1, -4, -1, 2, 0, 0],
    width: [
      [8, 5.7], [18, 4.1], [29, 7.6], [40, 3.75], [53, 9.5], [67, 4],
      [78, 6.5], [83, 5.45], [93, 9.1], [105, 4.35], [115, 6.85], [120, 5.95],
      [129, 9.2], [142, 4], [152, 7.7], [162, 4.85], [175, 9.8], [188, 3.95],
      [196, 6.15], [205, 4.2], [214, 7.2], [223, 4.75], [233, 6.3], [240, 3.65],
    ],
    forks: [[82, 105, 2.1], [164, 187, 2.4]],
    ramps: [68, 146],
    rows: [
      [29, 'S', -1.9, 1.9], [52, 'L', 0], [91, 'S', -4.55, 4.55], [111, 'P', -1.4, 1.4],
      [127, 'M', -3.5, 3.5], [158, 'B', 0], [175, 'S', -5, 5], [204, 'M', 0],
    ],
    end: ['brake', 'electric', 'S'],
    dividers: mkDividers([
      [13, 23, 2, 0.8], [34, 44, 2, -0.71], [59, 65, 2, 0.68],
      [115, 122, 3, -0.43], [135, 143, 2, 1.11], [191, 200, 2, -0.92], [209, 217, 2, 0.85],
    ]),
    reverseRows: [[75, 1.9], [99, -4.19], [183, 4.25]],
    tackRows: [
      [84, -2.34, 3.27], [106, -2.53, 1.05, 2.43], [136, -3.6, 2.42],
      [143, -2.69, -1.31, 2.55], [163, -1.83, 1.65],
    ],
    boostChains: [[47, -2.5], [126, 0], [196, -1.5], [224, 0]],
    toneOffset: -4,
  },

  // 5: NEW! Magma Volcano Circuit
  {
    id: 5,
    name: '발바닥 불났다, 튀어!',
    subtitle: '마그마 분화구 · 3연속 점프와 용암 급강하',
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
    driftBonus: 1.2,
    x: [0, 0, -7, -12, -5, 8, 12, 4, -9, -11, -3, 2, 0],
    h: [0, 2, 5, 2, -4, -7, -3, 3, 6, 1, -4, -1, 0],
    width: [
      [8, 5.8], [22, 8.8], [38, 4.6], [56, 10.6], [74, 4.4], [92, 9.8],
      [110, 4.5], [128, 11.2], [148, 4.8], [168, 10.4], [186, 4.5],
      [204, 8.6], [222, 5.2], [238, 4.2],
    ],
    forks: [[118, 146, 3.3]],
    ramps: [46, 104, 178],
    rows: [
      [30, 'B', -2.4, 2.4], [58, 'M', -3.5, 3.5], [84, 'P', -3, 0, 3],
      [130, 'S', -6.2, 6.2], [160, 'L', 0], [194, 'B', -2.6, 2.6], [210, 'M', 0],
    ],
    end: ['electric', 'banana', 'G'],
    dividers: mkDividers([
      [14, 26, 2, -1.1], [64, 73, 2, 0.95], [90, 99, 3, -0.55],
      [150, 156, 2, 0.8], [200, 207, 2, -0.9],
    ]),
    reverseRows: [[77, 1.4], [140, -6.1], [190, -1.8]],
    tackRows: [
      [52, -3.1, 2.2], [96, -2.5, 1.5, 3.8], [168, -4.2, 1.9], [186, -1.9, 1.9],
    ],
    boostChains: [[41, 0], [99, 0], [134, 6.2], [172, 0], [222, 0]],
    toneOffset: 5,
  },

  // 6: NEW! Cosmic Orbital Highway
  {
    id: 6,
    name: '우주 끝까지 폭주기관차!',
    subtitle: '코스믹 오비탈 · 초고속 3차선 부스터 로드',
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
    driftBonus: 1.22,
    x: [0, 0, 6, 11, 5, -7, -11, -4, 8, 10, 3, 0, 0],
    h: [0, 1, 4, 7, 3, -2, -5, -1, 4, 6, 2, 0, 0],
    width: [
      [8, 6.0], [24, 9.8], [40, 5.4], [60, 12.2], [78, 5.2], [98, 11.4],
      [118, 4.9], [138, 12.5], [158, 5.6], [178, 11.6], [198, 5.2],
      [218, 8.8], [238, 4.4],
    ],
    forks: [[48, 76, 3.8], [128, 156, 4.1]],
    ramps: [36, 112, 188],
    rows: [
      [28, 'S', -2.8, 2.8], [62, 'M', -6.8, 6.8], [94, 'L', 0],
      [142, 'P', -7.2, -5.2, 5.2, 7.2], [172, 'M', -4.2, 4.2], [204, 'L', 0],
    ],
    end: ['banana', 'electric', 'S'],
    dividers: mkDividers([
      [13, 24, 3, 0.7], [82, 90, 2, -1.0], [102, 109, 3, 0.52],
      [162, 169, 2, 1.05], [210, 219, 3, -0.58],
    ]),
    reverseRows: [[56, 6.4], [100, -2.5], [148, -6.9]],
    tackRows: [
      [68, -6.5, 6.5], [90, -3.2, 0.8, 3.9], [166, -3.8, 2.6], [198, -2.1, 2.1],
    ],
    boostChains: [[31, 0], [60, -6.8], [107, 0], [140, 6.8], [182, 0], [225, 0]],
    toneOffset: -5,
  },

  // 7: NEW! Midnight Grand Prix Championship
  {
    id: 7,
    name: '꼴등의 탑',
    subtitle: '미드나잇 그랑프리 · 트리플 칸막이와 파이널 부스터',
    theme: 'grandprix',
    badge: 'GRAND PRIX',
    skyTop: '#070d1c',
    skyBottom: '#1d2d52',
    fog: '#0f1a33',
    trackColor: '#2a303c',
    curbA: '#ffdf38',
    curbB: '#181e2a',
    railColor: '#ffdf47',
    trimColor: '#3ef2d6',
    grip: 1.12,
    driftBonus: 1.28,
    x: [0, 0, -6, -12, -10, 0, 11, 12, 3, -9, -7, 1, 0],
    h: [0, 0, 2, 3, 0, -3, -2, 2, 4, 2, -1, 0, 0],
    width: [
      [8, 6.2], [22, 9.6], [36, 4.8], [56, 11.8], [72, 4.6], [92, 10.6],
      [108, 4.7], [128, 12.2], [146, 4.9], [166, 11.4], [184, 4.8],
      [204, 9.8], [222, 5.8], [238, 4.5],
    ],
    forks: [[46, 70, 3.5], [156, 182, 3.6]],
    ramps: [82, 140, 206],
    rows: [
      [30, 'P', -2.6, 0, 2.6], [58, 'S', -6.5, 6.5], [94, 'M', -3.8, 3.8],
      [118, 'L', 0], [134, 'B', -3.6, 3.6], [170, 'M', -6.6, 6.6], [196, 'L', 0],
    ],
    end: ['electric', 'brake', 'G'],
    dividers: mkDividers([
      [14, 26, 3, 0.65], [74, 80, 2, -0.95], [100, 109, 3, 0.58],
      [146, 154, 2, -1.05], [186, 194, 3, 0.55], [212, 222, 2, -0.88],
    ]),
    reverseRows: [[64, -6.2], [112, 2.1], [176, 6.3]],
    tackRows: [
      [52, -6.1, 6.1], [88, -3.5, 0, 3.5], [126, -4.4, 2.2],
      [164, -6.2, 6.2], [190, -2.4, 2.4],
    ],
    boostChains: [[38, 0], [77, 0], [122, -3.5], [122, 3.5], [200, 0], [226, 0]],
    toneOffset: 3,
  },
];

export function sampleSpline(values: number[], s: number): number {
  const t = clamp(s / (16 * STRETCH), 0, 11.9999);
  const i = Math.floor(t);
  const u = t - i;
  const a = values[Math.max(0, i - 1)];
  const b = values[i];
  const c = values[i + 1];
  const d = values[Math.min(12, i + 2)];
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

export function trackWidth(course: CourseConfig, s: number): number {
  const w = course.width;
  let a = w[0];
  if (s <= a[0]) return a[1];
  for (let i = 1; i < w.length; i++) {
    const b = w[i];
    if (s <= b[0]) return a[1] + (b[1] - a[1]) * smooth((s - a[0]) / (b[0] - a[0]));
    a = b;
  }
  return a[1] + (FINISH_HALF - a[1]) * smooth(clamp((s - a[0]) / (LENGTH - 2 - a[0]), 0, 1));
}

export function trackMedian(course: CourseConfig, s: number): number {
  for (const [start, end, peak] of course.forks) {
    if (s <= start || s >= end) continue;
    const ramp = Math.min(21, (end - start) * 0.43);
    return peak * smooth(Math.min(1, (s - start) / ramp, (end - s) / ramp));
  }
  return 0;
}

export function trackCx(course: CourseConfig, s: number): number {
  return sampleSpline(course.x, s);
}

export function trackHill(course: CourseConfig, s: number): number {
  return sampleSpline(course.h, s);
}

export function trackSlope(course: CourseConfig, s: number): number {
  return trackHill(course, s + 0.5) - trackHill(course, s - 0.5);
}

export function trackTurn(course: CourseConfig, s: number): number {
  return trackCx(course, s + 0.5) - trackCx(course, s - 0.5);
}

export function trackBank(course: CourseConfig, s: number): number {
  return clamp((2 * trackCx(course, s) - trackCx(course, s - 3) - trackCx(course, s + 3)) * 0.065, -0.13, 0.13);
}

export function trackHeight(course: CourseConfig, s: number, x: number): number {
  return trackHill(course, s) + trackBank(course, s) * x;
}

export function trackPoint(course: CourseConfig, x: number, s: number, y = 0, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(trackCx(course, s) + x, trackHeight(course, s, x) + y, s);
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

// 80% scale applied cleanly to both visual mesh size and physical collision radius!
export function bodySize(s: number, racerCount: number): number {
  const init = Math.min(0.955, 4.62 / Math.max(1, racerCount));
  const raw = init + (0.796 - init) * clamp(s / 26, 0, 1);
  return raw * KART_SCALE_FACTOR;
}
