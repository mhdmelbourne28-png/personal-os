export type VideoAspectRatio = '16:9' | '9:16';
export type VideoDurationSeconds = 10 | 15 | 30;
export type VideoResolution = '720p' | '1080p';
export type VideoVisualTheme = 'cosmic_shiva' | 'golden_ayodhya' | 'cinematic_epic' | 'modern_tech';

export interface StoryboardScene {
  index: number;
  timeWindow: string;
  headline: string;
  subtitle: string;
  visualDirection: string;
  flowPrompt: string;
}

export interface VideoStoryboard {
  topic: string;
  aspectRatio: VideoAspectRatio;
  durationSeconds: VideoDurationSeconds;
  theme: VideoVisualTheme;
  engineMode: 'gemini' | 'director_engine';
  youtubeTitle: string;
  youtubeDescription: string;
  youtubeTags: string[];
  audioMood: string;
  scenes: StoryboardScene[];
  combinedOmniPrompt: string;
  extensionPrompts: string[];
}

export interface VideoPreset {
  id: string;
  label: string;
  topic: string;
  aspectRatio: VideoAspectRatio;
  durationSeconds: VideoDurationSeconds;
  theme: VideoVisualTheme;
  summary: string;
}

export const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'lord_rama',
    label: 'Lord Rama — 30s Ayodhya Epic',
    topic: 'Lord Rama — Maryada Purushottam walking through golden Ayodhya with his celestial bow Kodanda at sunrise',
    aspectRatio: '16:9',
    durationSeconds: 30,
    theme: 'golden_ayodhya',
    summary: 'Saffron & sunrise gold palette, celestial bow radiance, Sarayu river dawn, epic devotional finale.',
  },
  {
    id: 'lord_rama_shorts',
    label: 'Lord Rama — 30s YouTube Shorts (9:16)',
    topic: 'Lord Rama — Epic 9:16 vertical devotional teaser of Shri Ram and golden Ayodhya',
    aspectRatio: '9:16',
    durationSeconds: 30,
    theme: 'golden_ayodhya',
    summary: 'Vertical 9:16 YouTube Shorts ready directly on mobile.',
  },
  {
    id: 'lord_shiva',
    label: 'Lord Shiva — 30s Kailash Cosmic Teaser',
    topic: 'Lord Shiva — Mahadev meditating in cosmic stillness atop snow-capped Mount Kailash under galaxies',
    aspectRatio: '16:9',
    durationSeconds: 30,
    theme: 'cosmic_shiva',
    summary: 'Indigo cosmos, silver crescent moon, Mount Kailash aurora, 136.1 Hz Om drone.',
  },
  {
    id: 'personal_brand',
    label: 'AI Systems Architect — Channel Intro',
    topic: 'AI Orchestration & Personal OS — Building autonomous workflows for career mastery in 2027',
    aspectRatio: '16:9',
    durationSeconds: 15,
    theme: 'modern_tech',
    summary: 'Sleek futuristic dark cyan & violet motion graphics teaser for tech YouTube channels.',
  },
];

export const FEATURED_LORD_SHIVA_VIDEO = {
  title: 'Lord Shiva — 30-Second Cosmic Teaser (HD)',
  videoUrl: '/media/lord_shiva_teaser_30s.mp4',
  posterUrl: '/media/lord_shiva_poster.jpg',
  durationLabel: '0:30 • 24 fps • H.264 + AAC',
  aspectLabel: '16:9 YouTube Ready',
  youtubeTitle: 'OM NAMAH SHIVAYA | Lord Shiva Cosmic Teaser (30s HD) #Mahadev #Shiva',
  youtubeDescription:
    'In the eternal stillness of Mount Kailash, beyond creation and destruction, rises the infinite cosmic force of Mahadev.\n\nCrafted with Personal OS Video Studio.\n\n#LordShiva #Mahadev #OmNamahShivaya #HarHarMahadev #MountKailash #DevotionalTeaser',
  youtubeTags: [
    '#LordShiva',
    '#Mahadev',
    '#OmNamahShivaya',
    '#MountKailash',
    '#HarHarMahadev',
    '#Devotional',
  ],
};

export function inferVisualTheme(topic: string): VideoVisualTheme {
  const lower = topic.toLowerCase();
  if (/(rama|ram\b|ayodhya|sita|hanuman|krishna|vishnu|dharma|surya|golden)/.test(lower)) {
    return 'golden_ayodhya';
  }
  if (/(shiva|mahadev|kailash|rudra|trishul|neelkanth|adiyogi|cosmic)/.test(lower)) {
    return 'cosmic_shiva';
  }
  if (/(ai|agent|tech|code|orchestrat|startup|wealth|finance|crypto|future)/.test(lower)) {
    return 'modern_tech';
  }
  return 'cinematic_epic';
}

export function buildLocalStoryboard(
  rawTopic: string,
  aspectRatio: VideoAspectRatio = '16:9',
  durationSeconds: VideoDurationSeconds = 30,
  explicitTheme?: VideoVisualTheme
): VideoStoryboard {
  const topic = rawTopic.trim() || 'Lord Rama — Epic 30-Second YouTube Teaser';
  const theme = explicitTheme || inferVisualTheme(topic);
  const seg = Math.round((durationSeconds / 4) * 10) / 10;
  const t1 = `0:00 – 0:${String(Math.round(seg)).padStart(2, '0')}`;
  const t2 = `0:${String(Math.round(seg)).padStart(2, '0')} – 0:${String(Math.round(seg * 2)).padStart(2, '0')}`;
  const t3 = `0:${String(Math.round(seg * 2)).padStart(2, '0')} – 0:${String(Math.round(seg * 3)).padStart(2, '0')}`;
  const t4 = `0:${String(Math.round(seg * 3)).padStart(2, '0')} – 0:${String(durationSeconds).padStart(2, '0')}`;
  const frameLabel = aspectRatio === '9:16' ? 'vertical 9:16 YouTube Shorts' : 'widescreen 16:9 IMAX cinema';

  if (theme === 'golden_ayodhya' && /ram/i.test(topic)) {
    const scenes: StoryboardScene[] = [
      {
        index: 1,
        timeWindow: t1,
        headline: 'AT THE DAWN OF AYODHYA',
        subtitle: 'WHERE DHARMA MEETS ETERNITY',
        visualDirection: 'Golden sunrise mist rising over the majestic sandstone spires of ancient Ayodhya beside the tranquil Sarayu River.',
        flowPrompt: `Ultra-cinematic ${frameLabel} aerial shot over golden temples of ancient Ayodhya along the glowing Sarayu River at dawn, volumetric warm saffron sunbeams cutting through morning mist, floating lotus petals, IMAX film grain, slow majestic push-in, ambient temple bells and bansuri flute.`,
      },
      {
        index: 2,
        timeWindow: t2,
        headline: 'THE SACRED KODANDA BOW',
        subtitle: 'FORGED IN TRUTH • GUIDED BY DUTY',
        visualDirection: 'Dramatic low-angle close-up of the ornate golden bow Kodanda and celestial arrows catching first light with floating golden embers.',
        flowPrompt: `Dramatic cinematic ${frameLabel} close-up of an ancient sacred golden bow (Kodanda) resting against carved temple stone as sunrise light illuminates intricate Sanskrit engravings, glowing dust motes and warm golden sparks rising in slow motion, shallow depth of field, resonant conch shell sound.`,
      },
      {
        index: 3,
        timeWindow: t3,
        headline: 'MARYADA PURUSHOTTAM',
        subtitle: 'SERENE STRENGTH • UNSHAKABLE RESOLVE',
        visualDirection: 'Heroic silhouette and luminous portrait of Lord Rama standing calm and regal in saffron garments with a golden solar halo behind him.',
        flowPrompt: `Reverent epic ${frameLabel} cinematic shot of Lord Rama standing serenely on a temple terrace overlooking Ayodhya at sunrise, draped in flowing saffron and gold silk, holding his celestial bow, calm compassionate expression, subtle divine golden solar aura, volumetric golden rays, slow orbital camera pan.`,
      },
      {
        index: 4,
        timeWindow: t4,
        headline: 'JAI SHRI RAM',
        subtitle: 'THE ETERNAL LIGHT OF DHARMA',
        visualDirection: 'Radiant golden mandala expanding across the dawn sky as thousands of glowing diyas illuminate Ayodhya into a triumphant finale.',
        flowPrompt: `Triumphant ${frameLabel} finale shot of Lord Rama framed by a glowing golden sacred geometry sun mandala as thousands of diyas ignite across Ayodhya below, warm celestial light crescendo, soaring Indian orchestral strings and dholak pulse, clean cinematic fade to gold.`,
      },
    ];

    return {
      topic,
      aspectRatio,
      durationSeconds,
      theme,
      engineMode: 'director_engine',
      youtubeTitle: `JAI SHRI RAM | Lord Rama Epic ${durationSeconds}s Teaser (${aspectRatio === '9:16' ? 'Shorts' : '4K Cinema'}) #JaiShriRam`,
      youtubeDescription: `From the golden dawn of Ayodhya rises the timeless light of Dharma — Shri Rama, Maryada Purushottam.\n\nCreated with Personal OS Video Studio.\n\n#LordRama #JaiShriRam #Ayodhya #Ramayana #Dharma #DevotionalTeaser`,
      youtubeTags: ['#LordRama', '#JaiShriRam', '#Ayodhya', '#Ramayana', '#Dharma', '#Shorts'],
      audioMood: 'Warm tanpura drone (136.1 Hz) + temple bell overtones + heroic rhythmic pulse',
      scenes,
      combinedOmniPrompt: `${scenes[0].flowPrompt} Seamlessly transition to ${scenes[2].flowPrompt}`,
      extensionPrompts: [
        `Extend smoothly: reveal the ornate golden bow Kodanda in radiant sunrise embers, transitioning toward a serene heroic close-up of Lord Rama with divine golden aura.`,
        `Extend smoothly into a triumphant 5-second finale: a glowing golden solar mandala expands behind Lord Rama over illuminated Ayodhya with soaring orchestral crescendo and clean fade out.`,
      ],
    };
  }

  if (theme === 'cosmic_shiva') {
    const scenes: StoryboardScene[] = [
      {
        index: 1,
        timeWindow: t1,
        headline: 'IN THE STILLNESS OF MOUNT KAILASH',
        subtitle: 'BEYOND TIME • BEYOND FORM',
        visualDirection: 'Snow-capped Mount Kailash under twilight aurora and sweeping volumetric light rays.',
        flowPrompt: `Ultra-cinematic ${frameLabel} aerial glide approaching snow-capped Mount Kailash under a cosmic indigo aurora sky, silver mountain mist drifting across dark peaks, deep resonant tanpura drone.`,
      },
      {
        index: 2,
        timeWindow: t2,
        headline: 'THE SACRED TRISHUL AWAKENS',
        subtitle: 'DESTROYER OF ILLUSION',
        visualDirection: 'Ancient metallic Trishul and Damaru standing in Himalayan snow surrounded by rising golden embers.',
        flowPrompt: `Dramatic ${frameLabel} close-up of Lord Shiva's ancient Trishul and Damaru planted in Himalayan snow, golden sparks swirling in cold wind, volumetric rim lighting, rhythmic damaru pulse.`,
      },
      {
        index: 3,
        timeWindow: t3,
        headline: 'BEYOND CREATION • BEYOND DESTRUCTION',
        subtitle: 'ADIYOGI IN COSMIC DHYANA',
        visualDirection: 'Lord Shiva seated in deep meditation atop Kailash with crescent moon, flowing Ganga, and spiral galaxies.',
        flowPrompt: `Reverent epic ${frameLabel} cinematic shot of Lord Shiva meditating in serene stillness atop Mount Kailash, crescent moon glowing in matted hair, ethereal Ganga stream, twin spiral galaxies slowly rotating behind.`,
      },
      {
        index: 4,
        timeWindow: t4,
        headline: 'OM NAMAH SHIVAYA',
        subtitle: 'MAHADEV • THE INFINITE COSMIC FORCE',
        visualDirection: 'Radiant golden third-eye light beam illuminating a sacred mandala across deep space.',
        flowPrompt: `Triumphant ${frameLabel} finale as radiant golden third-eye energy illuminates a rotating sacred geometry mandala behind Mahadev, deep cosmic Om resonance fading into starlight.`,
      },
    ];

    return {
      topic,
      aspectRatio,
      durationSeconds,
      theme,
      engineMode: 'director_engine',
      youtubeTitle: `OM NAMAH SHIVAYA | Lord Shiva Cosmic ${durationSeconds}s Teaser #Mahadev`,
      youtubeDescription: `In the eternal stillness of Mount Kailash rises Mahadev — beyond creation and destruction.\n\n#LordShiva #Mahadev #OmNamahShivaya #Kailash #Adiyogi`,
      youtubeTags: ['#LordShiva', '#Mahadev', '#OmNamahShivaya', '#Adiyogi', '#MountKailash'],
      audioMood: '136.1 Hz Om cosmic drone + rhythmic Damaru pulse + temple bell shimmer',
      scenes,
      combinedOmniPrompt: `${scenes[0].flowPrompt} Transition smoothly to ${scenes[2].flowPrompt}`,
      extensionPrompts: [
        `Extend smoothly: dolly in from the glowing Trishul and Damaru in Himalayan embers toward Lord Shiva in serene cosmic meditation under spiral galaxies.`,
        `Extend smoothly into a 5-second finale: golden third-eye radiance illuminates a sacred mandala halo as deep Om resonance swells and fades to cosmic stillness.`,
      ],
    };
  }

  const shortHeadline = topic.split(/[—\-:|]/)[0].trim().slice(0, 38).toUpperCase();
  const scenes: StoryboardScene[] = [
    {
      index: 1,
      timeWindow: t1,
      headline: shortHeadline || 'A NEW CHAPTER BEGINS',
      subtitle: 'OPENING HOOK • VISUAL ATMOSPHERE',
      visualDirection: `Wide cinematic establishing shot introducing "${topic}" with dramatic volumetric lighting and slow camera push-in.`,
      flowPrompt: `Ultra-cinematic ${frameLabel} establishing shot depicting ${topic}, rich atmospheric depth, volumetric lighting, crisp 35mm anamorphic lens flare, slow majestic push-in.`,
    },
    {
      index: 2,
      timeWindow: t2,
      headline: 'THE MOMENTUM BUILDS',
      subtitle: 'ICONIC SYMBOL • HIGH-CONTRAST DETAIL',
      visualDirection: `Intimate close-up highlighting the core symbol and kinetic energy of "${topic}".`,
      flowPrompt: `Dramatic ${frameLabel} macro detail shot capturing the central symbol of ${topic}, floating illuminated particles, shallow depth of field, subtle dynamic camera orbit.`,
    },
    {
      index: 3,
      timeWindow: t3,
      headline: 'PURE CLARITY & PRESENCE',
      subtitle: 'THE HERO REVEAL',
      visualDirection: `Centerpiece hero reveal showcasing "${topic}" framed with luminous rim light and commanding symmetry.`,
      flowPrompt: `Epic ${frameLabel} centerpiece hero reveal for ${topic}, commanding symmetrical composition, rich cinematic color grading, smooth crane rise with atmospheric haze.`,
    },
    {
      index: 4,
      timeWindow: t4,
      headline: shortHeadline || 'EXPERIENCE THE VISION',
      subtitle: 'SUBSCRIBE FOR MORE',
      visualDirection: `Grand finale crescendo with radiant glow and clean title card lockup ready for YouTube.`,
      flowPrompt: `Triumphant ${frameLabel} finale for ${topic}, luminous energy bloom, refined filmic contrast, smooth pull-back into clean cinematic fade-out.`,
    },
  ];

  const cleanTag = `#${shortHeadline.replace(/[^A-Z0-9]+/g, '') || 'YouTubeTeaser'}`;
  return {
    topic,
    aspectRatio,
    durationSeconds,
    theme,
    engineMode: 'director_engine',
    youtubeTitle: `${shortHeadline || topic.slice(0, 50)} | Official ${durationSeconds}s Teaser ${aspectRatio === '9:16' ? '#Shorts' : '(HD)'}`,
    youtubeDescription: `${topic}\n\nProduced with Aurelia OS Cinema Atelier.\n\n${cleanTag} #YouTubeTeaser #Cinematic`,
    youtubeTags: [cleanTag, '#Cinematic', '#Teaser', aspectRatio === '9:16' ? '#Shorts' : '#4K'],
    audioMood: 'Deep cinematic ambient drone + harmonic swells + clean fade',
    scenes,
    combinedOmniPrompt: `${scenes[0].flowPrompt} Seamlessly evolve into ${scenes[2].flowPrompt}`,
    extensionPrompts: [
      `Extend smoothly by 10 seconds with dynamic movement and dramatic lighting focused on ${topic}.`,
      `Extend smoothly into a 5-second grand finale with luminous bloom and cinematic fade-out for ${topic}.`,
    ],
  };
}

interface ThemePalette {
  bgStops: [string, string, string];
  accent: string;
  accentSoft: string;
  titleColor: string;
  particleColor: string;
  horizonColor: string;
}

const PALETTES: Record<VideoVisualTheme, ThemePalette> = {
  golden_ayodhya: {
    bgStops: ['#160903', '#521f07', '#b45309'],
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.28)',
    titleColor: '#fef3c7',
    particleColor: '#fde68a',
    horizonColor: '#290f05',
  },
  cosmic_shiva: {
    bgStops: ['#020617', '#111d4a', '#1e1b4b'],
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.25)',
    titleColor: '#f8fafc',
    particleColor: '#fde047',
    horizonColor: '#090d22',
  },
  modern_tech: {
    bgStops: ['#020617', '#0f172a', '#1e1b4b'],
    accent: '#22d3ee',
    accentSoft: 'rgba(34, 211, 238, 0.24)',
    titleColor: '#e0f2fe',
    particleColor: '#38bdf8',
    horizonColor: '#060c1f',
  },
  cinematic_epic: {
    bgStops: ['#09090b', '#1e1b4b', '#4c1d95'],
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.24)',
    titleColor: '#fef9c3',
    particleColor: '#fbbf24',
    horizonColor: '#0c0a1d',
  },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function drawSacredMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;

  for (let ring = 1; ring <= 3; ring++) {
    ctx.lineWidth = ring === 2 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (0.42 + ring * 0.22), 0, Math.PI * 2);
    ctx.stroke();
  }

  const petals = 12;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const x1 = Math.cos(a) * radius * 0.45;
    const y1 = Math.sin(a) * radius * 0.45;
    const x2 = Math.cos(a) * radius * 1.05;
    const y2 = Math.sin(a) * radius * 1.05;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const nextA = ((i + 1) / petals) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.85, Math.sin(a) * radius * 0.85);
    ctx.lineTo(Math.cos(nextA) * radius * 0.85, Math.sin(nextA) * radius * 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTempleOrMountainSilhouette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: VideoVisualTheme,
  horizonColor: string,
  progress: number
) {
  ctx.save();
  ctx.fillStyle = horizonColor;
  const baseY = height * 0.8;
  const shift = (progress - 0.5) * 30;

  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, baseY);

  if (theme === 'golden_ayodhya') {
    // Stylized Ayodhya temple spires along the horizon
    const spires = [0.14, 0.3, 0.5, 0.7, 0.86];
    for (const s of spires) {
      const x = width * s + shift;
      const peakH = s === 0.5 ? height * 0.24 : height * 0.14;
      ctx.lineTo(x - width * 0.08, baseY);
      ctx.lineTo(x - width * 0.025, baseY - peakH * 0.65);
      ctx.lineTo(x, baseY - peakH);
      ctx.lineTo(x + width * 0.025, baseY - peakH * 0.65);
      ctx.lineTo(x + width * 0.08, baseY);
    }
  } else {
    // Sweeping Himalayan / Kailash mountain range
    ctx.lineTo(width * 0.16 + shift, baseY - height * 0.11);
    ctx.lineTo(width * 0.32 + shift, baseY - height * 0.06);
    ctx.lineTo(width * 0.5 + shift * 0.6, baseY - height * 0.23);
    ctx.lineTo(width * 0.68 + shift, baseY - height * 0.08);
    ctx.lineTo(width * 0.85 + shift, baseY - height * 0.13);
  }

  ctx.lineTo(width, baseY);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export interface RenderedMotionVideo {
  blob: Blob;
  url: string;
  mimeType: string;
  fileExtension: 'mp4' | 'webm';
  fileName: string;
  durationSeconds: number;
  width: number;
  height: number;
}

/**
 * Renders a real, playable & downloadable YouTube-ready motion teaser directly in the
 * browser/mobile PWA using HTML5 Canvas + Web Audio API + MediaRecorder ($0, no API key).
 */
export async function renderInstantMotionTeaser(
  storyboard: VideoStoryboard,
  canvas: HTMLCanvasElement,
  onProgress?: (percent: number, activeSceneIndex: number) => void
): Promise<RenderedMotionVideo> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Your browser does not support in-browser video recording (MediaRecorder). Use Chrome, Edge, or Safari 16+.'
    );
  }

  const width = storyboard.aspectRatio === '9:16' ? 720 : 1280;
  const height = storyboard.aspectRatio === '9:16' ? 1280 : 720;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas renderer.');

  const palette = PALETTES[storyboard.theme] || PALETTES.cinematic_epic;
  const totalMs = storyboard.durationSeconds * 1000;
  const scenes = storyboard.scenes.length > 0 ? storyboard.scenes : buildLocalStoryboard(storyboard.topic).scenes;
  const sceneMs = totalMs / scenes.length;

  // Deterministic glowing particles/embers
  const particles = Array.from({ length: 70 }, (_, idx) => ({
    x: ((idx * 173.7) % 1000) / 1000,
    y: ((idx * 319.3) % 1000) / 1000,
    speed: 0.015 + ((idx * 37) % 100) / 2200,
    size: 1.5 + ((idx * 19) % 4),
    phase: idx * 0.7,
  }));

  // Pick best browser-supported YouTube-friendly container
  const candidateMimes = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime = candidateMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  const videoStream = canvas.captureStream(24);
  let audioCtx: AudioContext | null = null;
  let combinedStream: MediaStream = videoStream;

  // Synthesize lush 136.1 Hz Om/Tanpura drone + harmonic temple bell swells
  try {
    const AudioContextCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      const dest = audioCtx.createMediaStreamDestination();
      const master = audioCtx.createGain();
      const now = audioCtx.currentTime;
      const durSec = storyboard.durationSeconds;

      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(0.32, now + 1.8);
      master.gain.setValueAtTime(0.32, Math.max(now + 2, now + durSec - 2.2));
      master.gain.linearRampToValueAtTime(0.001, now + durSec);
      master.connect(dest);

      // Tanpura / Cosmic Drone oscillators (136.1 Hz fundamental + fifth + octave)
      const baseFreq = storyboard.theme === 'golden_ayodhya' ? 146.83 : 136.1;
      const harmonics: Array<[number, OscillatorType, number]> = [
        [baseFreq, 'sine', 0.42],
        [baseFreq * 1.5, 'triangle', 0.14],
        [baseFreq * 2, 'sine', 0.1],
        [baseFreq * 0.5, 'sine', 0.25],
      ];

      for (const [freq, oscType, vol] of harmonics) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = oscType;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(vol, now);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + durSec + 0.1);
      }

      // Soft temple bell chime at every scene transition
      for (let i = 0; i < scenes.length; i++) {
        const t = now + (i * durSec) / scenes.length + 0.15;
        const bell = audioCtx.createOscillator();
        const bellGain = audioCtx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(baseFreq * (i === scenes.length - 1 ? 6 : 4), t);
        bellGain.gain.setValueAtTime(0.001, t);
        bellGain.gain.linearRampToValueAtTime(0.18, t + 0.04);
        bellGain.gain.exponentialRampToValueAtTime(0.0008, t + 2.4);
        bell.connect(bellGain);
        bellGain.connect(master);
        bell.start(t);
        bell.stop(t + 2.5);
      }

      combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
    }
  } catch {
    combinedStream = videoStream;
  }

  const chunks: BlobPart[] = [];
  const recorder = chosenMime
    ? new MediaRecorder(combinedStream, { mimeType: chosenMime, videoBitsPerSecond: 3_200_000 })
    : new MediaRecorder(combinedStream);

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('MediaRecorder encountered an error while encoding.'));
  });

  recorder.start(250);
  const startTime = performance.now();

  await new Promise<void>((resolve) => {
    function renderFrame(nowMs: number) {
      const elapsed = nowMs - startTime;
      const clamped = Math.min(elapsed, totalMs);
      const overallPct = clamped / totalMs;
      const sceneIndex = Math.min(scenes.length - 1, Math.floor(clamped / sceneMs));
      const sceneElapsed = clamped - sceneIndex * sceneMs;
      const scenePct = Math.min(1, sceneElapsed / sceneMs);
      const scene = scenes[sceneIndex];

      // Background cosmic / sunrise gradient
      const bg = ctx!.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, palette.bgStops[0]);
      bg.addColorStop(0.55, palette.bgStops[1]);
      bg.addColorStop(1, palette.bgStops[2]);
      ctx!.fillStyle = bg;
      ctx!.fillRect(0, 0, width, height);

      // Radiant sun / cosmic aura behind focal point
      const cx = width * 0.5;
      const cy = height * (storyboard.aspectRatio === '9:16' ? 0.36 : 0.42);
      const pulse = 1 + Math.sin(clamped * 0.0022) * 0.06;
      const auraR = Math.min(width, height) * (0.38 + sceneIndex * 0.04) * pulse;
      const radial = ctx!.createRadialGradient(cx, cy, auraR * 0.05, cx, cy, auraR);
      radial.addColorStop(0, palette.accent);
      radial.addColorStop(0.35, palette.accentSoft);
      radial.addColorStop(1, 'rgba(0,0,0,0)');
      ctx!.fillStyle = radial;
      ctx!.fillRect(0, 0, width, height);

      // Rotating sacred geometry mandala
      drawSacredMandala(
        ctx!,
        cx,
        cy,
        Math.min(width, height) * (0.24 + scenePct * 0.04),
        clamped * 0.00018 * (sceneIndex % 2 === 0 ? 1 : -1),
        palette.accent,
        0.26 + Math.sin(scenePct * Math.PI) * 0.14
      );

      // Silhouette landscape (Ayodhya spires or Kailash mountains)
      drawTempleOrMountainSilhouette(ctx!, width, height, storyboard.theme, palette.horizonColor, overallPct);

      // Floating glowing embers / starlight particles
      ctx!.save();
      for (const p of particles) {
        const py = (p.y - (clamped / 1000) * p.speed + 10) % 1;
        const px = p.x + Math.sin(clamped * 0.001 + p.phase) * 0.012;
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(clamped * 0.0025 + p.phase));
        ctx!.globalAlpha = twinkle * 0.8;
        ctx!.fillStyle = palette.particleColor;
        ctx!.beginPath();
        ctx!.arc(px * width, py * height, p.size, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.restore();

      // Cinematic vignette & letterbox bars
      const barH = storyboard.aspectRatio === '9:16' ? height * 0.05 : height * 0.075;
      ctx!.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx!.fillRect(0, 0, width, barH);
      ctx!.fillRect(0, height - barH, width, barH);

      // Scene fade-in / fade-out envelope
      const fadeIn = Math.min(1, sceneElapsed / 700);
      const fadeOut = Math.min(1, (sceneMs - sceneElapsed) / 700);
      const textAlpha = Math.max(0, Math.min(fadeIn, fadeOut));

      // Typography overlay
      ctx!.save();
      ctx!.globalAlpha = textAlpha;
      ctx!.textAlign = 'center';
      ctx!.shadowColor = 'rgba(0,0,0,0.85)';
      ctx!.shadowBlur = 18;
      ctx!.shadowOffsetY = 4;

      const titleSize = storyboard.aspectRatio === '9:16' ? 46 : 54;
      ctx!.font = `800 ${titleSize}px Inter, system-ui, sans-serif`;
      ctx!.fillStyle = palette.titleColor;
      const lines = wrapCanvasText(ctx!, scene.headline, width * 0.84);
      const textStartY = height * (storyboard.aspectRatio === '9:16' ? 0.58 : 0.68);
      lines.forEach((line, i) => {
        ctx!.fillText(line, cx, textStartY + i * (titleSize + 10));
      });

      const subSize = storyboard.aspectRatio === '9:16' ? 22 : 24;
      ctx!.font = `600 ${subSize}px Inter, system-ui, sans-serif`;
      ctx!.fillStyle = palette.accent;
      ctx!.fillText(
        scene.subtitle,
        cx,
        textStartY + lines.length * (titleSize + 10) + 18
      );
      ctx!.restore();

      // Subtle scene indicator + progress line on top letterbox
      ctx!.fillStyle = 'rgba(255,255,255,0.18)';
      ctx!.fillRect(0, barH - 2, width, 2);
      ctx!.fillStyle = palette.accent;
      ctx!.fillRect(0, barH - 2, width * overallPct, 2);

      // Global intro/outro fade to black
      if (clamped < 650) {
        ctx!.fillStyle = `rgba(0,0,0,${1 - clamped / 650})`;
        ctx!.fillRect(0, 0, width, height);
      } else if (totalMs - clamped < 900) {
        ctx!.fillStyle = `rgba(0,0,0,${1 - (totalMs - clamped) / 900})`;
        ctx!.fillRect(0, 0, width, height);
      }

      onProgress?.(Math.round(overallPct * 100), sceneIndex);

      if (elapsed < totalMs) {
        window.requestAnimationFrame(renderFrame);
      } else {
        resolve();
      }
    }

    window.requestAnimationFrame(renderFrame);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  await stopPromise;

  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }
  for (const track of combinedStream.getTracks()) {
    track.stop();
  }

  const finalMime = recorder.mimeType || chosenMime || 'video/webm';
  const fileExtension: 'mp4' | 'webm' = finalMime.includes('mp4') ? 'mp4' : 'webm';
  const slug = storyboard.topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32) || 'personal_os_teaser';
  const blob = new Blob(chunks, { type: finalMime });
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    mimeType: finalMime,
    fileExtension,
    fileName: `${slug}_${storyboard.durationSeconds}s.${fileExtension}`,
    durationSeconds: storyboard.durationSeconds,
    width,
    height,
  };
}
