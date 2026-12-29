import type { PortableSkill } from '../types';

export const MORNING_RITUAL_SKILL_SLUG = 'morning-wake-up-ritual';
export const MAX_AFFIRMATION_LENGTH = 360;

export type HrcmArea = 'Health' | 'Relationships' | 'Career' | 'Money';
export type HrcmFrequencyType = 'Maintenance' | 'Goal-Achieving' | 'Action';

export interface HrcmAffirmationSlot {
  slot: number;
  area: HrcmArea;
  frequencyType: HrcmFrequencyType;
  focus: string;
  text: string;
}

export interface MorningRitualConfig {
  enabled: boolean;
  windowStart: string; // HH:MM (24h)
  windowEnd: string; // HH:MM (24h)
  preferredExercise: string;
  autoCreateReminder: boolean;
  affirmations: string[];
  rule4Tip?: string;
  lastWakeUpIso?: string;
}

export const HRCM_RULE_4_TIP_TITLE = 'Quick Rule 4 Tip to Fine-Tune Your Frequency';

export const HRCM_RULE_4_TIP =
  'To get the maximum effect from these 10 lines, "stand up in a powerful, open posture, take a couple of energizing breaths, feel genuine gratitude first, and speak all 10 aloud with high vocal energy"—just before starting your affirmations.';

export const HRCM_AFFIRMATION_SLOTS: HrcmAffirmationSlot[] = [
  {
    slot: 1,
    area: 'Health',
    frequencyType: 'Maintenance',
    focus: 'Body & Movement',
    text: 'Thank you, Universe! I am deeply grateful, happy, and energized for my strong, capable body, my steady breath, and my natural ability to move freely every single day.',
  },
  {
    slot: 2,
    area: 'Health',
    frequencyType: 'Goal-Achieving',
    focus: 'Ideal Weight',
    text: 'Thank you, Universe! I am overjoyed, proud, and deeply satisfied now that I have happily and easily achieved and effortlessly maintain my ideal body weight of 75 kgs by today, 19th May, 2027.',
  },
  {
    slot: 3,
    area: 'Health',
    frequencyType: 'Action',
    focus: 'Daily Exercise & Movement',
    text: 'I genuinely love exercising and moving my body through Surya Namskar & Core Strength every single day; every workout fills me with exhilaration, pride, and unstoppable momentum!',
  },
  {
    slot: 4,
    area: 'Relationships',
    frequencyType: 'Maintenance',
    focus: 'Parents, Family & Friends',
    text: 'Thank you, Universe! I am truly grateful and comforted by the loving, respectful bond I share with my parents, my family members, and my loyal, trustworthy friends who fill my life with joy and support.',
  },
  {
    slot: 5,
    area: 'Relationships',
    frequencyType: 'Goal-Achieving',
    focus: 'Wife / Life Partner',
    text: 'Thank you, Universe! I am deeply thrilled and fulfilled in an extraordinary, passionate, and harmonious marriage with Kinjal—we are true best friends overflowing with love, mutual respect, playful romance, and deep emotional intimacy every day.',
  },
  {
    slot: 6,
    area: 'Relationships',
    frequencyType: 'Action',
    focus: 'Quality Time with Wife & Kids',
    text: 'I deeply love creating dedicated, joyful quality time with Kinjal, Teertha and Jianshi every week; showing up fully present with warmth, affection, and appreciation brings me immense happiness.',
  },
  {
    slot: 7,
    area: 'Career',
    frequencyType: 'Goal-Achieving',
    focus: 'Target Milestone / Promotion',
    text: 'Thank you, Universe! I am exhilarated, proud, and deeply fulfilled now that I have happily and easily achieved my AI Automation Consultant & fully monetized YouTube Influencer by today, 31st Dec, 2028, thriving in a position that rewards my leadership and strengths.',
  },
  {
    slot: 8,
    area: 'Career',
    frequencyType: 'Action',
    focus: 'Loving Work & Delivering 10X Value',
    text: 'I deeply love my work and joyfully deliver 10X value in every project, conversation, and deliverable; excellence is my natural standard because I truly love what I do!',
  },
  {
    slot: 9,
    area: 'Money',
    frequencyType: 'Maintenance',
    focus: 'Gratitude for Current Flow',
    text: 'Thank you, Universe! I am deeply grateful, peaceful, and joyful for all the money flowing into my life right now, for every bill I pay with ease, and for the savings, assets, and comfort I already enjoy.',
  },
  {
    slot: 10,
    area: 'Money',
    frequencyType: 'Goal-Achieving',
    focus: 'Passive Income & Freedom',
    text: 'Thank you, Universe! I am overjoyed and celebrating complete financial and time freedom—I now happily and easily receive 200,000 AUD every month in consistent passive income from my multiple thriving income streams and investments by today, 28th March, 2032.',
  },
];

export const LEGACY_DEFAULT_AFFIRMATIONS: string[] = [
  'I wake up focused, energized, and in full command of my day.',
  'My body grows stronger and more resilient with every workout I complete.',
  'I architect high-leverage AI systems with clarity, discipline, and curiosity.',
  'I protect my deep-work hours and move my long-term goals forward today.',
  'I show up calm, decisive, and grateful across every role I hold.',
];

export const DEFAULT_MORNING_AFFIRMATIONS: string[] = HRCM_AFFIRMATION_SLOTS.map((s) => s.text);

export const DEFAULT_MORNING_RITUAL: MorningRitualConfig = {
  enabled: true,
  windowStart: '05:00',
  windowEnd: '10:30',
  preferredExercise: 'Surya Namskar & Core Strength (35 min)',
  autoCreateReminder: true,
  affirmations: [...DEFAULT_MORNING_AFFIRMATIONS],
  rule4Tip: HRCM_RULE_4_TIP,
};

function sanitizeTimeHHMM(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
}

export function isLegacyDefaultAffirmations(list: string[]): boolean {
  if (list.length !== LEGACY_DEFAULT_AFFIRMATIONS.length) return false;
  return list.every((line, i) => line.trim() === LEGACY_DEFAULT_AFFIRMATIONS[i]);
}

export function getHrcmSlotMetadata(line: string, index: number): HrcmAffirmationSlot | null {
  const normalized = line.trim();
  const exact = HRCM_AFFIRMATION_SLOTS.find((s) => s.text === normalized);
  if (exact) return exact;
  const byIndex = HRCM_AFFIRMATION_SLOTS[index];
  if (byIndex && normalized.toLowerCase().includes(byIndex.focus.split(' ')[0].toLowerCase())) {
    return byIndex;
  }
  return null;
}

export function extractMorningRitualFromSkills(skills: PortableSkill[]): {
  config: MorningRitualConfig;
  skillDocId: string | null;
  upgradedFromLegacy: boolean;
} {
  const match = skills.find((s) => s.slug === MORNING_RITUAL_SKILL_SLUG);
  if (!match) {
    return { config: { ...DEFAULT_MORNING_RITUAL }, skillDocId: null, upgradedFromLegacy: false };
  }

  const marker = match.instructions.match(/<!--\s*ritual-json:(\{[\s\S]*?\})\s*-->/);
  if (marker) {
    try {
      const parsed = JSON.parse(marker[1]) as Partial<MorningRitualConfig>;
      const rawAffirmations = Array.isArray(parsed.affirmations)
        ? parsed.affirmations
            .map((a) => String(a || '').trim().slice(0, MAX_AFFIRMATION_LENGTH))
            .filter(Boolean)
            .slice(0, 10)
        : [];
      const wasLegacy = isLegacyDefaultAffirmations(rawAffirmations);
      const effectiveAffirmations =
        rawAffirmations.length === 0 || wasLegacy
          ? [...DEFAULT_MORNING_AFFIRMATIONS]
          : rawAffirmations;
      const rawExercise = String(parsed.preferredExercise || '').trim().slice(0, 80);
      const effectiveExercise =
        !rawExercise || (wasLegacy && rawExercise === 'Strength + Mobility (35 min)')
          ? DEFAULT_MORNING_RITUAL.preferredExercise
          : rawExercise;

      return {
        skillDocId: match.id,
        upgradedFromLegacy: wasLegacy,
        config: {
          enabled: parsed.enabled !== false,
          windowStart: sanitizeTimeHHMM(parsed.windowStart, DEFAULT_MORNING_RITUAL.windowStart),
          windowEnd: sanitizeTimeHHMM(parsed.windowEnd, DEFAULT_MORNING_RITUAL.windowEnd),
          preferredExercise: effectiveExercise,
          autoCreateReminder: parsed.autoCreateReminder !== false,
          affirmations: effectiveAffirmations,
          rule4Tip:
            String(parsed.rule4Tip || '').trim().slice(0, 500) || HRCM_RULE_4_TIP,
          ...(typeof parsed.lastWakeUpIso === 'string' && parsed.lastWakeUpIso
            ? { lastWakeUpIso: parsed.lastWakeUpIso }
            : {}),
        },
      };
    } catch {
      // Fall through to default
    }
  }

  return { config: { ...DEFAULT_MORNING_RITUAL }, skillDocId: match.id, upgradedFromLegacy: false };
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
    .map((a) => a.trim().slice(0, MAX_AFFIRMATION_LENGTH))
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
    rule4Tip: String(config.rule4Tip || '').trim().slice(0, 500) || HRCM_RULE_4_TIP,
    ...(config.lastWakeUpIso ? { lastWakeUpIso: config.lastWakeUpIso } : {}),
  };

  const jsonMeta = JSON.stringify(normalized);
  const bulletList = normalized.affirmations
    .map((line, i) => {
      const meta = getHrcmSlotMetadata(line, i);
      const prefix = meta ? `[${meta.area} • ${meta.frequencyType} — ${meta.focus}] ` : '';
      return `${i + 1}. ${prefix}${line}`;
    })
    .join('\n');

  const instructions = [
    `<!-- ritual-json:${jsonMeta} -->`,
    '# Morning Wake-Up Ritual & 10 HRCM™ Affirmations',
    '',
    `Trigger window: **${normalized.windowStart} – ${normalized.windowEnd}** (auto-detected from Android Health Connect \`SleepSessionRecord.endTime\` synced from Nothing Smartwatch).`,
    `Default exercise focus: **${normalized.preferredExercise}** (automatically scaled to Peak / Steady / Recover based on sleep duration & resting heart rate).`,
    '',
    `## ${HRCM_RULE_4_TIP_TITLE}`,
    normalized.rule4Tip || HRCM_RULE_4_TIP,
    '',
    '## Daily Morning Affirmations (HRCM™ Playbook — 3 Maintenance • 4 Goal-Achieving • 3 Action)',
    bulletList,
    '',
    '## Wake-Up Execution Protocol',
    '1. Apply Rule 4: stand up in a powerful, open posture, take a couple of energizing breaths, feel genuine gratitude first, and speak all 10 aloud with high vocal energy.',
    '2. Complete your readiness-matched Surya Namskar & Core Strength workout before checking reactive email.',
    '3. Open Personal OS Command Center to protect your top Future Goal block.',
  ].join('\n');

  return {
    slug: MORNING_RITUAL_SKILL_SLUG,
    title: 'Morning Wake-Up & 10 HRCM™ Affirmations Ritual',
    description:
      'Triggers right after your smartwatch finishes a sleep session (via Android Health Connect) to deliver your Surya Namskar & Core Strength plan, Rule 4 Frequency Tip, and 10 HRCM™ affirmations.',
    category: 'fitness',
    instructions,
    guardrails:
      'Use Android Health Connect SleepSessionRecord (never deprecated Google Fit). Scale down workout intensity automatically when readiness < 52 or sleep < 6h. Preserve all 10 HRCM affirmations verbatim without truncation.',
    tagsText: 'morning-ritual, hrcm, affirmations, rule-4, wake-up, health-connect, watch',
    status: normalized.enabled ? 'active' : 'draft',
  };
}

export function formatWakeTimeShort(iso?: string): string {
  if (!iso) return 'Not detected yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not detected yet';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
