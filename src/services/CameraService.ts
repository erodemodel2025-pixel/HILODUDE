export interface MediaCheckResult {
  stream: MediaStream | null;
  hasVideo: boolean;
  hasAudio: boolean;
  errorName: string | null;
  friendlyMessage: string;
  isIframeBlocked: boolean;
}

export function isInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function queryPermissionState(name: 'camera' | 'microphone'): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    if (!navigator.permissions || !navigator.permissions.query) return 'unknown';
    const res = await navigator.permissions.query({ name: name as PermissionName });
    return res.state;
  } catch {
    return 'unknown';
  }
}

export function mapMediaError(err: unknown): { errorName: string; friendlyMessage: string; isIframeBlocked: boolean } {
  const name = (err as { name?: string })?.name || 'Error';
  const iframe = isInIframe();
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        errorName: name,
        isIframeBlocked: iframe,
        friendlyMessage: iframe
          ? 'Your browser blocked camera/mic inside this preview frame. Click "Open in New Tab" below, or tap the lock icon beside the address bar to allow access.'
          : 'Camera or microphone access was denied. Click the lock/tune icon next to the website address, set Camera & Microphone to Allow, then click Retry.',
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        errorName: name,
        isIframeBlocked: false,
        friendlyMessage: 'No camera or microphone was found on this device. Connect a headset or continue in Typed Answer mode.',
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        errorName: name,
        isIframeBlocked: false,
        friendlyMessage: 'Another app (like Zoom, Meet, or a second browser tab) is using your camera or mic right now. Close it and click Retry.',
      };
    case 'OverconstrainedError':
      return {
        errorName: name,
        isIframeBlocked: false,
        friendlyMessage: 'Your camera did not support the requested resolution. Retrying with standard settings should fix this.',
      };
    case 'SecurityError':
      return {
        errorName: name,
        isIframeBlocked: iframe,
        friendlyMessage: 'This browser requires a secure HTTPS page (or top-level tab) for camera & microphone access.',
      };
    default:
      return {
        errorName: name,
        isIframeBlocked: iframe,
        friendlyMessage: 'Could not start camera & microphone. You can retry, use Mic-only mode, or continue with Typed Answers.',
      };
  }
}

// IMPORTANT: Call ONLY inside an explicit user button click handler!
export async function requestMediaWithFallback(): Promise<MediaCheckResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: null,
      hasVideo: false,
      hasAudio: false,
      errorName: 'Unsupported',
      isIframeBlocked: isInIframe(),
      friendlyMessage: 'This browser does not support camera/mic capture. You can still practise using Typed Answers.',
    };
  }

  // Attempt 1: video + audio (soft constraints)
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    return { stream, hasVideo: stream.getVideoTracks().length > 0, hasAudio: stream.getAudioTracks().length > 0, errorName: null, friendlyMessage: '', isIframeBlocked: false };
  } catch (err1) {
    const e1Name = (err1 as { name?: string })?.name || '';
    // Attempt 2: plain video: true, audio: true if Overconstrained
    if (e1Name === 'OverconstrainedError') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        return { stream, hasVideo: true, hasAudio: true, errorName: null, friendlyMessage: '', isIframeBlocked: false };
      } catch {
        // fall through to audio only
      }
    }
    // Attempt 3: audio-only fallback
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mapped = mapMediaError(err1);
      return {
        stream: audioStream,
        hasVideo: false,
        hasAudio: true,
        errorName: mapped.errorName,
        friendlyMessage: 'Microphone is ready! Camera was unavailable, so you can continue in Audio-Only mode.',
        isIframeBlocked: mapped.isIframeBlocked,
      };
    } catch (err2) {
      const mapped = mapMediaError(err2);
      return {
        stream: null,
        hasVideo: false,
        hasAudio: false,
        errorName: mapped.errorName,
        friendlyMessage: mapped.friendlyMessage,
        isIframeBlocked: mapped.isIframeBlocked,
      };
    }
  }
}

export function stopStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((t) => {
    try {
      t.stop();
    } catch {
      // ignore
    }
  });
}

export function captureVideoFrameBase64(videoEl: HTMLVideoElement | null): string | null {
  if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return null;
  try {
    const canvas = document.createElement('canvas');
    const maxW = 360;
    const scale = Math.min(1, maxW / videoEl.videoWidth);
    canvas.width = Math.round(videoEl.videoWidth * scale);
    canvas.height = Math.round(videoEl.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.6);
  } catch {
    return null;
  }
}

export function playTestChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
    window.setTimeout(() => void ctx.close(), 500);
  } catch {
    // ignore
  }
}

export class MicVolumeMonitor {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private raf = 0;
  private lastPeak = 0;

  start(
    stream: MediaStream,
    onVolume: (level0to1: number, isPeak: boolean) => void
  ): void {
    this.stop();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const src = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      src.connect(this.analyser);
      this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      const loop = () => {
        if (!this.analyser || !this.data) return;
        this.analyser.getByteTimeDomainData(this.data);
        let sum = 0;
        for (let i = 0; i < this.data.length; i++) {
          const v = (this.data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / this.data.length);
        const level = Math.min(1, rms * 4.5);
        const now = performance.now();
        const isPeak = level > 0.34 && now - this.lastPeak > 900;
        if (isPeak) this.lastPeak = now;
        onVolume(level, isPeak);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    } catch {
      // ignore audio context errors
    }
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.data = null;
  }
}
