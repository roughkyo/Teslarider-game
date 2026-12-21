'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Clock, Play, RotateCcw, Shuffle, SlidersHorizontal, Zap } from 'lucide-react';
import { COURSES, DIFFICULTY_META, formatLimitKorean } from '@/engine/tracks';
import type { MaxRaceTimeSec, NameMode, PickMode, SkillLevel } from '@/types/game';

interface SetupPanelProps {
  courseIndex: number;
  nameMode: NameMode;
  rosterText: string;
  racerCount: number;
  errorText: string;
  pickMode: PickMode;
  pickQuantity: number;
  speedMul: number;
  skillLevel: SkillLevel;
  maxTimeSec: MaxRaceTimeSec;
  slowMo: boolean;
  recordEnabled: boolean;
  onChangeCourse: (idx: number) => void;
  onChangeNameMode: (m: NameMode) => void;
  onChangeRosterText: (text: string) => void;
  onShuffleRoster: () => void;
  onChangePickMode: (m: PickMode) => void;
  onChangePickQuantity: (q: number) => void;
  onChangeSpeed: (v: number) => void;
  onChangeSkill: (lvl: SkillLevel) => void;
  onChangeMaxTimeSec: (sec: MaxRaceTimeSec) => void;
  onChangeSlowMo: (on: boolean) => void;
  onChangeRecordEnabled: (on: boolean) => void;
  onReset: () => void;
  onStart: () => void;
}

const MODE_LABELS = ['이름', '학번', '모둠명', '자유 입력'];
const SKILL_LABELS = ['끄기', '약하게', '중간', '강하게'];

export default function SetupPanel(props: SetupPanelProps) {
  const course = COURSES[props.courseIndex];
  const diffMeta = DIFFICULTY_META[course.difficulty];
  const needsQty = props.pickMode === 'top' || props.pickMode === 'lot' || props.pickMode === 'rank';

  const pickHint =
    props.pickMode === 'first'
      ? '첫 번째 도착'
      : props.pickMode === 'last'
        ? '마지막 도착'
        : '완주 후 무작위 1명';

  return (
    <section className="panel setup-panel" aria-label="레이스 설정">
      <div className="row">
        <h1>
          <SlidersHorizontal size={19} color="#ffdb4d" /> 레이스 설정
        </h1>
        <button className="small" onClick={props.onReset} title="명단은 유지하고 설정만 초기화">
          <RotateCcw size={14} /> 초기화
        </button>
      </div>

      {/* 8 KartRider Themed Courses */}
      <div className="field">
        <div className="row">
          <label htmlFor="course-select">코스 선택 (8종 테마)</label>
          <span className="small" style={{ color: '#53f6e2', fontWeight: 800 }}>
            {props.courseIndex + 1} / {COURSES.length}
          </span>
        </div>
        <div className="box track-picker">
          <button
            aria-label="이전 코스"
            onClick={() => props.onChangeCourse((props.courseIndex - 1 + COURSES.length) % COURSES.length)}
          >
            <ChevronLeft size={18} />
          </button>
          <select
            id="course-select"
            value={props.courseIndex}
            onChange={(e) => props.onChangeCourse(Number(e.target.value))}
          >
            {COURSES.map((c) => (
              <option key={c.id} value={c.id}>
                [{DIFFICULTY_META[c.difficulty].label}] {c.name}
              </option>
            ))}
          </select>
          <button
            aria-label="다음 코스"
            onClick={() => props.onChangeCourse((props.courseIndex + 1) % COURSES.length)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="course-sub-bar">
          <span
            className="theme-badge"
            style={{
              color: diffMeta.color,
              background: diffMeta.bg,
              borderColor: diffMeta.color,
            }}
          >
            난이도 · {diffMeta.label}
          </span>
          <span className="theme-badge">{course.badge}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{course.subtitle}</span>
        </div>
      </div>

      {/* Roster */}
      <div className="field">
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="cluster">
            <span style={{ fontWeight: 800, fontSize: 13 }}>참가자</span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: '#53f6e2',
                background: 'rgba(83,246,226,0.12)',
                padding: '2px 8px',
                borderRadius: 8,
              }}
            >
              {props.racerCount}명
            </span>
          </span>
          <button className="small" onClick={props.onShuffleRoster}>
            <Shuffle size={14} /> 섞기
          </button>
        </div>
        <div className="segments" role="group" aria-label="참가 명칭">
          {MODE_LABELS.map((label, idx) => (
            <button
              key={label}
              className={props.nameMode === idx ? 'active' : ''}
              onClick={() => props.onChangeNameMode(idx as NameMode)}
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          aria-label="참가자 명단"
          spellCheck={false}
          value={props.rosterText}
          onChange={(e) => props.onChangeRosterText(e.target.value)}
        />
        <p className="help">쉼표·줄바꿈·탭 구분 · 최대 32명 · 반복은 *숫자</p>
      </div>

      {/* Pick Mode */}
      <div className="field">
        <label htmlFor="pick-select">당첨 방식</label>
        <select
          id="pick-select"
          className="full"
          value={props.pickMode}
          onChange={(e) => props.onChangePickMode(e.target.value as PickMode)}
        >
          <option value="first">1위 뽑기</option>
          <option value="last">마지막 뽑기</option>
          <option value="one">무작위 1명 뽑기</option>
          <option value="top">상위 N명 뽑기</option>
          <option value="lot">무작위 N명 뽑기</option>
          <option value="rank">지정 순위 뽑기</option>
        </select>
      </div>

      {/* Quantity & Speed */}
      <div className="cols-2 field">
        {needsQty ? (
          <div>
            <label htmlFor="qty-input">{props.pickMode === 'rank' ? '지정 순위' : '당첨 인원'}</label>
            <div className="box stepper">
              <button
                aria-label="줄이기"
                onClick={() => props.onChangePickQuantity(Math.max(1, props.pickQuantity - 1))}
              >
                −
              </button>
              <input
                id="qty-input"
                type="number"
                min={1}
                max={Math.max(1, props.racerCount)}
                value={props.pickQuantity}
                onChange={(e) =>
                  props.onChangePickQuantity(Math.max(1, Math.min(Math.max(1, props.racerCount), Number(e.target.value) || 1)))
                }
              />
              <button
                aria-label="늘리기"
                onClick={() =>
                  props.onChangePickQuantity(Math.min(Math.max(1, props.racerCount), props.pickQuantity + 1))
                }
              >
                +
              </button>
            </div>
          </div>
        ) : (
          <div>
            <label>당첨 기준</label>
            <div className="pick-hint-box">{pickHint}</div>
          </div>
        )}
        <div>
          <label htmlFor="speed-select">경기 속도</label>
          <select
            id="speed-select"
            className="full"
            value={String(props.speedMul)}
            onChange={(e) => props.onChangeSpeed(Number(e.target.value))}
          >
            <option value="0.75">느리게</option>
            <option value="1">보통</option>
            <option value="1.35">빠르게</option>
          </select>
        </div>
      </div>

      {/* Skill Level */}
      <div className="field">
        <label className="cluster" style={{ gap: 4 }}>
          <Zap size={14} color="#ffdb4d" /> 스킬 · 아이템 강도
        </label>
        <div className="segments skill-seg" role="group" aria-label="스킬 강도">
          {SKILL_LABELS.map((label, idx) => (
            <button
              key={label}
              className={props.skillLevel === idx ? 'active' : ''}
              onClick={() => props.onChangeSkill(idx as SkillLevel)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="help">
          {props.skillLevel > 0
            ? '360° 로스터 회전 · 방어막 · 회오리 · 역주행 타이어 · 강풍 활성'
            : '아이템과 특수 함정이 꺼지고 기본 장애물·드리프트만 작동합니다.'}
        </p>
      </div>

      {/* Difficulty-Specific Max Race Time Limit */}
      <div className="field">
        <div className="row" style={{ marginBottom: 4 }}>
          <label className="cluster" style={{ gap: 4, margin: 0 }}>
            <Clock size={14} color="#53f6e2" /> 최대 종료시간
          </label>
          <span className="small" style={{ color: diffMeta.color }}>
            {diffMeta.label}맵 · 기본 {formatLimitKorean(diffMeta.defaultSec)}
          </span>
        </div>
        <div className="segments" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }} role="group" aria-label="최대 종료시간">
          {diffMeta.options.map((opt) => (
            <button
              key={opt.sec}
              className={props.maxTimeSec === opt.sec ? 'active' : ''}
              onClick={() => props.onChangeMaxTimeSec(opt.sec)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Slow Motion & Pre-Race Recording ON/OFF Toggles */}
      <label className="toggle-row" style={{ marginTop: 9, marginBottom: 6 }}>
        <span>접전 · 하이라이트 · 결승 슬로모션</span>
        <input type="checkbox" checked={props.slowMo} onChange={(e) => props.onChangeSlowMo(e.target.checked)} />
      </label>

      <label className="toggle-row" style={{ marginTop: 0, marginBottom: 11 }}>
        <span className="cluster" style={{ gap: 6 }}>
          <span style={{ color: props.recordEnabled ? '#ff5c7c' : '#7b91a8' }}>●</span>
          <span>화면 녹화 (전체 UI·꼴등 결과까지 저장)</span>
        </span>
        <input
          type="checkbox"
          checked={props.recordEnabled}
          onChange={(e) => props.onChangeRecordEnabled(e.target.checked)}
        />
      </label>

      {props.errorText && (
        <div className="error-box" role="alert">
          {props.errorText}
        </div>
      )}

      <button className="primary" style={{ width: '100%' }} onClick={props.onStart}>
        <Play size={18} fill="currentColor" /> 레이스 시작
      </button>
    </section>
  );
}
