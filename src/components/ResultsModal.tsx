'use client';

import React from 'react';
import { Download, RotateCcw, Trophy } from 'lucide-react';
import { DRIVERS } from '@/engine/tracks';
import { formatClock } from '@/engine/raceEngine';
import type { ResultSnapshot } from '@/types/game';

interface ResultsModalProps {
  result: ResultSnapshot;
  hasClip: boolean;
  recordingActive?: boolean;
  onBackToSetup: () => void;
  onRestart: () => void;
  onDownloadClip: () => void;
}

export default function ResultsModal({
  result,
  hasClip,
  recordingActive,
  onBackToSetup,
  onRestart,
  onDownloadClip,
}: ResultsModalProps) {
  if (!result.open) return null;

  const winners = result.rows.filter((r) => r.isPrize);

  return (
    <div className="results-backdrop" role="dialog" aria-label="경기 결과">
      <div className="panel results-modal">
        <p className="small">{result.summary}</p>
        <h2
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            fontSize: 22,
            fontWeight: 900,
            margin: '6px 0 8px',
          }}
        >
          <Trophy size={24} color="#ffdb4d" /> {result.pickTitle}
        </h2>

        <div className="winner-cards">
          {winners.map((w) => (
            <div key={w.i} className="winner-chip">
              <img src={DRIVERS[w.id].portraitUrl} alt={w.name} />
              <span>{w.name}</span>
            </div>
          ))}
        </div>

        {result.photoResult && (
          <p style={{ color: '#ffca6b', fontSize: 13.5, fontWeight: 800, margin: '4px 0 10px' }}>
            {result.photoResult}
          </p>
        )}

        <div className="row" style={{ borderTop: '1px solid rgba(255,255,255,0.14)', paddingTop: 10 }}>
          <b style={{ fontSize: 13.5 }}>전체 순위 · 완주 기록</b>
          <span className="small">{result.countDone}</span>
        </div>

        <div className="podium-list">
          {result.rows.map((r, idx) => {
            const isLast = idx === result.rows.length - 1 && result.rows.length > 1;
            return (
              <div key={r.i} className={`podium-row ${r.isPrize ? 'chosen' : ''}`}>
                <span className="rank-num" style={{ color: idx === 0 ? '#ffdb4d' : isLast ? '#ff6b86' : undefined }}>
                  {idx + 1}
                </span>
                <img
                  className="rank-avatar"
                  src={DRIVERS[r.id].portraitUrl}
                  alt={r.name}
                  style={{ '--c': r.color } as React.CSSProperties}
                />
                <b className="rank-name">{r.name}</b>
                {r.isPrize && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 900,
                      background: '#ffdb4d',
                      color: '#182230',
                      padding: '2px 6px',
                      borderRadius: 5,
                    }}
                  >
                    당첨
                  </span>
                )}
                {isLast && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 900,
                      background: 'rgba(255, 84, 120, 0.25)',
                      color: '#ff8da4',
                      border: '1px solid rgba(255, 84, 120, 0.5)',
                      padding: '1px 6px',
                      borderRadius: 5,
                    }}
                  >
                    꼴등
                  </span>
                )}
                <span
                  className="rank-time"
                  style={{ color: r.isFinished ? undefined : '#ffae52' }}
                  title={r.isFinished ? `${r.done.toFixed(5)}초` : `제한시간 종료 시 진행률 ${r.progress}%`}
                >
                  {r.isFinished ? formatClock(r.done) : `${r.progress}% (시간종료)`}
                </span>
              </div>
            );
          })}
        </div>

        <div className="row" style={{ gap: 10 }}>
          <button className="ghost" style={{ flex: 1, height: 46 }} onClick={onBackToSetup}>
            설정으로
          </button>
          <button className="primary" style={{ flex: 1, height: 46, fontSize: 15 }} onClick={onRestart}>
            <RotateCcw size={16} /> 다시 경기
          </button>
        </div>

        {recordingActive && (
          <p style={{ color: '#ff708d', fontSize: 12.5, fontWeight: 800, margin: '10px 0 0', textAlign: 'center' }}>
            ● 전체 순위(1위~꼴등) 결과 화면 녹화 마무리 중...
          </p>
        )}

        {hasClip && !recordingActive && (
          <button className="ghost" style={{ width: '100%', marginTop: 10, color: '#53f6e2' }} onClick={onDownloadClip}>
            <Download size={15} /> 경기 녹화 MP4 다시 저장
          </button>
        )}
      </div>
    </div>
  );
}
