import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Film,
  Gauge,
  Globe,
  Mic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Users,
  Volume2,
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
import {
  CINEMA_PRESETS,
  GEMINI_TTS_VOICES,
  LiveDuckingPreviewPlayer,
  QUALITY_DIMENSION_META,
  SUPPORTED_VIDEO_LANGUAGES,
  VIDEO_QC_PLATFORM_BENCHMARKS,
  analyzeDialogueTiming,
  autoFitShotsTiming,
  buildLocalFilmBlueprint,
  computeProductionEstimate,
  resolveLanguageOption,
  type CinemaPreset,
  type DurationAdjustMode,
  type FeatureFilmBlueprint,
  type FilmResolution,
  type FilmShot,
  type FilmTargetMinutes,
  type LipSyncMode,
  type QualityLoopResult,
  type VideoQualityReport,
  CINEMA_STYLE_PRESETS,
  getCinemaStylePreset,
  type CinemaVisualStyle,
} from '../services/cinemaPipeline';
import { renderBlueprintMovieMaster } from '../services/movieMaster';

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
    durationSeconds: number;
    resolution: VideoResolution;
    extensionPrompts: string[];
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    geminiApiKey?: string;
  }) => Promise<{ blob: Blob; fileName: string; model: string; interactionId?: string }>;
  onFetchFilmBlueprint: (params: {
    idea: string;
    targetMinutes: FilmTargetMinutes;
    resolution: FilmResolution;
    languageCode?: string;
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    geminiApiKey?: string;
  }) => Promise<Partial<FeatureFilmBlueprint> | null>;
  onSynthesizeFilmTts: (params: {
    lines: Array<{ speaker: string; style: string; text: string }>;
    speakerVoices: Record<string, string>;
    languageName?: string;
    geminiApiKey?: string;
  }) => Promise<Blob>;
  onComposeFilmScore: (params: {
    prompt: string;
    geminiApiKey?: string;
  }) => Promise<Blob>;
  onEvaluateVideoQuality: (params: {
    target: 'lord_shiva_featured' | 'custom_prompt';
    prompt: string;
    resolution: FilmResolution | VideoResolution;
    passThreshold: number;
    cinemaStyle?: string;
    geminiApiKey?: string;
  }) => Promise<VideoQualityReport>;
  onRunQualityEnhanceLoop: (params: {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    resolution: VideoResolution;
    durationSeconds: 10 | 15;
    passThreshold: number;
    maxIterations: number;
    geminiApiKey?: string;
  }) => Promise<QualityLoopResult>;
  onCopyWithFeedback: (key: string, text: string) => Promise<void>;
  copiedKey: string | null;
  onNotify: (msg: string, isError?: boolean) => void;
}

type StudioWorkspaceMode = 'cinema' | 'teasers';
type CinemaStageTab = 'research' | 'characters' | 'storyboard' | 'assembly' | 'quality';

export function VideoStudioHub({
  onFetchStoryboard,
  onGenerateNativeAiVideo,
  onFetchFilmBlueprint,
  onSynthesizeFilmTts,
  onComposeFilmScore,
  onEvaluateVideoQuality,
  onCopyWithFeedback,
  copiedKey,
  onNotify,
}: VideoStudioHubProps) {
  const [studioMode, setStudioMode] = useState<StudioWorkspaceMode>('cinema');
  const [cinemaStage, setCinemaStage] = useState<CinemaStageTab>('storyboard');
  const [sessionGeminiKey] = useState('');
  const [cinemaStyle, setCinemaStyle] = useState<CinemaVisualStyle>('pixar_3d');
  const [renderingMaster, setRenderingMaster] = useState(false);
  const [masterProgress, setMasterProgress] = useState(0);
  const [certLog, setCertLog] = useState<Array<{ round: number; overall: number; min: number; passed: boolean }>>([]);

  // =========================================================================
  // FEATURE FILM PIPELINE STATE (Up to 30 Minutes — Pixar 3D Atelier)
  // =========================================================================
  const [filmIdea, setFilmIdea] = useState(CINEMA_PRESETS[0].idea);
  const [targetMinutes, setTargetMinutes] = useState<FilmTargetMinutes>(30);
  const [filmResolution, setFilmResolution] = useState<FilmResolution>('4k');
  const [selectedLangCode, setSelectedLangCode] = useState<string>('en-US');
  const [customLanguageName, setCustomLanguageName] = useState<string>('');
  const [lipSyncMode, setLipSyncMode] = useState<LipSyncMode>('native_omni_av');
  const [durationAdjustMode, setDurationAdjustMode] = useState<DurationAdjustMode>('auto_split_cuts');
  const [blueprint, setBlueprint] = useState<FeatureFilmBlueprint>(() =>
    buildLocalFilmBlueprint(CINEMA_PRESETS[0].idea, 30, '4k', {
      languageCode: 'en-US',
      languageName: 'English',
      lipSyncMode: 'native_omni_av',
      durationAdjustMode: 'auto_split_cuts',
    })
  );
  const [architectingFilm, setArchitectingFilm] = useState(false);

  const activeLanguage = useMemo(() => {
    if (selectedLangCode === 'custom') {
      return resolveLanguageOption(customLanguageName || 'English');
    }
    return resolveLanguageOption(selectedLangCode);
  }, [selectedLangCode, customLanguageName]);

  // Live $0 Audio Ducking Preview Player
  const duckPlayerRef = useRef<LiveDuckingPreviewPlayer | null>(null);
  const [playingDuckDemo, setPlayingDuckDemo] = useState(false);
  const [duckDemoStatus, setDuckDemoStatus] = useState<{
    phase: string;
    bgmLevelPct: number;
    activeShotIndex: number;
    activeLine: string;
  } | null>(null);

  // Live Gemini 3.8 TTS & Lyria 4 Audition URLs
  const [auditionBusyId, setAuditionBusyId] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [scoreAudioUrl, setScoreAudioUrl] = useState<string | null>(null);
  const [composingScore, setComposingScore] = useState(false);

  // =========================================================================
  // STUDIO QUALITY-GATE CRITIC & CLOSED-LOOP AUTO-ENHANCER STATE
  // =========================================================================
  const [qualityTarget, setQualityTarget] = useState<'lord_shiva_featured' | 'pilot_shot'>(
    'pilot_shot'
  );
  const [qualityThreshold, setQualityThreshold] = useState<number>(95);
  const [maxQualityRounds, setMaxQualityRounds] = useState<number>(6);
  const [evaluatingQuality, setEvaluatingQuality] = useState(false);
  const [qualityReport, setQualityReport] = useState<VideoQualityReport | null>(null);
  const [runningEnhanceLoop, setRunningEnhanceLoop] = useState(false);
  const [enhanceLoopResult] = useState<QualityLoopResult | null>(null);
  const [enhanceLoopVideoUrl] = useState<string | null>(null);

  // =========================================================================
  // QUICK YOUTUBE TEASER STATE (Lord Shiva 30s HD + $0 Renderer + Omni 1.2)
  // =========================================================================
  const [topic, setTopic] = useState(VIDEO_PRESETS[0].topic);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [durationSeconds, setDurationSeconds] = useState<VideoDurationSeconds>(30);
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [storyboard, setStoryboard] = useState<VideoStoryboard>(() =>
    buildLocalStoryboard(VIDEO_PRESETS[0].topic, '16:9', 30, 'golden_ayodhya')
  );
  const [buildingStoryboard, setBuildingStoryboard] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderingInstant, setRenderingInstant] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderSceneIdx, setRenderSceneIdx] = useState(0);
  const [instantVideo, setInstantVideo] = useState<RenderedMotionVideo | null>(null);

  const [generatingNative, setGeneratingNative] = useState(false);
  const [nativeVideoUrl, setNativeVideoUrl] = useState<string | null>(null);
  const [nativeVideoBlob, setNativeVideoBlob] = useState<Blob | null>(null);
  const [nativeFileName, setNativeFileName] = useState('personal_os_ai_video.mp4');
  const [nativeMetaLabel, setNativeMetaLabel] = useState('');

  useEffect(() => {
    return () => {
      duckPlayerRef.current?.stop();
      if (instantVideo?.url) URL.revokeObjectURL(instantVideo.url);
      if (nativeVideoUrl) URL.revokeObjectURL(nativeVideoUrl);
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
      if (scoreAudioUrl) URL.revokeObjectURL(scoreAudioUrl);
      if (enhanceLoopVideoUrl) URL.revokeObjectURL(enhanceLoopVideoUrl);
    };
  }, [instantVideo, nativeVideoUrl, ttsAudioUrl, scoreAudioUrl, enhanceLoopVideoUrl]);

  // Recalculate audio ducking SVG polyline points from current shots
  const duckingCurvePoints = useMemo(() => {
    const pts: Array<{ x: number; y: number; isDucked: boolean; label: string }> = [];
    const totalW = 600;
    const shots = blueprint.shots;
    const totalSec = Math.max(1, shots.reduce((acc, s) => acc + s.durationSeconds, 0));
    let cursor = 0;

    // Fade-in from 0 to full BGM (y=18 is 100%, y=74 is ducked -16dB, y=94 is 0%)
    pts.push({ x: 0, y: 94, isDucked: false, label: 'Fade In' });
    pts.push({ x: Math.min(28, totalW * 0.05), y: 18, isDucked: false, label: '100% Swell' });

    for (const shot of shots) {
      const startX = (cursor / totalSec) * totalW;
      const endX = ((cursor + shot.durationSeconds) / totalSec) * totalW;
      const hasDialogue = shot.dialogues.some((d) => d.text.trim().length > 0);
      if (hasDialogue) {
        pts.push({ x: Math.max(startX + 4, 30), y: 20, isDucked: false, label: `S${shot.shotNumber}` });
        pts.push({ x: Math.min(endX - 6, startX + 14), y: 74, isDucked: true, label: `Duck S${shot.shotNumber}` });
        pts.push({ x: Math.max(startX + 16, endX - 10), y: 74, isDucked: true, label: `Duck S${shot.shotNumber}` });
        pts.push({ x: Math.min(totalW - 18, endX), y: 22, isDucked: false, label: 'Swell' });
      } else {
        pts.push({ x: Math.max(startX + 4, 30), y: 16, isDucked: false, label: `Swell S${shot.shotNumber}` });
        pts.push({ x: Math.min(totalW - 18, endX), y: 16, isDucked: false, label: `Swell S${shot.shotNumber}` });
      }
      cursor += shot.durationSeconds;
    }

    pts.push({ x: totalW - 18, y: 24, isDucked: false, label: 'Outro' });
    pts.push({ x: totalW, y: 94, isDucked: false, label: 'Fade Out' });
    return pts;
  }, [blueprint.shots]);

  const duckingPolyline = duckingCurvePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  function handleSelectCinemaPreset(preset: CinemaPreset) {
    setFilmIdea(preset.idea);
    setTargetMinutes(preset.targetMinutes);
    setFilmResolution(preset.resolution);
    setBlueprint(
      buildLocalFilmBlueprint(preset.idea, preset.targetMinutes, preset.resolution, {
        languageCode: activeLanguage.code,
        languageName: activeLanguage.name,
        lipSyncMode,
        durationAdjustMode,
        cinemaStyle,
      })
    );
  }

  function handleAutoFitAllShots(overrideMode?: DurationAdjustMode) {
    const modeToUse = overrideMode || (durationAdjustMode === 'manual' ? 'auto_split_cuts' : durationAdjustMode);
    setBlueprint((prev) => {
      const fitted = autoFitShotsTiming(prev.shots, modeToUse, activeLanguage.code);
      return {
        ...prev,
        languageCode: activeLanguage.code,
        languageName: activeLanguage.name,
        lipSyncMode,
        durationAdjustMode: modeToUse,
        shots: fitted,
      };
    });
    onNotify(
      modeToUse === 'auto_split_cuts'
        ? `Auto-fitted all shots for ${activeLanguage.name} via Pixar shot-reverse-shot splits (<=15s per clip, 0% audio/video stretch).`
        : `Auto-fitted all shots for ${activeLanguage.name} via seamless Omni chained segments (0% audio/video stretch).`
    );
  }

  function handleAutoFitSingleShot(shotId: string) {
    const modeToUse: DurationAdjustMode =
      durationAdjustMode === 'manual' ? 'auto_split_cuts' : durationAdjustMode;
    setBlueprint((prev) => {
      const nextShots: FilmShot[] = [];
      for (const s of prev.shots) {
        if (s.id === shotId) {
          nextShots.push(...autoFitShotsTiming([s], modeToUse, activeLanguage.code));
        } else {
          nextShots.push(s);
        }
      }
      return {
        ...prev,
        shots: nextShots.map((s, idx) => ({ ...s, shotNumber: idx + 1 })),
      };
    });
    onNotify('Adjusted clip duration automatically to match exact spoken dialogue length (0% stretch).');
  }

  async function handleArchitectFilmBlueprint() {
    if (!filmIdea.trim() || architectingFilm) return;
    setArchitectingFilm(true);
    const localBase = buildLocalFilmBlueprint(filmIdea.trim(), targetMinutes, filmResolution, {
      languageCode: activeLanguage.code,
      languageName: activeLanguage.name,
      lipSyncMode,
      durationAdjustMode,
      cinemaStyle,
    });
    try {
      const serverData = await onFetchFilmBlueprint({
        idea: filmIdea.trim(),
        targetMinutes,
        resolution: filmResolution,
        languageCode: activeLanguage.code,
        languageName: activeLanguage.name,
        lipSyncMode,
        geminiApiKey: sessionGeminiKey.trim() || undefined,
      });
      if (
        serverData &&
        serverData.engineMode === 'gemini' &&
        Array.isArray(serverData.shots) &&
        serverData.shots.length > 0
      ) {
        const mergedChars =
          Array.isArray(serverData.characters) && serverData.characters.length > 0
            ? serverData.characters
            : localBase.characters;
        const mergedShorts =
          Array.isArray(serverData.shortsPlan) && serverData.shortsPlan.length > 0
            ? serverData.shortsPlan.map((s) => ({ ...s, aspectRatio: '9:16' as const }))
            : localBase.shortsPlan;
        const fittedShots = autoFitShotsTiming(
          serverData.shots,
          durationAdjustMode,
          activeLanguage.code
        );
        setBlueprint({
          ...localBase,
          ...serverData,
          languageCode: activeLanguage.code,
          languageName: activeLanguage.name,
          lipSyncMode,
          durationAdjustMode,
          characters: mergedChars,
          shots: fittedShots,
          shortsPlan: mergedShorts,
          engineMode: 'gemini',
          productionEstimate: computeProductionEstimate(
            targetMinutes,
            filmResolution,
            mergedChars.length,
            mergedShorts.length
          ),
        });
        onNotify(
          `Architected ${targetMinutes}-minute ${activeLanguage.name} 3D film blueprint via Gemini (${fittedShots.length} zero-stretch shots).`
        );
      } else {
        setBlueprint(localBase);
        onNotify(
          `Architected ${targetMinutes}-minute ${activeLanguage.name} 3D Pixar blueprint (${localBase.productionEstimate.totalShots} projected shots, 0% stretch).`
        );
      }
    } catch {
      setBlueprint(localBase);
      onNotify(`Prepared ${targetMinutes}-minute ${activeLanguage.name} 3D film blueprint locally.`);
    } finally {
      setArchitectingFilm(false);
    }
  }

  function handleUpdateCharacterVoice(charId: string, nextVoice: string) {
    setBlueprint((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === charId ? { ...c, ttsVoice: nextVoice } : c)),
    }));
  }

  function handleToggleShotShort(shotId: string) {
    setBlueprint((prev) => ({
      ...prev,
      shots: prev.shots.map((s) => (s.id === shotId ? { ...s, shortClip: !s.shortClip } : s)),
    }));
  }

  function handleUpdateShotDialogue(shotId: string, lineIndex: number, nextText: string) {
    setBlueprint((prev) => ({
      ...prev,
      shots: prev.shots.map((s) => {
        if (s.id !== shotId) return s;
        const dialogues = s.dialogues.map((d, idx) =>
          idx === lineIndex ? { ...d, text: nextText } : d
        );
        const updatedShot: FilmShot = { ...s, dialogues };
        if (durationAdjustMode !== 'manual') {
          const timing = analyzeDialogueTiming(updatedShot, activeLanguage.code);
          return {
            ...updatedShot,
            durationSeconds: timing.recommendedClipSeconds,
            omniSegments: timing.omniSegments,
          };
        }
        return updatedShot;
      }),
    }));
  }

  function handleAddShot() {
    setBlueprint((prev) => {
      const nextNum = prev.shots.length + 1;
      const defaultChar = prev.characters[0]?.name || 'Narrator';
      const newShot: FilmShot = {
        id: `shot_${String(nextNum).padStart(2, '0')}_${Date.now().toString(36)}`,
        shotNumber: nextNum,
        act: nextNum <= 2 ? 1 : nextNum <= 4 ? 2 : 3,
        title: `Scene ${nextNum} — New Cinematic Beat`,
        durationSeconds: 7,
        omniSegments: [7],
        characters: [defaultChar],
        cameraDirection: 'Slow 50mm theatrical dolly push with warm rim light',
        visualPrompt: `Pixar-quality 3D animated scene continuing ${prev.title} with ${defaultChar} in expressive golden lighting.`,
        dialogues: [
          {
            speaker: defaultChar,
            style: 'warm, clear, unhurried',
            text: 'Every moment carries us closer to the light we promised to protect.',
          },
        ],
        musicCue: 'dialogue_duck',
        shortClip: false,
      };
      return { ...prev, shots: [...prev.shots, newShot] };
    });
  }

  function handleRemoveShot(shotId: string) {
    setBlueprint((prev) => ({
      ...prev,
      shots: prev.shots
        .filter((s) => s.id !== shotId)
        .map((s, idx) => ({ ...s, shotNumber: idx + 1 })),
    }));
  }

  function handleExportBlueprintJson() {
    const payload: FeatureFilmBlueprint = {
      ...blueprint,
      languageCode: activeLanguage.code,
      languageName: activeLanguage.name,
      lipSyncMode,
      durationAdjustMode,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${blueprint.id}_blueprint.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(
      `Exported ${blueprint.id}_blueprint.json (${activeLanguage.name}, ${lipSyncMode}) — run with produce_film.py to render the full ${blueprint.targetMinutes}-min feature.`
    );
  }

  async function handleToggleDuckDemo() {
    if (playingDuckDemo) {
      duckPlayerRef.current?.stop();
      setPlayingDuckDemo(false);
      setDuckDemoStatus(null);
      return;
    }
    const player = new LiveDuckingPreviewPlayer();
    duckPlayerRef.current = player;
    setPlayingDuckDemo(true);
    try {
      await player.playShots(blueprint.shots, (info) => setDuckDemoStatus(info));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setPlayingDuckDemo(false);
    }
  }

  async function handleAuditionShotTts(shot: FilmShot) {
    if (shot.dialogues.length === 0 || auditionBusyId) return;
    setAuditionBusyId(shot.id);
    try {
      const speakerVoices: Record<string, string> = {};
      for (const ch of blueprint.characters) {
        speakerVoices[ch.name] = ch.ttsVoice;
      }
      const wavBlob = await onSynthesizeFilmTts({
        lines: shot.dialogues,
        speakerVoices,
        languageName: activeLanguage.name,
        geminiApiKey: sessionGeminiKey.trim() || undefined,
      });
      const url = URL.createObjectURL(wavBlob);
      setTtsAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      onNotify(
        `Synthesized Shot ${shot.shotNumber} ${activeLanguage.name} dialogue stem via gemini-3.8-flash-tts.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setAuditionBusyId(null);
    }
  }

  async function handleComposeLyriaScore() {
    if (composingScore) return;
    setComposingScore(true);
    try {
      const wavBlob = await onComposeFilmScore({
        prompt: blueprint.musicScorePrompt,
        geminiApiKey: sessionGeminiKey.trim() || undefined,
      });
      const url = URL.createObjectURL(wavBlob);
      setScoreAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      onNotify('Composed original 48 kHz stereo orchestral score stem via Lyria 4.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setComposingScore(false);
    }
  }

  // Quick teaser handlers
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
      onNotify(`Built ${next.scenes.length}-scene ${next.durationSeconds}s YouTube storyboard.`);
    } catch {
      const fallback = buildLocalStoryboard(topic.trim(), aspectRatio, durationSeconds);
      setStoryboard(fallback);
      onNotify(`Prepared ${fallback.durationSeconds}s storyboard locally.`);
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
      const rendered = await renderInstantMotionTeaser(activeBoard, canvasRef.current, (pct, idx) => {
        setRenderPct(pct);
        setRenderSceneIdx(idx);
      });
      setInstantVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return rendered;
      });
      onNotify(
        `Rendered ${rendered.durationSeconds}s ${activeBoard.aspectRatio} teaser (${(rendered.blob.size / (1024 * 1024)).toFixed(1)} MB) — Download ready at the top of Cinema Atelier.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setRenderingInstant(false);
    }
  }

  async function handleGenerateNativeOmniVideo(overrideTarget?: FilmShot | string) {
    if (generatingNative) return;
    const isShotObj = Boolean(
      overrideTarget && typeof overrideTarget === 'object' && 'visualPrompt' in overrideTarget
    );
    const shotObj = isShotObj ? (overrideTarget as FilmShot) : null;

    let promptToUse = storyboard.combinedOmniPrompt;
    let targetDur: number = durationSeconds;
    let targetAspect: VideoAspectRatio = aspectRatio;
    let targetRes: VideoResolution = resolution;
    let extPrompts: string[] = storyboard.extensionPrompts;

    if (shotObj) {
      const timing = analyzeDialogueTiming(shotObj, activeLanguage.code);
      targetDur = Math.max(
        5,
        Math.min(
          30,
          durationAdjustMode === 'manual' ? shotObj.durationSeconds : timing.recommendedClipSeconds
        )
      );
      targetAspect = '16:9';
      targetRes = filmResolution === '4k' ? '1080p' : '720p';
      extPrompts = [];
      const spokenLines = shotObj.dialogues
        .filter((d) => d.text.trim())
        .map((d) => `${d.speaker} (${d.style}) speaks in ${activeLanguage.name}: "${d.text.trim()}"`)
        .join(' ');
      const lipDirective = spokenLines
        ? `SPOKEN DIALOGUE IN ${activeLanguage.name.toUpperCase()} (100% accurate frame-locked lip-sync, natural jaw/tongue/phoneme articulation, clear 3/4 face visibility, zero silent pauses at clip start/end, subtle background music ducking under speech): ${spokenLines}`
        : `Pure cinematic visual swell with orchestral music in ${activeLanguage.name} production style, zero dead air.`;
      promptToUse = `${blueprint.styleLock} ${shotObj.visualPrompt} Camera: ${shotObj.cameraDirection}. ${lipDirective}`;
    } else if (typeof overrideTarget === 'string') {
      promptToUse = overrideTarget;
      targetDur = 15;
      targetAspect = '16:9';
      targetRes = filmResolution === '4k' ? '1080p' : '720p';
      extPrompts = [];
    }

    setGeneratingNative(true);
    try {
      const result = await onGenerateNativeAiVideo({
        prompt: promptToUse,
        aspectRatio: targetAspect,
        durationSeconds: targetDur,
        resolution: targetRes,
        extensionPrompts: extPrompts,
        languageName: activeLanguage.name,
        lipSyncMode,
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
        `${result.model} • ${targetDur}s (${targetDur > 15 ? 'Auto-Chained 0% Stretch' : 'Native Fit'}) • ${activeLanguage.name} 100% Lip-Sync • ${targetAspect}`
      );
      onNotify(
        `Generated ${targetDur}s ${activeLanguage.name} MP4 via ${result.model} — Watch & Download pinned right at the top of Cinema Atelier!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setGeneratingNative(false);
    }
  }

  async function handleShareMobileVideo(blob: Blob, fileName: string, title: string) {
    try {
      const file = new File([blob], fileName, { type: blob.type || 'video/mp4' });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({ title, text: storyboard.youtubeDescription, files: [file] });
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Downloaded ${fileName} — ready for YouTube upload.`);
  }

  async function handleRunQualityAudit() {
    if (evaluatingQuality) return;
    setEvaluatingQuality(true);
    try {
      const pilotShot = blueprint.shots[0];
      const promptToAudit =
        qualityTarget === 'lord_shiva_featured'
          ? 'Lord Shiva 30-second cinematic Mount Kailash teaser: blue-lit sacred Himalayan summit, glowing Trishul, deep Dhyana meditation, cosmic Tandava awakening with orchestral drone and smooth fades.'
          : `${blueprint.styleLock} ${pilotShot ? pilotShot.visualPrompt : filmIdea} Spoken language: ${activeLanguage.name} with 100% accurate lip-sync.`;

      const report = await onEvaluateVideoQuality({
        target: qualityTarget === 'lord_shiva_featured' ? 'lord_shiva_featured' : 'custom_prompt',
        prompt: promptToAudit,
        resolution: blueprint.resolution,
        passThreshold: qualityThreshold,
        cinemaStyle,
        geminiApiKey: undefined,
      });
      setQualityReport(report);
      onNotify(
        report.passedStudioGate
          ? `Studio Quality Gate PASSED (${report.overallScore}/100) — ready for YouTube upload!`
          : `Quality Audit complete (${report.overallScore}/100 vs target ${report.passThreshold}) — ${report.actionableCorrections.length} studio enhancements ready to inject.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setEvaluatingQuality(false);
    }
  }

  function handleApplyQualityFixesToStoryboard() {
    if (!qualityReport?.enhancedPrompt) return;
    setBlueprint((prev) => ({
      ...prev,
      shots: prev.shots.map((shot, idx) =>
        idx === 0
          ? {
              ...shot,
              visualPrompt: qualityReport.enhancedPrompt,
            }
          : shot
      ),
    }));
    onNotify('Injected Critic suggestions into Shot 1 visual prompt — ready to re-audit or render!');
  }

  async function renderMasterFor(shots: typeof blueprint.shots, title: string, certified?: string) {
    if (!canvasRef.current) {
      onNotify('Renderer not ready yet — open the Assembly tab once and retry.', true);
      return;
    }
    if (renderingMaster) return;
    setRenderingMaster(true);
    setMasterProgress(0);
    try {
      const total = shots.reduce((n, sh) => n + sh.durationSeconds, 0);
      onNotify(`Rendering ${total}s video in real time — keep this tab open.`);
      const out = await renderBlueprintMovieMaster(
        { title, shots, cinemaStyle, certifiedLabel: certified },
        canvasRef.current,
        (pct) => setMasterProgress(pct)
      );
      setNativeVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return out.url;
      });
      setNativeVideoBlob(out.blob);
      setNativeFileName(out.fileName);
      setNativeMetaLabel(
        `${getCinemaStylePreset(cinemaStyle).label} • ${Math.round(out.durationSeconds)}s • ${out.width}x${out.height} • ${out.fileExtension.toUpperCase()} animatic master`
      );
      onNotify(`Movie ready: ${out.fileName} — tap Download Full Movie at the top.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setRenderingMaster(false);
    }
  }

  async function handleRunAutonomousEnhanceLoop() {
    if (runningEnhanceLoop) return;
    setRunningEnhanceLoop(true);
    setCertLog([]);
    try {
      const resolution = blueprint.resolution;
      let suffix = '';
      let report: VideoQualityReport | null = null;
      const rounds = Math.max(maxQualityRounds, 6);
      for (let round = 1; round <= rounds; round++) {
        const pilot = blueprint.shots[0];
        const prompt = `${blueprint.styleLock} ${pilot ? pilot.visualPrompt : filmIdea} Spoken language: ${activeLanguage.name} with 100% accurate lip-sync.${suffix ? ' ' + suffix : ''}`;
        report = await onEvaluateVideoQuality({
          target: 'custom_prompt',
          prompt,
          resolution,
          passThreshold: qualityThreshold,
          cinemaStyle,
        });
        const min = Math.min(...Object.values(report.dimensions));
        setQualityReport(report);
        setCertLog((prev) => [...prev, { round, overall: report!.overallScore, min, passed: report!.passedStudioGate }]);
        if (report.passedStudioGate) break;
        const clauses = (report.appliedFixClauses || []).join(', ');
        suffix = `${suffix} ${clauses}.`.trim();
      }
      if (report?.passedStudioGate) {
        const certified = suffix;
        setBlueprint((prev) => ({
          ...prev,
          styleLock: certified && !prev.styleLock.includes(certified) ? `${prev.styleLock} ${certified}` : prev.styleLock,
        }));
        onNotify(`Certified: every dimension ≥ ${qualityThreshold} (overall ${report.overallScore}). Rendering your full movie now…`);
        await renderMasterFor(blueprint.shots, blueprint.title, `Certified ≥ ${qualityThreshold} • ${getCinemaStylePreset(cinemaStyle).label}`);
      } else {
        onNotify(`Reached ${report?.overallScore ?? 0}/100 after ${rounds} rounds. Raise rounds or tweak the idea.`, true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), true);
    } finally {
      setRunningEnhanceLoop(false);
    }
  }

  const cliProductionCommand = `export GEMINI_API_KEY="YOUR_KEY" && python3 scripts/cinema_pipeline/produce_film.py --blueprint ${blueprint.id}_blueprint.json --language "${activeLanguage.name}" --lipsync-mode ${lipSyncMode} --resolution ${blueprint.resolution} --cinema-style ${cinemaStyle} --quality-gate ${qualityThreshold} --max-retries ${maxQualityRounds} --out ./renders/${blueprint.id}`;
  const allFlowPromptsText = storyboard.scenes
    .map((s) => `[Scene ${s.index} | ${s.timeWindow} | ${s.headline}]\n${s.flowPrompt}`)
    .join('\n\n');

  return (
    <div className="space-y-7">
      {/* Editorial Studio Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
            3D Animation &amp; YouTube Production
          </p>
          <h1 className="atelier-display-title mt-1">Cinema Atelier</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Architect up-to-30-minute Pixar-quality 3D animated feature films—research, character locks, zero-pause dialogues, automatic BGM ducking, full movie mastering, and 9:16 YouTube Shorts—or render instant mobile teasers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/downloads/aurelia-3d-cinema-studio-skill.zip"
            download="aurelia-3d-cinema-studio-skill.zip"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8a84e]/40 bg-[#d8a84e]/15 px-3.5 py-2 text-xs font-semibold text-[#f4dfb4] transition hover:bg-[#d8a84e]/25"
          >
            <Download className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
            <span>Download Skill (.zip)</span>
          </a>
          <a
            href="https://flow.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
          >
            <span>Google Flow</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </header>

      {/* Top Studio Mode Tablist (WCAG 1.4.1 underline + color) */}
      <div role="tablist" aria-label="Cinema Studio workspace modes" className="atelier-tablist">
        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'cinema'}
          onClick={() => setStudioMode('cinema')}
          className="atelier-tab inline-flex items-center gap-2"
        >
          <Film className="h-4 w-4" aria-hidden="true" />
          <span>30-Min 3D Feature Film Pipeline</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={studioMode === 'teasers'}
          onClick={() => setStudioMode('teasers')}
          className="atelier-tab inline-flex items-center gap-2"
        >
          <Clapperboard className="h-4 w-4" aria-hidden="true" />
          <span>Instant Mobile Teasers &amp; Lord Shiva HD</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* MODE 1: 30-MINUTE PIXAR 3D FEATURE FILM ORCHESTRATOR                */}
      {/* =================================================================== */}
      {studioMode === 'cinema' && (
        <div className="space-y-6">
          {/* Film Brief Composer */}
          <section className="atelier-surface space-y-5 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-medium text-slate-100">Feature Film Brief</h2>
              <div className="flex flex-wrap gap-2">
                {CINEMA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectCinemaPreset(preset)}
                    className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#0e0e11] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#d8a84e]/50 hover:text-slate-100"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-7">
                <label htmlFor="film-idea-input" className="text-xs font-medium text-slate-300">
                  Film Concept, Story &amp; Tone
                </label>
                <textarea
                  id="film-idea-input"
                  rows={2}
                  value={filmIdea}
                  onChange={(e) => setFilmIdea(e.target.value)}
                  maxLength={800}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-[#d8a84e] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5 md:col-span-5">
                <label htmlFor="film-style" className="text-xs font-medium text-slate-300">
                  Cinema Style
                </label>
                <select
                  id="film-style"
                  value={cinemaStyle}
                  onChange={(e) => setCinemaStyle(e.target.value as CinemaVisualStyle)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2.5 text-sm text-slate-100"
                >
                  {CINEMA_STYLE_PRESETS.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label} — {st.tagline}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label htmlFor="film-runtime" className="text-xs font-medium text-slate-300">
                  Target Length
                </label>
                <select
                  id="film-runtime"
                  value={targetMinutes}
                  onChange={(e) => setTargetMinutes(Number(e.target.value) as FilmTargetMinutes)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2.5 text-sm text-slate-100"
                >
                  <option value={0.5}>30 sec (Teaser)</option>
                  <option value={1}>1 min (Pilot)</option>
                  <option value={5}>5 min (Short)</option>
                  <option value={15}>15 min (Mini-Feature)</option>
                  <option value={30}>30 min (Full Feature)</option>
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label htmlFor="film-quality" className="text-xs font-medium text-slate-300">
                  Master Resolution
                </label>
                <select
                  id="film-quality"
                  value={filmResolution}
                  onChange={(e) => setFilmResolution(e.target.value as FilmResolution)}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2.5 text-sm text-slate-100"
                >
                  <option value="1080p">1080p Full HD (24 fps)</option>
                  <option value="4k">4K UHD Cinema (24 fps)</option>
                </select>
              </div>
            </div>

            {/* Multi-Language 100% Lip-Sync & Zero-Stretch Duration Controls */}
            <div className="grid gap-4 border-t border-white/[0.07] pt-4 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-4">
                <label
                  htmlFor="film-language"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300"
                >
                  <Globe className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
                  <span>Spoken Language (24+ &amp; Custom)</span>
                </label>
                <select
                  id="film-language"
                  value={selectedLangCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setSelectedLangCode(nextCode);
                    if (nextCode !== 'custom') {
                      const opt = resolveLanguageOption(nextCode);
                      setBlueprint((prev) => ({
                        ...prev,
                        languageCode: opt.code,
                        languageName: opt.name,
                        shots: autoFitShotsTiming(prev.shots, durationAdjustMode, opt.code),
                      }));
                    }
                  }}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                >
                  {SUPPORTED_VIDEO_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                  <option value="custom">Other / Custom Language...</option>
                </select>
                {selectedLangCode === 'custom' && (
                  <input
                    type="text"
                    value={customLanguageName}
                    onChange={(e) => setCustomLanguageName(e.target.value)}
                    placeholder="Type any language (e.g. Malayalam, Nepali, Swahili)"
                    aria-label="Custom spoken language name"
                    className="mt-1.5 w-full rounded-xl border border-[#d8a84e]/40 bg-[#0e0e11] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-[#d8a84e] focus:outline-none"
                  />
                )}
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <label htmlFor="film-lipsync" className="text-xs font-medium text-slate-300">
                  100% Lip-Sync Engine
                </label>
                <select
                  id="film-lipsync"
                  value={lipSyncMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as LipSyncMode;
                    setLipSyncMode(nextMode);
                    setBlueprint((prev) => ({ ...prev, lipSyncMode: nextMode }));
                  }}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                >
                  <option value="native_omni_av">
                    Native Unified Audio-Visual Lip-Sync (Gemini Omni 1.2 — Zero Drift)
                  </option>
                  <option value="tts_neural_lipsync">
                    Studio Multi-Speaker TTS + Neural Lip-Sync Lock (Gemini 3.8 + MuseTalk)
                  </option>
                </select>
                <p className="text-[11px] text-slate-500">
                  {lipSyncMode === 'native_omni_av'
                    ? `Generates ${activeLanguage.name} speech & mouth visemes jointly inside one video pass.`
                    : `Casts locked ${activeLanguage.name} voices first, strips pauses, then locks lip frames.`}
                </p>
              </div>

              <div className="space-y-1.5 md:col-span-4">
                <label htmlFor="film-duration-adjust" className="text-xs font-medium text-slate-300">
                  Auto-Adjust Clip &amp; Audio Length (0% Stretch)
                </label>
                <select
                  id="film-duration-adjust"
                  value={durationAdjustMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as DurationAdjustMode;
                    setDurationAdjustMode(nextMode);
                    if (nextMode !== 'manual') {
                      handleAutoFitAllShots(nextMode);
                    } else {
                      setBlueprint((prev) => ({ ...prev, durationAdjustMode: 'manual' }));
                    }
                  }}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                >
                  <option value="auto_split_cuts">
                    Auto-Split Overflow Into Pixar Reverse Cuts (&le;15s — Best Lip-Sync)
                  </option>
                  <option value="auto_extend_chain">
                    Auto-Extend Clip via Seamless Omni Chaining (e.g. 10s + 8s = 18s)
                  </option>
                  <option value="manual">Manual Shot Durations (Show Warnings Only)</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Never time-stretches voices or slows frames when dialogue exceeds 15s.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
              <div className="atelier-mono flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                <span>
                  <strong className="text-slate-100">{blueprint.productionEstimate.totalShots}</strong> projected shots
                </span>
                <span>
                  <strong className="text-slate-100">{activeLanguage.name}</strong> lip-sync
                </span>
                <span>
                  <strong className="text-slate-100">{blueprint.characters.length}</strong> cast locks
                </span>
                <span>
                  Est. API spend: <strong className="text-[#d8a84e]">{blueprint.productionEstimate.estBudgetRangeUsd}</strong>
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBlueprintJson}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export Blueprint JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleArchitectFilmBlueprint()}
                  disabled={architectingFilm || !filmIdea.trim()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{architectingFilm ? 'Architecting...' : 'Architect 7-Stage Film Bible'}</span>
                </button>
              </div>
            </div>
          </section>

          {(renderingMaster || certLog.length > 0) && (
            <section aria-live="polite" className="atelier-surface rounded-2xl border border-white/[0.1] p-4 text-xs text-slate-300">
              {renderingMaster && <p className="font-semibold text-[#f4dfb4]">Rendering movie… {masterProgress}% (real time — keep this tab open)</p>}
              {certLog.map((r) => (
                <p key={r.round}>
                  Round {r.round}: overall {r.overall} • lowest dimension {r.min} • {r.passed ? 'PASSED ✓' : 'improving…'}
                </p>
              ))}
              <p className="mt-1 text-slate-500">Scores are a pre-render Prompt Director rubric; the downloaded file is a style-graded animatic master. Use the 4K CLI blueprint for final AI footage.</p>
            </section>
          )}

          {/* PINNED GENERATED VIDEO & DOWNLOAD DECK (Always visible across every Cinema tab!) */}
          {nativeVideoUrl && nativeVideoBlob ? (
            <section
              aria-label="Latest generated video ready for download"
              className="atelier-surface space-y-3.5 rounded-2xl border border-[#d8a84e]/45 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                    Generated Video Ready to Download
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">{nativeFileName}</h3>
                  <p className="text-xs text-slate-400">{nativeMetaLabel}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={nativeVideoUrl}
                    download={nativeFileName}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download Generated MP4</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareMobileVideo(nativeVideoBlob, nativeFileName, blueprint.title)
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09]"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share to YouTube</span>
                  </button>
                </div>
              </div>
              <video
                controls
                playsInline
                width={1280}
                height={720}
                src={nativeVideoUrl}
                className="aspect-video w-full max-h-[380px] rounded-xl border border-white/[0.1] bg-black"
              />
            </section>
          ) : enhanceLoopVideoUrl && enhanceLoopResult ? (
            <section
              aria-label="Quality-certified video ready for download"
              className="atelier-surface space-y-3.5 rounded-2xl border border-emerald-500/40 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400">
                    Quality-Certified Master ({enhanceLoopResult.bestScore}/100)
                  </p>
                  <h3 className="text-base font-semibold text-slate-100">
                    {enhanceLoopResult.fileName}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={enhanceLoopVideoUrl}
                    download={enhanceLoopResult.fileName}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download Certified MP4</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareMobileVideo(
                        enhanceLoopResult.blob,
                        enhanceLoopResult.fileName,
                        blueprint.title
                      )
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.14] px-3.5 py-2 text-xs font-medium text-slate-200"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share to YouTube</span>
                  </button>
                </div>
              </div>
              <video
                controls
                playsInline
                width={1280}
                height={720}
                src={enhanceLoopVideoUrl}
                className="aspect-video w-full max-h-[380px] rounded-xl border border-white/[0.1] bg-black"
              />
            </section>
          ) : (
            <div className="atelier-well flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <Film className="h-4 w-4 shrink-0 text-[#d8a84e]" aria-hidden="true" />
                <span>
                  <strong className="text-slate-100">Ready-to-Download Master:</strong> Lord Shiva 30s HD Teaser is live now, or click <em>Render Pilot Clip</em> on any shot below to generate &amp; download a new MP4 here.
                </span>
              </div>
              <a
                href="/media/lord_shiva_teaser_30s.mp4"
                download="lord_shiva_teaser_30s.mp4"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-1.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Lord Shiva HD MP4</span>
              </a>
            </div>
          )}

          {/* 5-Stage Pipeline Sub-Navigation */}
          <div role="tablist" aria-label="Production stages" className="atelier-tablist">
            <button
              type="button"
              role="tab"
              aria-selected={cinemaStage === 'research'}
              onClick={() => setCinemaStage('research')}
              className="atelier-tab inline-flex items-center gap-2"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>1. Research &amp; 3-Act Bible</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cinemaStage === 'characters'}
              onClick={() => setCinemaStage('characters')}
              className="atelier-tab inline-flex items-center gap-2"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2. Characters &amp; Voice Cast ({blueprint.characters.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cinemaStage === 'storyboard'}
              onClick={() => setCinemaStage('storyboard')}
              className="atelier-tab inline-flex items-center gap-2"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>3. Storyboard, Zero-Pause Dialogues &amp; BGM Ducking ({blueprint.shots.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cinemaStage === 'assembly'}
              onClick={() => setCinemaStage('assembly')}
              className="atelier-tab inline-flex items-center gap-2"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>4. Master Movie &amp; 9:16 YouTube Shorts</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={cinemaStage === 'quality'}
              onClick={() => setCinemaStage('quality')}
              className="atelier-tab inline-flex items-center gap-2"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>5. Studio Quality Gate &amp; Auto-Enhancer</span>
            </button>
          </div>

          {/* STAGE 1: RESEARCH & 3-ACT BIBLE */}
          {cinemaStage === 'research' && (
            <section className="atelier-surface space-y-6 rounded-2xl p-6">
              <div>
                <h3 className="text-lg font-medium text-slate-100">{blueprint.title}</h3>
                <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-300">
                  {blueprint.logline}
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                    Research &amp; Authenticity Notes
                  </p>
                  <ul className="space-y-2 text-sm text-slate-300">
                    {blueprint.researchBrief.culturalHistoricalNotes.map((note, i) => (
                      <li key={i} className="border-l border-white/[0.14] pl-3 leading-relaxed">
                        {note}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                    Pixar 3D Look-Dev &amp; Audio Mastering Spec
                  </p>
                  <ul className="space-y-2 text-sm text-slate-300">
                    {blueprint.researchBrief.visualWorldNotes.map((note, i) => (
                      <li key={i} className="border-l border-white/[0.14] pl-3 leading-relaxed">
                        {note}
                      </li>
                    ))}
                  </ul>
                  <p className="atelier-well rounded-xl p-3 text-xs leading-relaxed text-slate-300">
                    <strong className="text-slate-100">Broadcast Audio Engine:</strong>{' '}
                    {blueprint.researchBrief.audioEngineeringSpec}
                  </p>
                </div>
              </div>

              {/* 3-Act Structure Ribbon */}
              <div className="grid gap-4 border-t border-white/[0.08] pt-5 md:grid-cols-3">
                {blueprint.acts.map((act) => (
                  <div key={act.actNumber} className="atelier-well space-y-2 rounded-xl p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="atelier-mono font-semibold text-[#d8a84e]">{act.timeRange}</span>
                      <span className="text-slate-400">~{act.shotCount} shots</span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-100">{act.title}</h4>
                    <p className="text-xs leading-relaxed text-slate-400">{act.summary}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* STAGE 2: CHARACTER CONSISTENCY & VOICE CAST */}
          {cinemaStage === 'characters' && (
            <section className="atelier-surface space-y-5 rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Locked Character DNA &amp; Gemini 3.8 TTS Voice Casting
                  </h3>
                  <p className="text-xs text-slate-400">
                    Each character turnaround sheet is uploaded once and passed as a reference image across every shot so faces, costumes, and voices stay 100% consistent across all {blueprint.targetMinutes} minutes.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {blueprint.characters.map((ch) => (
                  <article key={ch.id} className="atelier-well space-y-3 rounded-xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-100">{ch.name}</h4>
                        <p className="text-xs text-[#d8a84e]">{ch.role}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onCopyWithFeedback(`char_${ch.id}`, ch.turnaroundPrompt)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/[0.06]"
                      >
                        {copiedKey === `char_${ch.id}` ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>Copy Sheet Prompt</span>
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-300">{ch.visualDna}</p>

                    <div className="grid gap-2 border-t border-white/[0.07] pt-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor={`voice-${ch.id}`}
                          className="text-[11px] font-medium text-slate-400"
                        >
                          Gemini 3.8 TTS Voice
                        </label>
                        <select
                          id={`voice-${ch.id}`}
                          value={ch.ttsVoice}
                          onChange={(e) => handleUpdateCharacterVoice(ch.id, e.target.value)}
                          className="w-full rounded-lg border border-white/[0.1] bg-[#121216] px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          {GEMINI_TTS_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.id} — {v.tone}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-slate-400">Performance Direction</p>
                        <p className="text-xs text-slate-300">{ch.vocalStyle}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* STAGE 3: STORYBOARD, ZERO-PAUSE DIALOGUE & BGM DUCKING */}
          {cinemaStage === 'storyboard' && (
            <div className="space-y-5">
              {/* Broadcast Audio Ducking Curve & Live $0 Simulator */}
              <section className="atelier-surface space-y-4 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Automatic BGM Fade-In / Ducking / Fade-Out Curve (Zero-Pause Mix)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Every spoken line triggers <code className="atelier-mono text-slate-200">silenceremove</code> (0.0s dead air) and <code className="atelier-mono text-slate-200">sidechaincompress</code> (-16 to -19 dB smooth dip during speech, swelling back between scenes).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleDuckDemo()}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                      playingDuckDemo
                        ? 'border border-rose-500/40 bg-rose-500/15 text-rose-200'
                        : 'bg-[#d8a84e] text-[#0a0a0c] hover:bg-[#e5bc6c]'
                    }`}
                  >
                    {playingDuckDemo ? (
                      <>
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stop Ducking Demo</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hear Live BGM Ducking Demo ($0)</span>
                      </>
                    )}
                  </button>
                </div>

                {/* SVG Audio Ducking Automation Envelope */}
                <div className="atelier-well rounded-xl p-4">
                  <svg
                    viewBox="0 0 600 104"
                    className="h-24 w-full"
                    role="img"
                    aria-label="Background music volume automation curve dipping automatically under dialogue"
                  >
                    <line x1="0" y1="18" x2="600" y2="18" stroke="rgba(245,242,235,0.08)" strokeDasharray="4 4" />
                    <line x1="0" y1="74" x2="600" y2="74" stroke="rgba(216,168,78,0.22)" strokeDasharray="4 4" />
                    <polyline
                      fill="none"
                      stroke="#d8a84e"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      points={duckingPolyline}
                    />
                    <text x="6" y="14" fill="#a49e94" fontSize="9">
                      BGM 100% Swell (Transitions / Visual Beats)
                    </text>
                    <text x="6" y="88" fill="#d8a84e" fontSize="9">
                      BGM Auto-Ducked -16 dB (During Spoken Dialogue — Zero Pauses)
                    </text>
                  </svg>

                  {duckDemoStatus && (
                    <div
                      role="status"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3 text-xs"
                    >
                      <span className="font-medium text-[#d8a84e]">{duckDemoStatus.phase}</span>
                      {duckDemoStatus.activeLine && (
                        <span className="max-w-xl truncate text-slate-200">{duckDemoStatus.activeLine}</span>
                      )}
                      <span className="atelier-mono text-slate-400">
                        BGM {duckDemoStatus.bgmLevelPct}%
                      </span>
                    </div>
                  )}
                </div>

                {ttsAudioUrl && (
                  <div className="atelier-well flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                    <span className="text-xs font-medium text-emerald-300">
                      Gemini 3.8 Flash TTS Dialogue Stem Ready
                    </span>
                    <audio controls src={ttsAudioUrl} className="h-8 max-w-md flex-1" />
                  </div>
                )}
              </section>

              {/* Editable Shot Timeline */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Keyframe Shot Sheet ({blueprint.shots.length} Flagship Beats • {activeLanguage.name} 100% Lip-Sync)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Editing any dialogue auto-adjusts clip length ({durationAdjustMode === 'manual' ? 'manual mode' : '0% audio/video stretch enabled'}).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAutoFitAllShots()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8a84e]/45 bg-[#d8a84e]/10 px-3 py-1.5 text-xs font-medium text-[#f4dfb4] hover:bg-[#d8a84e]/20"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
                      <span>Auto-Fit All Shots (0% Stretch)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddShot}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
                      <span>Add Shot</span>
                    </button>
                  </div>
                </div>

                {blueprint.shots.map((shot) => {
                  const timing = analyzeDialogueTiming(shot, activeLanguage.code);
                  const needsAutoFit =
                    timing.status === 'split_needed' || timing.status === 'trim_recommended';
                  return (
                    <article key={shot.id} className="atelier-surface space-y-3.5 rounded-2xl p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="atelier-mono rounded-md bg-white/[0.06] px-2 py-0.5 font-semibold text-[#d8a84e]">
                              SHOT {String(shot.shotNumber).padStart(2, '0')} • ACT {shot.act} • {shot.durationSeconds}s
                            </span>
                            {shot.omniSegments && shot.omniSegments.length > 1 && (
                              <span className="atelier-mono rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                                Chained: {shot.omniSegments.map((s) => `${s}s`).join(' + ')}
                              </span>
                            )}
                            <span
                              className={`text-[11px] font-medium ${
                                timing.status === 'split_needed'
                                  ? 'text-rose-400'
                                  : timing.status === 'zero_pause_optimal'
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {timing.label}
                            </span>
                          </div>
                          <h4 className="text-base font-semibold text-slate-100">{shot.title}</h4>
                          <p className="text-xs text-slate-400">
                            Camera: {shot.cameraDirection}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {needsAutoFit && (
                            <button
                              type="button"
                              onClick={() => handleAutoFitSingleShot(shot.id)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              <span>Auto-Fit Clip</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleShotShort(shot.id)}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                              shot.shortClip
                                ? 'border-[#d8a84e]/60 bg-[#d8a84e]/15 text-[#f4dfb4]'
                                : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {shot.shortClip ? '9:16 Short Tagged' : '+ Tag as Short'}
                          </button>

                          {shot.dialogues.length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleAuditionShotTts(shot)}
                              disabled={auditionBusyId !== null}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-50"
                            >
                              <Mic className="h-3 w-3 text-[#d8a84e]" aria-hidden="true" />
                              <span>{auditionBusyId === shot.id ? 'Synthesizing...' : 'Audition TTS'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleGenerateNativeOmniVideo(shot)}
                            disabled={generatingNative}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#d8a84e]/40 bg-[#d8a84e]/10 px-2.5 py-1 text-[11px] font-medium text-[#f4dfb4] hover:bg-[#d8a84e]/20 disabled:opacity-50"
                          >
                            <Film className="h-3 w-3 text-[#d8a84e]" aria-hidden="true" />
                            <span>
                              {generatingNative
                                ? 'Rendering...'
                                : `Render ${shot.durationSeconds}s Pilot (${activeLanguage.name})`}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void renderMasterFor([shot], `${blueprint.title} Shot ${shot.shotNumber}`)}
                            disabled={renderingMaster}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-50"
                          >
                            <Download className="h-3 w-3 text-[#d8a84e]" aria-hidden="true" />
                            <span>Download Clip ($0)</span>
                          </button>

                          {blueprint.shots.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveShot(shot.id)}
                              aria-label={`Remove shot ${shot.shotNumber}`}
                              className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-white/[0.06] hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300">{shot.visualPrompt}</p>

                      {shot.dialogues.length > 0 && (
                        <div className="space-y-2 border-t border-white/[0.07] pt-3">
                          {shot.dialogues.map((line, lIdx) => (
                            <div key={lIdx} className="atelier-well grid gap-2 rounded-xl p-3 sm:grid-cols-12">
                              <div className="sm:col-span-3">
                                <p className="text-xs font-semibold text-[#d8a84e]">{line.speaker}</p>
                                <p className="text-[11px] text-slate-500">{line.style}</p>
                              </div>
                              <div className="sm:col-span-9">
                                <input
                                  type="text"
                                  value={line.text}
                                  onChange={(e) =>
                                    handleUpdateShotDialogue(shot.id, lIdx, e.target.value)
                                  }
                                  aria-label={`Dialogue for ${line.speaker} in shot ${shot.shotNumber}`}
                                  className="w-full rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs text-slate-100 focus:border-[#d8a84e] focus:outline-none"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            </div>
          )}

          {/* STAGE 4: MASTER 30-MIN ASSEMBLY, LYRIA SCORE & AUTO YOUTUBE SHORTS */}
          {cinemaStage === 'assembly' && (
            <div className="space-y-6">
              <section className="atelier-surface space-y-5 rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">
                      Full-Length Feature Mastering (Up to 30 Minutes — Resumable Pipeline)
                    </h3>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
                      Long 30-minute 4K features (~150 shots) exceed any single HTTP request timeout, so Aurelia OS ships a dedicated resumable production orchestrator (<code className="atelier-mono text-slate-200">scripts/cinema_pipeline/produce_film.py</code>) that caches every character sheet, dialogue WAV, Lyria 4 stem, and Omni 1.2 clip on disk, strips all dead pauses, applies broadcast sidechain music ducking (-19 dB verified), masters to YouTube -14 LUFS, and slices vertical 9:16 Shorts automatically.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleComposeLyriaScore()}
                      disabled={composingScore}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-white/[0.08] disabled:opacity-50"
                    >
                      <Music className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
                      <span>{composingScore ? 'Composing Lyria 4...' : 'Audition Lyria 4 Score'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void renderMasterFor(blueprint.shots, blueprint.title)}
                      disabled={renderingMaster}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] hover:bg-[#e5bc6c] disabled:opacity-60"
                    >
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{renderingMaster ? `Rendering ${masterProgress}%…` : 'Render & Download Full Movie'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBlueprintJson}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export 4K CLI Blueprint (.json)</span>
                    </button>
                  </div>
                </div>

                {scoreAudioUrl && (
                  <div className="atelier-well flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                    <span className="text-xs font-medium text-emerald-300">
                      Lyria 4 Original 48 kHz Stereo Score Ready
                    </span>
                    <audio controls src={scoreAudioUrl} className="h-8 max-w-md flex-1" />
                  </div>
                )}

                <div className="atelier-well space-y-2 rounded-xl p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      1-Line Resumable Feature Film Render Command
                    </span>
                    <button
                      type="button"
                      onClick={() => void onCopyWithFeedback('cli_film_cmd', cliProductionCommand)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#d8a84e] hover:underline"
                    >
                      {copiedKey === 'cli_film_cmd' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Copy Command</span>
                    </button>
                  </div>
                  <code className="atelier-mono block overflow-x-auto text-xs text-slate-200">
                    {cliProductionCommand}
                  </code>
                </div>

                {/* Auto YouTube Shorts Queue */}
                <div className="space-y-3 border-t border-white/[0.08] pt-5">
                  <h4 className="text-sm font-semibold text-slate-100">
                    Automatic 9:16 YouTube Shorts Extraction Queue ({blueprint.shortsPlan.length})
                  </h4>
                  <div className="grid gap-3 md:grid-cols-3">
                    {blueprint.shortsPlan.map((sp, i) => (
                      <div key={i} className="atelier-well space-y-1.5 rounded-xl p-4">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="atelier-mono text-[#d8a84e]">9:16 • {sp.durationSeconds}s</span>
                          <span className="text-slate-500">
                            Shots {sp.sourceShotNumbers.join(', ')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-100">{sp.title}</p>
                        <p className="text-xs text-slate-400">&ldquo;{sp.hook}&rdquo;</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {nativeVideoUrl && nativeVideoBlob && (
                <section className="atelier-surface space-y-3 rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-100">Rendered Native AI Pilot Shot</p>
                      <p className="text-xs text-slate-400">{nativeMetaLabel}</p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={nativeVideoUrl}
                        download={nativeFileName}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-2 text-xs font-semibold text-[#0a0a0c]"
                      >
                        <Download className="h-3.5 w-3.5" /> Save MP4
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void handleShareMobileVideo(nativeVideoBlob, nativeFileName, blueprint.title)
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share to YouTube
                      </button>
                    </div>
                  </div>
                  <video
                    controls
                    playsInline
                    width={1280}
                    height={720}
                    src={nativeVideoUrl}
                    className="aspect-video w-full rounded-xl border border-white/[0.08] bg-black"
                  />
                </section>
              )}
            </div>
          )}

          {/* STAGE 5: STUDIO QUALITY GATE & CLOSED-LOOP AUTO-ENHANCER */}
          {cinemaStage === 'quality' && (
            <div className="space-y-6">
              {/* Closed-Loop Control Deck */}
              <section className="atelier-surface space-y-5 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                      Self-Improving Broadcast Critic Loop
                    </p>
                    <h3 className="mt-0.5 text-lg font-medium text-slate-100">
                      Studio Quality Gate &amp; Autonomous Regeneration Engine
                    </h3>
                    <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
                      Combines <strong className="text-slate-200">FFmpeg Broadcast Signal QC</strong> (objective black-frame, freeze-frame, dead-pause, and loudness checks) with our <strong className="text-slate-200">8-Dimension VBench-2.0 + Pixar Studio Multimodal Critic</strong>. Every defect is automatically injected back into <code className="atelier-mono text-slate-200">gemini-omni-1.2-flash</code> (via surgical <code className="atelier-mono text-slate-200">previous_interaction_id</code> edit or upgraded prompt regeneration) with a <strong className="text-emerald-300">Pre-Post Score Rollback Guard</strong> so quality never regresses.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Rollback Guard Active</span>
                  </div>
                </div>

                {/* Configuration Controls */}
                <div className="grid gap-4 md:grid-cols-12">
                  <div className="space-y-1.5 md:col-span-5">
                    <label htmlFor="qc-target" className="text-xs font-medium text-slate-300">
                      Audit Target
                    </label>
                    <select
                      id="qc-target"
                      value={qualityTarget}
                      onChange={(e) =>
                        setQualityTarget(e.target.value as 'lord_shiva_featured' | 'pilot_shot')
                      }
                      className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2.5 text-xs text-slate-100"
                    >
                      <option value="lord_shiva_featured">
                        Lord Shiva 30s HD Teaser (Live MP4 Signal + Rubric Audit)
                      </option>
                      <option value="pilot_shot">
                        Active Feature Blueprint — Shot 1 ({blueprint.shots[0]?.title || 'Pilot Shot'})
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5 md:col-span-4">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="qc-threshold" className="font-medium text-slate-300">
                        Studio Certification Gate
                      </label>
                      <span className="atelier-mono font-semibold text-[#d8a84e]">
                        ≥ {qualityThreshold}/100
                      </span>
                    </div>
                    <input
                      id="qc-threshold"
                      type="range"
                      min={80}
                      max={95}
                      step={1}
                      value={qualityThreshold}
                      onChange={(e) => setQualityThreshold(Number(e.target.value))}
                      className="os-range mt-1 w-full"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-3">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="qc-rounds" className="font-medium text-slate-300">
                        Max Auto-Fix Rounds
                      </label>
                      <span className="atelier-mono font-semibold text-slate-100">
                        {maxQualityRounds} rounds
                      </span>
                    </div>
                    <input
                      id="qc-rounds"
                      type="range"
                      min={1}
                      max={4}
                      step={1}
                      value={maxQualityRounds}
                      onChange={(e) => setMaxQualityRounds(Number(e.target.value))}
                      className="os-range mt-1 w-full"
                    />
                  </div>
                </div>

                {/* Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRunQualityAudit()}
                      disabled={evaluatingQuality}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#d8a84e]/45 bg-[#d8a84e]/15 px-4 py-2 text-xs font-semibold text-[#f0d395] transition hover:bg-[#d8a84e]/25 disabled:opacity-50"
                    >
                      <Gauge className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {evaluatingQuality
                          ? 'Auditing 8 Dimensions...'
                          : 'Run 8-Dimension Studio Audit ($0 / Live Multimodal)'}
                      </span>
                    </button>

                    {qualityReport && (
                      <button
                        type="button"
                        onClick={handleApplyQualityFixesToStoryboard}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                      >
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Inject Critic Fixes Into Shot 1 ($0)</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRunAutonomousEnhanceLoop()}
                    disabled={runningEnhanceLoop}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${runningEnhanceLoop ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>
                      {runningEnhanceLoop
                        ? `Running Auto-Enhance Loop (Up to ${maxQualityRounds} Rounds)...`
                        : `Auto-Generate & Enhance Until ≥ ${qualityThreshold}/100 Pass`}
                    </span>
                  </button>
                </div>
              </section>

              {/* Live 8-Dimension Scorecard & Broadcast Signal Readout */}
              {qualityReport && (
                <section className="atelier-surface space-y-5 rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                    <div className="flex items-center gap-4">
                      <div className="atelier-well flex h-16 w-16 flex-col items-center justify-center rounded-2xl border border-[#d8a84e]/35">
                        <span className="atelier-mono text-2xl font-bold text-[#f6f5f0]">
                          {qualityReport.overallScore}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">/100</span>
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              qualityReport.passedStudioGate
                                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                : 'border-[#d8a84e]/40 bg-[#d8a84e]/15 text-[#f0d395]'
                            }`}
                          >
                            {qualityReport.passedStudioGate ? (
                              <Award className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {qualityReport.passedStudioGate
                                ? 'STUDIO CERTIFIED — READY FOR YOUTUBE'
                                : `NEEDS REFINEMENT (TARGET ≥ ${qualityReport.passThreshold})`}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            Mode: {qualityReport.criticMode.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{qualityReport.rubric}</p>
                      </div>
                    </div>

                    <div className="atelier-mono grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="atelier-well rounded-lg px-3 py-1.5">
                        <p className="text-[10px] text-slate-500">Signal QC</p>
                        <p className="font-semibold text-slate-100">
                          {qualityReport.broadcastQc.broadcastScore}/100
                        </p>
                      </div>
                      <div className="atelier-well rounded-lg px-3 py-1.5">
                        <p className="text-[10px] text-slate-500">Dead Pauses</p>
                        <p className="font-semibold text-emerald-300">
                          {qualityReport.broadcastQc.silenceSegments}
                        </p>
                      </div>
                      <div className="atelier-well rounded-lg px-3 py-1.5">
                        <p className="text-[10px] text-slate-500">Black/Freeze</p>
                        <p className="font-semibold text-slate-100">
                          {qualityReport.broadcastQc.blackSegments}/{qualityReport.broadcastQc.freezeSegments}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 8-Dimension Rubric Grid */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {QUALITY_DIMENSION_META.map((dim) => {
                      const score = Number(qualityReport.dimensions[dim.key] || 0);
                      return (
                        <div key={dim.key} className="atelier-well space-y-1.5 rounded-xl p-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-200">{dim.label}</span>
                            <span
                              className={`atelier-mono font-semibold ${
                                score >= qualityReport.passThreshold
                                  ? 'text-emerald-300'
                                  : score >= 80
                                    ? 'text-[#e5c178]'
                                    : 'text-rose-300'
                              }`}
                            >
                              {score}
                            </span>
                          </div>
                          <progress
                            className="os-progress"
                            value={score}
                            max={100}
                            aria-label={`${dim.label} score ${score} out of 100`}
                          />
                          <p className="text-[10px] text-slate-500">{dim.benchmarkSource}</p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Broadcast Telemetry Detail */}
                  <div className="atelier-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs text-slate-300">
                    <span>
                      <strong className="text-slate-100">FFmpeg Broadcast Telemetry:</strong>{' '}
                      {qualityReport.broadcastQc.width}×{qualityReport.broadcastQc.height} @{' '}
                      {qualityReport.broadcastQc.fps} fps
                      {qualityReport.broadcastQc.meanVolumeDb !== null
                        ? ` • Mean ${qualityReport.broadcastQc.meanVolumeDb} dB / Peak ${qualityReport.broadcastQc.maxVolumeDb} dB`
                        : ''}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {qualityReport.broadcastQc.note}
                    </span>
                  </div>

                  {/* Suggestions & Upgraded Generator Prompts */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="atelier-well space-y-2.5 rounded-xl p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d8a84e]">
                        Actionable Studio Upgrades ({qualityReport.actionableCorrections.length})
                      </p>
                      {qualityReport.criticalDefects.length > 0 && (
                        <ul className="space-y-1.5 text-xs text-rose-200">
                          {qualityReport.criticalDefects.map((defect, i) => (
                            <li key={`def-${i}`} className="flex items-start gap-2">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                              <span>{defect}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <ul className="space-y-2 text-xs text-slate-300">
                        {qualityReport.actionableCorrections.map((fix, i) => (
                          <li key={`fix-${i}`} className="flex items-start gap-2 leading-relaxed">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d8a84e]" />
                            <span>{fix}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="atelier-well space-y-3 rounded-xl p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                          Auto-Upgraded Generator Prompt (Fed Back Into Omni 1.2)
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void onCopyWithFeedback('qc_enhanced_prompt', qualityReport.enhancedPrompt)
                          }
                          className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#d8a84e] hover:underline"
                        >
                          {copiedKey === 'qc_enhanced_prompt' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>Copy</span>
                        </button>
                      </div>
                      <p className="rounded-lg border border-white/[0.06] bg-[#0c0c0f] p-3 text-xs leading-relaxed text-slate-200">
                        {qualityReport.enhancedPrompt}
                      </p>
                      <div className="border-t border-white/[0.06] pt-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Targeted Edit Instruction (when score ≥ 78 via previous_interaction_id)
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {qualityReport.omniEditInstruction}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Autonomous Multi-Round Progression Log & Certified YouTube MP4 */}
              {enhanceLoopResult && enhanceLoopVideoUrl && (
                <section className="atelier-surface space-y-4 rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
                        Autonomous Self-Refinement Output
                      </p>
                      <h4 className="mt-0.5 text-base font-semibold text-slate-100">
                        Best Certified Render: {enhanceLoopResult.bestScore}/100 ({enhanceLoopResult.roundsExecuted} Round
                        {enhanceLoopResult.roundsExecuted > 1 ? 's' : ''})
                        {enhanceLoopResult.rollbackUsed ? ' • Pre-Post Rollback Guard Protected Peak Quality' : ''}
                      </h4>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={enhanceLoopVideoUrl}
                        download={enhanceLoopResult.fileName}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-2 text-xs font-semibold text-[#0a0a0c]"
                      >
                        <Download className="h-3.5 w-3.5" /> Save Certified MP4
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void handleShareMobileVideo(
                            enhanceLoopResult.blob,
                            enhanceLoopResult.fileName,
                            `${blueprint.title} (Studio QC ${enhanceLoopResult.bestScore}/100)`
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share to YouTube
                      </button>
                    </div>
                  </div>

                  {enhanceLoopResult.roundsSummary.length > 0 && (
                    <div className="grid gap-3 md:grid-cols-3">
                      {enhanceLoopResult.roundsSummary.map((item) => (
                        <div key={item.round} className="atelier-well space-y-1.5 rounded-xl p-3.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="atelier-mono font-semibold text-[#d8a84e]">
                              Round {item.round} • {item.mode === 'targeted_edit' ? 'Surgical Edit' : 'Full Render'}
                            </span>
                            <span className="atelier-mono font-bold text-slate-100">
                              {item.overallScore}/100
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {item.passedStudioGate
                              ? 'Passed Studio Certification Gate'
                              : item.keptAsBest
                                ? 'New best score retained — feeding fixes to next round'
                                : 'Rolled back to higher-scoring prior render'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <video
                    controls
                    playsInline
                    width={1280}
                    height={720}
                    src={enhanceLoopVideoUrl}
                    className="aspect-video w-full rounded-xl border border-white/[0.08] bg-black"
                  />
                </section>
              )}

              {/* Best Internet Video Quality Evaluation Stack Matrix */}
              <section className="atelier-surface space-y-4 rounded-2xl p-5 sm:p-6">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                    2026 Studio QC Architecture
                  </p>
                  <h4 className="mt-0.5 text-base font-medium text-slate-100">
                    Top Video Quality-Evaluation Stack Wired Into Aurelia OS
                  </h4>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {VIDEO_QC_PLATFORM_BENCHMARKS.map((platform) => (
                    <div key={platform.name} className="atelier-well space-y-1.5 rounded-xl p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-100">{platform.name}</p>
                        <span className="rounded-md border border-[#d8a84e]/35 bg-[#d8a84e]/10 px-2 py-0.5 font-mono text-[10px] text-[#e5c178]">
                          {platform.integrationStatus}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-300">{platform.role}</p>
                      <p className="text-xs leading-relaxed text-slate-400">{platform.strength}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE 2: INSTANT MOBILE TEASERS & DELIVERED 30S LORD SHIVA HD MP4    */}
      {/* =================================================================== */}
      {studioMode === 'teasers' && (
        <div className="space-y-6">
          {/* Featured Delivered Teaser: 30-Second Lord Shiva HD MP4 */}
          <section className="atelier-surface space-y-4 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                  Ready to Upload
                </p>
                <h2 className="mt-0.5 text-lg font-medium text-slate-100">
                  {FEATURED_LORD_SHIVA_VIDEO.title}
                </h2>
                <p className="text-xs text-slate-400">
                  {FEATURED_LORD_SHIVA_VIDEO.durationLabel} • {FEATURED_LORD_SHIVA_VIDEO.aspectLabel}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={FEATURED_LORD_SHIVA_VIDEO.videoUrl}
                  download="lord_shiva_teaser_30s.mp4"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download MP4</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void onCopyWithFeedback(
                      'shiva_yt_meta',
                      `${FEATURED_LORD_SHIVA_VIDEO.youtubeTitle}\n\n${FEATURED_LORD_SHIVA_VIDEO.youtubeDescription}`
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                >
                  {copiedKey === 'shiva_yt_meta' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>Copy YouTube SEO</span>
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black">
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

          {/* Quick Teaser Studio (Lord Rama, Shorts, Custom) */}
          <section className="atelier-surface space-y-5 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-100">
                  Instant Mobile Teaser &amp; Shorts Generator
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="cursor-pointer rounded-lg border border-white/[0.1] bg-[#0e0e11] px-2.5 py-1 text-xs text-slate-300 hover:border-[#d8a84e]/50 hover:text-slate-100"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <div className="space-y-1 md:col-span-4">
                <label htmlFor="video-topic-prompt" className="text-xs font-medium text-slate-300">
                  Teaser Prompt
                </label>
                <textarea
                  id="video-topic-prompt"
                  rows={2}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  maxLength={600}
                  className="w-full rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-[#d8a84e] focus:outline-none"
                />
              </div>

              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
                aria-label="YouTube aspect ratio"
                className="rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
              >
                <option value="16:9">16:9 YouTube Widescreen</option>
                <option value="9:16">9:16 YouTube Shorts</option>
              </select>

              <select
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(Number(e.target.value) as VideoDurationSeconds)}
                aria-label="Teaser duration"
                className="rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
              >
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
              </select>

              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as VideoResolution)}
                aria-label="Native AI resolution"
                className="rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
              </select>

              <button
                type="button"
                onClick={() => void handleBuildStoryboard()}
                disabled={buildingStoryboard || !topic.trim()}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#d8a84e]" />
                <span>{buildingStoryboard ? 'Drafting...' : 'Refresh Storyboard'}</span>
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleRenderInstantTeaser()}
                disabled={renderingInstant || !topic.trim()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2.5 text-sm font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>
                  {renderingInstant
                    ? `Rendering Scene ${renderSceneIdx + 1}/4 (${renderPct}%)...`
                    : `Render $0 Instant ${durationSeconds}s Teaser`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleGenerateNativeOmniVideo()}
                disabled={generatingNative || !topic.trim()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.09] disabled:opacity-50"
              >
                <Film className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                <span>
                  {generatingNative
                    ? 'Generating Native AI MP4...'
                    : `Generate Native ${durationSeconds}s AI MP4 (Omni 1.2)`}
                </span>
              </button>
            </div>

            {/* Live Render Canvas */}
            <div className={renderingInstant ? 'space-y-2' : 'hidden'}>
              <div className="flex justify-between text-xs text-[#d8a84e]">
                <span>Recording Scene {renderSceneIdx + 1} of {storyboard.scenes.length}...</span>
                <span className="atelier-mono">{renderPct}%</span>
              </div>
              <progress max={100} value={renderPct} aria-label="Render progress" className="os-progress w-full" />
              <canvas
                ref={canvasRef}
                className={`mx-auto rounded-xl border border-white/[0.08] bg-black ${
                  aspectRatio === '9:16' ? 'max-h-[420px] aspect-[9/16]' : 'w-full max-w-2xl aspect-video'
                }`}
              />
            </div>

            {instantVideo && !renderingInstant && (
              <div className="atelier-well space-y-3 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-300">
                    Ready: {instantVideo.fileName} ({(instantVideo.blob.size / (1024 * 1024)).toFixed(1)} MB)
                  </p>
                  <div className="flex gap-2">
                    <a
                      href={instantVideo.url}
                      download={instantVideo.fileName}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#d8a84e] px-3 py-1.5 text-xs font-semibold text-[#0a0a0c]"
                    >
                      <Download className="h-3.5 w-3.5" /> Save
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void handleShareMobileVideo(instantVideo.blob, instantVideo.fileName, storyboard.youtubeTitle)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-slate-200"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share to YouTube
                    </button>
                  </div>
                </div>
                <video
                  controls
                  playsInline
                  width={instantVideo.width}
                  height={instantVideo.height}
                  src={instantVideo.url}
                  className={`mx-auto rounded-xl border border-white/[0.08] bg-black ${
                    aspectRatio === '9:16' ? 'max-h-[460px] aspect-[9/16]' : 'w-full aspect-video'
                  }`}
                />
              </div>
            )}

            {/* Google Flow 4-Scene Prompts */}
            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  4-Scene Google Flow Prompts &amp; YouTube Metadata
                </h4>
                <button
                  type="button"
                  onClick={() => void onCopyWithFeedback('flow_prompts', allFlowPromptsText)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#d8a84e] hover:underline"
                >
                  {copiedKey === 'flow_prompts' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy All 4 Prompts</span>
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {storyboard.scenes.map((s) => (
                  <div key={s.index} className="atelier-well space-y-1 rounded-xl p-3.5">
                    <p className="atelier-mono text-[11px] text-[#d8a84e]">
                      Scene {s.index} • {s.timeWindow}
                    </p>
                    <p className="text-xs font-semibold text-slate-100">{s.headline}</p>
                    <p className="text-xs leading-relaxed text-slate-400">{s.flowPrompt}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
