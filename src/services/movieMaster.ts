import type { CinemaVisualStyle, FilmShot } from './cinemaPipeline';
import type { RenderedMotionVideo } from './videoStudio';

interface StyleLook {
  sky: [string, string, string];
  ridge: [string, string, string];
  glow: string;
  letterbox: number;
  grain: number;
  snow: boolean;
}

const LOOKS: Record<CinemaVisualStyle, StyleLook> = {
  pixar_3d: { sky: ['#ffb36b', '#f27a6c', '#3b2a63'], ridge: ['#6b4a7a', '#43305f', '#241a3f'], glow: 'rgba(255,214,140,0.9)', letterbox: 0.07, grain: 0.02, snow: true },
  imax_70mm: { sky: ['#7fb2e6', '#d9b48a', '#2b3a55'], ridge: ['#4c5c74', '#2f3c52', '#151c2b'], glow: 'rgba(255,236,200,0.85)', letterbox: 0, grain: 0.06, snow: true },
  ultra_dolby_8k: { sky: ['#0a2a6b', '#e08a3c', '#07101f'], ridge: ['#33405a', '#1b2438', '#070b14'], glow: 'rgba(255,190,90,1)', letterbox: 0.075, grain: 0.012, snow: true },
  arcane_stylized: { sky: ['#12324a', '#b2386a', '#1a1038'], ridge: ['#5a2d6e', '#34184f', '#150a2a'], glow: 'rgba(0,255,210,0.7)', letterbox: 0.07, grain: 0.04, snow: false },
  shinkai_anime: { sky: ['#4fb3ff', '#ffd1e6', '#fff1c9'], ridge: ['#5c86c8', '#38599a', '#1e3568'], glow: 'rgba(255,255,255,0.9)', letterbox: 0.05, grain: 0.0, snow: true },
  natgeo_8k_doc: { sky: ['#9ccbea', '#f1d7a8', '#6f5b44'], ridge: ['#8a7a63', '#5c4e3c', '#2c241a'], glow: 'rgba(255,240,205,0.8)', letterbox: 0, grain: 0.03, snow: true },
};

export interface MovieMasterInput {
  title: string;
  shots: FilmShot[];
  cinemaStyle?: CinemaVisualStyle;
  certifiedLabel?: string;
}

function ridgeY(x: number, seed: number, amp: number): number {
  return (
    Math.sin(x * 0.004 + seed) * amp +
    Math.sin(x * 0.011 + seed * 2.3) * amp * 0.45 +
    Math.sin(x * 0.027 + seed * 4.1) * amp * 0.18
  );
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Renders the whole blueprint (or one shot) to a real downloadable video in the browser
 * ($0, no API key): animated style-graded landscape, camera push, title cards, subtitles,
 * and a score with fade-in/out and ducking under dialogue. Real-time recording.
 */
export async function renderBlueprintMovieMaster(
  input: MovieMasterInput,
  canvas: HTMLCanvasElement,
  onProgress?: (percent: number, shotNumber: number) => void
): Promise<RenderedMotionVideo> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('This browser cannot record video (MediaRecorder). Use Chrome, Edge, or Safari 16+.');
  }
  const shots = input.shots.length ? input.shots : [];
  if (!shots.length) throw new Error('No shots to render.');
  const look = LOOKS[input.cinemaStyle || 'pixar_3d'] || LOOKS.pixar_3d;
  const width = 1280;
  const height = 720;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas.');

  const starts: number[] = [];
  let totalSec = 0;
  for (const s of shots) {
    starts.push(totalSec);
    totalSec += Math.max(2, s.durationSeconds);
  }
  const totalMs = totalSec * 1000;

  const mimes = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mime = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const videoStream = canvas.captureStream(24);
  let stream: MediaStream = videoStream;
  let audioCtx: AudioContext | null = null;

  try {
    const Ctor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      const dest = audioCtx.createMediaStreamDestination();
      const master = audioCtx.createGain();
      const t0 = audioCtx.currentTime;
      // Score bus: fade-in, sidechain-style ducking under dialogue, fade-out
      master.gain.setValueAtTime(0.001, t0);
      master.gain.linearRampToValueAtTime(0.34, t0 + 1.8);
      shots.forEach((s, i) => {
        if (s.dialogues.length) {
          const a = t0 + starts[i] + 0.4;
          const b = t0 + starts[i] + Math.max(2, s.durationSeconds) - 0.4;
          master.gain.setValueAtTime(0.34, a);
          master.gain.linearRampToValueAtTime(0.13, a + 0.11);
          master.gain.setValueAtTime(0.13, b);
          master.gain.linearRampToValueAtTime(0.34, b + 0.58);
        }
      });
      master.gain.setValueAtTime(0.34, t0 + Math.max(2, totalSec - 2.2));
      master.gain.linearRampToValueAtTime(0.001, t0 + totalSec);
      master.connect(dest);
      const chord = [110, 164.81, 220, 277.18, 329.63];
      chord.forEach((f, i) => {
        const osc = audioCtx!.createOscillator();
        const g = audioCtx!.createGain();
        const lfo = audioCtx!.createOscillator();
        const lfoG = audioCtx!.createGain();
        osc.type = i % 2 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        g.gain.value = 0.16 / (i + 1.2);
        lfo.frequency.value = 0.08 + i * 0.03;
        lfoG.gain.value = 0.03;
        lfo.connect(lfoG);
        lfoG.connect(g.gain);
        osc.connect(g);
        g.connect(master);
        osc.start(t0);
        lfo.start(t0);
        osc.stop(t0 + totalSec + 0.2);
        lfo.stop(t0 + totalSec + 0.2);
      });
      shots.forEach((_, i) => {
        const t = t0 + starts[i] + 0.1;
        const bell = audioCtx!.createOscillator();
        const bg = audioCtx!.createGain();
        bell.frequency.value = 440 * (i % 2 ? 1.5 : 1);
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(0.1, t + 0.04);
        bg.gain.exponentialRampToValueAtTime(0.0008, t + 2);
        bell.connect(bg);
        bg.connect(master);
        bell.start(t);
        bell.stop(t + 2.1);
      });
      stream = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    }
  } catch {
    stream = videoStream;
  }

  const chunks: BlobPart[] = [];
  const recorder = mime
    ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 })
    : new MediaRecorder(stream);
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Video encoder error.'));
  });

  const particles = Array.from({ length: 60 }, (_, i) => ({
    x: ((i * 173.7) % 1000) / 1000,
    y: ((i * 319.3) % 1000) / 1000,
    v: 0.01 + ((i * 37) % 100) / 3000,
    r: 1 + ((i * 19) % 3),
  }));

  recorder.start(250);
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const frame = (now: number) => {
      const ms = Math.min(now - t0, totalMs);
      const sec = ms / 1000;
      let idx = shots.length - 1;
      for (let i = 0; i < shots.length; i++) {
        if (sec < starts[i] + Math.max(2, shots[i].durationSeconds)) {
          idx = i;
          break;
        }
      }
      const shot = shots[idx];
      const dur = Math.max(2, shot.durationSeconds);
      const p = Math.min(1, (sec - starts[idx]) / dur);
      const zoom = 1 + p * 0.08;

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-width / 2, -height / 2);

      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, look.sky[0]);
      sky.addColorStop(0.55, look.sky[1]);
      sky.addColorStop(1, look.sky[2]);
      ctx.fillStyle = sky;
      ctx.fillRect(-60, -60, width + 120, height + 120);

      const sx = width * (0.3 + 0.4 * ((idx * 0.37) % 1));
      const sy = height * 0.42;
      const rad = ctx.createRadialGradient(sx, sy, 10, sx, sy, height * 0.55);
      rad.addColorStop(0, look.glow);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);

      for (let layer = 0; layer < 3; layer++) {
        const base = height * (0.55 + layer * 0.12);
        const amp = 70 - layer * 15;
        const drift = sec * (6 + layer * 14) + idx * 400;
        ctx.beginPath();
        ctx.moveTo(-60, height + 60);
        for (let x = -60; x <= width + 60; x += 8) ctx.lineTo(x, base + ridgeY(x + drift, layer * 3 + idx, amp));
        ctx.lineTo(width + 60, height + 60);
        ctx.closePath();
        ctx.fillStyle = look.ridge[layer];
        ctx.fill();
        if (look.snow && layer === 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let x = -60; x <= width + 60; x += 8) {
            const y = base + ridgeY(x + drift, idx, amp);
            if (x === -60) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (const pt of particles) {
        const py = (pt.y - sec * pt.v + 10) % 1;
        ctx.beginPath();
        ctx.arc(pt.x * width + Math.sin(sec + pt.x * 9) * 12, py * height, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (look.grain > 0) {
        ctx.fillStyle = `rgba(255,255,255,${look.grain})`;
        for (let g = 0; g < 70; g++) ctx.fillRect(Math.random() * width, Math.random() * height, 2, 2);
      }
      const vig = ctx.createRadialGradient(width / 2, height / 2, height * 0.4, width / 2, height / 2, height * 0.95);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      const bar = height * look.letterbox;
      if (bar > 0) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, bar);
        ctx.fillRect(0, height - bar, width, bar);
      }

      ctx.textAlign = 'center';
      if (idx === 0 && sec < 3.2) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(1, sec) * Math.min(1, 3.2 - sec)})`;
        ctx.font = '700 46px Georgia, serif';
        ctx.fillText(input.title.slice(0, 48), width / 2, height * 0.45);
        if (input.certifiedLabel) {
          ctx.font = '600 18px sans-serif';
          ctx.fillText(input.certifiedLabel, width / 2, height * 0.45 + 40);
        }
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '600 18px sans-serif';
      ctx.fillText(`Shot ${shot.shotNumber} — ${shot.title}`.slice(0, 70), 36, height - bar - 22);

      if (shot.dialogues.length) {
        const per = dur / shot.dialogues.length;
        const di = Math.min(shot.dialogues.length - 1, Math.floor((p * dur) / per));
        const line = shot.dialogues[di];
        ctx.textAlign = 'center';
        ctx.font = '600 26px sans-serif';
        const lines = wrap(ctx, `${line.text}`, width * 0.78);
        lines.forEach((ln, li) => {
          const y = height - bar - 80 - (lines.length - 1 - li) * 34;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.fillRect(width / 2 - ctx.measureText(ln).width / 2 - 10, y - 26, ctx.measureText(ln).width + 20, 34);
          ctx.fillStyle = '#fff';
          ctx.fillText(ln, width / 2, y);
        });
      }

      const fade = Math.min(1, sec / 0.8, (totalSec - sec) / 0.8);
      if (fade < 1) {
        ctx.fillStyle = `rgba(0,0,0,${1 - Math.max(0, fade)})`;
        ctx.fillRect(0, 0, width, height);
      }
      onProgress?.(Math.round((ms / totalMs) * 100), shot.shotNumber);
      if (ms >= totalMs) resolve();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  await new Promise((r) => setTimeout(r, 300));
  recorder.stop();
  await stopped;
  if (audioCtx) void audioCtx.close().catch(() => undefined);
  videoStream.getTracks().forEach((t) => t.stop());

  const outMime = recorder.mimeType || mime || 'video/webm';
  const ext: 'mp4' | 'webm' = outMime.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(chunks, { type: outMime });
  const safe = input.title.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 50) || 'aurelia_film';
  return {
    blob,
    url: URL.createObjectURL(blob),
    mimeType: outMime,
    fileExtension: ext,
    fileName: `${safe}.${ext}`,
    durationSeconds: totalSec,
    width,
    height,
  };
}
