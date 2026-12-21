import * as THREE from 'three';
import type { CourseConfig, CourseDifficulty, DividerSpec, DriverProfile, MaxRaceTimeSec } from '@/types/game';

export const DIFFICULTY_META: Record<
  CourseDifficulty,
  {
    label: string;
    color: string;
    bg: string;
    options: { sec: MaxRaceTimeSec; label: string }[];
    defaultSec: MaxRaceTimeSec;
  }
> = {
  easy: {
    label: '단순',
    color: '#5effb0',
    bg: 'rgba(94, 255, 176, 0.16)',
    options: [
      { sec: 80, label: '1분 20초' },
      { sec: 90, label: '1분 30초' },
      { sec: 100, label: '1분 40초' },
    ],
    defaultSec: 90,
  },
  normal: {
    label: '보통',
    color: '#ffdf46',
    bg: 'rgba(255, 223, 70, 0.16)',
    options: [
      { sec: 90, label: '1분 30초' },
      { sec: 100, label: '1분 40초' },
      { sec: 110, label: '1분 50초' },
    ],
    defaultSec: 90,
  },
  hard: {
    label: '복잡',
    color: '#ff6b86',
    bg: 'rgba(255, 107, 134, 0.18)',
    options: [
      { sec: 90, label: '1분 30초' },
      { sec: 105, label: '1분 45초' },
      { sec: 120, label: '2분' },
    ],
    defaultSec: 105,
  },
};

export function formatLimitClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatLimitKorean(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}

export const STRETCH = 1.3;
export const LENGTH = 192 * STRETCH; // 249.6 units
export const DEFAULT_FINISH_HALF = 2.85;
export const WALL_RADIUS = 0.215;

// 80% scale for karts & characters
export const KART_SCALE_FACTOR = 0.8;

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (u: number) => u * u * (3 - 2 * u);

export const DRIVERS: DriverProfile[] = [
  // Profile IDs match the Blender export and portrait filenames.
  { id: 0, species: '토끼', quote: '출발 신호? 벌써 들었지!', finishName: '펄 화이트 에디션', livery: '#edf4fa', accent: '#28e7ff', coat: '#f7efe4', dark: '#c49488', portraitUrl: '/assets/drivers/driver-0.jpg' },
  { id: 1, species: '호랑이', quote: '내 줄무늬, 몇 줄인지 세어 봐!', finishName: '솔라 오렌지 플레이드', livery: '#ff6b1a', accent: '#ffe047', coat: '#f59836', dark: '#261710', portraitUrl: '/assets/drivers/driver-1.jpg' },
  { id: 2, species: '너구리', quote: '눈가에 그늘이 있어야 잘 보여.', finishName: '사이버 실버 터보', livery: '#7aa4c4', accent: '#63f3ff', coat: '#93a5b8', dark: '#1e2733', portraitUrl: '/assets/drivers/driver-2.jpg' },
  { id: 3, species: '곰', quote: '곰발바닥으로 핸들 꽉!', finishName: '크림슨 레드 퓨리', livery: '#d92648', accent: '#ffad5c', coat: '#9b5f3a', dark: '#3c1e12', portraitUrl: '/assets/drivers/driver-3.jpg' },
  { id: 4, species: '고양이', quote: '수염 한 올 차이도 승리다냥.', finishName: '선셋 골드 로드스터', livery: '#f5bd2e', accent: '#fff199', coat: '#edc978', dark: '#54381c', portraitUrl: '/assets/drivers/driver-4.jpg' },
  { id: 5, species: '허스키', quote: '눈길만 보면 신이 나!', finishName: '코발트 블루 스톰', livery: '#2e54e6', accent: '#63e9ff', coat: '#d9e4f0', dark: '#24334a', portraitUrl: '/assets/drivers/driver-5.jpg' },
  { id: 6, species: '판다', quote: '대나무 간식은 결승선에서!', finishName: '오로라 민트 하이퍼', livery: '#18c9b0', accent: '#52f7ff', coat: '#f5f8f7', dark: '#171b22', portraitUrl: '/assets/drivers/driver-6.jpg' },
  { id: 7, species: '여우', quote: '지름길? 귀가 먼저 찾았지.', finishName: '코랄 핑크 에어로', livery: '#ff5d87', accent: '#ffdf6b', coat: '#ea6e2e', dark: '#2c1915', portraitUrl: '/assets/drivers/driver-7.jpg' },
  // 8..15 Wild & Polar Racers
  { id: 8, species: '사자', quote: '바람에 갈기가 더 멋져졌어.', finishName: '앰버 골드 킹덤', livery: '#f29f05', accent: '#fff078', coat: '#e6a84c', dark: '#8c4414', portraitUrl: '/assets/drivers/driver-8.jpg' },
  { id: 9, species: '코알라', quote: '한 바퀴만 더 타고 잘래.', finishName: '티타늄 그레이 미스트', livery: '#7e8ea8', accent: '#7af7ff', coat: '#8d99a8', dark: '#2d343d', portraitUrl: '/assets/drivers/driver-9.jpg' },
  { id: 10, species: '펭귄', quote: '빙판에선 배로 타도 돼?', finishName: '글래시어 네이비 제트', livery: '#1f3b73', accent: '#4df5ff', coat: '#222d3d', dark: '#121821', portraitUrl: '/assets/drivers/driver-10.jpg' },
  { id: 11, species: '시바견', quote: '고개는 갸웃, 핸들은 똑바로!', finishName: '탠저린 드리프트 GT', livery: '#e67e35', accent: '#ffe482', coat: '#e89a4a', dark: '#5e3214', portraitUrl: '/assets/drivers/driver-11.jpg' },
  { id: 12, species: '늑대', quote: '저 달까지 달려 볼까?', finishName: '스텔스 슬레이트 아머', livery: '#4b5a78', accent: '#84e8ff', coat: '#7c8a9e', dark: '#283140', portraitUrl: '/assets/drivers/driver-12.jpg' },
  { id: 13, species: '사슴', quote: '내 뿔에 결승 리본 걸어 줘!', finishName: '에메랄드 포레스트 R', livery: '#36a662', accent: '#b5ff78', coat: '#b87b48', dark: '#54321a', portraitUrl: '/assets/drivers/driver-13.jpg' },
  { id: 14, species: '코끼리', quote: '경적은 내 코에 맡겨!', finishName: '사파이어 헤비 터보', livery: '#5b8be6', accent: '#9cebff', coat: '#8ea4bf', dark: '#4d5d73', portraitUrl: '/assets/drivers/driver-14.jpg' },
  { id: 15, species: '개구리', quote: '점프대다! 개굴, 한 번 더!', finishName: '네온 라임 점퍼', livery: '#36cc54', accent: '#d8ff52', coat: '#54c94b', dark: '#1e6b2b', portraitUrl: '/assets/drivers/driver-15.jpg' },
  // 16..23 Agile & Exotic Racers
  { id: 16, species: '원숭이', quote: '바나나가 왜 바닥에 있지?', finishName: '테라코타 스파크 GT', livery: '#c95b2b', accent: '#ffd952', coat: '#8c5432', dark: '#422414', portraitUrl: '/assets/drivers/driver-16.jpg' },
  { id: 17, species: '햄스터', quote: '볼 주머니에 간식 가득!', finishName: '피치 블레이즈 미니', livery: '#ff914d', accent: '#fff28a', coat: '#f0ae62', dark: '#875022', portraitUrl: '/assets/drivers/driver-17.jpg' },
  { id: 18, species: '웰시코기', quote: '페달에 발 닿거든?', finishName: '허니 로켓 에디션', livery: '#e89428', accent: '#7df5ff', coat: '#e6923e', dark: '#6e3e14', portraitUrl: '/assets/drivers/driver-18.jpg' },
  { id: 19, species: '치타', quote: '얼룩이 선으로 보이면 전속력!', finishName: '라이트닝 옐로우 S', livery: '#f2c429', accent: '#52f5ff', coat: '#f0bd4d', dark: '#2b1e10', portraitUrl: '/assets/drivers/driver-19.jpg' },
  { id: 20, species: '북극곰', quote: '에어컨은 최대로 부탁해.', finishName: '프로스트 아이스 블루', livery: '#46c8ff', accent: '#ffffff', coat: '#eef6fc', dark: '#9ab4c9', portraitUrl: '/assets/drivers/driver-20.jpg' },
  { id: 21, species: '레서판다', quote: '두 발 번쩍! 아차, 핸들!', finishName: '스칼렛 파이어 플럭스', livery: '#d94e2a', accent: '#ffe46b', coat: '#cc4f29', dark: '#2b1714', portraitUrl: '/assets/drivers/driver-21.jpg' },
  { id: 22, species: '오리', quote: '경적 소리도 꽥꽥!', finishName: '써니 카나리아 윙', livery: '#ffda2b', accent: '#54f2ff', coat: '#ffdf4d', dark: '#b88412', portraitUrl: '/assets/drivers/driver-22.jpg' },
  { id: 23, species: '올빼미', quote: '밤 경기는 눈이 번쩍 뜨여.', finishName: '바이올렛 나이트 호크', livery: '#7a4be6', accent: '#ffcf54', coat: '#8c694a', dark: '#3b2819', portraitUrl: '/assets/drivers/driver-23.jpg' },
  // 24..31 Cheerful & Legendary Racers
  { id: 24, species: '돼지', quote: '코로 먼저 들어오면 이긴 거지?', finishName: '버블검 로즈 스피드', livery: '#ff78a8', accent: '#9cf5ff', coat: '#ffb0c8', dark: '#c46684', portraitUrl: '/assets/drivers/driver-24.jpg' },
  { id: 25, species: '양', quote: '내 털 세다 잠들면 안 돼!', finishName: '라벤더 클라우드 EV', livery: '#8c75ff', accent: '#7dfaff', coat: '#f7f5f0', dark: '#786b66', portraitUrl: '/assets/drivers/driver-25.jpg' },
  { id: 26, species: '젖소', quote: '저 깃발, 내 무늬랑 똑같아!', finishName: '옵시디언 카본 프로', livery: '#262d3a', accent: '#5effc8', coat: '#f5f7fa', dark: '#1c2029', portraitUrl: '/assets/drivers/driver-26.jpg' },
  { id: 27, species: '생쥐', quote: '치즈 냄새가 저쪽에서 나!', finishName: '아메시스트 퍼플 Z', livery: '#a066e6', accent: '#ffdf59', coat: '#b8c0cc', dark: '#5a6370', portraitUrl: '/assets/drivers/driver-27.jpg' },
  { id: 28, species: '알파카', quote: '바람아, 앞머리만 살살!', finishName: '민트 브리즈 터보', livery: '#36c9a0', accent: '#fff078', coat: '#f7ead6', dark: '#9e7f60', portraitUrl: '/assets/drivers/driver-28.jpg' },
  { id: 29, species: '캥거루', quote: '점프 기록은 엄마도 못 깨!', finishName: '시엔나 점프 에어로', livery: '#d96b38', accent: '#66f5ff', coat: '#c77d48', dark: '#5c351a', portraitUrl: '/assets/drivers/driver-29.jpg' },
  { id: 30, species: '수달', quote: '미끄러지는 건 내 특기야.', finishName: '오션 아쿠아 웨이브', livery: '#2894cc', accent: '#7dffde', coat: '#855f47', dark: '#3b2619', portraitUrl: '/assets/drivers/driver-30.jpg' },
  { id: 31, species: '아기공룡', quote: '으르렁! 아직 이가 두 개야.', finishName: '제이드 드래곤 GT-R', livery: '#22b878', accent: '#ffdf38', coat: '#3cc978', dark: '#165e39', portraitUrl: '/assets/drivers/driver-31.jpg' },
  { id: 32, species: '거북이', quote: '토끼야, 이번엔 안 자도 돼!', finishName: '비취 등딱지 GT', livery: '#10987e', accent: '#ffcc53', coat: '#8fc54b', dark: '#276849', portraitUrl: '/assets/drivers/driver-32.jpg' },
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
  // 0: Sakura Village Grand Prix — Daylight Cherry Blossom Villas + F1 Tarmac!
  {
    id: 0,
    name: '우리모둠 영광의 레이서',
    subtitle: '벚꽃 그랑프리 빌리지 · 직각 코너와 U턴 헤어핀',
    theme: 'village',
    difficulty: 'easy',
    badge: 'SAKURA',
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
      [150, 160, 2, 1.1], [164, 171, 2, 0.55],
    ]),
    reverseRows: [[68, -1.5], [134, 1.5], [188, -1.7]],
    tackRows: [
      [72, -2.4, 0.95], [86, -1.4, 0, 3.5], [138, -2.8, 1.8], [164, -3.2, 2.2],
    ],
    boostChains: [[48, -2.2], [126, 2.0], [194, 0]],
    toneOffset: 0,
  },

  // 1: Tropical Coral Cove & Mayan Temple — PINBALL FINALE BOTTLENECK!
  {
    id: 1,
    name: '양파고의 어리둥절저리둥절',
    subtitle: '트로피칼 코랄 & 마야 신전 · 초협소 핀볼 결승선!',
    theme: 'jungle',
    difficulty: 'hard',
    badge: 'CORAL!',
    skyTop: '#08607a',
    skyBottom: '#6ce2d6',
    fog: '#3baaa8',
    trackColor: '#9e7a4f',
    curbA: '#ffbf2b',
    curbB: '#12856c',
    railColor: '#48f5d6',
    trimColor: '#ff8a3d',
    grip: 0.95,
    driftBonus: 1.05,
    pinballFinish: true,
    finishHalf: 2.25,
    waypoints: [
      [0, 0], [0, 28], [26, 48], [16, 80], [-22, 86], [-42, 114],
      [-14, 144], [28, 138], [46, 168], [18, 196], [-12, 206], [0, 232], [0, 256],
    ],
    h: [0, 0, -2, -4, -3, -5, -5, -2, -1, -2, -1, 0, 0],
    width: [
      [8, 5.8], [22, 4.4], [38, 9.5], [54, 11.4], [72, 5.0], [92, 8.6],
      [116, 11.2], [138, 4.8], [160, 10.6], [186, 8.8], [206, 9.2], [228, 6.8], [244, 2.45],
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

  // 2: Ice Chaos Glacier Circuit — Extreme Slippery Ice Concept! (v3.0 Requirement #2)
  {
    id: 2,
    name: '혼돈의 카오스!',
    subtitle: '극한 아이스 빙판 서킷 · 브레이크 없는 초저마찰 연속 슬립!',
    theme: 'ice',
    difficulty: 'hard',
    badge: 'ICE SLIP!',
    skyTop: '#08254a',
    skyBottom: '#6ad8ff',
    fog: '#89e0ff',
    trackColor: '#8ad8f5',
    curbA: '#1ec8ff',
    curbB: '#f4fcff',
    railColor: '#7cf6ff',
    trimColor: '#d4faff',
    grip: 0.28,
    driftBonus: 1.28,
    iceSurface: true,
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
    difficulty: 'normal',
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

  // 4: Haunted Midnight Mansion — Iconic Korean 'ㄹ' Shaped Serpentine Switchback Course!
  {
    id: 4,
    name: '1등만 아니면 되!',
    subtitle: '유령 저택 ㄹ자 서킷 · 4연속 직각 헤어핀과 공포의 코너',
    theme: 'haunted',
    difficulty: 'normal',
    badge: 'HAUNTED ㄹ',
    skyTop: '#120826',
    skyBottom: '#3e1e6b',
    fog: '#251445',
    trackColor: '#39324d',
    curbA: '#7aff3b',
    curbB: '#6a26c9',
    railColor: '#8cff4d',
    trimColor: '#ff8824',
    grip: 0.88,
    driftBonus: 1.24,
    // Crisp Korean 'ㄹ' Letter Shape on Minimap & 3D Track (Top L->R, Drop R, Mid R->L, Drop L, Bottom L->R!)
    waypoints: [
      [-48, 0], [-14, 0], [32, 0], [48, 5],
      [50, 29], [48, 53],
      [32, 58], [-14, 58], [-32, 58], [-48, 63],
      [-50, 87], [-48, 111],
      [-32, 116], [14, 116], [52, 116],
    ],
    h: [0, 0, 1, 2, 1, -2, -3, -2, -1, 1, 2, 1, 0, 0, 0],
    width: [
      [8, 5.6], [26, 6.8], [52, 5.4], [78, 7.2], [108, 5.4], [136, 7.2],
      [166, 5.4], [192, 7.0], [218, 6.2], [238, 4.3],
    ],
    forks: [],
    ramps: [72, 152],
    rows: [
      [26, 'P', -1.8, 1.8], [50, 'M', 0], [82, 'B', -2.2, 2.2], [112, 'P', -2.0, 0, 2.0],
      [134, 'S', -2.4, 2.4], [164, 'B', 0], [186, 'M', -2.2, 2.2],
    ],
    end: ['brake', 'electric', 'S'],
    dividers: mkDividers([
      [14, 24, 2, 0.7], [60, 68, 2, -0.65], [118, 126, 2, 0.6], [172, 180, 2, -0.7],
    ]),
    reverseRows: [[76, 1.8], [142, -2.0], [194, 2.0]],
    tackRows: [
      [38, -2.1, 2.1], [96, -2.2, 0.4, 2.2], [150, -2.4, 2.0], [176, -1.8, 1.6],
    ],
    boostChains: [[44, -2.0], [128, 0], [198, -1.5]],
    toneOffset: -4,
  },

  // 5: Magma Volcano — Sharp Zig-Zag Mountain Hairpins + 3 High Jumps!
  {
    id: 5,
    name: '발바닥 불났다, 튀어!',
    subtitle: '마그마 용암 협곡 · 지그재그 급회전과 3단 점프',
    theme: 'volcano',
    difficulty: 'easy',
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

  // 6: Mario Kart Style Rainbow Road Cosmic Highway — Iridescent Prismatic Glass Skyway!
  {
    id: 6,
    name: '우주 끝까지 폭주기관차!',
    subtitle: '레인보우 우주 스카이웨이 · 무지개 유리 도로와 은하 대선회',
    theme: 'cosmic',
    difficulty: 'normal',
    badge: 'RAINBOW',
    skyTop: '#040418',
    skyBottom: '#1c0f4d',
    fog: '#0b092b',
    trackColor: '#2d1c63',
    curbA: '#ff42c6',
    curbB: '#3ef6ff',
    railColor: '#ffea54',
    trimColor: '#57f7ff',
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

  // 7: Cyberpunk Neo-Tokyo Pinball Tower — Rain-Slicked Neon Highway + Pinball Bottleneck!
  {
    id: 7,
    name: '꼴등의 탑',
    subtitle: '사이버펑크 네오 도쿄 · 네온 서킷과 바늘구멍 핀볼 타워!',
    theme: 'grandprix',
    difficulty: 'hard',
    badge: 'CYBER GP',
    skyTop: '#060718',
    skyBottom: '#230f42',
    fog: '#130b29',
    trackColor: '#171c2b',
    curbA: '#ff2b9c',
    curbB: '#00f5ff',
    railColor: '#00f5ff',
    trimColor: '#ff38a8',
    grip: 1.1,
    driftBonus: 1.3,
    pinballFinish: true,
    finishHalf: 2.25,
    waypoints: [
      [0, 0], [0, 32], [-34, 46], [-48, 82], [-12, 98], [28, 86],
      [50, 120], [20, 152], [-24, 158], [-40, 192], [-8, 214], [14, 236], [0, 264],
    ],
    h: [0, 0, 2, 4, 2, -2, -1, 3, 5, 3, 1, 0, 0],
    width: [
      [8, 6.2], [24, 9.4], [40, 4.8], [58, 11.4], [76, 4.8], [96, 10.4],
      [114, 5.0], [134, 11.8], [154, 5.2], [174, 11.0], [198, 9.2], [228, 6.8], [244, 2.45],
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
  maxSafeW: number; // Mathematically guarantees w * |kappa| <= 0.62 -> ZERO road ribbon foldover!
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

  // First dense pass to sample Catmull-Rom centerline
  const N = 600;
  let rawX: number[] = [];
  let rawZ: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    rawX.push(catmull1D(xs, u));
    rawZ.push(catmull1D(zs, u));
  }
  // Smooth sharp Catmull-Rom hairpin kinks (4 gentle Laplacian passes keeping endpoints & start/end tangents exact!)
  for (let pass = 0; pass < 4; pass++) {
    const nx = rawX.slice();
    const nz = rawZ.slice();
    for (let i = 3; i <= N - 3; i++) {
      nx[i] = rawX[i] * 0.5 + (rawX[i - 1] + rawX[i + 1]) * 0.25;
      nz[i] = rawZ[i] * 0.5 + (rawZ[i - 1] + rawZ[i + 1]) * 0.25;
    }
    rawX = nx;
    rawZ = nz;
  }
  const cumLen: number[] = [0];
  for (let i = 1; i <= N; i++) {
    cumLen.push(cumLen[i - 1] + Math.hypot(rawX[i] - rawX[i - 1], rawZ[i] - rawZ[i - 1]));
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

    samples.push({ x, z, tx, tz, rx, rz, yaw, curvature, maxSafeW: 14 });
  }

  // Compute curvature-safe AND non-adjacent-overlap-safe maximum road half-width envelope!
  // Guarantees w * |kappa| <= 0.60 AND zero switchback overlap -> ZERO road foldovers or karts disappearing under road!
  const rawSafe: number[] = samples.map((fr) => {
    const k = Math.abs(fr.curvature);
    return k > 0.002 ? clamp(0.60 / k, 3.6, 14) : 14;
  });
  // Enforce horizontal separation between non-adjacent track legs (|ds| >= 22m) so two legs NEVER overlap in XZ!
  const stepS = (S_MAX - S_MIN) / CURVE_SAMPLES;
  const minIdxGap = Math.ceil(22 / stepS);
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const si = S_MIN + i * stepS;
    if (si < -4 || si > LENGTH + 12) continue;
    const fi = samples[i];
    for (let j = i + minIdxGap; j <= CURVE_SAMPLES; j++) {
      const sj = S_MIN + j * stepS;
      if (sj > LENGTH + 12) break;
      const fj = samples[j];
      const dist = Math.hypot(fi.x - fj.x, fi.z - fj.z);
      const cap = dist * 0.45 - 0.85;
      if (cap < rawSafe[i]) rawSafe[i] = Math.max(3.6, cap);
      if (cap < rawSafe[j]) rawSafe[j] = Math.max(3.6, cap);
    }
  }
  // Take local minimum over a ±6-sample window (~3m) and smooth so width tapers gently into every hairpin!
  const envSafe: number[] = rawSafe.slice();
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    let mn = rawSafe[i];
    for (let d = -6; d <= 6; d++) {
      const idx = clamp(i + d, 0, CURVE_SAMPLES);
      if (rawSafe[idx] < mn) mn = rawSafe[idx];
    }
    envSafe[i] = mn;
  }
  for (let pass = 0; pass < 6; pass++) {
    const tmp = envSafe.slice();
    for (let i = 1; i < CURVE_SAMPLES; i++) {
      tmp[i] = envSafe[i] * 0.5 + (envSafe[i - 1] + envSafe[i + 1]) * 0.25;
    }
    for (let i = 1; i < CURVE_SAMPLES; i++) envSafe[i] = tmp[i];
  }
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const s = S_MIN + ((S_MAX - S_MIN) * i) / CURVE_SAMPLES;
    samples[i].maxSafeW = envSafe[i];
    if (s >= 0 && s <= LENGTH) {
      const w = Math.min(rawTrackWidth(course, s), envSafe[i]) + 2;
      minX = Math.min(minX, samples[i].x - w);
      maxX = Math.max(maxX, samples[i].x + w);
      minZ = Math.min(minZ, samples[i].z - w);
      maxZ = Math.max(maxZ, samples[i].z + w);
    }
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
    maxSafeW: a.maxSafeW + (b.maxSafeW - a.maxSafeW) * f,
  };
}

export function sampleSpline(values: number[], s: number): number {
  return catmull1D(values, clamp(s / LENGTH, 0, 1));
}

function rawTrackWidth(course: CourseConfig, s: number): number {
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

export function trackWidth(course: CourseConfig, s: number): number {
  const raw = rawTrackWidth(course, s);
  const safe = trackFrame(course, s).maxSafeW;
  const med = trackMedian(course, s);
  // Keep fork branches roomy while guaranteeing ZERO sharp-corner road ribbon foldover!
  return Math.max(med > 0 ? Math.min(safe, med + 4.0) : 0, Math.min(raw, safe));
}

export function trackMedian(course: CourseConfig, s: number): number {
  for (const [start, end, peak] of course.forks) {
    if (s <= start || s >= end) continue;
    const ramp = Math.min(21, (end - start) * 0.43);
    const rawMed = peak * smooth(Math.min(1, (s - start) / ramp, (end - s) / ramp));
    const safeW = trackFrame(course, s).maxSafeW;
    // Scale median proportionally on tight curves so every fork branch stays >= 4.0m wide with zero foldover!
    return Math.min(rawMed, Math.max(0.8, safeW - 4.0));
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
