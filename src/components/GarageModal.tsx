'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { DRIVERS } from '@/engine/tracks';

interface GarageModalProps {
  open: boolean;
  driverIndex: number;
  onClose: () => void;
  onStep: (dir: number) => void;
  onDrag: (dx: number, dy: number) => void;
  onZoom: (deltaY: number) => void;
  onResetView: () => void;
}

export default function GarageModal({ open, driverIndex, onClose, onStep, onDrag, onZoom, onResetView }: GarageModalProps) {
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      onZoom(e.deltaY);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [open, onZoom]);

  if (!open) return null;

  const driver = DRIVERS[driverIndex];

  return (
    <div className="garage-overlay" role="dialog" aria-label="테슬라이더 GT 차고">
      <div className="garage-top">
        <div style={{ pointerEvents: 'auto' }}>
          <strong style={{ fontSize: 'clamp(22px, 3vw, 42px)', fontStyle: 'italic', fontWeight: 900 }}>
            TESLARIDER <span style={{ color: '#ffdb4d' }}>GT</span>
          </strong>
          <div style={{ color: '#53f6e2', fontSize: 13, fontWeight: 800, marginTop: 4 }}>
            동물 라이더 {driverIndex + 1} / {DRIVERS.length} · {driver.finishName}
          </div>
        </div>
        <button className="ghost" style={{ pointerEvents: 'auto' }} onClick={onClose}>
          <X size={16} /> 트랙으로 돌아가기
        </button>
      </div>

      <div
        ref={stageRef}
        className="garage-drag"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          dragRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          onDrag(e.clientX - dragRef.current.x, e.clientY - dragRef.current.y);
          dragRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onDoubleClick={onResetView}
      />

      <div className="garage-foot">
        <div className="garage-switcher">
          <button className="ghost icon-only" aria-label="이전 차량" onClick={() => onStep(-1)}>
            <ChevronLeft size={20} />
          </button>
          <img className="garage-portrait" style={{ borderColor: driver.accent }} src={driver.portraitUrl} alt={driver.species} />
          <div className="garage-bio" aria-live="polite">
            <div style={{ fontSize: 18, fontWeight: 900 }}>{driver.species}</div>
            <div style={{ fontSize: 13, color: '#53f6e2', fontWeight: 700 }}>{driver.quote}</div>
          </div>
          <button className="ghost icon-only" aria-label="다음 차량" onClick={() => onStep(1)}>
            <ChevronRight size={20} />
          </button>
        </div>
        <span className="small">드래그로 360° 회전 · 마우스 휠로 줌인/줌아웃 · 더블클릭 초기화</span>
      </div>
    </div>
  );
}
