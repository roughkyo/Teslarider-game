'use client';

import React from 'react';
import { Volume2, X } from 'lucide-react';
import type { MusicStyle } from '@/types/game';

interface SoundMixerModalProps {
  open: boolean;
  musicStyle: MusicStyle;
  musicVol: number;
  fxVol: number;
  recordSound: boolean;
  onClose: () => void;
  onChangeConfig: (patch: Partial<{ musicStyle: MusicStyle; musicVol: number; fxVol: number; recordSound: boolean }>) => void;
  onPreview: () => void;
}

export default function SoundMixerModal(props: SoundMixerModalProps) {
  if (!props.open) return null;

  return (
    <section className="panel mixer-popover" aria-label="사운드 설정">
      <div className="row" style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>사운드 · Pixabay 음원</h2>
        <button className="ghost icon-only" aria-label="닫기" onClick={props.onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="field" style={{ marginTop: 4 }}>
        <label htmlFor="music-style">배경음악 테마</label>
        <select
          id="music-style"
          className="box"
          style={{ width: '100%', height: 38, padding: '0 8px' }}
          value={props.musicStyle}
          onChange={(e) => props.onChangeConfig({ musicStyle: e.target.value as MusicStyle })}
        >
          <option value="trailer">스튜디오 비트 레이싱 BGM · 맵별 6장르 (Pixabay)</option>
          <option value="beat">아케이드 레트로 신스 비트</option>
        </select>
      </div>

      <div className="field">
        <div className="row">
          <label htmlFor="bgm-vol">배경음악</label>
          <span className="small" style={{ color: '#53f6e2', fontWeight: 800 }}>
            {props.musicVol}%
          </span>
        </div>
        <input
          id="bgm-vol"
          type="range"
          min={0}
          max={100}
          value={props.musicVol}
          onChange={(e) => props.onChangeConfig({ musicVol: Number(e.target.value) })}
        />
      </div>

      <div className="field">
        <div className="row">
          <label htmlFor="fx-vol">효과음 (부스터·드리프트·충돌·감전)</label>
          <span className="small" style={{ color: '#53f6e2', fontWeight: 800 }}>
            {props.fxVol}%
          </span>
        </div>
        <input
          id="fx-vol"
          type="range"
          min={0}
          max={100}
          value={props.fxVol}
          onChange={(e) => props.onChangeConfig({ fxVol: Number(e.target.value) })}
        />
      </div>

      <label className="toggle-row" style={{ margin: '12px 0 8px' }}>
        <span>녹화에 게임 소리 포함</span>
        <input
          type="checkbox"
          checked={props.recordSound}
          onChange={(e) => props.onChangeConfig({ recordSound: e.target.checked })}
        />
      </label>

      <button className="ghost" style={{ width: '100%', color: '#ffdb4d', marginTop: 6 }} onClick={props.onPreview}>
        <Volume2 size={16} /> 배경음 미리 듣기 / 정지
      </button>

      <details style={{ marginTop: 12, fontSize: 11.5, color: '#b8c9dc', lineHeight: 1.55 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Pixabay 음원 출처 및 라이선스 안내</summary>
        <p style={{ margin: '6px 0' }}>
          BGM (Pixabay Content License): Pink_Sound (At full speed · Electro House), Rockot (Drive Breakbeat),
          Kulakovka (Dark Synthwave), vaitsez (Aggressive Phonk Drift Beat), ViacheslavStarostin (Racing Speed Gaming
          Music · DnB), lNPLUSMUSIC (Action Racing Speed Music).
        </p>
        <p style={{ margin: '4px 0' }}>
          SFX: freesound_community (Boost, ELECTRIC_ZAP_001), DRAGON-STUDIO (Simple Whoosh), SUBMORITY (BOOM
          Geomorphism).
        </p>
      </details>
    </section>
  );
}
