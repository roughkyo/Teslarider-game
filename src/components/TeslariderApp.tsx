'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Download,
  Map as MapIcon,
  Maximize2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { COURSES, DIFFICULTY_META, DRIVERS, EXAMPLE_LISTS, formatLimitClock, formatLimitKorean } from '@/engine/tracks';
import { RaceEngine, formatClock, parseRosterInput } from '@/engine/raceEngine';
import type { HudSnapshot, MaxRaceTimeSec, NameMode, PickMode, SkillLevel } from '@/types/game';
import SetupPanel from './SetupPanel';
import CameraSwitcher from './CameraSwitcher';
import GarageModal from './GarageModal';
import SoundMixerModal from './SoundMixerModal';
import ResultsModal from './ResultsModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'ready',
  stateLabel: '출발 대기',
  timeText: '00:00.00',
  maxTimeSec: 90,
  remainingSec: 90,
  percentText: '0%',
  finishingMode: false,
  courseIndex: 0,
  courseName: COURSES[0].name,
  courseSubtitle: COURSES[0].subtitle,
  viewMode: 'third',
  thirdSubAngle: 'front',
  activeCameraLabel: '3인칭 · 정면 중계',
  watchingName: null,
  hasSpot: false,
  hasCustomOrbit: false,
  cueText: '',
  cueNote: false,
  toastText: '',
  speedKmh: 0,
  driftPct: 0,
  boostActive: false,
  impactKind: '',
  impactOpacity: 0,
  ranks: [],
  reaction: {
    visible: false,
    driverId: 0,
    name: '',
    mood: 'calm',
    moodLabel: '',
    color: '#53f6e2',
    portraitUrl: DRIVERS[0].portraitUrl,
  },
  split: {
    visible: false,
    mode: 'normal',
    bulletin: '',
    toGo: '',
    duo: '',
    gap: '',
    progress: 0,
  },
  pipEvent: {
    visible: false,
    label: '',
    racerName: '',
    tone: 'alarm',
  },
  result: {
    open: false,
    timedOut: false,
    summary: '',
    pickTitle: '',
    prizes: '',
    photoResult: '',
    countDone: '',
    rows: [],
  },
  recording: {
    active: false,
    hasClip: false,
    clipUrl: '',
    clipName: '',
    status: '',
    showPanel: false,
  },
  soundEnabled: true,
  musicStyle: 'trailer',
  musicVol: 68,
  fxVol: 92,
  recordSound: true,
};

export default function TeslariderApp() {
  const worldRef = useRef<HTMLCanvasElement | null>(null);
  const labelsRef = useRef<HTMLCanvasElement | null>(null);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const orbitDragRef = useRef<{ x: number; y: number } | null>(null);
  const [orbitDragging, setOrbitDragging] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [nameMode, setNameMode] = useState<NameMode>(0);
  const [lists, setLists] = useState<string[]>(() => EXAMPLE_LISTS.slice());
  const [pickMode, setPickMode] = useState<PickMode>('first');
  const [pickQuantity, setPickQuantity] = useState<number>(1);
  const [speedMul, setSpeedMul] = useState<number>(1);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(2);
  const [maxTimeSec, setMaxTimeSec] = useState<MaxRaceTimeSec>(90);
  const [slowMo, setSlowMo] = useState<boolean>(true);
  const [recordArmed, setRecordArmed] = useState<boolean>(false);
  const [mapExpanded, setMapExpanded] = useState<boolean>(false);
  const [mixerOpen, setMixerOpen] = useState<boolean>(false);
  const [garageOpen, setGarageOpen] = useState<boolean>(false);
  const [garageDriverIdx, setGarageDriverIdx] = useState<number>(0);

  const rosterText = lists[nameMode];
  const parsed = useMemo(() => parseRosterInput(rosterText), [rosterText]);

  useEffect(() => {
    if (!worldRef.current || !labelsRef.current || !fxRef.current) return;
    const engine = new RaceEngine(worldRef.current, labelsRef.current, fxRef.current, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    engine.setMapCanvas(mapRef.current);
    const initial = parseRosterInput(EXAMPLE_LISTS[0]);
    engine.setRoster(initial.labels);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMapCanvas(mapRef.current);
  }, [mapExpanded, garageOpen]);

  // Mouse-wheel smooth zoom in / zoom out on 3D race canvas (passive: false to prevent page scroll!)
  useEffect(() => {
    const el = worldRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (garageOpen) return;
      e.preventDefault();
      engineRef.current?.zoomCameraView(e.deltaY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [garageOpen]);

  useEffect(() => {
    if (!parsed.error && parsed.labels.length) {
      engineRef.current?.setRoster(parsed.labels);
    }
  }, [parsed]);

  // Global Keyboard Shortcuts: 1/2/3/4/V camera switch, Space pause, Esc close modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (e.key === '1') engineRef.current?.setViewMode('mixed');
      else if (e.key === '2') engineRef.current?.setViewMode('third');
      else if (e.key === '3') engineRef.current?.setViewMode('first');
      else if (e.key === '4') engineRef.current?.setViewMode('wide');
      else if (e.key === 'v' || e.key === 'V') {
        const seq = ['mixed', 'third', 'first', 'wide'] as const;
        const next = seq[(seq.indexOf(hud.viewMode) + 1) % seq.length];
        engineRef.current?.setViewMode(next);
      } else if (e.key === 'Escape') {
        setMapExpanded(false);
        setMixerOpen(false);
        if (garageOpen) {
          setGarageOpen(false);
          engineRef.current?.toggleGarage(false);
        }
      } else if (e.key === ' ' && (hud.phase === 'running' || hud.phase === 'paused' || hud.phase === 'count')) {
        e.preventDefault();
        engineRef.current?.pauseToggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.viewMode, hud.phase, garageOpen]);

  const handleRosterTextChange = (text: string) => {
    setLists((prev) => {
      const next = prev.slice();
      next[nameMode] = text;
      return next;
    });
  };

  const handleShuffle = () => {
    const items = rosterText
      .split(/[,，\n\t]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (let j = items.length - 1; j > 0; j--) {
      const i = Math.floor(Math.random() * (j + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    handleRosterTextChange(items.join(', '));
  };

  const handleReset = () => {
    engineRef.current?.setCourse(0);
    setPickMode('first');
    setPickQuantity(1);
    setSpeedMul(1);
    setSkillLevel(2);
    setMaxTimeSec(90);
    setSlowMo(true);
    engineRef.current?.setPickConfig('first', 1);
    engineRef.current?.setSpeedMultiplier(1);
    engineRef.current?.setSkillLevel(2);
    engineRef.current?.setMaxTimeSec(90);
    engineRef.current?.setSlowMo(true);
  };

  const handleStart = () => {
    if (parsed.error || !parsed.labels.length) return;
    engineRef.current?.setPickConfig(pickMode, pickQuantity);
    engineRef.current?.setSpeedMultiplier(speedMul);
    engineRef.current?.setSkillLevel(skillLevel);
    engineRef.current?.setMaxTimeSec(maxTimeSec);
    engineRef.current?.setSlowMo(slowMo);
    setMapExpanded(false);
    setMixerOpen(false);
    // Start recording automatically only if user pre-armed Recording ON before starting!
    if (recordArmed && !hud.recording.active) {
      engineRef.current?.toggleRecording(false);
    }
    engineRef.current?.startRace(parsed.labels);
  };

  const handleHeaderRecordClick = () => {
    if (hud.phase === 'ready') {
      // Pre-race: strictly ON/OFF toggle — NEVER auto-starts the race!
      setRecordArmed((prev) => !prev);
      return;
    }
    // Mid-race: manual start/stop recording
    engineRef.current?.toggleRecording(false);
  };

  // REQUIREMENT #7: Clicking ANYWHERE on the minimap immediately focuses the clicked track spot!
  const handleMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    engineRef.current?.jumpToMinimapPoint(e.clientX - rect.left, e.clientY - rect.top);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const isRacing = hud.phase !== 'ready';

  return (
    <main>
      {/* 3D WebGL (Left-click drag to rotate view, double-click to reset!) + 2D Overlays */}
      <canvas
        ref={worldRef}
        id="world"
        className={`stage-canvas interactive-world ${orbitDragging ? 'dragging' : ''}`}
        aria-label="테슬라이더 3D 레이스 코스 (마우스 좌클릭 드래그로 시점 회전)"
        onPointerDown={(e) => {
          if (e.button !== 0 || garageOpen) return;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          orbitDragRef.current = { x: e.clientX, y: e.clientY };
          setOrbitDragging(true);
        }}
        onPointerMove={(e) => {
          if (!orbitDragRef.current || garageOpen) return;
          engineRef.current?.rotateCameraView(e.clientX - orbitDragRef.current.x, e.clientY - orbitDragRef.current.y);
          orbitDragRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => {
          orbitDragRef.current = null;
          setOrbitDragging(false);
        }}
        onPointerCancel={() => {
          orbitDragRef.current = null;
          setOrbitDragging(false);
        }}
        onDoubleClick={() => {
          if (!garageOpen) engineRef.current?.resetCameraOrbit();
        }}
      />
      <canvas ref={labelsRef} id="labels" className="stage-canvas" />
      <canvas ref={fxRef} id="fx" className="stage-canvas" />

      {/* Impact / Boost Screen Vignette */}
      <div
        className={`impact-shade ${hud.impactKind}`}
        style={{ opacity: hud.impactOpacity }}
        aria-hidden="true"
      />

      {/* Top Header */}
      {!garageOpen && (
        <header className="top-header">
          <div className="brand">
            <span>
              TESLA<b>RIDER</b>
            </span>
            <span className="brand-pill">KART 3D</span>
          </div>

          <div className="clock-box">
            <span className="state-dot">{hud.stateLabel}</span>
            <span
              className="clock-time"
              style={{
                color: hud.phase === 'running' && hud.remainingSec <= 15 ? '#ff6b86' : undefined,
              }}
              title={`최대 종료시간 ${formatLimitKorean(hud.maxTimeSec)}`}
            >
              {hud.timeText}
              <span style={{ fontSize: 11, opacity: 0.62, marginLeft: 5 }}>
                / {formatLimitClock(hud.maxTimeSec)}
              </span>
            </span>
          </div>

          <nav className="nav-actions">
            {hud.recording.hasClip && !hud.recording.showPanel && (
              <button className="ghost active" onClick={() => engineRef.current?.recorder.openPanel()}>
                최근 영상
              </button>
            )}
            <button
              className={`ghost ${hud.phase === 'ready' ? (recordArmed ? 'rec-on' : '') : hud.recording.active ? 'rec-on' : ''}`}
              onClick={handleHeaderRecordClick}
              aria-pressed={hud.phase === 'ready' ? recordArmed : hud.recording.active}
              title={
                hud.phase === 'ready'
                  ? '경기 시작 전 화면 녹화 ON/OFF를 선택합니다 (레이스 시작 시 자동 녹화)'
                  : '경기 중 녹화를 시작하거나 중지합니다'
              }
            >
              <span style={{ color: (hud.phase === 'ready' ? recordArmed : hud.recording.active) ? '#ff5c7c' : '#8aa0b8' }}>●</span>{' '}
              {hud.phase === 'ready'
                ? recordArmed
                  ? '화면 녹화 ON'
                  : '화면 녹화 OFF'
                : hud.recording.active
                  ? '녹화 중지'
                  : '녹화 시작'}
            </button>
            <button
              className={`ghost icon-only ${hud.soundEnabled ? '' : 'rec-on'}`}
              aria-label={hud.soundEnabled ? '전체 소리 끄기' : '전체 소리 켜기'}
              onClick={() => engineRef.current?.toggleSound()}
            >
              {hud.soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button
              className={`ghost icon-only ${mixerOpen ? 'active' : ''}`}
              aria-label="사운드 설정"
              onClick={() => setMixerOpen((v) => !v)}
            >
              <Music size={17} />
            </button>
            <button className="ghost icon-only" aria-label="전체 화면" onClick={toggleFullscreen}>
              <Maximize2 size={17} />
            </button>
          </nav>
        </header>
      )}

      {/* Setup Panel (Ready state) */}
      {!garageOpen && hud.phase === 'ready' && (
        <SetupPanel
          courseIndex={hud.courseIndex}
          nameMode={nameMode}
          rosterText={rosterText}
          racerCount={parsed.labels.length}
          errorText={parsed.error || ''}
          pickMode={pickMode}
          pickQuantity={pickQuantity}
          speedMul={speedMul}
          skillLevel={skillLevel}
          maxTimeSec={maxTimeSec}
          slowMo={slowMo}
          recordEnabled={recordArmed}
          onChangeCourse={(idx) => {
            const normIdx = ((idx % COURSES.length) + COURSES.length) % COURSES.length;
            const defSec = DIFFICULTY_META[COURSES[normIdx].difficulty].defaultSec;
            setMaxTimeSec(defSec);
            engineRef.current?.setCourse(normIdx);
          }}
          onChangeNameMode={(m) => setNameMode(m)}
          onChangeRosterText={handleRosterTextChange}
          onShuffleRoster={handleShuffle}
          onChangePickMode={(m) => {
            setPickMode(m);
            engineRef.current?.setPickConfig(m, pickQuantity);
          }}
          onChangePickQuantity={(q) => {
            setPickQuantity(q);
            engineRef.current?.setPickConfig(pickMode, q);
          }}
          onChangeSpeed={(v) => {
            setSpeedMul(v);
            engineRef.current?.setSpeedMultiplier(v);
          }}
          onChangeSkill={(lvl) => {
            setSkillLevel(lvl);
            engineRef.current?.setSkillLevel(lvl);
          }}
          onChangeMaxTimeSec={(sec) => {
            setMaxTimeSec(sec);
            engineRef.current?.setMaxTimeSec(sec);
          }}
          onChangeSlowMo={(on) => {
            setSlowMo(on);
            engineRef.current?.setSlowMo(on);
          }}
          onChangeRecordEnabled={(on) => setRecordArmed(on)}
          onReset={handleReset}
          onStart={handleStart}
        />
      )}

      {/* Garage Open CTA Button (Ready state) */}
      {!garageOpen && hud.phase === 'ready' && (
        <button
          className="see-car-btn"
          onClick={() => {
            setGarageOpen(true);
            engineRef.current?.toggleGarage(true, garageDriverIdx);
          }}
        >
          <Car size={16} color="#53f6e2" /> <b>테슬라이더 GT</b> 카트 차고 보기 ↗
        </button>
      )}

      {/* Real-time camera switcher */}
      {!garageOpen && isRacing && (
        <CameraSwitcher
          courseName={hud.courseName}
          viewMode={hud.viewMode}
          thirdSubAngle={hud.thirdSubAngle}
          activeCameraLabel={hud.activeCameraLabel}
          watchingName={hud.watchingName}
          hasSpot={hud.hasSpot}
          hasCustomOrbit={hud.hasCustomOrbit}
          onSetViewMode={(mode) => engineRef.current?.setViewMode(mode)}
          onCycleThirdAngle={() => engineRef.current?.cycleThirdSubAngle()}
          onResetOrbit={() => engineRef.current?.resetCameraOrbit()}
          onResumeAuto={() => engineRef.current?.resumeAutoFollow()}
        />
      )}

      {/* Nano Banana 3 Live Driver Reaction Portrait Card */}
      {!garageOpen && hud.reaction.visible && (
        <aside className="reaction-card" style={{ borderColor: hud.reaction.color }}>
          <img src={hud.reaction.portraitUrl} alt={DRIVERS[hud.reaction.driverId].species} />
          <span className="reaction-species">{DRIVERS[hud.reaction.driverId].species}</span>
          <div className="reaction-meta">
            <span className="reaction-name">{hud.reaction.name}</span>
            <span className="reaction-mood">{hud.reaction.moodLabel}</span>
          </div>
        </aside>
      )}

      {/* KartRider Speedometer + Drift Boost Gauge */}
      {!garageOpen && hud.phase === 'running' && (
        <div className="panel kart-cluster">
          <div className="speed-row">
            <span className={`speed-num ${hud.boostActive ? 'boost' : ''}`}>{hud.speedKmh}</span>
            <span className="speed-unit">km/h</span>
            {hud.boostActive && (
              <span
                style={{
                  marginLeft: 'auto',
                  fontSize: 11,
                  fontWeight: 900,
                  color: '#061524',
                  background: '#53f6e2',
                  padding: '2px 7px',
                  borderRadius: 6,
                }}
              >
                NITRO!
              </span>
            )}
          </div>
          <div className="drift-bar-wrap">
            <div className="drift-bar-head">
              <span>드리프트 게이지</span>
              <span style={{ color: hud.driftPct >= 62 ? '#ffae2b' : '#53f6e2', fontWeight: 800 }}>
                {hud.driftPct}%
              </span>
            </div>
            <div className="drift-bar-track">
              <div className="drift-bar-fill" style={{ width: `${hud.driftPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Right Side Minimap & Live Leaderboard */}
      {!garageOpen && (
        <>
          {mapExpanded && <div className="map-shade" onClick={() => setMapExpanded(false)} />}
          <aside className={`side-rail ${mapExpanded ? 'expanded' : ''}`}>
            {mapExpanded && (
              <div className="row" style={{ gridColumn: '1 / -1', marginBottom: 4 }}>
                <div>
                  <b style={{ fontSize: 16 }}>
                    {hud.courseName} · {hud.courseSubtitle}
                  </b>
                  <p className="small" style={{ margin: '3px 0 0' }}>
                    지도 구간을 클릭하면 카메라가 이동하고, 참가자를 클릭하면 해당 차량을 추적합니다.
                  </p>
                </div>
                <button className="ghost icon-only" aria-label="지도 닫기" onClick={() => setMapExpanded(false)}>
                  <X size={18} />
                </button>
              </div>
            )}

            <div className="panel map-card">
              <div className="row">
                <h2 style={{ cursor: 'pointer' }} onClick={() => setMapExpanded((v) => !v)} title="미니맵 확대/축소">
                  <MapIcon size={15} color="#ffdb4d" /> {mapExpanded ? '전체 코스 지도 ↙' : '미니맵 확대 ↗'}
                </h2>
                <span style={{ fontSize: 12, fontWeight: 900, color: '#53f6e2' }}>{hud.percentText}</span>
              </div>
              <canvas
                ref={mapRef}
                className="map-canvas"
                title="클릭한 트랙 지점으로 카메라 이동"
                onClick={handleMapClick}
              />
            </div>

            <div className="panel board-card">
              <div className="row">
                <h2>
                  <Trophy size={15} color="#ffdb4d" /> {isRacing ? '실시간 순위' : '참가 명단'}
                </h2>
                <span className="small">{hud.ranks.length}명</span>
              </div>
              <div className="ranks-list">
                {hud.ranks.map((r, idx) => (
                  <button
                    key={r.i}
                    className={`rank-item ${r.isWatched ? 'watched' : ''}`}
                    onClick={() => {
                      engineRef.current?.watchRacer(r.i);
                      if (mapExpanded) setMapExpanded(false);
                    }}
                  >
                    <span className="rank-num">{idx + 1}</span>
                    <img
                      className="rank-avatar"
                      src={DRIVERS[r.id].portraitUrl}
                      alt={r.name}
                      style={{ '--c': r.color } as React.CSSProperties}
                    />
                    <span className="rank-name">{r.name}</span>
                    {r.isFinished ? (
                      <span className="rank-time">{formatClock(r.done)}</span>
                    ) : (
                      <span className="small">{r.progress}%</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Bottom Race Control Bar & Live Battle Split */}
      {!garageOpen && hud.pipEvent.visible && (
        <button
          className={`pip-frame tone-${hud.pipEvent.tone}`}
          onClick={() => engineRef.current?.focusPipRacer()}
          title="클릭하면 해당 이벤트 차량을 메인 화면으로 추적합니다"
        >
          <span className="pip-header">
            <span className="pip-dot">●</span> EVENT CAM · {hud.pipEvent.racerName}
          </span>
          <span className="pip-footer">{hud.pipEvent.label}</span>
        </button>
      )}

      {!garageOpen && (hud.phase === 'running' || hud.phase === 'paused' || hud.phase === 'count') && (
        <div className="panel race-bar">
          {hud.split.visible && (
            <div className="split-box" data-mode={hud.split.mode}>
              <div className="row">
                <span className="split-title">{hud.split.bulletin}</span>
                <span style={{ fontSize: 13, fontWeight: 900, fontStyle: 'italic' }}>{hud.split.toGo}</span>
              </div>
              <div className="row small">
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {hud.split.duo}
                </span>
                <span style={{ color: 'var(--acc)', fontWeight: 800 }}>{hud.split.gap}</span>
              </div>
              <span className="split-meter">
                <i style={{ width: `${Math.round(hud.split.progress * 100)}%` }} />
              </span>
            </div>
          )}
          <button
            className="primary"
            style={{ height: 42, fontSize: 14, padding: '0 16px' }}
            onClick={() => engineRef.current?.pauseToggle()}
          >
            {hud.phase === 'paused' ? (
              <>
                <Play size={15} fill="currentColor" /> 계속하기
              </>
            ) : (
              <>
                <Pause size={15} /> 일시정지
              </>
            )}
          </button>
          <button className="ghost" style={{ height: 42 }} onClick={() => engineRef.current?.stopToSetup()}>
            <RotateCcw size={15} /> 설정으로
          </button>
        </div>
      )}

      {/* Center Countdown / Slow-Mo Highlight Cue */}
      {!garageOpen && hud.cueText && (
        <div className={`cue-banner ${hud.cueNote ? 'note' : ''}`}>{hud.cueText}</div>
      )}

      {/* Toast Notification */}
      {!garageOpen && hud.toastText && (
        <div className="toast-pill" role="status">
          {hud.toastText}
        </div>
      )}

      {/* Sound Mixer Popover */}
      <SoundMixerModal
        open={mixerOpen}
        musicStyle={hud.musicStyle}
        musicVol={hud.musicVol}
        fxVol={hud.fxVol}
        recordSound={hud.recordSound}
        onClose={() => setMixerOpen(false)}
        onChangeConfig={(patch) => engineRef.current?.setAudioConfig(patch)}
        onPreview={() => engineRef.current?.previewAudio()}
      />

      {/* Interactive 360° Teslarider GT Garage Modal */}
      <GarageModal
        open={garageOpen}
        driverIndex={garageDriverIdx}
        onClose={() => {
          setGarageOpen(false);
          engineRef.current?.toggleGarage(false);
        }}
        onStep={(dir) => {
          const next = engineRef.current?.stepGarageCar(dir) ?? 0;
          setGarageDriverIdx(next);
        }}
        onDrag={(dx, dy) => engineRef.current?.rotateGarage(dx, dy)}
        onZoom={(deltaY) => engineRef.current?.zoomGarage(deltaY)}
        onResetView={() => engineRef.current?.resetGarageView()}
      />

      {/* Finish Results Modal */}
      <ResultsModal
        result={hud.result}
        hasClip={hud.recording.hasClip}
        recordingActive={hud.recording.active}
        onBackToSetup={() => engineRef.current?.stopToSetup()}
        onRestart={() => {
          if (recordArmed && !hud.recording.active) engineRef.current?.toggleRecording(false);
          engineRef.current?.restartRace();
        }}
        onDownloadClip={() => engineRef.current?.recorder.download()}
      />

      {/* Recorded MP4 Preview Toast */}
      {hud.recording.showPanel && (
        <section className="panel media-toast">
          <div className="row">
            <span className="small" style={{ color: '#53f6e2', fontWeight: 800 }}>
              {hud.recording.status}
            </span>
            <button
              className="ghost icon-only"
              style={{ height: 28, width: 28 }}
              onClick={() => engineRef.current?.recorder.closePanel()}
            >
              <X size={14} />
            </button>
          </div>
          {hud.recording.clipUrl && <video src={hud.recording.clipUrl} controls />}
          {hud.recording.hasClip && (
            <button
              className="ghost"
              style={{ width: '100%', color: '#53f6e2' }}
              onClick={() => engineRef.current?.recorder.download()}
            >
              <Download size={14} /> MP4 다시 저장
            </button>
          )}
        </section>
      )}
    </main>
  );
}
