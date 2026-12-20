'use client';

import React from 'react';
import { Camera, Eye, Video } from 'lucide-react';
import type { CameraViewMode, ThirdSubAngle } from '@/types/game';

interface CameraSwitcherProps {
  courseName: string;
  viewMode: CameraViewMode;
  thirdSubAngle: ThirdSubAngle;
  activeCameraLabel: string;
  watchingName: string | null;
  hasSpot: boolean;
  hasCustomOrbit: boolean;
  onSetViewMode: (mode: CameraViewMode) => void;
  onCycleThirdAngle: () => void;
  onResetOrbit: () => void;
  onResumeAuto: () => void;
}

const SUB_LABELS: Record<ThirdSubAngle, string> = {
  chase: '후방 추적',
  front: '정면 중계',
  drone: '항공 시점',
};

export default function CameraSwitcher(props: CameraSwitcherProps) {
  return (
    <div className="panel camera-switcher" aria-label="실시간 관람 시점 전환">
      <div className="camera-switcher-head">
        <span className="camera-course-title">{props.courseName}</span>
        <span className="camera-live-tag">{props.activeCameraLabel}</span>
      </div>

      {/* User Requirement #4: Real-time 3-mode camera switch */}
      <div className="camera-mode-pills" role="group" aria-label="관람 시점 모드">
        <button
          className={props.viewMode === 'mixed' ? 'active' : ''}
          onClick={() => props.onSetViewMode('mixed')}
          title="1인칭·3인칭 혼합 자동 중계 (단축키 1)"
        >
          <Video size={13} /> 1·3인칭 혼합
        </button>
        <button
          className={props.viewMode === 'third' ? 'active' : ''}
          onClick={() => props.onSetViewMode('third')}
          title="3인칭 카트 추적 관람 (단축키 2)"
        >
          <Camera size={13} /> 3인칭 관람
        </button>
        <button
          className={props.viewMode === 'first' ? 'active' : ''}
          onClick={() => props.onSetViewMode('first')}
          title="1인칭 운전석 콕핏 관람 (단축키 3)"
        >
          <Eye size={13} /> 1인칭 콕핏
        </button>
      </div>

      <div className="camera-sub-row">
        <span>단축키 [1·2·3 / V] · 좌클릭 드래그 회전</span>
        <div className="cluster" style={{ gap: 6 }}>
          {props.viewMode === 'third' && (
            <button className="sub-angle-btn" onClick={props.onCycleThirdAngle}>
              각도: {SUB_LABELS[props.thirdSubAngle]} ⇄
            </button>
          )}
          {props.hasCustomOrbit && (
            <button className="sub-angle-btn" style={{ color: '#53f6e2' }} onClick={props.onResetOrbit}>
              각도 복원
            </button>
          )}
          {(props.watchingName || props.hasSpot) && (
            <button className="sub-angle-btn" style={{ color: '#ffdb4d', borderColor: '#ffdb4d66' }} onClick={props.onResumeAuto}>
              선두 추적 복귀
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
