# 테슬라이더 3D

교실에서 발표 순서와 당첨자를 정하는 1~32인용 자동 레이스입니다. Next.js, React, TypeScript, Three.js를 사용합니다.

[최신 작업명세서](26-12-21-테슬라이더-작업명세서.md) · [제품 요구사항](26-12-20-PRD-제품요구사항.md) · [기술 요구사항](26-12-20-TR-기술요구사항.md) · [설계](26-12-20-설계명세서.md)

[게임 실행](https://teslarider-game.vercel.app/)

## 수업에서 사용하기

1. 명단을 입력하고 8개 코스 중 하나를 고릅니다. ‘혼돈의 카오스!’는 빙판, ‘1등만 아니면 되!’는 유령 저택 코스입니다.
2. 1위, 마지막, 무작위 1명, 상위 N명, 무작위 N명, 지정 순위 중에서 당첨 기준을 정합니다.
3. 속도, 아이템 강도, 최대 종료시간과 슬로모션을 설정합니다. 영상을 남기려면 출발 전에 화면 녹화를 켭니다.
4. 경기 중 순위표에서 선수를 지정하거나 선두 추적으로 복귀할 수 있습니다. 마우스 드래그로 회전하고 휠로 확대·축소합니다. 더블클릭하면 기본 각도와 배율로 돌아갑니다.

| 키 | 관람 방식 |
|---|---|
| 1 | 혼합 자동 중계 |
| 2 | 3인칭 관람. 기본은 정면이며 버튼으로 후방·항공 전환 |
| 3 | 1인칭 콕핏 |
| 4 | 넓은 관전. 높은 후방에서 선두권을 따라가며 충격 흔들림과 부스터 자동 줌을 끕니다. |
| V | 혼합 → 3인칭 → 1인칭 → 넓은 관전 순환 |

**여럿이 함께 볼 때**는 출발 후 4번을 누르세요. 결승 간판이 시야를 가리면 자동으로 숨고 노면의 체크무늬는 남습니다. 특정 선수를 고른 상태에서도 넓은 구도를 유지합니다.

**슬로모션**은 선두가 코스의 40%를 지난 뒤에만 나옵니다. 선두 역전·초접전·로켓 점프 등을 중반과 후반에 한 번씩 보여 주고, 선두 결승 또는 제한 시간 직전에 마지막 한 번을 씁니다. 보통 2~3회이며 경기당 최대 3회입니다. 후속 선수가 들어올 때마다 반복하지 않습니다.

**카트 차고**에서 [동물 라이더 33종](26-12-21-동물라이더-33종-미리보기.jpg)을 돌려 볼 수 있습니다. [사슴](26-12-21-사슴-차고.jpg)의 긴 콧등, 여우의 뾰족한 턱, 햄스터의 통통한 볼을 살펴보세요. 경기마다 최대 32명에게 서로 다른 동물이 배정되며 주행 성능은 같습니다.

[맵별 출발 효과](26-12-21-맵별-출발효과.jpg)가 시작을 알리고, 결승 직전에는 압핀 3개가 좌우로 번갈아 나옵니다. [SF 장애물](26-12-21-SF-장애물-미리보기.png) 중 후진판은 선수들이 합쳐 세 번 충돌하면 부서집니다. 검은 회오리에 잡히면 풀려난 뒤에도 2.4초 동안 뒤로 밀립니다.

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
│   │   ├── drivers/   # 33종 드라이버 초상화
│   │   ├── drivers3d/ # 33종 3D 드라이버
│   │   ├── obstacles/ # 장애물 모델
│   │   └── kart/      # 테슬라이더 GT 리버리·엠블럼 텍스처
│   └── audio/         # 배경음악, 효과음, 한국어 리액션 음성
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
