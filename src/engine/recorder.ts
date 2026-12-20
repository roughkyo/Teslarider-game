import type { RecordingSnapshot } from '@/types/game';

export class RaceRecorder {
  private compositeCanvas: HTMLCanvasElement;
  private compositeCtx: CanvasRenderingContext2D;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;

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
        ? new MediaRecorder(this.stream, { mimeType, videoBitsPerSecond: 4_500_000 })
        : new MediaRecorder(this.stream);
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };
      this.mediaRecorder.onstop = () => this.finalize(mimeType);
      this.mediaRecorder.start(500);
      this.state.active = true;
      this.state.status = '경기 화면과 소리를 녹화 중입니다...';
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

  public captureComposite(world: HTMLCanvasElement, labels: HTMLCanvasElement, fx: HTMLCanvasElement) {
    if (!this.state.active) return;
    const w = this.compositeCanvas.width;
    const h = this.compositeCanvas.height;
    this.compositeCtx.fillStyle = '#040a16';
    this.compositeCtx.fillRect(0, 0, w, h);
    this.compositeCtx.drawImage(world, 0, 0, w, h);
    this.compositeCtx.drawImage(labels, 0, 0, w, h);
    this.compositeCtx.drawImage(fx, 0, 0, w, h);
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
    this.state.status = `녹화 완료 (${(blob.size / 1024 / 1024).toFixed(1)} MB)`;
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
