import type { PortableSkill } from '../types';

export const MORNING_RITUAL_SKILL_SLUG = 'morning-wake-up-ritual';

export interface MorningRitualConfig {
  enabled: boolean;
  windowStart: string; // HH:MM (24h)
  windowEnd: string; // HH:MM (24h)
  preferredExercise: string;
  autoCreateReminder: boolean;
  affirmations: string[];
  lastWakeUpIso?: string;
}

export const DEFAULT_MORNING_AFFIRMATIONS: string[] = [
  'I wake up focused, energized, and in full command of my day.',
  'My body grows stronger and more resilient with every workout I complete.',
  'I architect high-leverage AI systems with clarity, discipline, and curiosity.',
  'I protect my deep-work hours and move my long-term goals forward today.',
  'I show up calm, decisive, and grateful across every role I hold.',
];

export const DEFAULT_MORNING_RITUAL: MorningRitualConfig = {
  enabled: true,
  windowStart: '05:00',
  windowEnd: '10:30',
  preferredExercise: 'Strength + Mobility (35 min)',
  autoCreateReminder: true,
  affirmations: [...DEFAULT_MORNING_AFFIRMATIONS],
};

function sanitizeTimeHHMM(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
}

export function extractMorningRitualFromSkills(skills: PortableSkill[]): {
  config: MorningRitualConfig;
  skillDocId: string | null;
} {
  const match = skills.find((s) => s.slug === MORNING_RITUAL_SKILL_SLUG);
  if (!match) {
    return { config: { ...DEFAULT_MORNING_RITUAL }, skillDocId: null };
  }

  const marker = match.instructions.match(/<!--\s*ritual-json:(\{[\s\S]*?\})\s*-->/);
  if (marker) {
    try {
      const parsed = JSON.parse(marker[1]) as Partial<MorningRitualConfig>;
      const affirmations = Array.isArray(parsed.affirmations)
        ? parsed.affirmations
            .map((a) => String(a || '').trim().slice(0, 180))
            .filter(Boolean)
            .slice(0, 10)
        : [];
      return {
        skillDocId: match.id,
        config: {
          enabled: parsed.enabled !== false,
          windowStart: sanitizeTimeHHMM(parsed.windowStart, DEFAULT_MORNING_RITUAL.windowStart),
          windowEnd: sanitizeTimeHHMM(parsed.windowEnd, DEFAULT_MORNING_RITUAL.windowEnd),
          preferredExercise:
            String(parsed.preferredExercise || '').trim().slice(0, 80) ||
            DEFAULT_MORNING_RITUAL.preferredExercise,
          autoCreateReminder: parsed.autoCreateReminder !== false,
          affirmations: affirmations.length > 0 ? affirmations : [...DEFAULT_MORNING_AFFIRMATIONS],
          ...(typeof parsed.lastWakeUpIso === 'string' && parsed.lastWakeUpIso
            ? { lastWakeUpIso: parsed.lastWakeUpIso }
            : {}),
        },
      };
    } catch {
      // Fall through to default
    }
  }

  return { config: { ...DEFAULT_MORNING_RITUAL }, skillDocId: match.id };
}

export function serializeMorningRitualToSkillPayload(config: MorningRitualConfig): {
  slug: string;
  title: string;
  description: string;
  category: PortableSkill['category'];
  instructions: string;
  guardrails: string;
  tagsText: string;
  status: PortableSkill['status'];
} {
  const cleanAffirmations = config.affirmations
    .map((a) => a.trim().slice(0, 180))
    .filter(Boolean)
    .slice(0, 10);

  const normalized: MorningRitualConfig = {
    enabled: config.enabled,
    windowStart: sanitizeTimeHHMM(config.windowStart, DEFAULT_MORNING_RITUAL.windowStart),
    windowEnd: sanitizeTimeHHMM(config.windowEnd, DEFAULT_MORNING_RITUAL.windowEnd),
    preferredExercise:
      config.preferredExercise.trim().slice(0, 80) || DEFAULT_MORNING_RITUAL.preferredExercise,
    autoCreateReminder: config.autoCreateReminder,
    affirmations:
      cleanAffirmations.length > 0 ? cleanAffirmations : [...DEFAULT_MORNING_AFFIRMATIONS],
    ...(config.lastWakeUpIso ? { lastWakeUpIso: config.lastWakeUpIso } : {}),
  };

  const jsonMeta = JSON.stringify(normalized);
  const bulletList = normalized.affirmations.map((line, i) => `${i + 1}. ${line}`).join('\n');

  const instructions = [
    `<!-- ritual-json:${jsonMeta} -->`,
    '# Morning Wake-Up Ritual & Affirmations',
    '',
    `Trigger window: **${normalized.windowStart} – ${normalized.windowEnd}** (auto-detected from Android Health Connect \`SleepSessionRecord.endTime\` synced from Nothing Smartwatch).`,
    `Default exercise focus: **${normalized.preferredExercise}** (automatically scaled to Peak / Steady / Recover based on sleep duration & resting heart rate).`,
    '',
    '## Daily Morning Affirmations',
    bulletList,
    '',
    '## Wake-Up Execution Protocol',
    '1. Read your affirmations aloud immediately after waking.',
    '2. Complete your readiness-matched workout before checking reactive email.',
    '3. Open Personal OS Command Center to protect your top Future Goal block.',
  ].join('\n');

  return {
    slug: MORNING_RITUAL_SKILL_SLUG,
    title: 'Morning Wake-Up & Affirmations Ritual',
    description:
      'Triggers right after your smartwatch finishes a sleep session (via Android Health Connect) to deliver your morning exercise plan and personal affirmations.',
    category: 'fitness',
    instructions,
    guardrails:
      'Use Android Health Connect SleepSessionRecord (never deprecated Google Fit). Scale down workout intensity automatically when readiness < 52 or sleep < 6h.',
    tagsText: 'morning-ritual, affirmations, wake-up, health-connect, watch',
    status: normalized.enabled ? 'active' : 'draft',
  };
}

export function formatWakeTimeShort(iso?: string): string {
  if (!iso) return 'Not detected yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not detected yet';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
