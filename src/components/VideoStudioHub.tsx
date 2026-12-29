import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Film,
  KeyRound,
  Play,
  Share2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  FEATURED_LORD_SHIVA_VIDEO,
  VIDEO_PRESETS,
  buildLocalStoryboard,
  renderInstantMotionTeaser,
  type RenderedMotionVideo,
  type VideoAspectRatio,
  type VideoDurationSeconds,
  type VideoPreset,
  type VideoResolution,
  type VideoStoryboard,
} from '../services/videoStudio';

interface VideoStudioHubProps {
  onFetchStoryboard: (params: {
    topic: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: VideoDurationSeconds;
    geminiApiKey?: string;
  }) => Promise<VideoStoryboard>;
  onGenerateNativeAiVideo: (params: {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: VideoDurationSeconds;
    resolution: VideoResolution;
    extensionPrompts: string[];
    geminiApiKey?: string;
  }) => Promise<{ blob: Blob; fileName: string; model: string; interactionId?: string }>;
  onCopyWithFeedback: (key: string, text: string) => Promise<void>;
  copiedKey: string | null;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function VideoStudioHub({
  onFetchStoryboard,
  onGenerateNativeAiVideo,
  onCopyWithFeedback,
  copiedKey,
  onNotify,
}: VideoStudioHubProps) {
  const [topic, setTopic] = useState(VIDEO_PRESETS[0].topic);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [durationSeconds, setDurationSeconds] = useState<VideoDurationSeconds>(30);
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [sessionGeminiKey, setSessionGeminiKey] = useState('');

  const [storyboard, setStoryboard] = useState<VideoStoryboard>(() =>
    buildLocalStoryboard(VIDEO_PRESETS[0].topic, '16:9', 30, 'golden_ayodhya')
  );
  const [buildingStoryboard, setBuildingStoryboard] = useState(false);

  // Instant $0 Motion Teaser Renderer state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderingInstant, setRenderingInstant] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderSceneIdx, setRenderSceneIdx] = useState(0);
  const [instantVideo, setInstantVideo] = useState<RenderedMotionVideo | null>(null);

  // Native gemini-omni-1.2-flash Video Generator state
  const [generatingNative, setGeneratingNative] = useState(false);
  const [nativeVideoUrl, setNativeVideoUrl] = useState<string | null>(null);
  const [nativeVideoBlob, setNativeVideoBlob] = useState<Blob | null>(null);
  const [nativeFileName, setNativeFileName] = useState('personal_os_ai_video.mp4');
  const [nativeMetaLabel, setNativeMetaLabel] = useState('');

  useEffect(() => {
    return () => {
      if (instantVideo?.url) URL.revokeObjectURL(instantVideo.url);
    };
  }, [instantVideo]);

  useEffect(() => {
    return () => {
      if (nativeVideoUrl) URL.revokeObjectURL(nativeVideoUrl);
    };
  }, [nativeVideoUrl]);

  function handleSelectPreset(preset: VideoPreset) {
    setTopic(preset.topic);
    setAspectRatio(preset.aspectRatio);
    setDurationSeconds(preset.durationSeconds);
    setStoryboard(
      buildLocalStoryboard(preset.topic, preset.aspectRatio, preset.durationSeconds, preset.theme)
    );
  }

  async function handleBuildStoryboard() {
    if (!topic.trim()) return;
    setBuildingStoryboard(true);
    try {
      const next = await onFetchStoryboard({
        topic: topic.trim(),
        aspectRatio,
        durationSeconds,
        geminiApiKey: sessionGeminiKey.trim() || undefined,
      });
      setStoryboard(next);
      onNotify(
        `Built ${next.scenes.length}-scene ${next.durationSeconds}s YouTube storyboard (${next.aspectRatio}).`
      );
    } catch {
      const fallback = buildLocalStoryboard(topic.trim(), aspectRatio, durationSeconds);
      setStoryboard(fallback);
      onNotify(`Prepared ${fallback.durationSeconds}s storyboard & Google Flow prompts locally.`);
    } finally {
      setBuildingStoryboard(false);
    }
  }

  async function handleRenderInstantTeaser() {
    if (!canvasRef.current || renderingInstant) return;
    const activeBoard =
      storyboard.topic.trim() === topic.trim() &&
      storyboard.aspectRatio === aspectRatio &&
      storyboard.durationSeconds === durationSeconds
        ? storyboard
        : buildLocalStoryboard(topic.trim(), aspectRatio, durationSeconds);

    setStoryboard(activeBoard);
    setRenderingInstant(true);
    setRenderPct(0);
    setRenderSceneIdx(0);

    try {
      const rendered = await renderInstantMotionTeaser(
        activeBoard,
        canvasRef.current,
        (pct, idx) => {
          setRenderPct(pct);
          setRenderSceneIdx(idx);
        }
      );
      setInstantVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return rendered;
      });
      onNotify(
        `Rendered ${rendered.durationSeconds}s ${activeBoard.aspectRatio} teaser (${(rendered.blob.size / (1024 * 1024)).toFixed(1)} MB) — ready to download or share to YouTube!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setRenderingInstant(false);
    }
  }

  async function handleGenerateNativeOmniVideo() {
    if (generatingNative) return;
    const activeBoard =
      storyboard.topic.trim() === topic.trim() &&
      storyboard.aspectRatio === aspectRatio &&
      storyboard.durationSeconds === durationSeconds
        ? storyboard
        : buildLocalStoryboard(topic.trim(), aspectRatio, durationSeconds);
    setStoryboard(activeBoard);

    setGeneratingNative(true);
    try {
      const result = await onGenerateNativeAiVideo({
        prompt: activeBoard.combinedOmniPrompt,
        aspectRatio,
        durationSeconds,
        resolution,
        extensionPrompts: activeBoard.extensionPrompts,
        geminiApiKey: sessionGeminiKey.trim() || undefined,
      });
      const objectUrl = URL.createObjectURL(result.blob);
      setNativeVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      setNativeVideoBlob(result.blob);
      setNativeFileName(result.fileName);
      setNativeMetaLabel(
        `${result.model} • ${durationSeconds}s • ${aspectRatio} • ${resolution}${
          result.interactionId ? ` • ID ${result.interactionId.slice(0, 10)}` : ''
        }`
      );
      onNotify(`Generated native AI MP4 via ${result.model} — ready to save & upload to YouTube!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setGeneratingNative(false);
    }
  }

  async function handleShareMobileVideo(blob: Blob, fileName: string, title: string) {
    try {
      const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title,
          text: storyboard.youtubeDescription,
          files: [file],
        });
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    }

    // Standard download fallback
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Downloaded ${fileName} — open the YouTube app to upload directly from your gallery.`);
  }

  const allFlowPromptsText = storyboard.scenes
    .map((s) => `[Scene ${s.index} | ${s.timeWindow} | ${s.headline}]\n${s.flowPrompt}`)
    .join('\n\n');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            YouTube Video Studio
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Generate YouTube (16:9) & YouTube Shorts (9:16) teasers directly inside Personal OS on web & mobile — choose the $0 instant mobile renderer, Google Flow prompt pack, or native <code className="rounded bg-slate-900 px-1 text-sky-300">gemini-omni-1.2-flash</code> AI video.
          </p>
        </div>

        <a
          href="https://flow.google.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-500/50 hover:text-white"
        >
          <span>Open Google Flow</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Featured Delivered Teaser: 30-Second Lord Shiva HD MP4 */}
      <section className="overflow-hidden rounded-2xl border border-amber-500/35 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Clapperboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                {FEATURED_LORD_SHIVA_VIDEO.title}
              </h3>
              <p className="text-xs text-slate-400">
                {FEATURED_LORD_SHIVA_VIDEO.durationLabel} • {FEATURED_LORD_SHIVA_VIDEO.aspectLabel} • AI Keyframes + Cosmic Om Soundtrack
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={FEATURED_LORD_SHIVA_VIDEO.videoUrl}
              download="lord_shiva_teaser_30s.mp4"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download MP4 for YouTube</span>
            </a>
            <button
              type="button"
              onClick={() =>
                void onCopyWithFeedback(
                  'shiva_yt_meta',
                  `${FEATURED_LORD_SHIVA_VIDEO.youtubeTitle}\n\n${FEATURED_LORD_SHIVA_VIDEO.youtubeDescription}`
                )
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'shiva_yt_meta' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Copy YouTube Title & Tags</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-black">
          <video
            controls
            playsInline
            width={1280}
            height={720}
            poster={FEATURED_LORD_SHIVA_VIDEO.posterUrl}
            preload="metadata"
            className="aspect-video w-full object-contain"
          >
            <source src={FEATURED_LORD_SHIVA_VIDEO.videoUrl} type="video/mp4" />
          </video>
        </div>
      </section>

      {/* Create New Teaser (e.g., Lord Rama or any custom prompt) */}
      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-white">
              Generate a New YouTube Teaser (Mobile & Web)
            </h3>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            $0 Starter Tier Friendly
          </span>
        </div>

        {/* Starter Presets */}
        <div className="flex flex-wrap gap-2">
          {VIDEO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              className="cursor-pointer rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-900"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="space-y-1 md:col-span-4">
            <label htmlFor="video-topic-prompt" className="text-xs font-medium text-slate-300">
              Video Prompt / Subject (try &ldquo;Lord Rama&rdquo;, &ldquo;Hanuman Chalisa Dawn&rdquo;, or your channel topic)
            </label>
            <textarea
              id="video-topic-prompt"
              rows={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={600}
              placeholder="Generate a 30-second cinematic teaser of Lord Rama in golden Ayodhya..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="video-aspect" className="text-xs font-medium text-slate-300">
              YouTube Format
            </label>
            <select
              id="video-aspect"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="16:9">16:9 Widescreen YouTube</option>
              <option value="9:16">9:16 YouTube Shorts</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="video-duration" className="text-xs font-medium text-slate-300">
              Duration
            </label>
            <select
              id="video-duration"
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value) as VideoDurationSeconds)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value={10}>10 seconds (Quick Hook)</option>
              <option value={15}>15 seconds (Single Omni Clip)</option>
              <option value={30}>30 seconds (Full Teaser)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="video-resolution" className="text-xs font-medium text-slate-300">
              Native AI Resolution
            </label>
            <select
              id="video-resolution"
              value={resolution}
              onChange={(e) => setResolution(e.target.value as VideoResolution)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="720p">720p HD (Fast)</option>
              <option value="1080p">1080p Full HD</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void handleBuildStoryboard()}
              disabled={buildingStoryboard || !topic.trim()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>{buildingStoryboard ? 'Drafting...' : 'Refresh Storyboard'}</span>
            </button>
          </div>
        </div>

        {/* Dual Engine Action Panel */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Engine A: $0 Instant Phone Motion Teaser */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                Engine 1 • $0 Instant On-Device Renderer (No API Key Needed)
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Renders all 4 storyboard scenes with animated sacred geometry, golden embers, temple/mountain silhouettes, titles, and a synthesized cosmic soundtrack right inside your phone browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRenderInstantTeaser()}
              disabled={renderingInstant || !topic.trim()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>
                {renderingInstant
                  ? `Rendering Scene ${renderSceneIdx + 1}/4 (${renderPct}%)...`
                  : `Render ${durationSeconds}s Instant Teaser Now`}
              </span>
            </button>
          </div>

          {/* Engine B: Native Gemini Omni 1.2 Flash AI Video */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-indigo-500/35 bg-indigo-500/5 p-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Engine 2 • Native AI Video (<code className="font-mono">gemini-omni-1.2-flash</code>)
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                Generates true full-motion AI video + native audio (15s clip or chained 30s extension) via Google&apos;s official Interactions API. Your key stays in memory for this session only — never saved to Firestore or disk.
              </p>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="password"
                  value={sessionGeminiKey}
                  onChange={(e) => setSessionGeminiKey(e.target.value)}
                  placeholder="Optional session Gemini API Key (from aistudio.google.com)"
                  aria-label="Optional session-only Gemini API key"
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateNativeOmniVideo()}
              disabled={generatingNative || !topic.trim()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              <span>
                {generatingNative
                  ? 'Generating Native AI MP4 (30–120s)...'
                  : `Generate Native ${durationSeconds}s AI MP4`}
              </span>
            </button>
          </div>
        </div>

        {/* Live Render Canvas & Progress (shown while rendering) */}
        <div className={renderingInstant ? 'space-y-2' : 'hidden'}>
          <div className="flex items-center justify-between text-xs text-sky-300">
            <span>
              Live recording Scene {renderSceneIdx + 1} of {storyboard.scenes.length}...
            </span>
            <span className="font-semibold">{renderPct}%</span>
          </div>
          <progress
            max={100}
            value={renderPct}
            aria-label="Video render progress"
            className="os-progress w-full"
          />
          <canvas
            ref={canvasRef}
            className={`mx-auto rounded-xl border border-slate-800 bg-black ${
              aspectRatio === '9:16' ? 'max-h-[420px] aspect-[9/16]' : 'w-full max-w-2xl aspect-video'
            }`}
          />
        </div>

        {/* Instant Rendered Output Player */}
        {instantVideo && !renderingInstant && (
          <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-emerald-200">
                  Instant Teaser Ready ({instantVideo.durationSeconds}s • {instantVideo.width}×{instantVideo.height})
                </p>
                <p className="text-xs text-slate-400">
                  {instantVideo.fileName} • {(instantVideo.blob.size / (1024 * 1024)).toFixed(1)} MB
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={instantVideo.url}
                  download={instantVideo.fileName}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Video</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleShareMobileVideo(
                      instantVideo.blob,
                      instantVideo.fileName,
                      storyboard.youtubeTitle
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-slate-900"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share to Phone / YouTube</span>
                </button>
              </div>
            </div>

            <video
              controls
              playsInline
              width={instantVideo.width}
              height={instantVideo.height}
              src={instantVideo.url}
              className={`mx-auto rounded-xl border border-slate-800 bg-black ${
                aspectRatio === '9:16' ? 'max-h-[480px] aspect-[9/16]' : 'w-full aspect-video'
              }`}
            />
          </div>
        )}

        {/* Native AI MP4 Output Player */}
        {nativeVideoUrl && nativeVideoBlob && (
          <div className="space-y-3 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-indigo-100">
                  Native AI MP4 Generated
                </p>
                <p className="text-xs text-slate-300">{nativeMetaLabel}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={nativeVideoUrl}
                  download={nativeFileName}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download MP4</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleShareMobileVideo(
                      nativeVideoBlob,
                      nativeFileName,
                      storyboard.youtubeTitle
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-indigo-200 hover:bg-slate-900"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share to YouTube</span>
                </button>
              </div>
            </div>

            <video
              controls
              playsInline
              width={aspectRatio === '9:16' ? 720 : 1280}
              height={aspectRatio === '9:16' ? 1280 : 720}
              src={nativeVideoUrl}
              className={`mx-auto rounded-xl border border-slate-800 bg-black ${
                aspectRatio === '9:16' ? 'max-h-[480px] aspect-[9/16]' : 'w-full aspect-video'
              }`}
            />
          </div>
        )}
      </section>

      {/* Director Storyboard, Google Flow Prompts & YouTube Upload Metadata */}
      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              4-Scene Storyboard, Google Flow Prompts & YouTube SEO Kit
            </h3>
            <p className="text-xs text-slate-400">
              Google Flow currently has no public REST API — paste these scene prompts directly into{' '}
              <span className="text-slate-200">flow.google.com</span> or run them automatically with Engine 2 above.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onCopyWithFeedback('flow_prompts', allFlowPromptsText)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'flow_prompts' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Copy All 4 Flow Prompts</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void onCopyWithFeedback(
                  'yt_seo',
                  `${storyboard.youtubeTitle}\n\n${storyboard.youtubeDescription}`
                )
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copiedKey === 'yt_seo' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Copy YouTube Metadata</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
          <p className="font-semibold text-white">YouTube Title: {storyboard.youtubeTitle}</p>
          <p className="mt-1 whitespace-pre-line text-slate-400">{storyboard.youtubeDescription}</p>
          <p className="mt-2 text-sky-300">{storyboard.youtubeTags.join(' ')}</p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {storyboard.scenes.map((scene) => (
            <div
              key={scene.index}
              className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                  Scene {scene.index} • {scene.timeWindow}
                </span>
                <button
                  type="button"
                  onClick={() => void onCopyWithFeedback(`scene_${scene.index}`, scene.flowPrompt)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                >
                  {copiedKey === `scene_${scene.index}` ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>Copy Prompt</span>
                </button>
              </div>
              <p className="text-sm font-semibold text-white">{scene.headline}</p>
              <p className="text-xs text-amber-300/90">{scene.subtitle}</p>
              <p className="text-xs leading-relaxed text-slate-400">{scene.flowPrompt}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
