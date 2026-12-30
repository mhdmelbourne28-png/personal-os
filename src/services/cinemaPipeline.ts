export type FilmTargetMinutes = 0.5 | 1 | 5 | 15 | 30;
export type FilmResolution = '1080p' | '4k';
export type LipSyncMode = 'native_omni_av' | 'tts_neural_lipsync';
export type DurationAdjustMode = 'auto_split_cuts' | 'auto_extend_chain' | 'manual';
export type MusicCueMode =
  | 'intro_swell'
  | 'dialogue_duck'
  | 'emotional_bed'
  | 'epic_climax'
  | 'outro_fade';

export interface VideoLanguageOption {
  code: string; // BCP-47 locale
  name: string;
  nativeLabel: string;
  wordsPerSecond: number;
}

export const SUPPORTED_VIDEO_LANGUAGES: VideoLanguageOption[] = [
  { code: 'en-US', name: 'English', nativeLabel: 'English', wordsPerSecond: 2.45 },
  { code: 'hi-IN', name: 'Hindi', nativeLabel: 'हिन्दी (Hindi)', wordsPerSecond: 2.35 },
  { code: 'gu-IN', name: 'Gujarati', nativeLabel: 'ગુજરાતી (Gujarati)', wordsPerSecond: 2.3 },
  { code: 'sa-IN', name: 'Sanskrit', nativeLabel: 'संस्कृतम् (Sanskrit)', wordsPerSecond: 2.1 },
  { code: 'ta-IN', name: 'Tamil', nativeLabel: 'தமிழ் (Tamil)', wordsPerSecond: 2.25 },
  { code: 'te-IN', name: 'Telugu', nativeLabel: 'తెలుగు (Telugu)', wordsPerSecond: 2.25 },
  { code: 'mr-IN', name: 'Marathi', nativeLabel: 'मराठी (Marathi)', wordsPerSecond: 2.3 },
  { code: 'bn-IN', name: 'Bengali', nativeLabel: 'বাংলা (Bengali)', wordsPerSecond: 2.3 },
  { code: 'pa-IN', name: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ (Punjabi)', wordsPerSecond: 2.35 },
  { code: 'ur-PK', name: 'Urdu', nativeLabel: 'اردو (Urdu)', wordsPerSecond: 2.3 },
  { code: 'es-ES', name: 'Spanish', nativeLabel: 'Español (Spanish)', wordsPerSecond: 2.6 },
  { code: 'fr-FR', name: 'French', nativeLabel: 'Français (French)', wordsPerSecond: 2.5 },
  { code: 'de-DE', name: 'German', nativeLabel: 'Deutsch (German)', wordsPerSecond: 2.25 },
  { code: 'ja-JP', name: 'Japanese', nativeLabel: '日本語 (Japanese)', wordsPerSecond: 2.2 },
  { code: 'ko-KR', name: 'Korean', nativeLabel: '한국어 (Korean)', wordsPerSecond: 2.25 },
  { code: 'zh-CN', name: 'Mandarin Chinese', nativeLabel: '中文 (Mandarin)', wordsPerSecond: 2.3 },
  { code: 'ar-SA', name: 'Arabic', nativeLabel: 'العربية (Arabic)', wordsPerSecond: 2.2 },
  { code: 'pt-BR', name: 'Portuguese', nativeLabel: 'Português (Portuguese)', wordsPerSecond: 2.5 },
  { code: 'it-IT', name: 'Italian', nativeLabel: 'Italiano (Italian)', wordsPerSecond: 2.55 },
  { code: 'ru-RU', name: 'Russian', nativeLabel: 'Русский (Russian)', wordsPerSecond: 2.25 },
  { code: 'id-ID', name: 'Indonesian', nativeLabel: 'Bahasa Indonesia', wordsPerSecond: 2.4 },
  { code: 'tr-TR', name: 'Turkish', nativeLabel: 'Türkçe (Turkish)', wordsPerSecond: 2.3 },
  { code: 'vi-VN', name: 'Vietnamese', nativeLabel: 'Tiếng Việt', wordsPerSecond: 2.4 },
  { code: 'th-TH', name: 'Thai', nativeLabel: 'ไทย (Thai)', wordsPerSecond: 2.25 },
];

export function resolveLanguageOption(codeOrName?: string): VideoLanguageOption {
  const q = String(codeOrName || '').trim().toLowerCase();
  const found = SUPPORTED_VIDEO_LANGUAGES.find(
    (l) => l.code.toLowerCase() === q || l.name.toLowerCase() === q
  );
  if (found) return found;
  if (q && q !== 'custom') {
    const clean = String(codeOrName || 'English').trim().slice(0, 40);
    return { code: 'custom', name: clean, nativeLabel: clean, wordsPerSecond: 2.35 };
  }
  return SUPPORTED_VIDEO_LANGUAGES[0];
}

export interface FilmCharacter {
  id: string;
  name: string;
  role: string;
  visualDna: string;
  turnaroundPrompt: string;
  ttsVoice: string;
  vocalStyle: string;
}

export interface ShotDialogueLine {
  speaker: string;
  style: string;
  text: string;
}

export interface FilmShot {
  id: string;
  shotNumber: number;
  act: 1 | 2 | 3;
  title: string;
  durationSeconds: number;
  omniSegments?: number[]; // e.g. [10, 8] when seamless extension avoids any audio/video stretch
  characters: string[];
  cameraDirection: string;
  visualPrompt: string;
  dialogues: ShotDialogueLine[];
  musicCue: MusicCueMode;
  shortClip: boolean;
  shortHook?: string;
}

export interface FilmActSummary {
  actNumber: 1 | 2 | 3;
  title: string;
  timeRange: string;
  summary: string;
  shotCount: number;
}

export interface FilmShortPlan {
  title: string;
  hook: string;
  sourceShotNumbers: number[];
  aspectRatio: '9:16';
  durationSeconds: number;
}

export interface FilmProductionEstimate {
  totalShots: number;
  totalMinutes: number;
  characterSheetsCount: number;
  dialogueShotsCount: number;
  scoreTracksCount: number;
  shortsCount: number;
  estApiRenderMinutes: number;
  estBudgetRangeUsd: string;
}

export interface FeatureFilmBlueprint {
  id: string;
  title: string;
  logline: string;
  targetMinutes: FilmTargetMinutes;
  resolution: FilmResolution;
  aspectRatio: '16:9';
  languageCode: string;
  languageName: string;
  lipSyncMode: LipSyncMode;
  durationAdjustMode: DurationAdjustMode;
  engineMode: 'gemini' | 'atelier_architect';
  styleLock: string;
  cinemaStyle?: CinemaVisualStyle;
  researchBrief: {
    culturalHistoricalNotes: string[];
    visualWorldNotes: string[];
    pacingStrategy: string;
    audioEngineeringSpec: string;
  };
  acts: FilmActSummary[];
  characters: FilmCharacter[];
  shots: FilmShot[];
  musicScorePrompt: string;
  shortsPlan: FilmShortPlan[];
  productionEstimate: FilmProductionEstimate;
}

export const PIXAR_3D_STYLE_LOCK =
  'Pixar-quality 3D CGI animated feature film frame, expressive stylized character proportions with luminous corneal eye catchlights, physically based subsurface skin scattering, tactile hand-woven cloth simulation, volumetric god-rays, rich atmospheric depth, theatrical 24fps anamorphic lens, zero uncanny valley, no embedded text.';

export const GEMINI_TTS_VOICES = [
  { id: 'Charon', tone: 'Deep, calm, heroic baritone' },
  { id: 'Kore', tone: 'Warm, luminous, expressive alto' },
  { id: 'Fenrir', tone: 'Commanding, resonant, dramatic bass' },
  { id: 'Puck', tone: 'Youthful, energetic, agile tenor' },
  { id: 'Aoede', tone: 'Poetic, serene, storytelling narrator' },
  { id: 'Orus', tone: 'Wise, grounded mentor voice' },
];

export interface DialogueTimingAnalysis {
  wordCount: number;
  estimatedSpeechSeconds: number;
  deadAirSeconds: number;
  recommendedClipSeconds: number;
  omniSegments: number[];
  status: 'zero_pause_optimal' | 'tight_fit' | 'trim_recommended' | 'split_needed';
  label: string;
}

export function computeOmniSegmentsForDuration(totalSeconds: number): number[] {
  const safe = Math.max(4, Math.ceil(totalSeconds));
  if (safe <= 15) return [safe];
  const segments: number[] = [];
  let remaining = safe;
  while (remaining > 15) {
    const chunk = remaining > 22 ? 12 : Math.ceil(remaining / 2);
    segments.push(chunk);
    remaining -= chunk;
  }
  if (remaining > 0) segments.push(Math.max(4, remaining));
  return segments;
}

export function estimateSpeechSeconds(text: string, languageCode = 'en-US'): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const lang = resolveLanguageOption(languageCode);
  // Handle CJK / Thai scripts where spaces are rare (~4.2 syllables/chars per sec)
  const isNoSpaceScript = /[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/.test(trimmed);
  if (isNoSpaceScript) {
    const chars = trimmed.replace(/\s+/g, '').length;
    return Math.round((chars / 4.2) * 10) / 10;
  }
  const words = trimmed.split(/\s+/).length;
  return Math.round((words / lang.wordsPerSecond) * 10) / 10;
}

export function analyzeDialogueTiming(
  shot: FilmShot,
  languageCode = 'en-US'
): DialogueTimingAnalysis {
  const combined = shot.dialogues.map((d) => d.text.trim()).filter(Boolean).join(' ');
  const wordCount = combined ? combined.split(/\s+/).length : 0;
  if (wordCount === 0) {
    return {
      wordCount: 0,
      estimatedSpeechSeconds: 0,
      deadAirSeconds: shot.durationSeconds,
      recommendedClipSeconds: shot.durationSeconds,
      omniSegments: computeOmniSegmentsForDuration(shot.durationSeconds),
      status: 'zero_pause_optimal',
      label: 'Visual swell (BGM rises to 100%)',
    };
  }
  const estimatedSpeechSeconds = estimateSpeechSeconds(combined, languageCode);
  const recommendedClipSeconds = Math.max(4, Math.ceil(estimatedSpeechSeconds + 0.5));
  const omniSegments = computeOmniSegmentsForDuration(Math.max(shot.durationSeconds, recommendedClipSeconds));
  const deadAirSeconds = Math.round((shot.durationSeconds - estimatedSpeechSeconds) * 10) / 10;

  if (deadAirSeconds < -0.4) {
    return {
      wordCount,
      estimatedSpeechSeconds,
      deadAirSeconds,
      recommendedClipSeconds,
      omniSegments,
      status: 'split_needed',
      label: `Over clip by ${Math.abs(deadAirSeconds).toFixed(1)}s (${estimatedSpeechSeconds}s speech vs ${shot.durationSeconds}s clip) — click Auto-Fit to eliminate stretch`,
    };
  }
  if (shot.durationSeconds > 15) {
    return {
      wordCount,
      estimatedSpeechSeconds,
      deadAirSeconds: Math.max(0, deadAirSeconds),
      recommendedClipSeconds,
      omniSegments: shot.omniSegments || computeOmniSegmentsForDuration(shot.durationSeconds),
      status: 'zero_pause_optimal',
      label: `Auto-chained (${(shot.omniSegments || computeOmniSegmentsForDuration(shot.durationSeconds)).map((s) => `${s}s`).join(' + ')}) • Zero audio/video stretch`,
    };
  }
  if (deadAirSeconds <= 1.4) {
    return {
      wordCount,
      estimatedSpeechSeconds,
      deadAirSeconds: Math.max(0, deadAirSeconds),
      recommendedClipSeconds,
      omniSegments: [shot.durationSeconds],
      status: 'zero_pause_optimal',
      label: 'Zero-pause lock • Exact clip-to-speech fit (0% stretch)',
    };
  }
  if (deadAirSeconds <= 2.6) {
    return {
      wordCount,
      estimatedSpeechSeconds,
      deadAirSeconds,
      recommendedClipSeconds,
      omniSegments: [shot.durationSeconds],
      status: 'tight_fit',
      label: 'Auto-trimmed by ffmpeg silenceremove (0% stretch)',
    };
  }
  return {
    wordCount,
    estimatedSpeechSeconds,
    deadAirSeconds,
    recommendedClipSeconds,
    omniSegments: [recommendedClipSeconds],
    status: 'trim_recommended',
    label: `${deadAirSeconds.toFixed(1)}s extra visual tail — Auto-Fit tightens clip to ${recommendedClipSeconds}s`,
  };
}

/**
 * Automatically eliminates every dialogue/video duration mismatch (such as 17s speech in a 15s clip)
 * WITHOUT stretching audio or slowing frames:
 * - 'auto_split_cuts': splits multi-line overflowing shots cleanly into Pixar shot-reverse-shot cuts (each <= 15s)
 * - 'auto_extend_chain': extends clip duration seamlessly via Omni 1.2 chained segments (e.g. 10s + 8s)
 * - Also tightens bloated clip durations down to exact zero-pause speech length (+0.5s breathing headroom).
 */
export function autoFitShotsTiming(
  shots: FilmShot[],
  mode: DurationAdjustMode = 'auto_split_cuts',
  languageCode = 'en-US'
): FilmShot[] {
  if (mode === 'manual') return shots;
  const output: FilmShot[] = [];

  for (const shot of shots) {
    if (shot.dialogues.length === 0) {
      output.push({
        ...shot,
        omniSegments: computeOmniSegmentsForDuration(shot.durationSeconds),
      });
      continue;
    }

    const totalSpeech = estimateSpeechSeconds(
      shot.dialogues.map((d) => d.text).join(' '),
      languageCode
    );
    const idealSeconds = Math.max(4, Math.ceil(totalSpeech + 0.5));

    // If speech exceeds 15s and we have multiple dialogue lines in 'auto_split_cuts' mode,
    // split cleanly on speaker lines so every shot stays native <= 15s with crisp close-up lip-sync!
    if (mode === 'auto_split_cuts' && idealSeconds > 15 && shot.dialogues.length > 1) {
      shot.dialogues.forEach((line, lineIdx) => {
        const lineSec = estimateSpeechSeconds(line.text, languageCode);
        const cutDur = Math.max(5, Math.ceil(lineSec + 0.6));
        const segments = computeOmniSegmentsForDuration(cutDur);
        output.push({
          ...shot,
          id: `${shot.id}_cut${lineIdx + 1}`,
          title: `${shot.title} (${line.speaker.split(' ')[0]} Beat)`,
          durationSeconds: cutDur,
          omniSegments: segments,
          cameraDirection:
            lineIdx === 0
              ? shot.cameraDirection
              : `Expressive reverse close-up on ${line.speaker} (clear front/3/4 mouth visibility for 100% lip-sync)`,
          dialogues: [line],
        });
      });
      continue;
    }

    // Otherwise auto-fit clip duration exactly to speech (with seamless Omni chaining if > 15s)
    const segments = computeOmniSegmentsForDuration(idealSeconds);
    output.push({
      ...shot,
      durationSeconds: idealSeconds,
      omniSegments: segments,
    });
  }

  return output.map((s, idx) => ({ ...s, shotNumber: idx + 1 }));
}

export function computeProductionEstimate(
  targetMinutes: FilmTargetMinutes,
  resolution: FilmResolution,
  charactersCount: number,
  shortsCount: number
): FilmProductionEstimate {
  const totalSeconds = targetMinutes * 60;
  const totalShots = Math.max(6, Math.round(totalSeconds / 12)); // 12s avg shot
  const dialogueShotsCount = Math.round(totalShots * 0.72);
  const scoreTracksCount = Math.max(1, Math.ceil(targetMinutes / 4)); // Lyria 4 generates up to 5 min/track
  // Conservative realistic order-of-magnitude API render estimates
  const perShotCostLow = resolution === '4k' ? 0.65 : 0.35;
  const perShotCostHigh = resolution === '4k' ? 1.4 : 0.75;
  const lowTotal = Math.round(totalShots * perShotCostLow + scoreTracksCount * 0.1 + charactersCount * 0.12);
  const highTotal = Math.round(totalShots * perShotCostHigh + scoreTracksCount * 0.15 + charactersCount * 0.25);
  const estApiRenderMinutes = Math.max(4, Math.round((totalShots * (resolution === '4k' ? 1.8 : 0.9)) / 3));

  return {
    totalShots,
    totalMinutes: targetMinutes,
    characterSheetsCount: Math.max(2, charactersCount),
    dialogueShotsCount,
    scoreTracksCount,
    shortsCount: Math.max(2, shortsCount),
    estApiRenderMinutes,
    estBudgetRangeUsd: `$${lowTotal}–$${highTotal} (resumable shot cache prevents re-billing)`,
  };
}

export interface CinemaPreset {
  id: string;
  label: string;
  idea: string;
  targetMinutes: FilmTargetMinutes;
  resolution: FilmResolution;
}

export const CINEMA_PRESETS: CinemaPreset[] = [
  {
    id: 'rama_30m',
    label: 'Lord Rama — 30-Min 3D Animated Feature',
    idea: 'The Legend of Lord Rama: From the Golden Dawn of Ayodhya to the Triumph of Dharma — a 30-minute Pixar-quality 3D animated feature film',
    targetMinutes: 30,
    resolution: '4k',
  },
  {
    id: 'shiva_15m',
    label: 'Lord Shiva — 15-Min Adi Yogi 3D Epic',
    idea: 'Adi Yogi of Mount Kailash: The Cosmic Awakening of Lord Shiva — a 15-minute Pixar-quality 3D animated film',
    targetMinutes: 15,
    resolution: '1080p',
  },
  {
    id: 'hanuman_5m',
    label: 'Hanuman — 5-Min Leap Across the Ocean',
    idea: 'Hanuman: The Leap of Unshakable Faith across the Ocean to Lanka — a 5-minute Pixar-quality 3D animated short film',
    targetMinutes: 5,
    resolution: '1080p',
  },
];

function buildBaseFilmBlueprint(
  rawIdea: string,
  targetMinutes: FilmTargetMinutes = 30,
  resolution: FilmResolution = '1080p',
  options: {
    languageCode?: string;
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    durationAdjustMode?: DurationAdjustMode;
  } = {}
): FeatureFilmBlueprint {
  const idea = rawIdea.trim() || CINEMA_PRESETS[0].idea;
  const lower = idea.toLowerCase();
  const isRama = /(rama|ram\b|ayodhya|sita|hanuman|ramayana)/.test(lower);
  const isShiva = /(shiva|mahadev|kailash|adiyogi|rudra)/.test(lower);
  const lang = resolveLanguageOption(options.languageCode || options.languageName || 'en-US');
  const languageCode = lang.code;
  const languageName = options.languageName?.trim() || lang.name;
  const lipSyncMode: LipSyncMode = options.lipSyncMode || 'native_omni_av';
  const durationAdjustMode: DurationAdjustMode = options.durationAdjustMode || 'auto_split_cuts';

  const act1End = Math.round(targetMinutes * 0.25);
  const act2End = Math.round(targetMinutes * 0.75);
  const totalEstShots = Math.max(6, Math.round((targetMinutes * 60) / 12));

  if (isRama) {
    const characters: FilmCharacter[] = [
      {
        id: 'lord_rama',
        name: 'Lord Rama',
        role: 'Protagonist — Maryada Purushottam',
        visualDna:
          'Graceful noble 3D animated prince with serene luminous amber-brown eyes, subtle dusky-emerald skin undertone with realistic subsurface scattering, flowing saffron-gold handwoven dhoti, sacred Kodanda bow slung cleanly across back, warm sunrise rim light.',
        turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Full character turnaround sheet (front, 3/4, close-up expression) of Lord Rama in warm saffron and gold silk holding the sacred bow Kodanda.`,
        ttsVoice: 'Charon',
        vocalStyle: 'Calm, compassionate, steady regal clarity with quiet emotional strength',
      },
      {
        id: 'mata_sita',
        name: 'Mata Sita',
        role: 'Co-Lead — Strength & Grace',
        visualDna:
          'Expressive 3D animated princess with warm resolute eyes, intricate woven crimson-and-gold silk saree with micro-embroidered borders, jasmine garland in dark braided hair, soft golden bounce light.',
        turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Full character turnaround sheet (front, 3/4, expression study) of Mata Sita in embroidered crimson and gold silk, serene courageous gaze.`,
        ttsVoice: 'Kore',
        vocalStyle: 'Warm, articulate, gentle yet unshakably resolute',
      },
      {
        id: 'lord_hanuman',
        name: 'Lord Hanuman',
        role: 'Devoted Ally — Courage & Joy',
        visualDna:
          'Heroic stylized 3D vanara warrior with expressive bright eyes, warm vermilion-gold armor bands, radiant golden gada mace, wind-swept fur detail with Pixar-grade grooming simulation.',
        turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Full character turnaround sheet (front, 3/4, heroic pose) of Lord Hanuman with radiant golden gada mace and joyful fierce devotion.`,
        ttsVoice: 'Puck',
        vocalStyle: 'Energetic, deeply loyal, fearless, resonant warmth',
      },
      {
        id: 'narrator',
        name: 'Sutradhar (Narrator)',
        role: 'Storyteller Voice',
        visualDna: 'Off-screen poetic storytelling voice guiding visual transitions.',
        turnaroundPrompt: 'Voice-only narrator role.',
        ttsVoice: 'Aoede',
        vocalStyle: 'Timeless, lyrical, intimate theatrical narration',
      },
    ];

    const shots: FilmShot[] = [
      {
        id: 'shot_01',
        shotNumber: 1,
        act: 1,
        title: 'Golden Dawn Over Ayodhya',
        durationSeconds: 12,
        characters: ['Sutradhar (Narrator)'],
        cameraDirection: 'Sweeping aerial crane glide over Sarayu River into carved golden temple spires',
        visualPrompt:
          'Dawn breaks over ancient Ayodhya in breathtaking 3D animation; warm mist curls above the glowing Sarayu River, thousands of lotus blossoms drift past sandstone ghats as saffron sunlight bathes temple banners.',
        dialogues: [
          {
            speaker: 'Sutradhar (Narrator)',
            style: 'warm, awe-inspired, unhurried opening cadence',
            text: 'Before kingdoms rose in marble and gold, Ayodhya shone with a rarer light—the promise that truth never bends.',
          },
        ],
        musicCue: 'intro_swell',
        shortClip: true,
        shortHook: 'THE GOLDEN DAWN OF AYODHYA',
      },
      {
        id: 'shot_02',
        shotNumber: 2,
        act: 1,
        title: 'The Vow of Dharma',
        durationSeconds: 12,
        characters: ['Lord Rama', 'Mata Sita'],
        cameraDirection: 'Intimate 50mm over-the-shoulder dolly push with soft floating dust motes',
        visualPrompt:
          'Lord Rama stands beside Mata Sita on a sunlit palace colonnade overlooking Ayodhya; warm subsurface skin glow, delicate breeze lifting silk folds, expressive eye contact full of quiet determination.',
        dialogues: [
          {
            speaker: 'Lord Rama',
            style: 'calm, steady, compassionate resolve',
            text: 'A crown is only metal, Sita. What endures across every age is the word we keep when the road grows dark.',
          },
          {
            speaker: 'Mata Sita',
            style: 'tender, unwavering courage',
            text: 'Then wherever that road leads, we walk it together—without fear and without hesitation.',
          },
        ],
        musicCue: 'dialogue_duck',
        shortClip: true,
        shortHook: 'A CROWN IS ONLY METAL',
      },
      {
        id: 'shot_03',
        shotNumber: 3,
        act: 2,
        title: 'Into the Emerald Forest',
        durationSeconds: 10,
        characters: ['Lord Rama', 'Mata Sita'],
        cameraDirection: 'Low-angle tracking shot through towering banyan roots and emerald light shafts',
        visualPrompt:
          'Lord Rama and Mata Sita journey through the lush Panchavati forest; dappled volumetric sunbeams pierce emerald leaves, deer pause beside a crystal stream, cinematic Pixar foliage detail.',
        dialogues: [],
        musicCue: 'emotional_bed',
        shortClip: false,
      },
      {
        id: 'shot_04',
        shotNumber: 4,
        act: 2,
        title: 'Hanuman Discovers His Strength',
        durationSeconds: 12,
        characters: ['Lord Hanuman'],
        cameraDirection: 'Dramatic low-angle spiral rise atop Mahendra Mountain facing the roaring ocean',
        visualPrompt:
          'Lord Hanuman stands on a cliff high above the vast sparkling ocean at sunrise; wind ripples his saffron wrap, golden aura gathers around his shoulders as storm clouds part ahead.',
        dialogues: [
          {
            speaker: 'Lord Hanuman',
            style: 'rising conviction, joyous power',
            text: 'No ocean is wider than devotion, and no shadow can stand before the name of Shri Ram!',
          },
        ],
        musicCue: 'dialogue_duck',
        shortClip: true,
        shortHook: 'NO OCEAN IS WIDER THAN DEVOTION',
      },
      {
        id: 'shot_05',
        shotNumber: 5,
        act: 3,
        title: 'Drawing the Celestial Kodanda',
        durationSeconds: 12,
        characters: ['Lord Rama'],
        cameraDirection: 'Slow-motion anamorphic push-in with glowing golden embers and swirling clouds',
        visualPrompt:
          'Lord Rama raises the radiant golden bow Kodanda beneath a crimson-gold twilight sky; sparks of celestial light trace the bowstring as the wind stills and his gaze locks forward in serene mastery.',
        dialogues: [
          {
            speaker: 'Lord Rama',
            style: 'deep, commanding stillness',
            text: 'Let pride fall away, so peace may return to every living heart.',
          },
        ],
        musicCue: 'epic_climax',
        shortClip: true,
        shortHook: 'THE CELESTIAL KODANDA RISES',
      },
      {
        id: 'shot_06',
        shotNumber: 6,
        act: 3,
        title: 'Deepavali — The Return of Light',
        durationSeconds: 14,
        characters: ['Lord Rama', 'Mata Sita', 'Lord Hanuman', 'Sutradhar (Narrator)'],
        cameraDirection: 'Grand crane pull-back revealing millions of glowing clay diyas across Ayodhya',
        visualPrompt:
          'Night falls over Ayodhya transformed into a sea of warm golden light as thousands of clay lamps illuminate palaces, rivers, and smiling citizens welcoming Lord Rama, Mata Sita, and Lord Hanuman home.',
        dialogues: [
          {
            speaker: 'Sutradhar (Narrator)',
            style: 'triumphant, deeply moving closing warmth',
            text: 'And so darkness learned what every lamp remembers: a single flame of dharma can awaken the whole world.',
          },
        ],
        musicCue: 'outro_fade',
        shortClip: true,
        shortHook: 'THE NIGHT AYODHYA LIT THE WORLD',
      },
    ];

    const shortsPlan: FilmShortPlan[] = [
      {
        title: 'Short 1: The Vow of Dharma (9:16)',
        hook: 'A crown is only metal — watch this 3D Pixar-style Ayodhya scene',
        sourceShotNumbers: [1, 2],
        aspectRatio: '9:16',
        durationSeconds: 24,
      },
      {
        title: 'Short 2: Hanuman’s Leap of Faith (9:16)',
        hook: 'No ocean is wider than devotion',
        sourceShotNumbers: [4],
        aspectRatio: '9:16',
        durationSeconds: 15,
      },
      {
        title: 'Short 3: The Night Ayodhya Lit the World (9:16)',
        hook: 'The Deepavali homecoming finale in 4K 3D animation',
        sourceShotNumbers: [5, 6],
        aspectRatio: '9:16',
        durationSeconds: 26,
      },
    ];

    const fittedShots = autoFitShotsTiming(shots, durationAdjustMode, languageCode);

    return {
      id: `film_rama_${targetMinutes}m`,
      title: `The Legend of Lord Rama — ${targetMinutes}-Minute 3D Feature`,
      logline:
        'A theatrical Pixar-grade 3D animated epic tracing Lord Rama’s journey from the golden dawn of Ayodhya through exile, devotion, and the luminous triumph of dharma.',
      targetMinutes,
      resolution,
      aspectRatio: '16:9',
      languageCode,
      languageName,
      lipSyncMode,
      durationAdjustMode,
      engineMode: 'atelier_architect',
      styleLock: PIXAR_3D_STYLE_LOCK,
      researchBrief: {
        culturalHistoricalNotes: [
          'Rooted in Valmiki Ramayana themes of Maryada (dignity under trial), loyalty, and luminous compassion rather than mere spectacle.',
          'Architectural motifs inspired by classical Nagara sandstone carved pillars, Sarayu river ghats, and hand-spun saffron/crimson natural dyes.',
          'Respectful, noble character design avoiding caricature—emphasizing serene facial micro-expressions and warm cinematic eye catchlights.',
        ],
        visualWorldNotes: [
          'Color script evolves across 3 Acts: Act I Warm Saffron & Ivory → Act II Deep Panchavati Emerald & Twilight Indigo → Act III Radiant Deepavali Gold.',
          'Every shot locks up to 6 character turnaround sheets via Gemini Omni 1.2 Flash reference-to-video (R2V) for 100% visual identity continuity.',
        ],
        pacingStrategy: `${targetMinutes}-minute feature in ${languageName} (${languageCode}) structured across 3 Acts (~${totalEstShots} modular zero-stretch shots) with automatic clip-to-dialogue fitting and zero dead silence at clip boundaries.`,
        audioEngineeringSpec:
          lipSyncMode === 'native_omni_av'
            ? `Native Unified Audio-Visual Lip-Sync (${languageName}) inside gemini-omni-1.2-flash (lips + native speech generated together for 100% articulation match) + auto-chained segments (>15s) + lyria-4 48 kHz orchestral score ducked via ffmpeg sidechaincompress (-16 to -19 dB) → YouTube -14 LUFS master.`
            : `Multi-speaker ${languageName} (${languageCode}) WAV stems via gemini-3.8-flash-tts → ffmpeg silenceremove (0.02s start / 0.18s max mid-pause) → Neural Lip-Sync Lock (Sync.so / MuseTalk pass) + lyria-4 48 kHz orchestral score → ffmpeg sidechaincompress (-16 dB automatic BGM ducking) → YouTube -14 LUFS master.`,
      },
      acts: [
        {
          actNumber: 1,
          title: 'Act I — The Golden Dawn of Ayodhya',
          timeRange: `00:00 – ${String(act1End).padStart(2, '0')}:00`,
          summary: 'Establish Ayodhya’s warmth, Rama and Sita’s bond, and the noble vow that launches the exile.',
          shotCount: Math.max(2, Math.round(totalEstShots * 0.25)),
        },
        {
          actNumber: 2,
          title: 'Act II — Forest of Trials & The Alliance of Devotion',
          timeRange: `${String(act1End).padStart(2, '0')}:00 – ${String(act2End).padStart(2, '0')}:00`,
          summary: 'Panchavati journey, loss and resolve, meeting Hanuman, and the legendary leap across the sea.',
          shotCount: Math.max(2, Math.round(totalEstShots * 0.5)),
        },
        {
          actNumber: 3,
          title: 'Act III — The Triumph of Dharma & Deepavali Homecoming',
          timeRange: `${String(act2End).padStart(2, '0')}:00 – ${String(targetMinutes).padStart(2, '0')}:00`,
          summary: 'Raising the Kodanda, victory of light over ego, and Ayodhya illuminated by a million lamps.',
          shotCount: Math.max(2, totalEstShots - Math.round(totalEstShots * 0.75)),
        },
      ],
      characters,
      shots: fittedShots,
      musicScorePrompt:
        'Breathtaking theatrical Pixar-meets-Indian-classical orchestral film score at 48kHz stereo: warm solo bansuri flute, sweeping cello and violin strings, resonant tanpura drone in D, soft temple bell harmonics, building to a triumphant orchestral crescendo. Strictly instrumental, zero vocals.',
      shortsPlan,
      productionEstimate: computeProductionEstimate(
        targetMinutes,
        resolution,
        characters.length,
        shortsPlan.length
      ),
    };
  }

  const heroTitle = isShiva
    ? `Adi Yogi: The Cosmic Awakening — ${targetMinutes}-Min 3D Feature`
    : `${idea.split(/[—\-:|]/)[0].trim().slice(0, 48)} — ${targetMinutes}-Min 3D Feature`;

  const characters: FilmCharacter[] = isShiva
    ? [
        {
          id: 'lord_shiva',
          name: 'Lord Shiva',
          role: 'The First Yogi — Cosmic Stillness',
          visualDna:
            'Majestic stylized 3D animated Mahadev with serene luminous eyes, subtle ash-silver skin shading with realistic subsurface glow, flowing matted locks crowned with a radiant silver crescent moon, rudraksha beads, ancient bronze Trishul.',
          turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Character turnaround sheet (front, 3/4, serene meditation close-up) of Lord Shiva on Mount Kailash with crescent moon and rudraksha beads.`,
          ttsVoice: 'Fenrir',
          vocalStyle: 'Deep, tranquil, cosmic resonance with boundless stillness',
        },
        {
          id: 'devi_parvati',
          name: 'Devi Parvati',
          role: 'Shakti — Compassionate Radiance',
          visualDna:
            'Graceful 3D animated goddess in woven saffron-and-ivory Himalayan silk with fine gold filigree, luminous compassionate eyes, warm golden backlight contrasting snowy peaks.',
          turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Character turnaround sheet of Devi Parvati in luminous saffron-ivory silk with golden Himalayan sunrise rim light.`,
          ttsVoice: 'Kore',
          vocalStyle: 'Radiant, compassionate, crystalline clarity',
        },
      ]
    : [
        {
          id: 'lead_hero',
          name: 'Aarav (Lead Protagonist)',
          role: 'Protagonist',
          visualDna:
            'Expressive Pixar-style 3D lead character with luminous detailed eyes, tactile layered fabrics, realistic subsurface skin lighting, and expressive silhouette readability.',
          turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Character turnaround sheet (front, 3/4, expression study) of the lead protagonist for: ${idea}.`,
          ttsVoice: 'Charon',
          vocalStyle: 'Warm, grounded, emotionally resonant lead performance',
        },
        {
          id: 'mentor_guide',
          name: 'Maya (Co-Lead / Guide)',
          role: 'Catalyst & Ally',
          visualDna:
            'Vibrant Pixar-style 3D co-lead with crisp stylized hair grooming, rich warm accent wardrobe, expressive eyebrow and eye catchlights.',
          turnaroundPrompt: `${PIXAR_3D_STYLE_LOCK} Character turnaround sheet of the co-lead ally for: ${idea}.`,
          ttsVoice: 'Kore',
          vocalStyle: 'Bright, perceptive, heartfelt warmth',
        },
      ];

  const lead = characters[0].name;
  const coLead = characters[1].name;
  const shots: FilmShot[] = [
    {
      id: 'shot_01',
      shotNumber: 1,
      act: 1,
      title: 'Opening World Reveal',
      durationSeconds: 12,
      characters: [lead],
      cameraDirection: 'Wide sweeping theatrical crane shot gliding into atmospheric horizon',
      visualPrompt: `Breathtaking Pixar-grade 3D animated opening establishing shot for ${idea}, volumetric light beams, rich depth of field, living atmospheric motion.`,
      dialogues: [
        {
          speaker: lead,
          style: 'quiet awe, cinematic intimacy',
          text: isShiva
            ? 'Before the first star learned to burn, stillness held the entire universe in a single breath.'
            : 'Every great journey begins in the quiet moment before you believe you are ready.',
        },
      ],
      musicCue: 'intro_swell',
      shortClip: true,
      shortHook: isShiva ? 'BEFORE THE FIRST STAR BURNED' : 'THE OPENING SPARK',
    },
    {
      id: 'shot_02',
      shotNumber: 2,
      act: 1,
      title: 'The Inciting Conversation',
      durationSeconds: 12,
      characters: [lead, coLead],
      cameraDirection: '50mm shot-reverse-shot dolly push with warm rim lighting',
      visualPrompt: `Expressive 3D animated two-shot of ${lead} and ${coLead} facing each other in golden atmospheric light, ultra-detailed fabrics and eye reflections.`,
      dialogues: [
        {
          speaker: coLead,
          style: 'earnest, luminous warmth',
          text: isShiva
            ? 'The world cries out in illusion, Mahadev—will you awaken them with your silence or your fire?'
            : 'If we wait for perfection, this moment passes forever. Are you coming with me?',
        },
        {
          speaker: lead,
          style: 'calm, resolute conviction',
          text: isShiva
            ? 'Both are the same flame, Parvati. Watch closely as the cosmos remembers itself.'
            : 'Lead the way. We build it one bold step at a time.',
        },
      ],
      musicCue: 'dialogue_duck',
      shortClip: true,
      shortHook: isShiva ? 'SILENCE AND FIRE ARE ONE' : 'ONE BOLD STEP',
    },
    {
      id: 'shot_03',
      shotNumber: 3,
      act: 2,
      title: 'Visual Transformation Sequence',
      durationSeconds: 10,
      characters: [lead],
      cameraDirection: 'Smooth 360-degree orbital Steadicam rise with drifting glowing particles',
      visualPrompt: `Pure visual storytelling sequence for ${idea}: glowing particles swirl in slow motion around ${lead}, dramatic color-script transition, zero dialogue.`,
      dialogues: [],
      musicCue: 'emotional_bed',
      shortClip: false,
    },
    {
      id: 'shot_04',
      shotNumber: 4,
      act: 3,
      title: 'Crescendo & Finale Lockup',
      durationSeconds: 14,
      characters: [lead, coLead],
      cameraDirection: 'Majestic pull-back crane reveal into radiant sunrise horizon',
      visualPrompt: `Triumphant Pixar 3D animated finale for ${idea}: ${lead} and ${coLead} bathed in radiant golden light as the horizon opens wide in 4K theatrical glory.`,
      dialogues: [
        {
          speaker: lead,
          style: 'uplifting, timeless finale',
          text: isShiva
            ? 'Nothing is ever lost in eternity—only transformed into light.'
            : 'And that is how a single vision reshapes everything that comes after.',
        },
      ],
      musicCue: 'outro_fade',
      shortClip: true,
      shortHook: isShiva ? 'TRANSFORMED INTO LIGHT' : 'THE FINALE REVEAL',
    },
  ];

  const shortsPlan: FilmShortPlan[] = [
    {
      title: 'Short 1: Opening Hook (9:16)',
      hook: shots[0].shortHook || 'Opening Hook',
      sourceShotNumbers: [1, 2],
      aspectRatio: '9:16',
      durationSeconds: 24,
    },
    {
      title: 'Short 2: Climax & Finale (9:16)',
      hook: shots[3].shortHook || 'Finale Reveal',
      sourceShotNumbers: [3, 4],
      aspectRatio: '9:16',
      durationSeconds: 24,
    },
  ];

  const fittedShots = autoFitShotsTiming(shots, durationAdjustMode, languageCode);

  return {
    id: `film_${Date.now().toString(36)}`,
    title: heroTitle,
    logline: idea,
    targetMinutes,
    resolution,
    aspectRatio: '16:9',
    languageCode,
    languageName,
    lipSyncMode,
    durationAdjustMode,
    engineMode: 'atelier_architect',
    styleLock: PIXAR_3D_STYLE_LOCK,
    researchBrief: {
      culturalHistoricalNotes: [
        'Grounded thematic research ensuring emotional authenticity, symbolic precision, and memorable character motivation.',
        `Dialogue written natively in ${languageName} (${languageCode}) for crisp natural cadence and 100% accurate lip-sync articulation.`,
      ],
      visualWorldNotes: [
        'Pixar 3D look-development tokens locked across all shots: subsurface skin scattering, corneal catchlights, tactile cloth sim, volumetric lighting.',
        'Character sheets uploaded once to Files API and referenced in every Gemini Omni 1.2 Flash clip for strict visual continuity.',
      ],
      pacingStrategy: `${targetMinutes}-minute 3-Act architecture in ${languageName} (~${totalEstShots} modular zero-stretch shots) with automatic clip-to-dialogue duration locking and YouTube Shorts extraction.`,
      audioEngineeringSpec:
        lipSyncMode === 'native_omni_av'
          ? `Native Unified Audio-Visual Lip-Sync (${languageName}) inside gemini-omni-1.2-flash + seamless >15s segment chaining (0% stretch) + lyria-4 48kHz orchestral score ducked via ffmpeg sidechaincompress (-16 to -19 dB) → YouTube -14 LUFS master.`
          : `gemini-3.8-flash-tts (${languageCode}) WAV → ffmpeg silenceremove (zero start/mid/end pauses) → Neural Lip-Sync Lock + lyria-4 48kHz orchestral score → ffmpeg sidechaincompress (-16 dB smooth BGM ducking) → YouTube -14 LUFS master.`,
    },
    acts: [
      {
        actNumber: 1,
        title: 'Act I — World & Calling',
        timeRange: `00:00 – ${String(act1End).padStart(2, '0')}:00`,
        summary: 'Establish the world, lock visual character identity, and ignite the central emotional stakes.',
        shotCount: Math.max(2, Math.round(totalEstShots * 0.25)),
      },
      {
        actNumber: 2,
        title: 'Act II — Escalation & Transformation',
        timeRange: `${String(act1End).padStart(2, '0')}:00 – ${String(act2End).padStart(2, '0')}:00`,
        summary: 'Deepen trials, contrasting visual environments, and showcase pivotal visual sequences.',
        shotCount: Math.max(2, Math.round(totalEstShots * 0.5)),
      },
      {
        actNumber: 3,
        title: 'Act III — Climax & Resolution',
        timeRange: `${String(act2End).padStart(2, '0')}:00 – ${String(targetMinutes).padStart(2, '0')}:00`,
        summary: 'Pay off every character arc with an emotional orchestral swell and unforgettable closing frame.',
        shotCount: Math.max(2, totalEstShots - Math.round(totalEstShots * 0.75)),
      },
    ],
    characters,
    shots: fittedShots,
    musicScorePrompt: isShiva
      ? 'Transcendent 48kHz stereo orchestral & Himalayan ambient film score: resonant tanpura drone, soaring cellos, soft temple bells, deep meditative percussion swells. Strictly instrumental, zero vocals.'
      : 'Lush Pixar-style theatrical orchestral film score at 48kHz stereo: warm strings, delicate piano motif, soaring French horns, gentle rhythmic pulse. Strictly instrumental, zero vocals.',
    shortsPlan,
    productionEstimate: computeProductionEstimate(
      targetMinutes,
      resolution,
      characters.length,
      shortsPlan.length
    ),
  };
}

/**
 * Live $0 Interactive Audio-Ducking & Zero-Pause Dialogue Simulator (Web Audio API + Web Speech).
 * Demonstrates real-time BGM Fade-In -> Automatic Duck (-14 dB) during spoken dialogue -> Swell -> Fade-Out!
 */
export class LiveDuckingPreviewPlayer {
  private audioCtx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private stopRequested = false;

  stop() {
    this.stopRequested = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.bgmGain = null;
    }
  }

  async playShots(
    shots: FilmShot[],
    onStatus: (info: { phase: string; bgmLevelPct: number; activeShotIndex: number; activeLine: string }) => void
  ): Promise<void> {
    this.stop();
    this.stopRequested = false;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') await ctx.resume();
    this.audioCtx = ctx;

    const bgmGain = ctx.createGain();
    this.bgmGain = bgmGain;
    bgmGain.gain.setValueAtTime(0.001, ctx.currentTime);
    bgmGain.connect(ctx.destination);

    // Warm orchestral chord drone (D major / cosmic fifth pad)
    const freqs = [146.83, 220.0, 293.66, 369.99];
    const oscs = freqs.map((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      g.gain.setValueAtTime(i === 0 ? 0.35 : 0.14, ctx.currentTime);
      osc.connect(g);
      g.connect(bgmGain);
      osc.start();
      return osc;
    });

    const rampBgm = (target: number, durationSec: number) => {
      if (!this.audioCtx || !this.bgmGain) return;
      const now = this.audioCtx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(Math.max(0.001, this.bgmGain.gain.value), now);
      this.bgmGain.gain.linearRampToValueAtTime(target, now + durationSec);
    };

    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    const speakLine = (line: ShotDialogueLine) =>
      new Promise<void>((resolve) => {
        if (this.stopRequested) return resolve();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utt = new SpeechSynthesisUtterance(line.text);
          utt.rate = 1.04;
          utt.pitch = /sita|parvati|maya|narrator/i.test(line.speaker) ? 1.08 : 0.92;
          utt.onend = () => resolve();
          utt.onerror = () => resolve();
          window.speechSynthesis.speak(utt);
        } else {
          globalThis.setTimeout(resolve, Math.max(1500, line.text.split(/\s+/).length * 380));
        }
      });

    try {
      // Smooth BGM Fade-In
      onStatus({ phase: 'BGM Fade-In (100% Orchestral Swell)', bgmLevelPct: 100, activeShotIndex: 0, activeLine: '' });
      rampBgm(0.32, 1.1);
      await waitMs(1300);

      for (let i = 0; i < Math.min(shots.length, 4); i++) {
        if (this.stopRequested) break;
        const shot = shots[i];
        if (shot.dialogues.length === 0) {
          onStatus({
            phase: `Shot ${shot.shotNumber}: Visual Swell (BGM 100%)`,
            bgmLevelPct: 100,
            activeShotIndex: i,
            activeLine: shot.title,
          });
          rampBgm(0.34, 0.5);
          await waitMs(1600);
          continue;
        }

        // Smooth BGM Duck BEFORE speech begins (150ms attack)
        rampBgm(0.065, 0.16);
        for (const line of shot.dialogues) {
          if (this.stopRequested) break;
          onStatus({
            phase: `Shot ${shot.shotNumber}: BGM Auto-Ducked (-14 dB) • ${line.speaker}`,
            bgmLevelPct: 22,
            activeShotIndex: i,
            activeLine: `${line.speaker}: "${line.text}"`,
          });
          await speakLine(line);
        }
        if (this.stopRequested) break;

        // Smooth BGM Swell back up between shots (550ms release)
        onStatus({
          phase: `Transition Swell (BGM rising back to 100%)`,
          bgmLevelPct: 92,
          activeShotIndex: i,
          activeLine: '',
        });
        rampBgm(0.32, 0.55);
        await waitMs(850);
      }

      if (!this.stopRequested) {
        onStatus({ phase: 'BGM Smooth Fade-Out', bgmLevelPct: 0, activeShotIndex: 0, activeLine: '' });
        rampBgm(0.001, 1.2);
        await waitMs(1250);
      }
    } finally {
      for (const o of oscs) {
        try {
          o.stop();
        } catch {
          // ignore
        }
      }
      this.stop();
    }
  }
}

// ============================================================================
// STUDIO QUALITY-GATE CRITIC & CLOSED-LOOP SELF-REFINEMENT TYPES + BENCHMARKS
// ============================================================================

export interface VideoQualityDimensions {
  characterConsistency: number;
  pixar3dLookDev: number;
  motionPhysics: number;
  cinematography: number;
  emotionalActing: number;
  zeroPauseAudio: number;
  bgmDuckingBalance: number;
  youtubeHookRetention: number;
}

export interface BroadcastSignalQc {
  ffmpegAvailable: boolean;
  filePresent: boolean;
  fileSizeMb?: number;
  broadcastScore: number;
  passed: boolean;
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  hasAudio: boolean;
  blackSegments: number;
  freezeSegments: number;
  silenceSegments: number;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  defects: string[];
  note: string;
}

export interface VideoQualityReport {
  criticMode: 'gemini_multimodal_video' | 'gemini_prompt_director' | 'deterministic_broadcast' | 'prompt_director_rubric';
  criticModel?: string;
  rubric: string;
  target: string;
  overallScore: number;
  passThreshold: number;
  passedStudioGate: boolean;
  minDimensionScore?: number;
  requireAllDimensions?: boolean;
  appliedFixClauses?: string[];
  cinemaStyle?: string;
  dimensions: VideoQualityDimensions;
  broadcastQc: BroadcastSignalQc;
  criticalDefects: string[];
  actionableCorrections: string[];
  omniEditInstruction: string;
  enhancedPrompt: string;
}

export interface QualityLoopRound {
  round: number;
  mode: 'full_generation' | 'targeted_edit';
  overallScore: number;
  passedStudioGate: boolean;
  keptAsBest: boolean;
  topFixes: string[];
  criticalDefects: string[];
}

export interface QualityLoopResult {
  blob: Blob;
  fileName: string;
  model: string;
  bestScore: number;
  passed: boolean;
  roundsExecuted: number;
  rollbackUsed: boolean;
  roundsSummary: QualityLoopRound[];
  interactionId?: string;
}

export const QUALITY_DIMENSION_META: Array<{
  key: keyof VideoQualityDimensions;
  label: string;
  benchmarkSource: string;
}> = [
  { key: 'characterConsistency', label: 'Character Consistency', benchmarkSource: 'VBench-2.0 Subject Lock' },
  { key: 'pixar3dLookDev', label: 'Style Look-Dev', benchmarkSource: 'VBench Aesthetic + Imaging' },
  { key: 'motionPhysics', label: 'Motion & Physics', benchmarkSource: 'VBench Motion Smoothness' },
  { key: 'cinematography', label: 'Cinematography & Light', benchmarkSource: '24fps Theatrical Framing' },
  { key: 'emotionalActing', label: 'Emotional Acting', benchmarkSource: 'Micro-Facial Storytelling' },
  { key: 'zeroPauseAudio', label: 'Zero-Pause Pacing', benchmarkSource: 'FFmpeg Silence Detector' },
  { key: 'bgmDuckingBalance', label: 'BGM Ducking & Loudness', benchmarkSource: '-14 LUFS Sidechain Mix' },
  { key: 'youtubeHookRetention', label: 'YouTube Hook & Polish', benchmarkSource: 'First-3s Retention Gate' },
];

export const VIDEO_QC_PLATFORM_BENCHMARKS: Array<{
  name: string;
  role: string;
  strength: string;
  integrationStatus: string;
}> = [
  {
    name: 'Gemini Multimodal Critic + Omni 1.2 Loop (Built-In)',
    role: 'Primary Closed-Loop Critic & Auto-Regenerator',
    strength:
      'Watches the actual MP4 natively, scores all 8 Pixar + VBench-2.0 dimensions, and injects surgical fixes directly back into gemini-omni-1.2-flash (previous_interaction_id edit or upgraded regen) with a Pre-Post Rollback Guard.',
    integrationStatus: 'Live in App & produce_film.py',
  },
  {
    name: 'FFmpeg / FFprobe Broadcast Signal QC (Built-In)',
    role: 'Objective Deterministic Verifier (CRITIC Pattern)',
    strength:
      'Eliminates LLM blind spots by mathematically catching black flashes (blackdetect), frozen frames (freezedetect), dead pauses (silencedetect), clipping peaks, and YouTube -14 LUFS loudness compliance.',
    integrationStatus: 'Live & Verified Offline',
  },
  {
    name: 'VBench / VBench-2.0 (Open-Source Gold Standard)',
    role: '16-Dimension Video Generation Rubric',
    strength:
      'Industry-leading open benchmark for Subject Consistency, Temporal Flicker, Motion Smoothness, Aesthetic Quality, and Physics Faithfulness—our 8-dimension studio scorecard directly enforces its core axes.',
    integrationStatus: 'Rubric Built Into Critic',
  },
  {
    name: 'TwelveLabs (Marengo / Pegasus)',
    role: 'Long-Form Footage Indexing & Multi-Clip QA',
    strength:
      'Best external commercial API for searching and auditing multi-hour YouTube archives and multi-scene continuity across completed 30-minute episodes.',
    integrationStatus: 'Optional Archive Companion',
  },
];

export type CinemaVisualStyle =
  | 'pixar_3d'
  | 'imax_70mm'
  | 'ultra_dolby_8k'
  | 'arcane_stylized'
  | 'shinkai_anime'
  | 'natgeo_8k_doc';

export interface CinemaStylePreset {
  id: CinemaVisualStyle;
  label: string;
  tagline: string;
  styleLock: string;
  shotDescriptor: string;
}

export const CINEMA_STYLE_PRESETS: CinemaStylePreset[] = [
  {
    id: 'pixar_3d',
    label: 'Pixar 3D Animation',
    tagline: 'Warm, expressive studio-grade 3D CGI',
    styleLock: PIXAR_3D_STYLE_LOCK,
    shotDescriptor: 'Pixar-quality 3D CGI animated',
  },
  {
    id: 'imax_70mm',
    label: 'IMAX 70mm Epic',
    tagline: 'Giant-screen large-format film photography',
    styleLock:
      'IMAX 70mm large-format cinematic photography shot on 65mm film with fine organic film grain, immersive anamorphic wide-angle framing, ultra-sharp resolution, volumetric atmosphere, 24fps theatrical motion blur, no embedded text.',
    shotDescriptor: 'IMAX 70mm large-format cinematic',
  },
  {
    id: 'ultra_dolby_8k',
    label: '8K Dolby Vision (Beyond IMAX)',
    tagline: 'Highest fidelity: 8K, HDR, wide-gamut color',
    styleLock:
      '8K ultra-high-resolution master with Dolby Vision HDR grade, deep blacks and luminous highlights, wide-gamut Rec.2020 color science, razor-sharp micro-detail texture, 24fps cinematic motion blur, no embedded text.',
    shotDescriptor: '8K Dolby Vision HDR cinematic',
  },
  {
    id: 'arcane_stylized',
    label: 'Arcane / Spider-Verse Painterly',
    tagline: 'Hand-painted stylized 3D with graphic lighting',
    styleLock:
      'Arcane-style painterly stylized 3D look with hand-painted brush-stroke textures, bold graphic rim lighting with chromatic neon accents, stylized stage-like compositions, no embedded text.',
    shotDescriptor: 'Arcane-style painterly stylized 3D',
  },
  {
    id: 'shinkai_anime',
    label: 'Shinkai / Ghibli Anime',
    tagline: 'Luminous hand-drawn anime skies',
    styleLock:
      'Makoto Shinkai x Studio Ghibli hand-drawn anime look with luminous cloud-filled sky, soft lens flare and bloom, watercolor painted backgrounds, no embedded text.',
    shotDescriptor: 'Shinkai-Ghibli hand-drawn anime',
  },
  {
    id: 'natgeo_8k_doc',
    label: 'NatGeo 8K Documentary',
    tagline: 'Photoreal nature and aerial realism',
    styleLock:
      'National Geographic 8K documentary realism with sweeping aerial drone cinematography, telephoto long-lens compression, natural golden hour light, no embedded text.',
    shotDescriptor: 'National Geographic 8K documentary',
  },
];

export function getCinemaStylePreset(id?: string): CinemaStylePreset {
  return CINEMA_STYLE_PRESETS.find((p) => p.id === id) || CINEMA_STYLE_PRESETS[0];
}

export function formatRuntimeLabel(minutes: number): string {
  return minutes < 1 ? `${Math.round(minutes * 60)}-Second` : `${minutes}-Minute`;
}

function mmss(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const sec = Math.round(totalSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function buildLocalFilmBlueprint(
  rawIdea: string,
  targetMinutes: FilmTargetMinutes = 30,
  resolution: FilmResolution = '1080p',
  options: {
    languageCode?: string;
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    durationAdjustMode?: DurationAdjustMode;
    cinemaStyle?: CinemaVisualStyle;
  } = {}
): FeatureFilmBlueprint {
  const base = buildBaseFilmBlueprint(rawIdea, targetMinutes, resolution, options);
  const style = getCinemaStylePreset(options.cinemaStyle);
  const swap = (text: string) =>
    text.replace(/Pixar[- ](?:grade|quality|style)\s+3D(?: CGI)?(?: animated)?/gi, style.shotDescriptor);

  let shots = base.shots;
  if (targetMinutes < 1) {
    const kept: FilmShot[] = [];
    let total = 0;
    for (const shot of shots) {
      if (total >= targetMinutes * 60 - 2) break;
      kept.push(shot);
      total += shot.durationSeconds;
    }
    shots = kept.length ? kept : shots.slice(0, 3);
  }
  shots = shots.map((shot) => ({ ...shot, visualPrompt: swap(shot.visualPrompt) }));

  let acts = base.acts;
  if (targetMinutes < 1) {
    let cursor = 0;
    acts = base.acts.map((act) => {
      const secs = shots.filter((sh) => sh.act === act.actNumber).reduce((n, sh) => n + sh.durationSeconds, 0);
      const range = `${mmss(cursor)} – ${mmss(cursor + secs)}`;
      cursor += secs;
      return { ...act, timeRange: range, shotCount: shots.filter((sh) => sh.act === act.actNumber).length };
    });
  }

  const runtimeLabel = formatRuntimeLabel(targetMinutes);
  const title = base.title.replace(/\d+(?:\.\d+)?-Min(?:ute)? 3D Feature/, `${runtimeLabel} ${style.label}`);
  return {
    ...base,
    title,
    cinemaStyle: style.id,
    styleLock: style.styleLock,
    acts,
    shots,
    characters: base.characters.map((c) => ({
      ...c,
      turnaroundPrompt: c.turnaroundPrompt.split(PIXAR_3D_STYLE_LOCK).join(style.styleLock),
    })),
  };
}
