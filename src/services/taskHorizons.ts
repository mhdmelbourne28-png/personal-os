import type { PriorityLevel, Reminder, ReminderCategory } from '../types';

export type TaskHorizon = 'one_time' | 'week' | 'month' | 'multi_month';

export interface HorizonOption {
  id: TaskHorizon;
  label: string;
  shortLabel: string;
  subtitle: string;
  defaultDays: number;
  badgeClass: string;
}

export const HORIZON_OPTIONS: HorizonOption[] = [
  {
    id: 'one_time',
    label: 'One-Time',
    shortLabel: 'One-Time',
    subtitle: 'Single event, dinner, or quick errand',
    defaultDays: 1,
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-200',
  },
  {
    id: 'week',
    label: 'Week-Long',
    shortLabel: '1 Week',
    subtitle: '3–7 day sprint, course module, or habit',
    defaultDays: 7,
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200',
  },
  {
    id: 'month',
    label: 'Month-Long',
    shortLabel: '1 Month',
    subtitle: '30-day challenge, mastery track, or project',
    defaultDays: 30,
    badgeClass: 'border-indigo-500/35 bg-indigo-500/15 text-indigo-200',
  },
  {
    id: 'multi_month',
    label: 'More Than a Month',
    shortLabel: '> 1 Month',
    subtitle: 'Multi-month exam prep or major milestone',
    defaultDays: 90,
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-200',
  },
];

export interface ActivityPreset {
  id: string;
  label: string;
  activityTag: string;
  suggestedTitle: string;
  category: ReminderCategory;
  horizon: TaskHorizon;
  priority: PriorityLevel;
  defaultNotes: string;
}

export const ACTIVITY_PRESETS: ActivityPreset[] = [
  {
    id: 'social_gathering',
    label: 'Social Gathering',
    activityTag: 'Social Gathering',
    suggestedTitle: 'Social Gathering — Friends & Community Catch-up',
    category: 'personal',
    horizon: 'one_time',
    priority: 'medium',
    defaultNotes: 'Confirm venue, travel time, and who is joining.',
  },
  {
    id: 'dinner',
    label: 'Dinner',
    activityTag: 'Dinner',
    suggestedTitle: 'Dinner Plan',
    category: 'personal',
    horizon: 'one_time',
    priority: 'medium',
    defaultNotes: 'Check reservation time and location.',
  },
  {
    id: 'outskill_course',
    label: 'Outskill Course Session',
    activityTag: 'Outskill Course Session',
    suggestedTitle: 'Outskill Course Session — Live Class & Hands-On Practice',
    category: 'goal',
    horizon: 'week',
    priority: 'high',
    defaultNotes: 'Join live session, take implementation notes, and ship weekly assignment.',
  },
  {
    id: 'wealth_mastery',
    label: 'Wealth Mastery',
    activityTag: 'Wealth Mastery',
    suggestedTitle: 'Wealth Mastery — Budget, Investing & Skill ROI Review',
    category: 'goal',
    horizon: 'month',
    priority: 'high',
    defaultNotes: 'Track savings rate, income-skill milestones, and monthly financial targets.',
  },
  {
    id: 'pte_exam',
    label: 'PTE Exam Prep Progress',
    activityTag: 'PTE Exam Preparation',
    suggestedTitle: 'PTE Exam Preparation Progress — Speaking, Writing & Mock Tests',
    category: 'goal',
    horizon: 'multi_month',
    priority: 'high',
    defaultNotes: 'Daily practice across Speaking, Writing, Reading & Listening; log weekly mock scores.',
  },
  {
    id: 'fitness_block',
    label: 'Fitness & Recovery',
    activityTag: 'Fitness & Recovery',
    suggestedTitle: 'Weekly Fitness & Morning Affirmations Consistency',
    category: 'health',
    horizon: 'week',
    priority: 'medium',
    defaultNotes: 'Aligned with Nothing Smartwatch sleep & resting HR readiness.',
  },
];

export interface TaskMeta {
  horizon: TaskHorizon;
  activityTag: string;
  progress: number;
  targetEndDate: string;
}

export interface ParsedTaskNotes extends TaskMeta {
  userNotes: string;
  hasStructuredMeta: boolean;
}

export interface NewTaskInput {
  title: string;
  category: ReminderCategory;
  priority: PriorityLevel;
  dueAt: string;
  linkedGoalId: string;
  horizon: TaskHorizon;
  activityTag: string;
  progress: number;
  targetEndDate: string;
  notes: string;
}

const TASK_META_PREFIX = '<!-- task-meta:';
const TASK_META_REGEX = /^<!--\s*task-meta:(\{[\s\S]*?\})\s*-->\n?/;
const MAX_FIRESTORE_NOTES_LEN = 1000;

function isValidHorizon(val: unknown): val is TaskHorizon {
  return val === 'one_time' || val === 'week' || val === 'month' || val === 'multi_month';
}

export function getHorizonOption(horizon: TaskHorizon): HorizonOption {
  return HORIZON_OPTIONS.find((h) => h.id === horizon) || HORIZON_OPTIONS[0];
}

export function computeDefaultTargetDate(horizon: TaskHorizon, fromDate = new Date()): string {
  const opt = getHorizonOption(horizon);
  const target = new Date(fromDate.getTime() + opt.defaultDays * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

export function parseTaskNotes(notes?: string, completed = false): ParsedTaskNotes {
  const raw = typeof notes === 'string' ? notes : '';
  const match = raw.match(TASK_META_REGEX);
  if (!match) {
    return {
      horizon: 'one_time',
      activityTag: '',
      progress: completed ? 100 : 0,
      targetEndDate: '',
      userNotes: raw.trim(),
      hasStructuredMeta: false,
    };
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(match[1]) as Record<string, unknown>;
  } catch {
    parsed = {};
  }

  const horizon: TaskHorizon = isValidHorizon(parsed.horizon) ? parsed.horizon : 'one_time';
  const activityTag =
    typeof parsed.activityTag === 'string' ? parsed.activityTag.trim().slice(0, 60) : '';
  const rawProgress = Number(parsed.progress);
  const progress = Number.isFinite(rawProgress)
    ? Math.max(0, Math.min(100, Math.round(rawProgress)))
    : completed
      ? 100
      : 0;
  const targetEndDate =
    typeof parsed.targetEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.targetEndDate)
      ? parsed.targetEndDate
      : '';
  const userNotes = raw.slice(match[0].length).trim();

  return {
    horizon,
    activityTag,
    progress: completed ? 100 : progress,
    targetEndDate,
    userNotes,
    hasStructuredMeta: true,
  };
}

/**
 * Encodes multi-horizon & personal-activity metadata inside reminder.notes while
 * strictly preserving the 1000-character bound enforced by firestore.rules.
 */
export function encodeTaskNotes(meta: TaskMeta, userNotes: string): string {
  const safeMeta: Record<string, unknown> = {
    horizon: isValidHorizon(meta.horizon) ? meta.horizon : 'one_time',
  };
  const tag = meta.activityTag.trim().slice(0, 60);
  if (tag) safeMeta.activityTag = tag;
  const progress = Math.max(0, Math.min(100, Math.round(Number(meta.progress) || 0)));
  if (progress > 0 || safeMeta.horizon !== 'one_time') {
    safeMeta.progress = progress;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(meta.targetEndDate || '')) {
    safeMeta.targetEndDate = meta.targetEndDate;
  }

  const header = `${TASK_META_PREFIX}${JSON.stringify(safeMeta)} -->`;
  const cleanNotes = userNotes.trim();
  if (!cleanNotes) return header.slice(0, MAX_FIRESTORE_NOTES_LEN);

  const remaining = Math.max(0, MAX_FIRESTORE_NOTES_LEN - header.length - 1);
  return `${header}\n${cleanNotes.slice(0, remaining)}`;
}

export function getDisplayNotes(reminder: Reminder): string {
  return parseTaskNotes(reminder.notes, reminder.completed).userNotes;
}
