import type { HudSnapshot, RecordingSnapshot } from '@/types/game';
import { DRIVERS } from './tracks';

export class RaceRecorder {
  private compositeCanvas: HTMLCanvasElement;
  private compositeCtx: CanvasRenderingContext2D;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private portraitCache = new Map<number, HTMLImageElement>();

  public state: RecordingSnapshot = {
    active: false,
    hasClip: false,
    clipUrl: '',
    clipName: '',
    status: '',
    showPanel: false,
  };

  private onChange: () => void;

  constructor(onChange: () => void) {
    this.compositeCanvas = document.createElement('canvas');
    this.compositeCanvas.width = 1280;
    this.compositeCanvas.height = 720;
    this.compositeCtx = this.compositeCanvas.getContext('2d')!;
    this.onChange = onChange;
  }

  private getPortraitImg(driverId: number): HTMLImageElement | null {
    const cached = this.portraitCache.get(driverId);
    if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
    if (typeof window === 'undefined') return null;
    const drv = DRIVERS[driverId % DRIVERS.length];
    if (!drv) return null;
    const img = new Image();
    img.src = drv.portraitUrl;
    this.portraitCache.set(driverId, img);
    return null;
  }

  public start(audioStream: MediaStream | null): boolean {
    if (this.state.active) return true;
    if (typeof MediaRecorder === 'undefined') {
      this.state.status = '이 브라우저는 화면 녹화를 지원하지 않아요.';
      this.state.showPanel = true;
      this.onChange();
      return false;
    }

    const videoStream = this.compositeCanvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      for (const t of audioStream.getAudioTracks()) tracks.push(t);
    }
    this.stream = new MediaStream(tracks);

    const mimes = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    try {
      this.chunks = [];
      this.mediaRecorder = mimeType
        ? new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 5_000_000 })
        : new MediaRecorder(this.stream);
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };
      this.mediaRecorder.onstop = () => this.finalize(mimeType);
      this.mediaRecorder.start(500);
      this.state.active = true;
      this.state.status = '전체 UI·꼴등 결과까지 녹화 중...';
      this.state.showPanel = false;
      this.onChange();
      return true;
    } catch {
      this.state.status = '녹화를 시작할 수 없습니다. Chrome 또는 Edge에서 확인해 주세요.';
      this.state.showPanel = true;
      this.onChange();
      return false;
    }
  }

  // Full-Screen Game HUD + Minimap + 1st-to-Last Rankings + Final Results Board Compositor!
  public captureComposite(
    world: HTMLCanvasElement,
    labels: HTMLCanvasElement,
    fx: HTMLCanvasElement,
    mapCanvas: HTMLCanvasElement | null,
    hud: HudSnapshot | null,
  ) {
    if (!this.state.active) return;
    const ctx = this.compositeCtx;
    const W = this.compositeCanvas.width;
    const H = this.compositeCanvas.height;

    ctx.fillStyle = '#040a16';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(world, 0, 0, W, H);
    ctx.drawImage(labels, 0, 0, W, H);
    ctx.drawImage(fx, 0, 0, W, H);

    if (!hud) return;

    ctx.save();
    // 1) Top Broadcast Header Bar
    ctx.fillStyle = 'rgba(7, 15, 29, 0.84)';
    ctx.fillRect(0, 0, W, 52);
    ctx.fillStyle = 'rgba(78, 245, 255, 0.28)';
    ctx.fillRect(0, 51, W, 1.5);

    ctx.font = 'italic 900 20px "Pretendard", "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TESLARIDER', 18, 26);
    ctx.fillStyle = '#ffdf46';
    ctx.fillText('KART 3D', 152, 26);

    // Center Clock & Phase Status
    ctx.textAlign = 'center';
    ctx.font = '800 13px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillStyle = '#53f6e2';
    ctx.fillText(`● ${hud.stateLabel}  ·  ${hud.courseName}`, W * 0.5 - 56, 26);
    ctx.font = '900 18px "Consolas", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hud.timeText, W * 0.5 + 140, 26);

    // Top-right REC indicator
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff4b66';
    ctx.font = '900 13px "Pretendard", sans-serif';
    ctx.fillText(`● REC  ${hud.percentText}`, W - 18, 26);

    // 2) Left-Top Leader Portrait Reaction Card
    if (hud.reaction.visible && hud.phase !== 'result') {
      const rx = 18;
      const ry = 68;
      const rw = 148;
      const rh = 194;
      ctx.fillStyle = 'rgba(8, 17, 32, 0.88)';
      ctx.strokeStyle = hud.reaction.color || '#4ef5ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 14);
      ctx.fill();
      ctx.stroke();

      const img = this.getPortraitImg(hud.reaction.driverId);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(rx + 6, ry + 6, rw - 12, 132, 10);
        ctx.clip();
        ctx.drawImage(img, rx + 6, ry + 6, rw - 12, 132);
        ctx.restore();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 15px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.fillText(hud.reaction.name, rx + rw / 2, ry + 156);
      ctx.fillStyle = '#ffdf46';
      ctx.font = '800 11px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.fillText(hud.reaction.moodLabel, rx + rw / 2, ry + 177);
    }

    // 3) Right-Top Live Curved Minimap
    if (mapCanvas && mapCanvas.width > 0 && hud.phase !== 'result') {
      const mx = W - 208;
      const my = 68;
      const mw = 190;
      const mh = 188;
      ctx.fillStyle = 'rgba(8, 17, 32, 0.86)';
      ctx.strokeStyle = 'rgba(94, 240, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 14);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(mapCanvas, mx + 6, my + 24, mw - 12, mh - 30);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffdf46';
      ctx.font = '800 11px "Pretendard", sans-serif';
      ctx.fillText('미니맵', mx + 12, my + 14);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#53f6e2';
      ctx.fillText(hud.percentText, mx + mw - 12, my + 14);
    }

    // 4) Right-Side Live Ranking Board (Shows Top Leaders + Always Highlights Current Last Place 꼴등!)
    if (hud.ranks.length && hud.phase !== 'result') {
      const bx = W - 208;
      const by = 266;
      const bw = 190;
      const total = hud.ranks.length;
      const showRows: { rank: number; row: (typeof hud.ranks)[number] }[] = [];
      const maxTop = Math.min(total, 8);
      for (let i = 0; i < maxTop; i++) showRows.push({ rank: i + 1, row: hud.ranks[i] });
      if (total > 8) {
        showRows.push({ rank: total, row: hud.ranks[total - 1] });
      }
      const rowH = 26;
      const bh = 36 + showRows.length * rowH + (total > 8 ? 10 : 0);

      ctx.fillStyle = 'rgba(8, 17, 32, 0.86)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 14);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffdf46';
      ctx.font = '900 12px "Pretendard", sans-serif';
      ctx.fillText(`실시간 순위 (${total}명)`, bx + 12, by + 18);

      let cy = by + 40;
      showRows.forEach((item, idx) => {
        if (total > 8 && idx === showRows.length - 1) {
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(bx + 12, cy - 11, bw - 24, 1);
          cy += 8;
        }
        const isFirst = item.rank === 1;
        const isLast = item.rank === total && total > 1;
        ctx.textAlign = 'left';
        ctx.font = '900 12px "Pretendard", sans-serif';
        ctx.fillStyle = isFirst ? '#ffdf46' : isLast ? '#ff6b86' : '#8fa9c4';
        ctx.fillText(`${item.rank}`, bx + 12, cy);
        ctx.fillStyle = item.row.color;
        ctx.beginPath();
        ctx.arc(bx + 36, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isLast ? '#ffb8c6' : '#f0f6ff';
        ctx.font = '800 12px "Pretendard", "Malgun Gothic", sans-serif';
        ctx.fillText(item.row.name.slice(0, 8), bx + 48, cy);
        ctx.textAlign = 'right';
        ctx.fillStyle = item.row.isFinished ? '#53f6e2' : '#9ab2cc';
        ctx.font = '700 11px "Consolas", monospace';
        ctx.fillText(item.row.isFinished ? `${item.row.done.toFixed(2)}s` : `${item.row.progress}%`, bx + bw - 10, cy);
        cy += rowH;
      });
    }

    // 5) Bottom Speedometer & Live Split Battle Banner
    if (hud.phase === 'running' || hud.phase === 'celebrating') {
      ctx.fillStyle = 'rgba(8, 17, 32, 0.86)';
      ctx.strokeStyle = hud.boostActive ? '#4ef5ff' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(18, H - 82, 166, 64, 14);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = hud.boostActive ? '#57f7ff' : '#ffffff';
      ctx.font = 'italic 900 28px "Arial Black", sans-serif';
      ctx.fillText(`${hud.speedKmh}`, 32, H - 52);
      ctx.font = '800 12px "Pretendard", sans-serif';
      ctx.fillStyle = '#9bb6d1';
      ctx.fillText('km/h', 108, H - 48);
      ctx.fillStyle = '#ffdf46';
      ctx.font = '800 11px "Pretendard", sans-serif';
      ctx.fillText(hud.activeCameraLabel, 32, H - 28);

      if (hud.split.visible) {
        ctx.fillStyle = 'rgba(8, 17, 32, 0.88)';
        ctx.strokeStyle = 'rgba(78, 245, 255, 0.35)';
        ctx.beginPath();
        ctx.roundRect(W * 0.5 - 210, H - 72, 420, 54, 14);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffdf46';
        ctx.font = '900 14px "Pretendard", "Malgun Gothic", sans-serif';
        ctx.fillText(hud.split.bulletin, W * 0.5 - 192, H - 52);
        ctx.fillStyle = '#cfe4f7';
        ctx.font = '700 12px "Pretendard", "Malgun Gothic", sans-serif';
        ctx.fillText(`${hud.split.duo}  ·  ${hud.split.gap}`, W * 0.5 - 192, H - 32);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#53f6e2';
        ctx.font = '900 14px "Pretendard", sans-serif';
        ctx.fillText(hud.split.toGo, W * 0.5 + 194, H - 43);
      }
    }

    // 6) Center Cue Banner (3, 2, 1, GO!, Slow-Mo label)
    if (hud.cueText && hud.phase !== 'result') {
      ctx.textAlign = 'center';
      ctx.font = hud.cueNote ? '900 22px "Pretendard", sans-serif' : 'italic 900 68px "Arial Black", sans-serif';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(hud.cueText, W * 0.5 + 3, hud.cueNote ? 105 : H * 0.44 + 3);
      ctx.fillStyle = '#ffdf46';
      ctx.fillText(hud.cueText, W * 0.5, hud.cueNote ? 102 : H * 0.44);
    }

    // 7) FULL FINAL RESULTS OVERLAY (1위 ~ 꼴등 전체 순위·기록 포함! Recorded for 3.8s after last racer finishes!)
    if (hud.phase === 'result' && hud.result.open) {
      ctx.fillStyle = 'rgba(4, 10, 22, 0.80)';
      ctx.fillRect(0, 52, W, H - 52);

      const pw = Math.min(980, W - 80);
      const ph = H - 104;
      const px = (W - pw) * 0.5;
      const py = 72;

      ctx.fillStyle = 'rgba(10, 20, 38, 0.96)';
      ctx.strokeStyle = '#ffdf46';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 20);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#53f6e2';
      ctx.font = '800 14px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.fillText(`${hud.result.summary}  ·  ${hud.result.pickTitle}`, W * 0.5, py + 32);

      ctx.fillStyle = '#ffdf46';
      ctx.font = '900 30px "Pretendard", "Malgun Gothic", sans-serif';
      ctx.fillText(`🏆 ${hud.result.prizes || '완주 결과'}`, W * 0.5, py + 72);

      if (hud.result.photoResult) {
        ctx.fillStyle = '#ff7b9c';
        ctx.font = '800 13px "Pretendard", sans-serif';
        ctx.fillText(hud.result.photoResult, W * 0.5, py + 102);
      }

      // Render ALL racers from 1st to Last Place (꼴등) neatly in 1, 2, or 4 columns!
      const rows = hud.result.rows;
      const n = rows.length;
      const cols = n <= 8 ? 1 : n <= 16 ? 2 : 4;
      const perCol = Math.ceil(n / cols);
      const colW = (pw - 56) / cols;
      const startY = py + 124;
      const availH = ph - 144;
      const rH = Math.min(46, Math.max(24, availH / Math.max(1, perCol)));

      rows.forEach((r, idx) => {
        const cIdx = Math.floor(idx / perCol);
        const rIdx = idx % perCol;
        const x0 = px + 28 + cIdx * colW;
        const y0 = startY + rIdx * rH;
        const isLast = idx === n - 1 && n > 1;
        const isFirst = idx === 0;

        ctx.fillStyle = r.isPrize
          ? 'rgba(255, 223, 70, 0.16)'
          : isLast
            ? 'rgba(255, 78, 120, 0.18)'
            : 'rgba(255, 255, 255, 0.05)';
        ctx.beginPath();
        ctx.roundRect(x0 + 4, y0 + 2, colW - 8, rH - 4, 8);
        ctx.fill();

        const midY = y0 + rH * 0.5;
        ctx.textAlign = 'left';
        ctx.font = `900 ${cols >= 4 ? 12 : 14}px "Pretendard", sans-serif`;
        ctx.fillStyle = isFirst ? '#ffdf46' : isLast ? '#ff6e8c' : '#8cb0d4';
        ctx.fillText(isLast ? `${idx + 1}위(꼴등)` : `${idx + 1}위`, x0 + 12, midY);

        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(x0 + (cols >= 4 ? 76 : 92), midY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${cols >= 4 ? 12 : 14}px "Pretendard", "Malgun Gothic", sans-serif`;
        ctx.fillText(r.name.slice(0, cols >= 4 ? 7 : 12), x0 + (cols >= 4 ? 88 : 106), midY);

        ctx.textAlign = 'right';
        ctx.fillStyle = r.isFinished ? '#53f6e2' : '#ffae52';
        ctx.font = `700 ${cols >= 4 ? 11 : 13}px "Consolas", monospace`;
        ctx.fillText(r.isFinished ? `${r.done.toFixed(2)}초` : `${r.progress}% 종료`, x0 + colW - 14, midY);
      });
    }

    ctx.restore();
  }

  public stop() {
    if (!this.state.active || !this.mediaRecorder) return;
    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    this.state.active = false;
    this.onChange();
  }

  private finalize(mimeType: string) {
    if (this.stream) {
      for (const t of this.stream.getVideoTracks()) t.stop();
      this.stream = null;
    }
    if (!this.chunks.length) return;
    const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
    if (this.state.clipUrl) URL.revokeObjectURL(this.state.clipUrl);
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    this.state.clipUrl = URL.createObjectURL(blob);
    this.state.clipName = `teslarider-race-${stamp}.${ext}`;
    this.state.hasClip = true;
    this.state.status = `녹화 완료 · 전체 UI/꼴등 포함 (${(blob.size / 1024 / 1024).toFixed(1)} MB)`;
    this.state.showPanel = true;
    this.onChange();
    this.download();
  }

  public download() {
    if (!this.state.clipUrl) return;
    const a = document.createElement('a');
    a.href = this.state.clipUrl;
    a.download = this.state.clipName || 'teslarider-race.mp4';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  public closePanel() {
    this.state.showPanel = false;
    this.onChange();
  }

  public openPanel() {
    this.state.showPanel = true;
    this.onChange();
  }
}
