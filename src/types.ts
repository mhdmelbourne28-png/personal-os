export type AccountSlot = 1 | 2 | 3;

export type WorkspaceItemKind = 'email' | 'event' | 'meet' | 'drive' | 'task';
export type PriorityLevel = 'high' | 'medium' | 'low';
export type ItemStatus = 'active' | 'done' | 'archived';

export interface WorkspaceAccount {
  id: string;
  ownerId: string;
  slot: AccountSlot;
  label: string;
  email: string;
  lastSyncedAt?: string;
  unreadCount: number;
  upcomingEventsCount: number;
  recentFilesCount: number;
  updatedAt: string;
}

export interface WorkspaceItem {
  id: string;
  ownerId: string;
  accountSlot: AccountSlot;
  accountLabel: string;
  accountEmail: string;
  kind: WorkspaceItemKind;
  externalId: string;
  title: string;
  subtitle?: string;
  url?: string;
  meetLink?: string;
  eventTime?: string;
  eventEndTime?: string;
  priority: PriorityLevel;
  status: ItemStatus;
  updatedAt: string;
}

export type ReminderCategory = 'work' | 'personal' | 'health' | 'goal';

export interface Reminder {
  id: string;
  ownerId: string;
  title: string;
  category: ReminderCategory;
  dueAt?: string;
  priority: PriorityLevel;
  completed: boolean;
  linkedGoalId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type GoalDomain = 'career' | 'fitness' | 'learning' | 'finance' | 'personal';
export type GoalStatus = 'active' | 'completed' | 'paused';

export interface Goal {
  id: string;
  ownerId: string;
  title: string;
  domain: GoalDomain;
  targetDate?: string;
  progress: number;
  nextAction?: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export type HealthSource = 'manual' | 'nothing_watch_health_connect' | 'google_health_api';

export interface HealthLog {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  steps: number;
  activeMinutes: number;
  restingHeartRate: number;
  sleepHours: number;
  workoutType?: string;
  workoutMinutes: number;
  energyLevel: number; // 1..5
  source: HealthSource;
  notes?: string;
  updatedAt: string;
}

export interface ScheduleConflict {
  id: string;
  eventA: WorkspaceItem;
  eventB: WorkspaceItem;
  overlapStart: string;
  overlapEnd: string;
}

export interface CoachingPlan {
  generatedAt: string;
  coachMode?: 'gemini' | 'deterministic';
  fallbackReason?: string;
  readinessScore: number;
  readinessBand: 'peak' | 'steady' | 'recover';
  calendarLoad: 'light' | 'moderate' | 'heavy';
  workoutRecommendation: {
    title: string;
    intensity: string;
    durationMinutes: number;
    reason: string;
  };
  focusBlocks: Array<{
    window: string;
    focus: string;
    why: string;
  }>;
  goalAlignmentActions: string[];
  coachSummary: string;
}

export interface HealthConnectContract {
  pipeline: string[];
  deprecationNotice: string;
  webhookEndpoint: string;
  verificationHandshake?: string;
  signatureHeader?: string;
  signatureVerificationImplemented?: boolean;
  tinkAlgorithm?: string;
  publicKeysetUrl?: string;
  webhookAuthConfigured?: boolean;
  geminiCoachActive?: boolean;
  recommendedDataTypes: string[];
  syncCadence: string;
  sampleWebhookPayload: unknown;
  docs: Array<{ title: string; url: string }>;
}

export type SkillCategory =
  | 'orchestration'
  | 'workspace'
  | 'fitness'
  | 'career'
  | 'coding'
  | 'custom';

export type SkillSource =
  | 'builder'
  | 'imported_file'
  | 'imported_paste'
  | 'imported_url'
  | 'template';

export type SkillStatus = 'active' | 'draft' | 'archived';

export interface PortableSkill {
  id: string;
  ownerId: string;
  slug: string;
  title: string;
  description: string;
  category: SkillCategory;
  instructions: string;
  guardrails?: string;
  tagsText?: string;
  source: SkillSource;
  sourceOrigin?: string;
  status: SkillStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FreeTimeWindow {
  id: string;
  startIso: string;
  endIso: string;
  durationMinutes: number;
  dayLabel: string;
  timeRangeLabel: string;
}

export type ProposedActionKind =
  | 'create_reminder'
  | 'create_calendar_event'
  | 'create_google_task'
  | 'create_gmail_draft';

export interface ProposedAction {
  id: string;
  kind: ProposedActionKind;
  label: string;
  reason: string;
  slot?: AccountSlot;
  payload: {
    title?: string;
    category?: ReminderCategory;
    priority?: PriorityLevel;
    dueAt?: string;
    linkedGoalId?: string;
    notes?: string;
    summary?: string;
    startIso?: string;
    endIso?: string;
    description?: string;
    to?: string;
    subject?: string;
    body?: string;
  };
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  mode?: 'gemini' | 'orchestrator_engine';
  skillLabel?: string;
  proposedActions?: ProposedAction[];
}

export interface AutomationEventLog {
  id: string;
  receivedAt: string;
  kind: 'live' | 'simulated' | 'verification';
  source: string;
  eventType: string;
  title: string;
  priority: PriorityLevel;
  accountSlot?: AccountSlot;
  notes?: string;
}

export interface AutomationContract {
  webhookEndpoint: string;
  verificationHandshake: string;
  authHeader: string;
  webhookSecretConfigured: boolean;
  supportedEventTypes: string[];
  supportedSources: string[];
  samplePayload: Record<string, unknown>;
}

export type NavTab =
  | 'command'
  | 'assistant'
  | 'workspace'
  | 'reminders'
  | 'health'
  | 'goals'
  | 'automations'
  | 'skill'
  | 'studio';
