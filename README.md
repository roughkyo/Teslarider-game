# 테슬라이더 3D · 카트 레이싱 에디션 (Teslarider Kart 3D)

수업 발표 순서나 당첨 모둠을 정하는 **카트라이더 감성의 1~32인용 3D 자동 레이스**입니다.  
**Next.js (App Router) + React 19 + TypeScript + Three.js** 기반의 모듈화 구조로 전면 리뉴얼되었습니다.

## 주요 업그레이드 내역 (v2.0)

1. **나노바나나3 캐릭터 아트 & 테슬라이더 GT 카트 업그레이드**
   - 8종 동물 드라이버(토끼·호랑이·너구리·곰·고양이·허스키·판다·여우) 초상화와 테슬라이더 GT 커스텀 카본 리버리·번개 엠블럼 텍스처를 적용했습니다.
   - 3D 카트에는 프론트 에어로 윙, 사이드포드, 듀얼 스트럿 GT 리어 스포일러, 트윈 니트로 배기 노즐(부스터 제트 불꽃), 사이버 LED 라이트바·브레이크등, 레이싱 헬멧/고글/스카프를 추가했습니다.
   - **360° 인터랙티브 차고**에서 8종 차량과 드라이버를 직접 돌려보며 감상할 수 있습니다.
2. **캐릭터 & 카트 80% 컴팩트 스케일 적용**
   - 시각 메쉬와 충돌 반경·타이어 트랙 폭을 모두 기존 대비 **80%(`KART_SCALE_FACTOR = 0.8`)**로 정밀 축소해 추월과 드리프트 배틀 공간을 넓혔습니다.
3. **Next.js · React · TypeScript 모듈화 아키텍처**
   - 단일 HTML 구조에서 `src/engine/`, `src/components/`, `src/types/`, `public/assets/`, `public/audio/`로 역할을 분리했습니다.
   - 정적 내보내기(`output: 'export'`)를 지원합니다.
4. **실시간 3모드 관람 시점 전환 (`[1 · 2 · 3 / V]`)**
   - **1·3인칭 혼합 관람 (자동 중계)**: 기본 3인칭 추적·코너·항공·접전 컷에 더해 니트로 부스터·추월 순간 1인칭 콕핏 시점이 자동으로 교차합니다.
   - **3인칭 관람**: 카트라이더 스타일 후방 추적(및 정면 중계 / 항공 시점 세부 전환 지원).
   - **1인칭 콕핏**: 핸들 조작과 속도 반응형 FOV, 코너 롤링이 적용된 운전석 1인칭 시점.
5. **정교화된 충돌·칸막이·드리프트 물리 로직**
   - **칸막이(`guideCar` → `handleDividerCollision`)**: 정면 선단 충돌 시 스파크·반동과 함께 넓은 차선으로 자연스럽게 유도되며, 측면 접촉 시 법선/접선 속도 분해를 통해 월 그라인딩 마찰 불꽃·진입각 비례 감속·카운터 스티어가 작동합니다.
   - **장애물별 차별화 효과**: 대형 범퍼(탄성 넉백·스핀아웃·충격파), 핀볼 핀(각도 반사), 회전봉(실제 회전 날 접선 속도 전달), 바나나(360° 스핀), 압핀(개별 바퀴 펑크 쏠림/양쪽 3초 피트스톱), 감전(EMP 스턴), 3초 후진(재출발 터보).
   - **카트라이더 드리프트 & 순간 부스터**: 급커브 진입 시 드리프트 게이지와 파란→주황 불꽃이 쌓이며 코너 탈출 시 순간 부스터가 발동합니다.
6. **8종 카트라이더 테마 맵**
   - `우리모둠 영광의 레이서` (빌리지) · `양파고의 어리둥절저리둥절` (정글) · `혼돈의 카오스!` (네온 사이버) · `갈림길 눈치게임 대작전!` (사막 피라미드) · `1등만 아니면 되!` (아이스 글레이셔) · `발바닥 불났다, 튀어!` (마그마 화산) · `우주 끝까지 폭주기관차!` (코스믹 오비탈) · `꼴등의 탑` (미드나잇 그랑프리).
7. **고긴장감 Pixabay 레이싱 배경음 & 효과음**
   - 신규 액션 레이싱 BGM과 니트로 부스터·드리프트 스키드·금속 충돌·전기 감전 효과음을 통합했습니다.

## 실행 및 빌드 방법

```bash
# 1. 의존성 설치
npm install

# 2. 로컬 개발 서버 실행 (http://localhost:3000)
npm run dev

# 3. 타입 검사 & 프로덕션 정적 빌드 (out/ 생성)
npm run typecheck
npm run build
```

## 프로젝트 구조

```text
├── public/
│   ├── assets/
│   │   ├── drivers/   # 8종 드라이버 초상화
│   │   └── kart/      # 테슬라이더 GT 리버리·엠블럼 텍스처
│   └── audio/         # Pixabay 레이싱 BGM & 효과음 10종
├── src/
│   ├── app/           # Next.js App Router (layout, page, globals.css)
│   ├── components/    # SetupPanel, CameraSwitcher, GarageModal, SoundMixerModal, ResultsModal, TeslariderApp
│   ├── engine/        # tracks, geometry, kartBuilder, trackBuilder, physics, cameraDirector, particles, audioEngine, recorder, raceEngine
│   └── types/         # TypeScript 공용 타입 정의
```

## 음원 출처 및 라이선스

- **BGM**: lNPLUSMUSIC (Andrii Poradovskyi) — *Action Racing Speed Music* (Pixabay, YouTube Content ID 등록곡), NiKneT_Art — *Trailer Music Thriller High Tension Orchestral Cinematic* (Pixabay)
- **SFX**: freesound_community (*Boost*, *Light Metal Crash*, *ELECTRIC_ZAP_001*), floraphonic (*Rubber Tire Screech 7*), DRAGON-STUDIO (*Simple Whoosh*), SUBMORITY (*BOOM Geomorphism*) — [Pixabay Content License](https://pixabay.com/service/license-summary/)
- **3D 엔진**: [Three.js](https://threejs.org/) (MIT License)
