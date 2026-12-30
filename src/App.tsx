import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Circle,
  Clapperboard,
  Download,
  ExternalLink,
  FileText,
  Flame,
  HeartPulse,
  LayoutDashboard,
  Layers,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Video,
  Workflow,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  clearAllAccessTokens,
  getSlotTokenRemainingSeconds,
  hasValidSlotToken,
  initGoogleAuth,
  isClientIdConfigured,
  resolveClientId,
  revokeSlotAccessToken,
  SCOPES,
} from './services/googleAuth';
import {
  createCalendarEvent,
  createGmailDraft,
  createGoogleTask,
  detectScheduleConflicts,
  extractSenderEmail,
  findFreeWindowsAcrossAccounts,
  syncWorkspaceSlot,
} from './services/workspaceSync';
import { slugifySkillName, type SkillDraft } from './services/skillParser';
import type { ImportedHealthRow } from './services/healthAnalytics';
import {
  extractMorningRitualFromSkills,
  serializeMorningRitualToSkillPayload,
  type MorningRitualConfig,
} from './services/morningRitual';
import {
  encodeTaskNotes,
  parseTaskNotes,
  type NewTaskInput,
} from './services/taskHorizons';
import {
  encodeDailyTodoNotes,
  getLocalDateISO,
  getOffsetLocalDateISO,
  parseDailyTodo,
  partitionDailyTodos,
} from './services/dailyTodos';
import type {
  VideoAspectRatio,
  VideoDurationSeconds,
  VideoResolution,
  VideoStoryboard,
} from './services/videoStudio';
import type {
  FeatureFilmBlueprint,
  FilmResolution,
  FilmTargetMinutes,
  LipSyncMode,
  QualityLoopResult,
  VideoQualityReport,
} from './services/cinemaPipeline';
import { GoogleAuthorizeButton } from './components/GoogleAuthorizeButton';
import { SkillStudio } from './components/SkillStudio';
import { AssistantHub } from './components/AssistantHub';
import { AutomationsHub } from './components/AutomationsHub';
import { ActivitiesTasksHub } from './components/ActivitiesTasksHub';
import { VideoStudioHub } from './components/VideoStudioHub';
import { DailyTodoListCard } from './components/DailyTodoListCard';
import {
  MotivationHero,
  type AutoSyncIntervalMinutes,
} from './components/MotivationHero';
import { InstallAppModal } from './components/InstallAppModal';
import {
  MorningRitualCard,
  type PhoneSyncResult,
} from './components/MorningRitualCard';
import {
  FitnessCoachHub,
  type CryptoSelfTestResult,
} from './components/FitnessCoachHub';
import {
  ConfirmActionModal,
  type PendingConfirmation,
} from './components/ConfirmActionModal';
import type {
  AccountSlot,
  AssistantMessage,
  AutomationContract,
  AutomationEventLog,
  CoachingPlan,
  FreeTimeWindow,
  Goal,
  GoalDomain,
  HealthConnectContract,
  HealthLog,
  NavTab,
  PortableSkill,
  PriorityLevel,
  ProposedAction,
  Reminder,
  SkillStatus,
  WorkspaceAccount,
  WorkspaceItem,
  WorkspaceItemKind,
} from './types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_SLOT_LABELS: Record<AccountSlot, string> = {
  1: 'Personal',
  2: 'Work',
  3: 'Projects',
};

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'command', label: 'Command Center', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'Assistant', icon: Bot },
  { id: 'workspace', label: '3-Account Hub', shortLabel: 'Accounts', icon: Layers },
  { id: 'reminders', label: 'Activities & Tasks', shortLabel: 'Tasks', icon: CheckCircle2 },
  { id: 'studio', label: 'Cinema Studio', shortLabel: 'Cinema', icon: Clapperboard },
  { id: 'health', label: 'Fitness Coach', shortLabel: 'Fitness', icon: HeartPulse },
  { id: 'goals', label: 'Future Goals', shortLabel: 'Goals', icon: Target },
  { id: 'automations', label: 'Automations', shortLabel: 'Flows', icon: Workflow },
  { id: 'skill', label: 'Skill Studio', shortLabel: 'Skills', icon: Sparkles },
];

const MOBILE_BOTTOM_TABS: NavTab[] = ['command', 'reminders', 'assistant', 'health', 'studio'];

function resolveInitialTab(): NavTab {
  if (typeof window === 'undefined') return 'command';
  const raw = new URLSearchParams(window.location.search).get('tab');
  const valid: NavTab[] = [
    'command',
    'assistant',
    'workspace',
    'reminders',
    'studio',
    'health',
    'goals',
    'automations',
    'skill',
  ];
  return raw && valid.includes(raw as NavTab) ? (raw as NavTab) : 'command';
}

interface PendingWatchSyncPayload {
  date: string;
  sleepHours: number | null;
  restingHeartRate: number | null;
  steps: number;
  wakeIso: string;
  origin: string;
}

function parseWatchSyncFromSearch(search: string): PendingWatchSyncPayload | null {
  const params = new URLSearchParams(search);
  if (params.get('watchSync') !== '1') return null;
  const rawDate = (params.get('date') || '').trim();
  const date = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawDate) ? rawDate : getLocalDateISO();
  const rawSleep = params.get('sleep');
  const parsedSleep = rawSleep !== null && rawSleep !== '' ? Number(rawSleep) : Number.NaN;
  const sleepHours = Number.isFinite(parsedSleep)
    ? Math.max(0, Math.min(24, Math.round(parsedSleep * 10) / 10))
    : null;
  const rawRhr = params.get('rhr');
  const parsedRhr = rawRhr !== null && rawRhr !== '' ? Number(rawRhr) : Number.NaN;
  const restingHeartRate = Number.isFinite(parsedRhr)
    ? Math.max(30, Math.min(220, Math.round(parsedRhr)))
    : null;
  const rawSteps = Number(params.get('steps') || 0);
  const steps = Number.isFinite(rawSteps)
    ? Math.max(0, Math.min(200000, Math.round(rawSteps)))
    : 0;
  if (sleepHours === null && restingHeartRate === null && steps <= 0) return null;
  return {
    date,
    sleepHours,
    restingHeartRate,
    steps,
    wakeIso: (params.get('wake') || '').trim().slice(0, 64),
    origin: (params.get('origin') || 'Nothing Watch -> Health Connect').trim().slice(0, 80),
  };
}

function formatTimeShort(iso?: string): string {
  if (!iso) return 'Anytime';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function priorityBadge(p: PriorityLevel): string {
  if (p === 'high') return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  if (p === 'medium') return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
  return 'border-slate-600 bg-slate-800 text-slate-300';
}

function kindIcon(kind: WorkspaceItemKind) {
  switch (kind) {
    case 'email':
      return <Mail className="h-4 w-4 text-sky-400" />;
    case 'meet':
      return <Video className="h-4 w-4 text-emerald-400" />;
    case 'event':
      return <Calendar className="h-4 w-4 text-indigo-400" />;
    case 'drive':
      return <FileText className="h-4 w-4 text-amber-400" />;
    case 'task':
      return <CheckCircle2 className="h-4 w-4 text-violet-400" />;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>(resolveInitialTab);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showBrowserSignInLink, setShowBrowserSignInLink] = useState(false);

  // Realtime user-owned collections
  const [accounts, setAccounts] = useState<WorkspaceAccount[]>([]);
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthLog[]>([]);
  const [skills, setSkills] = useState<PortableSkill[]>([]);

  // Transient UI state
  const [syncingSlot, setSyncingSlot] = useState<AccountSlot | null>(null);
  const [slotLabels, setSlotLabels] = useState<Record<AccountSlot, string>>(DEFAULT_SLOT_LABELS);
  const [slotTokenTick, setSlotTokenTick] = useState(0);
  const [filterSlot, setFilterSlot] = useState<0 | AccountSlot>(0);
  const [filterKind, setFilterKind] = useState<'all' | WorkspaceItemKind>('all');

  // Coaching plan & health connect contract
  const [coachingPlan, setCoachingPlan] = useState<CoachingPlan | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [healthContract, setHealthContract] = useState<HealthConnectContract | null>(null);
  const [simulatingSync, setSimulatingSync] = useState(false);
  const [lastSimulatedPayload, setLastSimulatedPayload] = useState<string | null>(null);
  const [runningSelfTest, setRunningSelfTest] = useState(false);
  const [selfTestResult, setSelfTestResult] = useState<CryptoSelfTestResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Mobile PWA & Morning Wake-Up Ritual state
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);
  const [savingMorningRitual, setSavingMorningRitual] = useState(false);
  const [triggeringWakeUp, setTriggeringWakeUp] = useState(false);
  const [lastPhoneSync, setLastPhoneSync] = useState<PhoneSyncResult | null>(null);

  // Confirmation modal state
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Quick-add reminder form (Command Center)
  const [remTitle, setRemTitle] = useState('');

  // Goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDomain, setGoalDomain] = useState<GoalDomain>('career');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalNextAction, setGoalNextAction] = useState('');

  // Health log form
  const [healthDate, setHealthDate] = useState(todayIsoDate());
  const [healthSteps, setHealthSteps] = useState('8500');
  const [healthActiveMin, setHealthActiveMin] = useState('45');
  const [healthRhr, setHealthRhr] = useState('59');
  const [healthSleep, setHealthSleep] = useState('7.4');
  const [healthWorkoutType, setHealthWorkoutType] = useState('Zone 2 Run');
  const [healthWorkoutMin, setHealthWorkoutMin] = useState('35');
  const [healthEnergy, setHealthEnergy] = useState('4');
  const [healthNotes, setHealthNotes] = useState('');

  // Guarded Workspace creation forms
  const [newCalSlot, setNewCalSlot] = useState<AccountSlot>(1);
  const [newCalTitle, setNewCalTitle] = useState('');
  const [newCalStart, setNewCalStart] = useState('');
  const [newCalDuration, setNewCalDuration] = useState('30');
  const [newTaskSlot, setNewTaskSlot] = useState<AccountSlot>(1);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Portable skill preferences
  const [skillWakeTime, setSkillWakeTime] = useState('06:30');
  const [skillWorkWindow, setSkillWorkWindow] = useState('09:00–17:30');
  const [skillCoachTone, setSkillCoachTone] = useState('Direct, encouraging, data-driven');

  // Phase 4A: AI Assistant, Auto-Sync Pulse (default 12 min — 10-15 min cadence) & Meeting Alerts
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([]);
  const [runningAssistant, setRunningAssistant] = useState(false);
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [executedActionIds, setExecutedActionIds] = useState<Record<string, boolean>>({});
  const [autoSyncMinutes, setAutoSyncMinutesState] = useState<AutoSyncIntervalMinutes>(() => {
    if (typeof window === 'undefined') return 12;
    const raw = window.localStorage.getItem('personal_os_autosync_min');
    if (raw === null) return 12;
    const saved = Number(raw);
    if (saved === 0 || saved === 10 || saved === 12 || saved === 15) return saved;
    return 12;
  });
  const setAutoSyncMinutes = useCallback((mins: AutoSyncIntervalMinutes) => {
    setAutoSyncMinutesState(mins);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('personal_os_autosync_min', String(mins));
    }
  }, []);
  const [autoSyncing, setAutoSyncing] = useState(false);
  const [lastAutoSyncAt, setLastAutoSyncAt] = useState<string | null>(null);
  const [nextAutoSyncAt, setNextAutoSyncAt] = useState<number | null>(null);
  const lastAutoSyncMsRef = useRef<number>(0);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [affirmationProgress, setAffirmationProgress] = useState({ done: 0, total: 10 });
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );
  const notifiedEventIdsRef = useRef<Set<string>>(new Set());

  // Phase 4B: Automations & Universal Webhook Hub state
  const [automationContract, setAutomationContract] = useState<AutomationContract | null>(null);
  const [automationEvents, setAutomationEvents] = useState<AutomationEventLog[]>([]);
  const [simulatingAutomationEvent, setSimulatingAutomationEvent] = useState(false);
  const [loadingAutomationEvents, setLoadingAutomationEvents] = useState(false);

  const standaloneUrl = useMemo(() => {
    const u = new URL(window.location.href);
    if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
    return u.toString();
  }, []);

  // Update document title on tab switches (WCAG 2.4.2)
  useEffect(() => {
    const nav = NAV_ITEMS.find((n) => n.id === activeTab);
    document.title = nav ? `${nav.label} | Aurelia OS` : 'Aurelia OS';
  }, [activeTab]);

  // Normalize 127.0.0.1 to localhost before signInWithPopup
  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      const target = new URL(window.location.href);
      target.hostname = 'localhost';
      window.location.replace(target.toString());
      return;
    }
    if (window.self !== window.top) {
      setShowBrowserSignInLink(true);
    }
    const timer = window.setTimeout(() => initGoogleAuth(), 400);
    return () => window.clearTimeout(timer);
  }, []);

  // Fetch public Health Connect & Universal Automation webhook contracts
  useEffect(() => {
    fetch('/api/integrations/health-connect/contract')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealthContract(data as HealthConnectContract);
      })
      .catch(() => {
        // Non-blocking
      });

    fetch('/api/integrations/events/contract')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setAutomationContract(data as AutomationContract);
      })
      .catch(() => {
        // Non-blocking
      });
  }, []);

  // Auth state + strictly gated real-time listeners
  useEffect(() => {
    const unsubs: Unsubscribe[] = [];
    const clearListeners = () => {
      while (unsubs.length > 0) {
        unsubs.pop()?.();
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      clearListeners();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        clearAllAccessTokens();
        setSlotTokenTick((t) => t + 1);
        setAccounts([]);
        setItems([]);
        setReminders([]);
        setGoals([]);
        setHealthLogs([]);
        setSkills([]);
        setCoachingPlan(null);
        return;
      }

      const uid = currentUser.uid;
      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaceAccounts'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceAccount, 'id'>) }))
              .sort((a, b) => a.slot - b.slot);
            setAccounts(rows);
            setSlotLabels((prev) => {
              const next = { ...prev };
              for (const row of rows) next[row.slot] = row.label;
              return next;
            });
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'workspaceAccounts')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'workspaceItems'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceItem, 'id'>) }))
              .sort((a, b) => (b.eventTime || b.updatedAt).localeCompare(a.eventTime || a.updatedAt));
            setItems(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'workspaceItems')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'reminders'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Reminder, 'id'>) }))
              .sort((a, b) => Number(a.completed) - Number(b.completed) || b.updatedAt.localeCompare(a.updatedAt));
            setReminders(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'reminders')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'goals'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Goal, 'id'>) }))
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            setGoals(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'goals')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'healthLogs'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthLog, 'id'>) }))
              .sort((a, b) => b.date.localeCompare(a.date));
            setHealthLogs(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'healthLogs')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'skills'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PortableSkill, 'id'>) }))
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            setSkills(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'skills')
        )
      );
    });

    return () => {
      clearListeners();
      unsubAuth();
    };
  }, []);

  // Android Nothing Smartwatch -> Aurelia Web OS Cloud Bridge (?watchSync=1&...)
  const [pendingWatchSync, setPendingWatchSync] = useState<PendingWatchSyncPayload | null>(() =>
    typeof window !== 'undefined' ? parseWatchSyncFromSearch(window.location.search) : null
  );

  useEffect(() => {
    if (!pendingWatchSync || !authReady) return;
    if (!user) {
      setStatusMessage(
        `Nothing Smartwatch data received (${pendingWatchSync.sleepHours !== null ? `${pendingWatchSync.sleepHours}h sleep, ` : ''}${pendingWatchSync.steps.toLocaleString()} steps). Sign in with Google to save it permanently to Aurelia OS Cloud.`
      );
      return;
    }

    let cancelled = false;
    const payload = pendingWatchSync;
    const existingForDate = healthLogs.find((h) => h.date === payload.date);
    const finalSleep = payload.sleepHours ?? existingForDate?.sleepHours ?? 0;
    const finalRhr = payload.restingHeartRate ?? existingForDate?.restingHeartRate ?? 60;
    const finalSteps = Math.max(payload.steps, existingForDate?.steps ?? 0);
    const nowIso = new Date().toISOString();
    const logId = `${user.uid}_${payload.date}`;
    const noteParts = [`Synced from Android Companion (${payload.origin})`];
    if (payload.wakeIso) noteParts.push(`Wake: ${payload.wakeIso}`);

    setDoc(doc(db, 'healthLogs', logId), {
      ownerId: user.uid,
      date: payload.date,
      steps: Math.max(0, Math.min(200000, Math.round(finalSteps))),
      activeMinutes: existingForDate?.activeMinutes ?? Math.min(180, Math.round(finalSteps / 140)),
      restingHeartRate: Math.max(30, Math.min(220, Math.round(finalRhr))),
      sleepHours: Math.max(0, Math.min(24, Number(finalSleep))),
      workoutType: existingForDate?.workoutType || 'Nothing Watch Sync',
      workoutMinutes: existingForDate?.workoutMinutes ?? 0,
      energyLevel: existingForDate?.energyLevel ?? (finalSleep >= 7 ? 4 : 3),
      source: 'nothing_watch_health_connect',
      notes: noteParts.join(' • ').slice(0, 1000),
      updatedAt: nowIso,
    })
      .then(() => {
        if (cancelled) return;
        setPendingWatchSync(null);
        setHealthDate(payload.date);
        setHealthSleep(String(finalSleep));
        setHealthRhr(String(finalRhr));
        setHealthSteps(String(finalSteps));
        if (typeof window !== 'undefined') {
          const clean = new URL(window.location.href);
          for (const k of ['watchSync', 'date', 'sleep', 'rhr', 'steps', 'wake', 'origin']) {
            clean.searchParams.delete(k);
          }
          window.history.replaceState({}, '', clean.pathname + clean.search + clean.hash);
        }
        setStatusMessage(
          `Synced Nothing Smartwatch to Aurelia OS Cloud (${payload.date}): ${finalSleep}h sleep • ${finalRhr} bpm RHR • ${finalSteps.toLocaleString()} steps.`
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setPendingWatchSync(null);
          setAlertMessage(
            `Watch sync save failed: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pendingWatchSync, authReady, user, healthLogs]);

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    setAlertMessage(null);
    try {
      const result = await signInWithPopup(auth, new GoogleAuthProvider());
      setShowBrowserSignInLink(false);
      return result.user;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowBrowserSignInLink(true);
      }
      setAlertMessage(`Sign-in did not complete: ${msg}`);
      return null;
    }
  }

  async function handleSignOut() {
    clearAllAccessTokens();
    setSlotTokenTick((t) => t + 1);
    await signOut(auth);
    setStatusMessage('Signed out and cleared all active session tokens.');
  }

  const conflicts = useMemo(() => detectScheduleConflicts(items), [items]);
  const latestHealth = healthLogs[0] || null;
  const openReminders = useMemo(() => reminders.filter((r) => !r.completed), [reminders]);
  const allEmailItems = useMemo(
    () => items.filter((i) => i.kind === 'email' && i.status === 'active'),
    [items]
  );
  const unreadEmailItems = useMemo(
    () => allEmailItems.filter((i) => Boolean(i.subtitle?.startsWith('Unread'))),
    [allEmailItems]
  );
  const totalUnreadEmails = useMemo(() => {
    const accountSum = accounts.reduce((sum, a) => sum + (a.unreadCount || 0), 0);
    return Math.max(accountSum, unreadEmailItems.length);
  }, [accounts, unreadEmailItems.length]);
  const highPriorityEmails = useMemo(
    () =>
      items.filter(
        (i) =>
          i.kind === 'email' &&
          i.status === 'active' &&
          (i.priority === 'high' || Boolean(i.subtitle?.startsWith('Unread')))
      ),
    [items]
  );
  const upcomingEvents = useMemo(
    () => items.filter((i) => (i.kind === 'event' || i.kind === 'meet') && i.status === 'active'),
    [items]
  );
  const activeGoals = useMemo(() => goals.filter((g) => g.status === 'active'), [goals]);

  const filteredItems = useMemo(
    () =>
      items.filter((i) => {
        if (filterSlot !== 0 && i.accountSlot !== filterSlot) return false;
        if (filterKind !== 'all' && i.kind !== filterKind) return false;
        return true;
      }),
    [items, filterSlot, filterKind]
  );

  // Quick readiness preview even before backend coaching call
  const liveReadiness = useMemo(() => {
    if (!latestHealth) return null;
    let s = 50;
    s += (latestHealth.sleepHours - 6.5) * 14;
    s += (65 - latestHealth.restingHeartRate) * 1.1;
    s += (latestHealth.energyLevel - 3) * 8;
    s -= Math.max(0, upcomingEvents.length - 4) * 3;
    s -= conflicts.length * 6;
    return Math.round(Math.max(20, Math.min(98, s)));
  }, [latestHealth, upcomingEvents.length, conflicts.length]);

  async function handleSaveSkill(draft: SkillDraft): Promise<boolean> {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;

    const nowIso = new Date().toISOString();
    const safeSlug = slugifySkillName(draft.slug || draft.title);
    const payload = {
      slug: safeSlug,
      title: draft.title.trim().slice(0, 120),
      description: draft.description.trim().slice(0, 600),
      category: draft.category,
      instructions: draft.instructions.trim().slice(0, 16000),
      guardrails: draft.guardrails.trim().slice(0, 4000),
      tagsText: draft.tagsText.trim().slice(0, 200),
      sourceOrigin: draft.sourceOrigin.trim().slice(0, 500),
      status: draft.status,
      updatedAt: nowIso,
    };

    try {
      if (draft.id) {
        await updateDoc(doc(db, 'skills', draft.id), payload);
        setStatusMessage(`Updated skill "${payload.title}" (/${payload.slug}).`);
      } else {
        await addDoc(collection(db, 'skills'), {
          ...payload,
          ownerId: activeUser.uid,
          source: draft.source,
          createdAt: nowIso,
        });
        setStatusMessage(`Saved skill "${payload.title}" (/${payload.slug}) to your library.`);
      }
      return true;
    } catch (err) {
      handleFirestoreError(err, draft.id ? OperationType.UPDATE : OperationType.CREATE, 'skills');
    }
  }

  async function handleToggleSkillStatus(skill: PortableSkill, nextStatus: SkillStatus) {
    if (!auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'skills', skill.id), {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      setStatusMessage(`Skill "${skill.title}" marked ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `skills/${skill.id}`);
    }
  }

  function handleRequestDeleteSkill(skill: PortableSkill) {
    setPendingConfirm({
      actionLabel: 'Delete Portable Skill',
      targetAccount: 'Personal OS Skill Library',
      targetTitle: `${skill.title} (/${skill.slug})`,
      affectedCount: 1,
      details:
        'Permanently removes this skill from your library. Export its SKILL.md first if you want a local backup.',
      confirmText: 'Delete Skill',
      onConfirm: async () => {
        if (!auth.currentUser) return;
        await deleteDoc(doc(db, 'skills', skill.id));
        setStatusMessage(`Deleted skill "${skill.title}".`);
      },
    });
  }

  async function handleFetchRemoteSkill(
    rawUrl: string
  ): Promise<{ content: string; resolvedUrl: string }> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) {
      throw new Error('Sign in with Google to import a skill from a GitHub URL.');
    }
    const idToken = await activeUser.getIdToken();
    const resp = await fetch('/api/skills/fetch-url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ url: rawUrl }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `Failed to import skill (HTTP ${resp.status}).`);
    }
    return data as { content: string; resolvedUrl: string };
  }

  async function handleConnectAndSyncSlot(slot: AccountSlot, forceAccountPicker = false) {
    setAlertMessage(null);
    setStatusMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;

    const label = (slotLabels[slot].trim() || DEFAULT_SLOT_LABELS[slot]).slice(0, 60);
    const savedAcc = accounts.find((a) => a.slot === slot);
    setSyncingSlot(slot);
    try {
      const synced = await syncWorkspaceSlot(slot, label, {
        forceAccountPicker,
        loginHint: !forceAccountPicker ? savedAcc?.email : undefined,
      });
      const nowIso = new Date().toISOString();
      const accountDocId = `${activeUser.uid}_slot_${slot}`;

      await setDoc(doc(db, 'workspaceAccounts', accountDocId), {
        ownerId: activeUser.uid,
        slot,
        label,
        email: synced.email,
        lastSyncedAt: nowIso,
        unreadCount: synced.unreadCount,
        upcomingEventsCount: synced.upcomingEventsCount,
        recentFilesCount: synced.recentFilesCount,
        updatedAt: nowIso,
      });

      // Replace previous cached items for this slot atomically
      const batch = writeBatch(db);
      for (const old of itemsRef.current.filter((i) => i.accountSlot === slot)) {
        batch.delete(doc(db, 'workspaceItems', old.id));
      }
      for (const item of synced.items) {
        const ref = doc(collection(db, 'workspaceItems'));
        batch.set(ref, { ...item, ownerId: activeUser.uid });
      }
      await batch.commit();

      lastAutoSyncMsRef.current = Date.now();
      setLastAutoSyncAt(nowIso);
      setSlotTokenTick((t) => t + 1);
      if (synced.warnings.length > 0) {
        setAlertMessage(
          `Synced ${synced.items.length} items from ${label} (${synced.email}), with ${synced.warnings.length} API warning(s): ${synced.warnings.join(' | ')}`
        );
      } else {
        setStatusMessage(
          `Synced ${synced.items.length} items from ${label} (${synced.email}). Auto-sync active every ${autoSyncMinutes || 12} min.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAlertMessage(msg);
      setSlotTokenTick((t) => t + 1);
    } finally {
      setSyncingSlot(null);
    }
  }

  function handleDisconnectSlot(slot: AccountSlot) {
    revokeSlotAccessToken(slot);
    setSlotTokenTick((t) => t + 1);
    setStatusMessage(`Cleared active session token for Slot ${slot} (${slotLabels[slot]}).`);
  }

  async function handleAddReminder(e: FormEvent) {
    e.preventDefault();
    const title = remTitle.trim();
    if (!title) return;
    const ok = await handleAddStructuredTask({
      title,
      category: 'personal',
      priority: 'medium',
      dueAt: '',
      linkedGoalId: '',
      horizon: 'one_time',
      activityTag: '',
      progress: 0,
      targetEndDate: '',
      notes: '',
    });
    if (ok) setRemTitle('');
  }

  async function handleAddStructuredTask(input: NewTaskInput): Promise<boolean> {
    const title = input.title.trim();
    if (!title) return false;
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;
    const nowIso = new Date().toISOString();
    const encodedNotes = encodeTaskNotes(
      {
        horizon: input.horizon,
        activityTag: input.activityTag,
        progress: input.progress,
        targetEndDate: input.targetEndDate,
      },
      input.notes
    );
    try {
      await addDoc(collection(db, 'reminders'), {
        ownerId: activeUser.uid,
        title: title.slice(0, 240),
        category: input.category,
        dueAt: input.dueAt || '',
        priority: input.priority,
        completed: input.progress >= 100,
        linkedGoalId: input.linkedGoalId || '',
        notes: encodedNotes,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setStatusMessage(`Saved "${title.slice(0, 60)}" to Activities & Tasks.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reminders');
      return false;
    }
  }

  async function handleToggleReminder(r: Reminder) {
    if (!auth.currentUser) return;
    const nextCompleted = !r.completed;
    const parsed = parseTaskNotes(r.notes, r.completed);
    const updatedNotes = parsed.hasStructuredMeta
      ? encodeTaskNotes(
          {
            horizon: parsed.horizon,
            activityTag: parsed.activityTag,
            progress: nextCompleted ? 100 : parsed.progress >= 100 ? 0 : parsed.progress,
            targetEndDate: parsed.targetEndDate,
          },
          parsed.userNotes
        )
      : r.notes || '';
    try {
      await updateDoc(doc(db, 'reminders', r.id), {
        completed: nextCompleted,
        notes: updatedNotes,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reminders/${r.id}`);
    }
  }

  async function handleUpdateTaskProgress(r: Reminder, nextProgress: number) {
    if (!auth.currentUser) return;
    const clamped = Math.max(0, Math.min(100, Math.round(nextProgress)));
    const parsed = parseTaskNotes(r.notes, r.completed);
    const encoded = encodeTaskNotes(
      {
        horizon: parsed.horizon,
        activityTag: parsed.activityTag,
        progress: clamped,
        targetEndDate: parsed.targetEndDate,
      },
      parsed.userNotes
    );
    try {
      await updateDoc(doc(db, 'reminders', r.id), {
        completed: clamped >= 100,
        notes: encoded,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reminders/${r.id}`);
    }
  }

  async function handleDeleteTaskWithFeedback(r: Reminder) {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'reminders', r.id));
      setStatusMessage(`Removed "${r.title.slice(0, 60)}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reminders/${r.id}`);
    }
  }

  async function handleAddDailyTodo(title: string, priority: PriorityLevel): Promise<boolean> {
    const clean = title.trim();
    if (!clean) return false;
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;
    const nowIso = new Date().toISOString();
    const todayIso = getLocalDateISO();
    try {
      await addDoc(collection(db, 'reminders'), {
        ownerId: activeUser.uid,
        title: clean.slice(0, 240),
        category: 'personal',
        dueAt: '',
        priority,
        completed: false,
        linkedGoalId: '',
        notes: encodeDailyTodoNotes(todayIso),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setStatusMessage(`Added "${clean.slice(0, 60)}" to today's To-Do list.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reminders');
      return false;
    }
  }

  async function handleCarryOverBatch(keepIds: string[], deleteIds: string[]) {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    if (keepIds.length === 0 && deleteIds.length === 0) return;

    const todayIso = getLocalDateISO();
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);

    for (const id of keepIds) {
      const rem = reminders.find((r) => r.id === id);
      if (!rem) continue;
      const parsed = parseDailyTodo(rem);
      batch.update(doc(db, 'reminders', id), {
        notes: encodeDailyTodoNotes(todayIso, parsed.userNotes, parsed.todoDate),
        updatedAt: nowIso,
      });
    }
    for (const id of deleteIds) {
      batch.delete(doc(db, 'reminders', id));
    }

    try {
      await batch.commit();
      setStatusMessage(
        `Carry-over updated: kept ${keepIds.length} task${keepIds.length === 1 ? '' : 's'} for today, deleted ${deleteIds.length}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'reminders/carry-over');
    }
  }

  async function handleSimulateYesterdayTask(rem: Reminder) {
    if (!auth.currentUser) return;
    const parsed = parseDailyTodo(rem);
    const yesterdayIso = getOffsetLocalDateISO(-1);
    try {
      await updateDoc(doc(db, 'reminders', rem.id), {
        notes: encodeDailyTodoNotes(yesterdayIso, parsed.userNotes),
        updatedAt: new Date().toISOString(),
      });
      setStatusMessage(
        `Previewing next-day rollover: "${rem.title.slice(0, 50)}" moved to yesterday so you can test Keep vs Delete.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reminders/${rem.id}`);
    }
  }

  async function handleFetchFilmBlueprint(params: {
    idea: string;
    targetMinutes: FilmTargetMinutes;
    resolution: FilmResolution;
    languageCode?: string;
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    geminiApiKey?: string;
  }): Promise<Partial<FeatureFilmBlueprint> | null> {
    const activeUser = auth.currentUser;
    if (!activeUser) return null;
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    const resp = await fetch('/api/studio/film/blueprint', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        idea: params.idea,
        targetMinutes: params.targetMinutes,
        resolution: params.resolution,
        languageCode: params.languageCode,
        languageName: params.languageName,
        lipSyncMode: params.lipSyncMode,
      }),
    });
    if (!resp.ok) return null;
    return (await resp.json().catch(() => null)) as Partial<FeatureFilmBlueprint> | null;
  }

  async function handleSynthesizeFilmTts(params: {
    lines: Array<{ speaker: string; style: string; text: string }>;
    speakerVoices: Record<string, string>;
    languageName?: string;
    geminiApiKey?: string;
  }): Promise<Blob> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in with Google to audition Gemini 3.8 TTS voices.');
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    const resp = await fetch('/api/studio/film/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lines: params.lines,
        speakerVoices: params.speakerVoices,
        languageName: params.languageName,
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Gemini 3.8 TTS failed (HTTP ${resp.status}).`);
    }
    return resp.blob();
  }

  async function handleComposeFilmScore(params: {
    prompt: string;
    geminiApiKey?: string;
  }): Promise<Blob> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in with Google to compose an orchestral score with Lyria 4.');
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    const resp = await fetch('/api/studio/film/score', {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: params.prompt }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Lyria 4 score failed (HTTP ${resp.status}).`);
    }
    return resp.blob();
  }

  async function handleEvaluateVideoQuality(params: {
    target: 'lord_shiva_featured' | 'custom_prompt';
    prompt: string;
    resolution: FilmResolution | VideoResolution;
    passThreshold: number;
    cinemaStyle?: string;
    geminiApiKey?: string;
  }): Promise<VideoQualityReport> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in with Google to run the Studio Quality-Gate Critic.');
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    const resp = await fetch('/api/studio/video/evaluate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        target: params.target,
        prompt: params.prompt,
        resolution: params.resolution,
        passThreshold: params.passThreshold,
        cinemaStyle: params.cinemaStyle,
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Quality evaluation failed (HTTP ${resp.status}).`);
    }
    return (await resp.json()) as VideoQualityReport;
  }

  async function handleRunQualityEnhanceLoop(params: {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    resolution: VideoResolution;
    durationSeconds: 10 | 15;
    passThreshold: number;
    maxIterations: number;
    geminiApiKey?: string;
  }): Promise<QualityLoopResult> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in with Google to run the Auto-Enhancement Loop.');
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    const resp = await fetch('/api/studio/video/enhance-loop', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        resolution: params.resolution,
        durationSeconds: params.durationSeconds,
        passThreshold: params.passThreshold,
        maxIterations: params.maxIterations,
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error || `Quality enhancement loop failed (HTTP ${resp.status}).`);
    }
    const blob = await resp.blob();
    const disp = resp.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    let roundsSummary: QualityLoopResult['roundsSummary'] = [];
    const summaryB64 = resp.headers.get('X-Quality-Summary-B64');
    if (summaryB64) {
      try {
        roundsSummary = JSON.parse(atob(summaryB64));
      } catch {
        roundsSummary = [];
      }
    }
    return {
      blob,
      fileName: match?.[1] || `studio_certified_qc.mp4`,
      model: resp.headers.get('X-Video-Model') || 'gemini-omni-1.2-flash',
      bestScore: Number(resp.headers.get('X-Quality-Score') || 0),
      passed: resp.headers.get('X-Quality-Passed') === 'true',
      roundsExecuted: Number(resp.headers.get('X-Quality-Rounds') || roundsSummary.length || 1),
      rollbackUsed: resp.headers.get('X-Quality-Rollback-Used') === 'true',
      roundsSummary,
      interactionId: resp.headers.get('X-Interaction-Id') || undefined,
    };
  }

  async function handleFetchVideoStoryboard(params: {
    topic: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: VideoDurationSeconds;
    geminiApiKey?: string;
  }): Promise<VideoStoryboard> {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error('Sign in with Google to call the cloud storyboard endpoint.');
    }
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) {
      headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    }
    const resp = await fetch('/api/studio/video/storyboard', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        topic: params.topic,
        aspectRatio: params.aspectRatio,
        durationSeconds: params.durationSeconds,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `Storyboard generation failed (HTTP ${resp.status}).`);
    }
    return data as VideoStoryboard;
  }

  async function handleGenerateNativeAiVideo(params: {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    durationSeconds: number;
    resolution: VideoResolution;
    extensionPrompts: string[];
    languageName?: string;
    lipSyncMode?: LipSyncMode;
    geminiApiKey?: string;
  }): Promise<{ blob: Blob; fileName: string; model: string; interactionId?: string }> {
    const activeUser = await ensureSignedIn();
    if (!activeUser) {
      throw new Error('Sign in with Google to generate native AI videos.');
    }
    const idToken = await activeUser.getIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (params.geminiApiKey) {
      headers['X-Gemini-Api-Key'] = params.geminiApiKey;
    }
    const resp = await fetch('/api/studio/video/generate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt: params.prompt,
        aspectRatio: params.aspectRatio,
        durationSeconds: params.durationSeconds,
        resolution: params.resolution,
        extensionPrompts: params.extensionPrompts,
        languageName: params.languageName,
        lipSyncMode: params.lipSyncMode,
      }),
    });
    if (!resp.ok) {
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(
        errJson.error || `Native AI video generation failed (HTTP ${resp.status}).`
      );
    }
    const blob = await resp.blob();
    const disp = resp.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    return {
      blob,
      fileName: match?.[1] || `personal_os_${params.durationSeconds}s.mp4`,
      model: resp.headers.get('X-Video-Model') || 'gemini-omni-1.2-flash',
      interactionId: resp.headers.get('X-Interaction-Id') || undefined,
    };
  }

  async function handleAddGoal(e: FormEvent) {
    e.preventDefault();
    const title = goalTitle.trim();
    if (!title) return;
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const nowIso = new Date().toISOString();
    try {
      await addDoc(collection(db, 'goals'), {
        ownerId: activeUser.uid,
        title: title.slice(0, 240),
        domain: goalDomain,
        targetDate: goalTargetDate.slice(0, 32),
        progress: 0,
        nextAction: goalNextAction.trim().slice(0, 300),
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setGoalTitle('');
      setGoalTargetDate('');
      setGoalNextAction('');
      setStatusMessage('Goal created.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'goals');
    }
  }

  async function handleGoalProgress(goal: Goal, progress: number) {
    if (!auth.currentUser) return;
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    try {
      await updateDoc(doc(db, 'goals', goal.id), {
        progress: clamped,
        status: clamped >= 100 ? 'completed' : 'active',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `goals/${goal.id}`);
    }
  }

  async function handleDeleteGoal(id: string) {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'goals', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `goals/${id}`);
    }
  }

  async function handleSaveHealthLog(e: FormEvent) {
    e.preventDefault();
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(healthDate)) {
      setAlertMessage('Please enter a valid date (YYYY-MM-DD).');
      return;
    }
    const logId = `${activeUser.uid}_${healthDate}`;
    const nowIso = new Date().toISOString();
    try {
      await setDoc(doc(db, 'healthLogs', logId), {
        ownerId: activeUser.uid,
        date: healthDate,
        steps: Math.max(0, Math.min(200000, Math.round(Number(healthSteps) || 0))),
        activeMinutes: Math.max(0, Math.min(1440, Math.round(Number(healthActiveMin) || 0))),
        restingHeartRate: Math.max(30, Math.min(220, Math.round(Number(healthRhr) || 60))),
        sleepHours: Math.max(0, Math.min(24, Number(healthSleep) || 0)),
        workoutType: healthWorkoutType.trim().slice(0, 80),
        workoutMinutes: Math.max(0, Math.min(1440, Math.round(Number(healthWorkoutMin) || 0))),
        energyLevel: Math.max(1, Math.min(5, Math.round(Number(healthEnergy) || 3))),
        source: 'manual',
        notes: healthNotes.trim().slice(0, 1000),
        updatedAt: nowIso,
      });
      setStatusMessage(`Health log saved for ${healthDate}.`);
      setHealthNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `healthLogs/${logId}`);
    }
  }

  async function handleSimulateWebhookSync() {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setSimulatingSync(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/integrations/health-connect/simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          steps: Number(healthSteps) || 9640,
          activeMinutes: Number(healthActiveMin) || 52,
          restingHeartRate: Number(healthRhr) || 57,
          sleepHours: Number(healthSleep) || 7.6,
          workoutType: healthWorkoutType.trim() || 'Nothing Watch — Zone 2 Run',
          workoutMinutes: Number(healthWorkoutMin) || 38,
          energyLevel: Number(healthEnergy) || 4,
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Sync simulation failed (${resp.status}): ${text}`);
      }
      const data = await resp.json();
      setLastSimulatedPayload(JSON.stringify(data.webhookArrayPayload, null, 2));
      setStatusMessage(data.persistenceNote || 'Smartwatch webhook pipeline verified.');
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSimulatingSync(false);
    }
  }

  async function handleBulkImportHealthLogs(rows: ImportedHealthRow[]): Promise<boolean> {
    if (!rows.length) return false;
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return false;
    const nowIso = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      for (const row of rows.slice(0, 30)) {
        const logId = `${activeUser.uid}_${row.date}`;
        batch.set(doc(db, 'healthLogs', logId), {
          ownerId: activeUser.uid,
          date: row.date,
          steps: Math.max(0, Math.min(200000, Math.round(row.steps))),
          activeMinutes: Math.max(0, Math.min(1440, Math.round(row.activeMinutes))),
          restingHeartRate: Math.max(30, Math.min(220, Math.round(row.restingHeartRate))),
          sleepHours: Math.max(0, Math.min(24, Number(row.sleepHours))),
          workoutType: (row.workoutType || '').slice(0, 80),
          workoutMinutes: Math.max(0, Math.min(1440, Math.round(row.workoutMinutes))),
          energyLevel: Math.max(1, Math.min(5, Math.round(row.energyLevel))),
          source: row.source,
          notes: (row.notes || '').slice(0, 1000),
          updatedAt: nowIso,
        });
      }
      await batch.commit();
      setStatusMessage(`Imported ${rows.length} daily watch health log(s) into your biometric history.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'healthLogs/batch');
      return false;
    }
  }

  async function handleRunSignatureSelfTest() {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setRunningSelfTest(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/integrations/health-connect/verify-selftest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Signature self-test failed (${resp.status}): ${text}`);
      }
      const data = (await resp.json()) as CryptoSelfTestResult;
      setSelfTestResult(data);
      setStatusMessage(
        data.passed
          ? `Tink ECDSA P-256 verification passed (valid accepted, tampered rejected).`
          : 'Tink ECDSA signature self-test failed.'
      );
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningSelfTest(false);
    }
  }

  async function copyWithFeedback(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  }

  async function handleGenerateCoachingPlan() {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setGeneratingPlan(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/coach/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          upcomingEventsCount: upcomingEvents.length,
          conflictCount: conflicts.length,
          highPriorityEmailsCount: highPriorityEmails.length,
          openRemindersCount: openReminders.length,
          latestHealth,
          activeGoals: activeGoals.map((g) => ({
            title: g.title,
            domain: g.domain,
            progress: g.progress,
            nextAction: g.nextAction || '',
          })),
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Coaching service error (${resp.status}): ${text}`);
      }
      const plan = (await resp.json()) as CoachingPlan;
      setCoachingPlan(plan);
      setStatusMessage(
        plan.coachMode === 'gemini'
          ? 'AI coaching & orchestration plan updated.'
          : 'Daily coaching & orchestration plan updated.'
      );
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setGeneratingPlan(false);
    }
  }

  function requestCreateCalendarEvent(e: FormEvent) {
    e.preventDefault();
    if (!newCalTitle.trim() || !newCalStart) {
      setAlertMessage('Provide an event title and start date/time.');
      return;
    }
    const start = new Date(newCalStart);
    if (Number.isNaN(start.getTime())) {
      setAlertMessage('Invalid event start date/time.');
      return;
    }
    const durationMin = Math.max(15, Math.min(480, Number(newCalDuration) || 30));
    const end = new Date(start.getTime() + durationMin * 60_000);
    const acc = accounts.find((a) => a.slot === newCalSlot);
    setPendingConfirm({
      actionLabel: 'Create Calendar Event',
      targetAccount: `Slot ${newCalSlot} (${slotLabels[newCalSlot]}${acc ? ` • ${acc.email}` : ''})`,
      targetTitle: newCalTitle.trim(),
      affectedCount: 1,
      details: `Starts ${formatTimeShort(start.toISOString())} for ${durationMin} minutes. This writes directly to the selected Google Calendar.`,
      confirmText: 'Create Event',
      onConfirm: async () => {
        await createCalendarEvent(newCalSlot, {
          summary: newCalTitle.trim(),
          startIso: start.toISOString(),
          endIso: end.toISOString(),
        });
        setNewCalTitle('');
        setNewCalStart('');
        setStatusMessage(`Calendar event created in Slot ${newCalSlot}.`);
      },
    });
  }

  function requestCreateGoogleTask(e: FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      setAlertMessage('Provide a task title.');
      return;
    }
    const acc = accounts.find((a) => a.slot === newTaskSlot);
    setPendingConfirm({
      actionLabel: 'Create Google Task',
      targetAccount: `Slot ${newTaskSlot} (${slotLabels[newTaskSlot]}${acc ? ` • ${acc.email}` : ''})`,
      targetTitle: newTaskTitle.trim(),
      affectedCount: 1,
      details: 'Adds this item to the selected account’s default Google Tasks list.',
      confirmText: 'Create Task',
      onConfirm: async () => {
        await createGoogleTask(newTaskSlot, { title: newTaskTitle.trim() });
        setNewTaskTitle('');
        setStatusMessage(`Google Task created in Slot ${newTaskSlot}.`);
      },
    });
  }

  async function executePendingConfirmation() {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setAlertMessage(null);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setConfirmBusy(false);
    }
  }

  // Use slotTokenTick so indicator badges refresh after token connect/clear
  const connectedSlots = useMemo(() => {
    void slotTokenTick;
    return {
      1: hasValidSlotToken(1),
      2: hasValidSlotToken(2),
      3: hasValidSlotToken(3),
    };
  }, [slotTokenTick]);

  const freeWindows = useMemo(() => findFreeWindowsAcrossAccounts(items), [items]);
  const itemsRef = useRef<WorkspaceItem[]>(items);
  itemsRef.current = items;
  const slotLabelsRef = useRef<Record<AccountSlot, string>>(slotLabels);
  slotLabelsRef.current = slotLabels;

  const liveAccountsCount = useMemo(
    () => ([1, 2, 3] as AccountSlot[]).filter((s) => connectedSlots[s]).length,
    [connectedSlots]
  );

  const dailyTodoSummary = useMemo(() => partitionDailyTodos(reminders), [reminders]);

  const silentSyncAllConnectedSlots = useCallback(async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    const liveSlots = ([1, 2, 3] as AccountSlot[]).filter((s) => hasValidSlotToken(s));
    if (liveSlots.length === 0) return;

    setAutoSyncing(true);
    let refreshedCount = 0;
    const collectedWarnings: string[] = [];
    try {
      for (const slot of liveSlots) {
        try {
          const label = (
            slotLabelsRef.current[slot]?.trim() || DEFAULT_SLOT_LABELS[slot]
          ).slice(0, 60);
          const synced = await syncWorkspaceSlot(slot, label, { interactive: false });
          const nowIso = new Date().toISOString();
          const accountDocId = `${activeUser.uid}_slot_${slot}`;

          await setDoc(doc(db, 'workspaceAccounts', accountDocId), {
            ownerId: activeUser.uid,
            slot,
            label,
            email: synced.email,
            lastSyncedAt: nowIso,
            unreadCount: synced.unreadCount,
            upcomingEventsCount: synced.upcomingEventsCount,
            recentFilesCount: synced.recentFilesCount,
            updatedAt: nowIso,
          });

          const batch = writeBatch(db);
          for (const old of itemsRef.current.filter((i) => i.accountSlot === slot)) {
            batch.delete(doc(db, 'workspaceItems', old.id));
          }
          for (const item of synced.items) {
            const ref = doc(collection(db, 'workspaceItems'));
            batch.set(ref, { ...item, ownerId: activeUser.uid });
          }
          await batch.commit();
          refreshedCount += 1;
          if (synced.warnings.length > 0) {
            collectedWarnings.push(`${label}: ${synced.warnings.join('; ')}`);
          }
        } catch {
          // Silent pulse ignores expired tokens so it never triggers surprise popups
        }
      }
      setSlotTokenTick((t) => t + 1);
      if (refreshedCount > 0) {
        const nowMs = Date.now();
        lastAutoSyncMsRef.current = nowMs;
        setLastAutoSyncAt(new Date(nowMs).toISOString());
      }
      if (collectedWarnings.length > 0) {
        setAlertMessage(`Auto-sync API warning: ${collectedWarnings.join(' | ')}`);
      }
    } finally {
      setAutoSyncing(false);
    }
  }, []);

  // Automatic 10-15 min 3-Account Re-Sync Engine (visibility & online catch-up aware)
  useEffect(() => {
    if (!user || autoSyncMinutes === 0 || liveAccountsCount === 0) {
      setNextAutoSyncAt(null);
      return;
    }

    const intervalMs = autoSyncMinutes * 60_000;
    let intervalId: number | null = null;

    const scheduleNextStamp = () => {
      const base = lastAutoSyncMsRef.current || Date.now();
      const target = base + intervalMs;
      setNextAutoSyncAt(target > Date.now() ? target : Date.now() + intervalMs);
    };

    const runCycle = () => {
      if (document.visibilityState === 'visible') {
        void silentSyncAllConnectedSlots().finally(() => {
          setNextAutoSyncAt(Date.now() + intervalMs);
        });
      }
    };

    const startTimer = () => {
      if (intervalId !== null || document.visibilityState !== 'visible') return;
      scheduleNextStamp();
      intervalId = window.setInterval(runCycle, intervalMs);
    };

    const stopTimer = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const onVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        const elapsed = Date.now() - (lastAutoSyncMsRef.current || 0);
        if (lastAutoSyncMsRef.current > 0 && elapsed >= intervalMs) {
          runCycle();
        }
        startTimer();
      } else {
        stopTimer();
      }
    };

    startTimer();
    document.addEventListener('visibilitychange', onVisibilityOrOnline);
    window.addEventListener('online', onVisibilityOrOnline);
    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', onVisibilityOrOnline);
      window.removeEventListener('online', onVisibilityOrOnline);
    };
  }, [user, autoSyncMinutes, liveAccountsCount, silentSyncAllConnectedSlots]);

  // Optional Desktop Alerts for meetings starting within 1-10 minutes
  useEffect(() => {
    if (!notificationsEnabled || typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }
    if (window.Notification.permission !== 'granted') return;

    const checkUpcoming = () => {
      const now = Date.now();
      for (const ev of upcomingEvents) {
        if (!ev.eventTime || !ev.eventTime.includes('T')) continue;
        if (notifiedEventIdsRef.current.has(ev.id)) continue;
        const startMs = Date.parse(ev.eventTime);
        const minsAway = (startMs - now) / 60_000;
        if (minsAway > 0 && minsAway <= 10) {
          notifiedEventIdsRef.current.add(ev.id);
          new window.Notification(`Starting in ${Math.max(1, Math.round(minsAway))} min: ${ev.title}`, {
            body: `${ev.accountLabel} (${ev.accountEmail})${ev.meetLink ? ' • Google Meet ready' : ''}`,
          });
        }
      }
    };

    checkUpcoming();
    const tid = window.setInterval(checkUpcoming, 60_000);
    return () => window.clearInterval(tid);
  }, [notificationsEnabled, upcomingEvents]);

  async function handleToggleNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      setStatusMessage('Meeting desktop alerts paused.');
      return;
    }
    if (window.Notification.permission === 'granted') {
      setNotificationPermission('granted');
      setNotificationsEnabled(true);
      setStatusMessage('Meeting desktop alerts enabled (notifies 10 min before events).');
      return;
    }
    const perm = await window.Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setNotificationsEnabled(true);
      setStatusMessage('Meeting desktop alerts enabled.');
    } else {
      setAlertMessage('Browser notification permission was not granted.');
    }
  }

  async function handleRunAssistantPrompt(promptText: string) {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;

    const selectedSkill =
      skills.find((s) => s.id === selectedSkillId && s.status === 'active') || null;
    const userMsg: AssistantMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: promptText,
      createdAt: new Date().toISOString(),
    };
    setAssistantMessages((prev) => [...prev, userMsg]);
    setRunningAssistant(true);

    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/assistant/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt: promptText,
          activeSkill: selectedSkill
            ? {
                slug: selectedSkill.slug,
                title: selectedSkill.title,
                description: selectedSkill.description,
                instructions: selectedSkill.instructions,
                guardrails: selectedSkill.guardrails || '',
              }
            : null,
          history: assistantMessages.slice(-6).map((m) => ({
            role: m.role,
            text: m.text.slice(0, 600),
          })),
          context: {
            accounts: accounts.map((a) => ({
              slot: a.slot,
              label: a.label,
              email: a.email,
              unreadCount: a.unreadCount,
              upcomingEventsCount: a.upcomingEventsCount,
            })),
            emails: highPriorityEmails.slice(0, 6).map((e) => ({
              accountSlot: e.accountSlot,
              accountLabel: e.accountLabel,
              accountEmail: e.accountEmail,
              title: e.title,
              subtitle: e.subtitle || '',
              senderEmail: extractSenderEmail(e.subtitle || ''),
            })),
            events: upcomingEvents.slice(0, 10).map((e) => ({
              accountSlot: e.accountSlot,
              accountLabel: e.accountLabel,
              title: e.title,
              startIso: e.eventTime || '',
              endIso: e.eventEndTime || '',
            })),
            conflicts: conflicts.slice(0, 5).map((c) => ({
              eventA: `${c.eventA.accountLabel}: ${c.eventA.title}`,
              eventB: `${c.eventB.accountLabel}: ${c.eventB.title}`,
              slotA: c.eventA.accountSlot,
              slotB: c.eventB.accountSlot,
              overlapStart: c.overlapStart,
              overlapEnd: c.overlapEnd,
            })),
            freeWindows: freeWindows.slice(0, 5),
            reminders: openReminders.slice(0, 8).map((r) => ({
              title: r.title,
              priority: r.priority,
              category: r.category,
              dueAt: r.dueAt || '',
            })),
            goals: activeGoals.slice(0, 5).map((g) => ({
              id: g.id,
              title: g.title,
              domain: g.domain,
              progress: g.progress,
              nextAction: g.nextAction || '',
            })),
            latestHealth: latestHealth
              ? {
                  date: latestHealth.date,
                  sleepHours: latestHealth.sleepHours,
                  restingHeartRate: latestHealth.restingHeartRate,
                  steps: latestHealth.steps,
                  energyLevel: latestHealth.energyLevel,
                }
              : null,
          },
        }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Assistant request failed (${resp.status}): ${text}`);
      }
      const data = await resp.json();
      const assistantMsg: AssistantMessage = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'Plan generated.',
        createdAt: data.generatedAt || new Date().toISOString(),
        mode: data.mode === 'gemini' ? 'gemini' : 'orchestrator_engine',
        skillLabel: data.activeSkillSlug || selectedSkill?.slug || 'personal-os-orchestrator',
        proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : [],
      };
      setAssistantMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningAssistant(false);
    }
  }

  function handleRequestExecuteAction(action: ProposedAction) {
    const slot: AccountSlot = action.slot || 1;
    const acc = accounts.find((a) => a.slot === slot);
    const slotDesc = `Slot ${slot} (${slotLabels[slot]}${acc ? ` • ${acc.email}` : ''})`;

    if (action.kind === 'create_reminder') {
      setPendingConfirm({
        actionLabel: 'Save Personal OS Reminder',
        targetAccount: user?.email || 'Personal OS Reminders',
        targetTitle: action.payload.title || action.label,
        affectedCount: 1,
        details: action.reason,
        confirmText: 'Save Reminder',
        onConfirm: async () => {
          const activeUser = await ensureSignedIn();
          if (!activeUser) return;
          const nowIso = new Date().toISOString();
          await addDoc(collection(db, 'reminders'), {
            ownerId: activeUser.uid,
            title: (action.payload.title || action.label).slice(0, 240),
            category: action.payload.category || 'goal',
            dueAt: action.payload.dueAt || '',
            priority: action.payload.priority || 'high',
            completed: false,
            linkedGoalId: action.payload.linkedGoalId || '',
            notes: (action.payload.notes || action.reason).slice(0, 1000),
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          setExecutedActionIds((prev) => ({ ...prev, [action.id]: true }));
          setStatusMessage('Reminder created from AI Assistant.');
        },
      });
      return;
    }

    if (action.kind === 'create_calendar_event') {
      const startIso = action.payload.startIso || new Date(Date.now() + 30 * 60_000).toISOString();
      const endIso = action.payload.endIso || new Date(Date.parse(startIso) + 45 * 60_000).toISOString();
      setPendingConfirm({
        actionLabel: 'Book Calendar Event',
        targetAccount: slotDesc,
        targetTitle: action.payload.summary || action.label,
        affectedCount: 1,
        details: `${formatTimeShort(startIso)} → ${formatTimeShort(endIso)}. ${action.reason}`,
        confirmText: 'Create Event',
        onConfirm: async () => {
          await createCalendarEvent(slot, {
            summary: action.payload.summary || action.label,
            startIso,
            endIso,
            description: action.payload.description || action.reason,
          });
          setExecutedActionIds((prev) => ({ ...prev, [action.id]: true }));
          setStatusMessage(`Calendar event created in Slot ${slot}.`);
        },
      });
      return;
    }

    if (action.kind === 'create_google_task') {
      setPendingConfirm({
        actionLabel: 'Add Google Task',
        targetAccount: slotDesc,
        targetTitle: action.payload.title || action.label,
        affectedCount: 1,
        details: action.reason,
        confirmText: 'Create Task',
        onConfirm: async () => {
          await createGoogleTask(slot, {
            title: action.payload.title || action.label,
            notes: action.payload.notes || action.reason,
          });
          setExecutedActionIds((prev) => ({ ...prev, [action.id]: true }));
          setStatusMessage(`Google Task added to Slot ${slot}.`);
        },
      });
      return;
    }

    if (action.kind === 'create_gmail_draft') {
      setPendingConfirm({
        actionLabel: 'Save Safe Gmail Draft (Does NOT Send)',
        targetAccount: slotDesc,
        targetTitle: action.payload.subject || action.label,
        affectedCount: 1,
        details: `Recipient: ${action.payload.to || '(fill in inside Gmail Drafts)'}. Saves as a draft only for your manual review.`,
        confirmText: 'Save Draft',
        onConfirm: async () => {
          await createGmailDraft(slot, {
            to: action.payload.to || '',
            subject: action.payload.subject || action.label,
            body: action.payload.body || '',
          });
          setExecutedActionIds((prev) => ({ ...prev, [action.id]: true }));
          setStatusMessage(`Safe Gmail draft saved in Slot ${slot}. Open Gmail Drafts to review & send.`);
        },
      });
    }
  }

  function handleQuickBookWindow(win: FreeTimeWindow, mode: 'goal' | 'workout', slot: AccountSlot) {
    const startMs = Date.parse(win.startIso);
    const maxMin = Math.min(win.durationMinutes, mode === 'goal' ? 60 : coachingPlan?.workoutRecommendation.durationMinutes || 40);
    const endIso = new Date(startMs + maxMin * 60_000).toISOString();
    const topGoal = activeGoals[0];
    const summary =
      mode === 'goal'
        ? topGoal
          ? `Deep Work: ${topGoal.title}`
          : 'Deep Work: Future Goal Block'
        : `Fitness: ${coachingPlan?.workoutRecommendation.title || 'Zone 2 Training'}`;
    const description =
      mode === 'goal'
        ? topGoal?.nextAction
          ? `Next action: ${topGoal.nextAction}`
          : 'Goal-aligned deep work booked in a 3-account conflict-free window.'
        : coachingPlan?.workoutRecommendation.reason || 'Recovery-aligned workout session.';

    handleRequestExecuteAction({
      id: `quick_${mode}_${win.id}_${slot}`,
      kind: 'create_calendar_event',
      label: summary,
      reason: `Books ${maxMin} minutes inside your conflict-free slot (${win.timeRangeLabel}).`,
      slot,
      payload: { summary, startIso: win.startIso, endIso, description },
    });
  }

  function handleRequestSaveDraft(
    slot: AccountSlot,
    payload: { to: string; subject: string; body: string }
  ) {
    handleRequestExecuteAction({
      id: `manual_draft_${Date.now()}`,
      kind: 'create_gmail_draft',
      label: payload.subject,
      reason: 'Saves directly to your Gmail Drafts folder so you can review before sending.',
      slot,
      payload,
    });
  }

  function handleLaunchSkillInAssistant(skill: PortableSkill) {
    setSelectedSkillId(skill.id);
    setActiveTab('assistant');
    setStatusMessage(`Loaded "${skill.title}" in AI Assistant — pick a playbook or ask a question.`);
  }

  const handleRefreshAutomationEvents = useCallback(async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    setLoadingAutomationEvents(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/integrations/events/log', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.events)) {
          setAutomationEvents(data.events as AutomationEventLog[]);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingAutomationEvents(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'automations' && user) {
      void handleRefreshAutomationEvents();
    }
  }, [activeTab, user, handleRefreshAutomationEvents]);

  async function handleSimulateAutomationEvent(payload: {
    source: string;
    eventType: string;
    title: string;
    priority: PriorityLevel;
    accountSlot: AccountSlot;
    notes: string;
  }) {
    setAlertMessage(null);
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setSimulatingAutomationEvent(true);
    try {
      const idToken = await activeUser.getIdToken();
      const resp = await fetch('/api/integrations/events/simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Webhook test failed (${resp.status}): ${text}`);
      }
      const data = await resp.json();
      if (data.event) {
        setAutomationEvents((prev) => [data.event as AutomationEventLog, ...prev].slice(0, 15));
      }
      setStatusMessage(`Received test webhook signal from ${payload.source}.`);
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSimulatingAutomationEvent(false);
    }
  }

  function handleConvertAutomationEventToReminder(ev: AutomationEventLog) {
    handleRequestExecuteAction({
      id: `evt_rem_${ev.id}`,
      kind: 'create_reminder',
      label: ev.title,
      reason: `From ${ev.source} (${ev.eventType})${ev.notes ? `: ${ev.notes}` : ''}`,
      payload: {
        title: ev.title,
        category: ev.eventType === 'goal_checkin' ? 'goal' : ev.accountSlot === 2 ? 'work' : 'personal',
        priority: ev.priority,
        notes: `[${ev.source}] ${ev.notes || ev.eventType}`,
      },
    });
  }

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalonePwa(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPromptEvent(null);
      setIsStandalonePwa(true);
      setStatusMessage('Personal OS installed to your device home screen.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const { config: morningRitualConfig, skillDocId: morningRitualDocId } = useMemo(
    () => extractMorningRitualFromSkills(skills),
    [skills]
  );

  async function handleInstallPwa() {
    if (installPromptEvent) {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPromptEvent(null);
      }
      return;
    }
    setStatusMessage(
      'To install on your phone: open Chrome (Android) or Safari (iOS), tap Share / Menu, and choose "Add to Home Screen".'
    );
  }

  async function handleSaveMorningRitual(nextConfig: MorningRitualConfig) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setSavingMorningRitual(true);
    setAlertMessage(null);
    try {
      const payload = serializeMorningRitualToSkillPayload(nextConfig);
      const nowIso = new Date().toISOString();
      if (morningRitualDocId) {
        await updateDoc(doc(db, 'skills', morningRitualDocId), {
          ...payload,
          updatedAt: nowIso,
        });
      } else {
        await addDoc(collection(db, 'skills'), {
          ownerId: activeUser.uid,
          ...payload,
          source: 'builder',
          sourceOrigin: 'morning-ritual-editor',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      setStatusMessage(
        'Morning Wake-Up & Affirmations Ritual saved and synced for your phone & watch companion.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'skills/morning-wake-up-ritual');
    } finally {
      setSavingMorningRitual(false);
    }
  }

  async function handleTriggerWakeUpSync() {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setTriggeringWakeUp(true);
    setAlertMessage(null);
    try {
      const idToken = await activeUser.getIdToken();
      const nowIso = new Date().toISOString();
      const today = todayIsoDate();
      const resp = await fetch('/api/integrations/health-connect/phone-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          date: today,
          wakeUpTimeIso: nowIso,
          sleepHours: latestHealth?.sleepHours ?? 7.4,
          restingHeartRate: latestHealth?.restingHeartRate ?? 58,
          steps: latestHealth?.steps ?? 1250,
          activeMinutes: latestHealth?.activeMinutes ?? 15,
          energyLevel: latestHealth?.energyLevel ?? 4,
          upcomingEventsCount: upcomingEvents.length,
          conflictCount: conflicts.length,
          affirmations: morningRitualConfig.affirmations,
          createMorningReminder: morningRitualConfig.autoCreateReminder,
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Wake-up sync failed (${resp.status}): ${text}`);
      }
      const data = (await resp.json()) as PhoneSyncResult;
      setLastPhoneSync(data);

      // Persist client-side fallback when Starter Tier restricts Admin SDK writes
      if (!data.firestoreSynced) {
        await setDoc(doc(db, 'healthLogs', `${activeUser.uid}_${today}`), {
          ownerId: activeUser.uid,
          date: today,
          steps: latestHealth?.steps ?? 1250,
          activeMinutes: latestHealth?.activeMinutes ?? 15,
          restingHeartRate: latestHealth?.restingHeartRate ?? 58,
          sleepHours: latestHealth?.sleepHours ?? 7.4,
          workoutType: data.workoutRecommendation.title.slice(0, 80),
          workoutMinutes: latestHealth?.workoutMinutes ?? 0,
          energyLevel: latestHealth?.energyLevel ?? 4,
          source: 'manual',
          notes: `Wake-up: ${data.wakeUpTimeIso} • Morning ritual triggered (${data.readinessScore}/100 ${data.band}).`.slice(
            0,
            1000
          ),
          updatedAt: nowIso,
        });

        if (morningRitualConfig.autoCreateReminder) {
          const alreadyHasToday = reminders.some(
            (r) =>
              r.category === 'health' &&
              r.title.startsWith('Morning Ritual:') &&
              r.createdAt.slice(0, 10) === today
          );
          if (!alreadyHasToday) {
            await addDoc(collection(db, 'reminders'), {
              ownerId: activeUser.uid,
              title: `Morning Ritual: ${data.workoutRecommendation.title} + Affirmations`.slice(
                0,
                240
              ),
              category: 'health',
              dueAt: data.wakeUpTimeIso,
              priority: 'high',
              completed: false,
              linkedGoalId: '',
              notes: `Readiness ${data.readinessScore}/100 (${data.band}). Affirmations: ${data.affirmations.slice(0, 3).join(' | ')}`.slice(
                0,
                1000
              ),
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
        }
      }

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification(data.notificationTitle, {
          body: data.notificationBody,
          icon: '/icons/icon-192.png',
        });
      }
      setStatusMessage(
        `Wake-up ritual synced (Readiness ${data.readinessScore}/100) — morning exercise & affirmations reminder queued.`
      );
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setTriggeringWakeUp(false);
    }
  }

  const nowDate = new Date();
  const hour = nowDate.getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const formattedToday = nowDate.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const sidebarGroups: Array<{ heading: string; tabs: NavTab[] }> = [
    { heading: 'Today', tabs: ['command', 'reminders', 'health'] },
    { heading: 'Create', tabs: ['studio', 'assistant'] },
  ];
  const moreTabs: NavTab[] = ['workspace', 'goals', 'automations', 'skill'];

  return (
    <div className="atelier-shell flex min-h-dvh flex-col text-slate-100 md:h-dvh md:flex-row md:overflow-hidden">
      {/* Architectural Obsidian Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#0d0d10]/95 backdrop-blur-md md:w-64 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-2 px-5 py-4 md:py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d8a84e]/35 bg-[#16161b]">
              <span
                className="text-lg font-medium text-[#d8a84e]"
                style={{ fontFamily: 'var(--font-display)' }}
                aria-hidden="true"
              >
                A
              </span>
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-100">Aurelia OS</p>
              <p className="text-[11px] text-slate-400">Executive &amp; Cinema Atelier</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setInstallModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8a84e]/40 bg-[#d8a84e]/10 px-2.5 py-1.5 text-xs font-semibold text-[#f4dfb4] transition hover:bg-[#d8a84e]/20 md:hidden"
          >
            <Download className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
            <span>App</span>
          </button>
        </div>

        {/* Mobile single-row scrollable nav */}
        <nav
          aria-label="Primary navigation mobile"
          className="scrollbar-none flex gap-1 overflow-x-auto px-3 pb-2.5 md:hidden"
        >
          {NAV_ITEMS.filter(({ id }) => !MOBILE_BOTTOM_TABS.includes(id)).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className="atelier-nav-btn flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop grouped architectural nav */}
        <nav
          aria-label="Primary navigation"
          className="hidden flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4 md:flex"
        >
          {sidebarGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                {group.heading}
              </p>
              <div className="space-y-0.5">
                {group.tabs.map((tabId) => {
                  const navItem = NAV_ITEMS.find((item) => item.id === tabId)!;
                  const Icon = navItem.icon;
                  const active = activeTab === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setActiveTab(tabId)}
                      aria-current={active ? 'page' : undefined}
                      className="atelier-nav-btn flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium"
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-[#d8a84e]' : 'text-slate-500'}`}
                        aria-hidden="true"
                      />
                      <span>{navItem.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <details className="px-0" open={moreTabs.includes(activeTab)}>
            <summary className="cursor-pointer px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              More
            </summary>
            <div className="mt-1 space-y-0.5">
              {moreTabs.map((tabId) => {
                const navItem = NAV_ITEMS.find((item) => item.id === tabId)!;
                const Icon = navItem.icon;
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    aria-current={activeTab === tabId ? 'page' : undefined}
                    className="atelier-nav-btn flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    <span>{navItem.label}</span>
                  </button>
                );
              })}
            </div>
          </details>
        </nav>

        <div className="border-t border-white/[0.08] p-4">
          <button
            type="button"
            onClick={() => setInstallModalOpen(true)}
            className="mb-3 hidden w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#d8a84e]/35 bg-[#d8a84e]/10 px-3 py-2 text-xs font-semibold text-[#f4dfb4] transition hover:bg-[#d8a84e]/20 md:flex"
          >
            <Download className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
            <span>Download App (Android &amp; PC)</span>
          </button>

          {authReady && user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="h-8 w-8 rounded-full border border-white/[0.14]"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.12] bg-[#19191f] text-xs font-semibold text-[#d8a84e]">
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-100">
                    {user.displayName || 'Signed in'}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <GoogleAuthorizeButton
                label="Sign in with Google"
                onClick={() => void ensureSignedIn()}
                className="w-full"
              />
              {showBrowserSignInLink && (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#d8a84e] hover:underline"
                >
                  <span>Open in Browser to Sign In</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Editorial Workspace — native document scroll on mobile (fixes Android PWA scroll lock!), independent pane scroll on desktop */}
      <main className="mobile-main-pad flex-1 px-4 py-6 sm:px-6 md:overflow-y-auto md:px-10 md:py-9">
        <div className="mx-auto max-w-6xl space-y-7">
          {/* Status / Alert Banners */}
          {alertMessage && (
            <div
              role="alert"
              className="flex items-start justify-between gap-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{alertMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlertMessage(null)}
                className="cursor-pointer text-xs font-medium text-rose-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {statusMessage && !alertMessage && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
            >
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="cursor-pointer text-emerald-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {!user && authReady && (
            <div className="atelier-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
              <div className="max-w-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                  Private Cloud Sync
                </p>
                <p className="mt-1 text-base font-medium text-slate-100">
                  Orchestrate your 3 accounts, daily to-do carry-over, watch fitness &amp; 3D cinema studio in one quiet space
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Sign in with Google whenever you are ready to sync private Firestore data or link your accounts.
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <GoogleAuthorizeButton
                  label="Sign in with Google"
                  onClick={() => void ensureSignedIn()}
                />
                {showBrowserSignInLink && (
                  <a
                    href={standaloneUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#d8a84e] hover:underline"
                  >
                    Open in Browser to Sign In <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* TAB 1: COMMAND CENTER */}
          {activeTab === 'command' && (
            <div className="space-y-7">
              {/* Inspiring Daily Motivation Hero + Live Momentum Ring + 10-15m Auto-Sync Bar */}
              <MotivationHero
                userName={user?.displayName}
                affirmationsDone={affirmationProgress.done}
                affirmationsTotal={affirmationProgress.total}
                todosDone={dailyTodoSummary.completedTodayCount}
                todosTotal={dailyTodoSummary.totalTodayCount}
                readinessScore={coachingPlan?.readinessScore ?? liveReadiness ?? undefined}
                liveAccountsCount={liveAccountsCount}
                savedAccountsCount={accounts.length}
                autoSyncMinutes={autoSyncMinutes}
                onChangeAutoSyncMinutes={setAutoSyncMinutes}
                nextAutoSyncAt={nextAutoSyncAt}
                lastAutoSyncAt={lastAutoSyncAt}
                syncingAll={autoSyncing}
                onSyncAllLive={() => void silentSyncAllConnectedSlots()}
                onOpenAccounts={() => setActiveTab('workspace')}
                onOpenInstallApp={() => setInstallModalOpen(true)}
                affirmationsList={morningRitualConfig.affirmations}
              />

              {/* Quick Studio / Assistant / Plan Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium tracking-wide text-slate-400">
                    {formattedToday} • {timeGreeting}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('studio')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/[0.08]"
                  >
                    <Clapperboard className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                    <span>Cinema Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('assistant')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/[0.08]"
                  >
                    <Bot className="h-4 w-4 text-slate-300" aria-hidden="true" />
                    <span>AI Assistant</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateCoachingPlan}
                    disabled={generatingPlan}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>{generatingPlan ? 'Building Plan...' : 'Generate Daily Plan'}</span>
                  </button>
                </div>
              </div>

              {/* Unified Hairline KPI Ribbon */}
              <div className="atelier-surface grid grid-cols-2 divide-y divide-white/[0.07] rounded-2xl lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                    Synced Accounts
                  </p>
                  <p className="atelier-kpi-value mt-2">{accounts.length} / 3</p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {liveAccountsCount} live •{' '}
                    <span className={totalUnreadEmails > 0 ? 'font-semibold text-[#d8a84e]' : ''}>
                      {totalUnreadEmails.toLocaleString()} unread email(s)
                    </span>
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                    Schedule Load
                  </p>
                  <p className="atelier-kpi-value mt-2">{upcomingEvents.length}</p>
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      conflicts.length > 0 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {conflicts.length > 0
                      ? `${conflicts.length} conflict(s) detected`
                      : 'Clear calendar'}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                    Body Readiness
                  </p>
                  <p className="atelier-kpi-value mt-2">
                    {coachingPlan?.readinessScore ?? liveReadiness ?? '—'}
                    {(coachingPlan?.readinessScore ?? liveReadiness) !== null ? (
                      <span className="text-sm font-normal text-slate-400"> /100</span>
                    ) : (
                      ''
                    )}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {latestHealth
                      ? `${latestHealth.sleepHours}h sleep • ${latestHealth.restingHeartRate} bpm`
                      : 'Sync watch or log sleep'}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                    Today&rsquo;s To-Dos
                  </p>
                  <p className="atelier-kpi-value mt-2">
                    {dailyTodoSummary.completedTodayCount}/{dailyTodoSummary.totalTodayCount}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {dailyTodoSummary.pendingCarryOverTodos.length > 0
                      ? `${dailyTodoSummary.pendingCarryOverTodos.length} rollover to review`
                      : `${openReminders.length} total open • ${activeGoals.length} goal(s)`}
                  </p>
                </div>
              </div>

              {/* Live Unread Gmail & 3-Account Inbox Panel (semantic <article> card per Modern Web Guidance) */}
              <article className="atelier-surface space-y-4 rounded-2xl p-5">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                      Live 3-Account Gmail Inbox
                    </p>
                    <h2 className="mt-1 flex items-center gap-2 text-base font-semibold text-slate-100">
                      <Mail className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                      <span>Unread &amp; Recent Emails</span>
                      <span className="rounded-full border border-[#d8a84e]/40 bg-[#d8a84e]/15 px-2.5 py-0.5 text-xs font-semibold text-[#f4dfb4]">
                        {totalUnreadEmails.toLocaleString()} Unread
                      </span>
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {liveAccountsCount > 0 && (
                      <button
                        type="button"
                        disabled={autoSyncing}
                        onClick={() => void silentSyncAllConnectedSlots()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3 py-1.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${autoSyncing ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{autoSyncing ? 'Refreshing...' : 'Refresh Gmail Now'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('workspace')}
                      className="cursor-pointer rounded-xl border border-white/[0.12] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                    >
                      Manage 3 Accounts
                    </button>
                  </div>
                </header>

                {/* Per-Account Unread Chips + 1-Tap Reconnect when browser session tokens expired */}
                {accounts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {accounts.map((acc) => {
                      const isLive = connectedSlots[acc.slot];
                      return (
                        <div
                          key={acc.id}
                          className="atelier-well flex flex-wrap items-center gap-2 rounded-xl px-3 py-1.5 text-xs"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isLive ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-slate-100">{acc.label}</span>
                          <span className="atelier-mono font-bold text-[#d8a84e]">
                            {(acc.unreadCount || 0).toLocaleString()} unread
                          </span>
                          {acc.lastSyncedAt && (
                            <span className="text-[11px] text-slate-500">
                              • {formatTimeShort(acc.lastSyncedAt)}
                            </span>
                          )}
                          {!isLive && (
                            <button
                              type="button"
                              disabled={syncingSlot !== null}
                              onClick={() => void handleConnectAndSyncSlot(acc.slot, false)}
                              className="ml-1 cursor-pointer rounded-lg border border-[#d8a84e]/45 bg-[#d8a84e]/15 px-2 py-0.5 text-[11px] font-semibold text-[#f4dfb4] transition hover:bg-[#d8a84e]/25 disabled:opacity-50"
                            >
                              {syncingSlot === acc.slot ? 'Syncing...' : '1-Tap Reconnect'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {accounts.length > 0 && liveAccountsCount < accounts.length && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
                    For security, Google OAuth access tokens stay in browser memory only and expire after ~55 min or a page reload. Tap{' '}
                    <strong className="text-amber-100">1-Tap Reconnect</strong> above to pull all brand-new unread emails and resume automatic 12-min background sync.
                  </p>
                )}

                {/* Unread & Recent Emails List */}
                {(unreadEmailItems.length > 0 || allEmailItems.length > 0) ? (
                  <ul role="list" className="space-y-2">
                    {(unreadEmailItems.length > 0 ? unreadEmailItems : allEmailItems)
                      .slice(0, 8)
                      .map((emailItem) => {
                        const isUnread = Boolean(emailItem.subtitle?.startsWith('Unread'));
                        return (
                          <li
                            key={emailItem.id}
                            className="atelier-well flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <span
                                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                  isUnread ? 'bg-[#d8a84e]' : 'bg-slate-600'
                                }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="truncate text-sm font-semibold text-slate-100">
                                    {emailItem.title}
                                  </p>
                                  {isUnread && (
                                    <span className="rounded-full bg-[#d8a84e]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f4dfb4]">
                                      Unread
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-xs text-slate-400">
                                  <span className="font-medium text-[#d8a84e]">
                                    {emailItem.accountLabel}
                                  </span>{' '}
                                  • {emailItem.subtitle?.replace(/^Unread • /, '') || emailItem.accountEmail}
                                  {emailItem.eventTime ? ` • ${formatTimeShort(emailItem.eventTime)}` : ''}
                                </p>
                              </div>
                            </div>
                            {emailItem.url && (
                              <a
                                href={emailItem.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
                              >
                                <span>Open</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-white/[0.08] bg-[#0e0e11]/70 px-4 py-4 text-xs text-slate-400">
                    {accounts.length === 0
                      ? 'No Gmail accounts connected yet. Open 3-Account Hub to link your 3 Google accounts and pull live unread emails.'
                      : 'No emails cached yet — tap 1-Tap Reconnect above to pull your newest unread inbox messages.'}
                  </p>
                )}
              </article>

              {/* Smart Daily To-Do List with Next-Day Selective Carry-Over */}
              <DailyTodoListCard
                reminders={reminders}
                signedIn={Boolean(user)}
                onAddDailyTodo={handleAddDailyTodo}
                onToggleTodo={handleToggleReminder}
                onDeleteTodo={handleDeleteTaskWithFeedback}
                onCarryOverBatch={handleCarryOverBatch}
                onSimulateYesterdayTask={handleSimulateYesterdayTask}
              />

              {/* Morning Wake-Up & 10 HRCM Affirmations Ritual */}
              <MorningRitualCard
                config={morningRitualConfig}
                latestHealth={latestHealth}
                coachingPlan={coachingPlan}
                saving={savingMorningRitual}
                triggeringWake={triggeringWakeUp}
                lastSyncResult={lastPhoneSync}
                onSaveConfig={handleSaveMorningRitual}
                onTriggerWakeUpSync={handleTriggerWakeUpSync}
                onOpenFitness={() => setActiveTab('health')}
                onCompletedCountChange={(done, total) =>
                  setAffirmationProgress((prev) =>
                    prev.done === done && prev.total === total ? prev : { done, total }
                  )
                }
              />

              {/* Conflict Alert */}
              {conflicts.length > 0 && (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Cross-Account Schedule Conflicts ({conflicts.length})</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-xs text-rose-100">
                    {conflicts.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-lg border border-rose-500/20 bg-[#0e0e11]/80 px-3 py-2"
                      >
                        <strong>{c.eventA.accountLabel}:</strong> {c.eventA.title} overlaps with{' '}
                        <strong>{c.eventB.accountLabel}:</strong> {c.eventB.title} (
                        {formatTimeShort(c.overlapStart)})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Coaching Plan Output */}
              {coachingPlan && (
                <div className="atelier-surface rounded-2xl border border-[#d8a84e]/35 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                        <Flame className="h-4 w-4 text-[#d8a84e]" />
                        Today&rsquo;s Coaching &amp; Orchestration Plan
                      </h3>
                      <p className="mt-1 text-sm text-slate-300">{coachingPlan.coachSummary}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {coachingPlan.coachMode && (
                        <span className="rounded-full border border-[#d8a84e]/35 bg-[#d8a84e]/10 px-3 py-1 text-xs font-semibold text-[#f4dfb4]">
                          {coachingPlan.coachMode === 'gemini' ? 'AI Coach' : 'Baseline Coach'}
                        </span>
                      )}
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-300">
                        {coachingPlan.readinessBand} • {coachingPlan.calendarLoad} load
                      </span>
                    </div>
                  </div>
                  {coachingPlan.fallbackReason && (
                    <p className="mt-2 text-xs text-amber-300">{coachingPlan.fallbackReason}</p>
                  )}

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <div className="atelier-well rounded-xl p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                        Recommended Workout
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-slate-100">
                        {coachingPlan.workoutRecommendation.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-300">
                        {coachingPlan.workoutRecommendation.intensity} •{' '}
                        {coachingPlan.workoutRecommendation.durationMinutes} min
                      </p>
                      <p className="mt-2 text-xs text-slate-400">
                        {coachingPlan.workoutRecommendation.reason}
                      </p>
                    </div>
                    <div className="atelier-well rounded-xl p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#d8a84e]">
                        Focus Blocks
                      </p>
                      <ul className="mt-2 space-y-2 text-xs">
                        {coachingPlan.focusBlocks.map((b) => (
                          <li key={b.window}>
                            <span className="font-semibold text-slate-100">{b.window}:</span>{' '}
                            <span className="text-slate-200">{b.focus}</span>
                            <p className="text-slate-400">{b.why}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Add Activity + Top Goals */}
              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleAddReminder}
                  className="atelier-surface rounded-2xl p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">Quick Multi-Horizon Activity</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reminders')}
                      className="cursor-pointer text-xs font-medium text-[#d8a84e] hover:underline"
                    >
                      All Horizons &amp; Presets
                    </button>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                      placeholder="e.g., Dinner at 8pm, Outskill Session, PTE Speaking..."
                      maxLength={240}
                      className="flex-1 rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-[#d8a84e] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2 text-sm font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
                    >
                      <Plus className="h-4 w-4" /> Add
                    </button>
                  </div>
                  <div className="mt-4 space-y-2">
                    {openReminders.slice(0, 4).map((r) => (
                      <div
                        key={r.id}
                        className="atelier-well flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleReminder(r)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                        >
                          <Circle className="h-4 w-4 shrink-0 text-slate-500" />
                          <span className="truncate text-slate-200">{r.title}</span>
                        </button>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${priorityBadge(
                            r.priority
                          )}`}
                        >
                          {r.priority}
                        </span>
                      </div>
                    ))}
                    {openReminders.length === 0 && (
                      <p className="text-xs text-slate-500">No open activities yet.</p>
                    )}
                  </div>
                </form>

                <div className="atelier-surface rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">Top Active Goals</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('goals')}
                      className="cursor-pointer text-xs font-medium text-[#d8a84e] hover:underline"
                    >
                      Manage
                    </button>
                  </div>
                  <div className="mt-4 space-y-3">
                    {activeGoals.slice(0, 4).map((g) => (
                      <div key={g.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-200">{g.title}</span>
                          <span className="atelier-mono text-[#d8a84e]">{g.progress}%</span>
                        </div>
                        <progress
                          className="os-progress w-full"
                          value={g.progress}
                          max={100}
                          aria-label={`${g.title} progress`}
                        />
                      </div>
                    ))}
                    {activeGoals.length === 0 && (
                      <p className="text-xs text-slate-500">
                        Add your career, fitness, and learning goals to align every daily block.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 3-ACCOUNT WORKSPACE HUB */}
          {activeTab === 'workspace' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
                    Automatic 10–15 Min Sync Engine
                  </p>
                  <h2 className="atelier-display-title mt-1">3-Account Hub</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    Connect all three Google accounts once per session—Aurelia OS automatically re-syncs Gmail, Calendar, Meet, Drive, and Tasks every {autoSyncMinutes || 12} minutes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="3-Account Auto-Sync interval"
                    value={autoSyncMinutes}
                    onChange={(e) =>
                      setAutoSyncMinutes(Number(e.target.value) as AutoSyncIntervalMinutes)
                    }
                    className="rounded-xl border border-white/[0.12] bg-[#0e0e11] px-3 py-2 text-xs font-semibold text-[#f4dfb4]"
                  >
                    <option value={10}>Auto-Sync: Every 10 min</option>
                    <option value={12}>Auto-Sync: Every 12 min</option>
                    <option value={15}>Auto-Sync: Every 15 min</option>
                    <option value={0}>Auto-Sync: Manual Only</option>
                  </select>
                  <button
                    type="button"
                    disabled={autoSyncing || liveAccountsCount === 0}
                    onClick={() => void silentSyncAllConnectedSlots()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${autoSyncing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>
                      {autoSyncing
                        ? 'Syncing All...'
                        : `Sync All Connected (${liveAccountsCount}/3)`}
                    </span>
                  </button>
                </div>
              </div>

              {!isClientIdConfigured() && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-200"
                >
                  <p className="font-semibold text-amber-300">
                    Google OAuth Web Client ID Required for Live Sync
                  </p>
                  <p className="mt-1">
                    Add your Web Client ID to <code className="rounded bg-slate-900 px-1">.env</code> as{' '}
                    <code className="rounded bg-slate-900 px-1">VITE_GOOGLE_CLIENT_ID</code>, register your 3 Gmail accounts as Test Users, rebuild, and redeploy. Full step-by-step instructions are in{' '}
                    <code className="rounded bg-slate-900 px-1">ORCHESTRATION_GUIDE.md</code>.
                  </p>
                </div>
              )}

              {/* 3 Account Slot Cards */}
              <div className="grid gap-4 md:grid-cols-3">
                {([1, 2, 3] as AccountSlot[]).map((slot) => {
                  const saved = accounts.find((a) => a.slot === slot);
                  const live = connectedSlots[slot];
                  const ttlMin = live ? Math.max(1, Math.ceil(getSlotTokenRemainingSeconds(slot) / 60)) : 0;
                  return (
                    <div
                      key={slot}
                      className="atelier-surface flex flex-col justify-between gap-4 rounded-2xl p-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Slot {slot}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              live
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-400'
                            }`}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {live ? `Auto-Syncing • ${ttlMin}m left` : saved ? 'Session Expired (1-Tap)' : 'Disconnected'}
                          </span>
                        </div>

                        <input
                          type="text"
                          value={slotLabels[slot]}
                          onChange={(e) =>
                            setSlotLabels((prev) => ({ ...prev, [slot]: e.target.value }))
                          }
                          maxLength={60}
                          aria-label={`Label for account slot ${slot}`}
                          className="w-full rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-1.5 text-sm font-semibold text-slate-100 focus:border-[#d8a84e] focus:outline-none"
                        />

                        <div className="space-y-0.5">
                          <p className="truncate text-xs text-slate-300">
                            {saved ? saved.email : 'No account synced yet'}
                          </p>
                          {saved?.lastSyncedAt && (
                            <p className="text-[11px] text-slate-500">
                              Last synced {formatTimeShort(saved.lastSyncedAt)}
                            </p>
                          )}
                        </div>

                        {saved && (
                          <div className="atelier-well grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center">
                            <div>
                              <p
                                className={`atelier-mono text-sm font-bold ${
                                  saved.unreadCount > 0 ? 'text-[#d8a84e]' : 'text-slate-100'
                                }`}
                              >
                                {saved.unreadCount.toLocaleString()}
                              </p>
                              <p className="text-[10px] text-slate-400">Unread</p>
                            </div>
                            <div>
                              <p className="atelier-mono text-sm font-bold text-slate-100">
                                {saved.upcomingEventsCount}
                              </p>
                              <p className="text-[10px] text-slate-400">Events</p>
                            </div>
                            <div>
                              <p className="atelier-mono text-sm font-bold text-slate-100">
                                {saved.recentFilesCount}
                              </p>
                              <p className="text-[10px] text-slate-400">Files</p>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <GoogleAuthorizeButton
                          label={
                            syncingSlot === slot
                              ? 'Syncing...'
                              : live
                                ? 'Sync Now'
                                : saved
                                  ? `Reconnect ${slotLabels[slot]}`
                                  : `Connect Slot ${slot}`
                          }
                          disabled={syncingSlot !== null}
                          onClick={() => void handleConnectAndSyncSlot(slot, !saved)}
                          className="w-full"
                        />
                        {(live || saved) && (
                          <div className="flex items-center justify-between text-[11px]">
                            <button
                              type="button"
                              onClick={() => void handleConnectAndSyncSlot(slot, true)}
                              className="inline-flex cursor-pointer items-center gap-1 text-[#d8a84e] hover:underline"
                            >
                              <RefreshCw className="h-3 w-3" /> Switch Account
                            </button>
                            {live && (
                              <button
                                type="button"
                                onClick={() => handleDisconnectSlot(slot)}
                                className="cursor-pointer text-slate-400 hover:text-rose-300"
                              >
                                Clear Token
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Unified Activity Feed (elevated directly below account slots so unread emails are immediately visible) */}
              <article className="atelier-surface rounded-2xl p-5">
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-100">
                      Unified Activity Feed ({filteredItems.length})
                    </h3>
                    <span className="rounded-full border border-[#d8a84e]/35 bg-[#d8a84e]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#f4dfb4]">
                      {totalUnreadEmails.toLocaleString()} Total Unread
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Filter unified feed by account"
                      value={filterSlot}
                      onChange={(e) => setFilterSlot(Number(e.target.value) as 0 | AccountSlot)}
                      className="rounded-lg border border-white/[0.1] bg-[#0e0e11] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value={0}>All Accounts</option>
                      <option value={1}>Slot 1: {slotLabels[1]}</option>
                      <option value={2}>Slot 2: {slotLabels[2]}</option>
                      <option value={3}>Slot 3: {slotLabels[3]}</option>
                    </select>
                    <select
                      aria-label="Filter unified feed by type"
                      value={filterKind}
                      onChange={(e) =>
                        setFilterKind(e.target.value as 'all' | WorkspaceItemKind)
                      }
                      className="rounded-lg border border-white/[0.1] bg-[#0e0e11] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="all">All Types</option>
                      <option value="email">Emails</option>
                      <option value="meet">Google Meet</option>
                      <option value="event">Calendar</option>
                      <option value="drive">Drive</option>
                      <option value="task">Tasks</option>
                    </select>
                  </div>
                </header>

                <ul role="list" className="mt-4 space-y-2">
                  {filteredItems.map((item) => {
                    const isUnreadMail =
                      item.kind === 'email' && Boolean(item.subtitle?.startsWith('Unread'));
                    return (
                      <li
                        key={item.id}
                        className="atelier-well flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="mt-0.5">{kindIcon(item.kind)}</div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-medium text-slate-100">
                                {item.title}
                              </p>
                              {isUnreadMail && (
                                <span className="rounded-full bg-[#d8a84e]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f4dfb4]">
                                  Unread
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-slate-400">
                              <span className="font-semibold text-[#d8a84e]">
                                {item.accountLabel}
                              </span>{' '}
                              • {item.subtitle || item.accountEmail}
                              {item.eventTime ? ` • ${formatTimeShort(item.eventTime)}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.meetLink && (
                            <a
                              href={item.meetLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <Video className="h-3 w-3" /> Join Meet
                            </a>
                          )}
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.06]"
                            >
                              Open <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <li className="py-6 text-center text-xs text-slate-500">
                      Connect or reconnect one or more Google accounts above to populate your live inbox &amp; schedule feed.
                    </li>
                  )}
                </ul>
              </article>

              {/* Guarded Create Actions */}
              <div className="grid gap-4 md:grid-cols-2">
                <form
                  onSubmit={requestCreateCalendarEvent}
                  className="atelier-surface space-y-3 rounded-2xl p-5"
                >
                  <h3 className="text-sm font-semibold text-slate-100">
                    New Calendar Event (Confirmation Required)
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newCalSlot}
                      onChange={(e) => setNewCalSlot(Number(e.target.value) as AccountSlot)}
                      className="rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                    >
                      <option value={1}>Slot 1: {slotLabels[1]}</option>
                      <option value={2}>Slot 2: {slotLabels[2]}</option>
                      <option value={3}>Slot 3: {slotLabels[3]}</option>
                    </select>
                    <input
                      type="number"
                      min={15}
                      max={480}
                      value={newCalDuration}
                      onChange={(e) => setNewCalDuration(e.target.value)}
                      placeholder="Minutes"
                      className="rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                    />
                  </div>
                  <input
                    type="text"
                    value={newCalTitle}
                    onChange={(e) => setNewCalTitle(e.target.value)}
                    placeholder="Event title (e.g., Deep Work Block)"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-sm text-slate-100 placeholder-slate-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type="datetime-local"
                      value={newCalStart}
                      onChange={(e) => setNewCalStart(e.target.value)}
                      className="flex-1 rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-lg bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] hover:bg-[#e5bc6c]"
                    >
                      Schedule
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={requestCreateGoogleTask}
                  className="atelier-surface space-y-3 rounded-2xl p-5"
                >
                  <h3 className="text-sm font-semibold text-slate-100">
                    New Google Task (Confirmation Required)
                  </h3>
                  <select
                    value={newTaskSlot}
                    onChange={(e) => setNewTaskSlot(Number(e.target.value) as AccountSlot)}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-xs text-slate-100"
                  >
                    <option value={1}>Slot 1: {slotLabels[1]}</option>
                    <option value={2}>Slot 2: {slotLabels[2]}</option>
                    <option value={3}>Slot 3: {slotLabels[3]}</option>
                  </select>
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Task title (e.g., Reply to client proposal)"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0e0e11] px-3 py-2 text-sm text-slate-100 placeholder-slate-500"
                  />
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] hover:bg-[#e5bc6c]"
                  >
                    Add Task
                  </button>
                </form>
              </div>

              {/* Connection Diagnostics */}
              <div className="atelier-surface rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">Connection Diagnostics</h3>
                    <p className="text-xs text-slate-400">
                      Quick check when linking your 3 Google accounts (Gmail, Calendar, Drive, Tasks).
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isClientIdConfigured()
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {isClientIdConfigured() ? 'Client ID Ready' : 'Client ID Missing'}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="atelier-well rounded-xl p-3 text-xs">
                    <p className="text-slate-400">Current Origin (add to Authorized JavaScript origins)</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <code className="truncate font-mono text-[#d8a84e]">
                        {window.location.origin}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyWithFeedback('origin', window.location.origin)}
                        className="shrink-0 cursor-pointer rounded-md border border-white/[0.12] px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-white/[0.08]"
                      >
                        {copiedKey === 'origin' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <div className="atelier-well rounded-xl p-3 text-xs">
                    <p className="text-slate-400">Active OAuth Web Client ID</p>
                    <code className="mt-1.5 block truncate font-mono text-slate-200">
                      {resolveClientId() || 'Not configured'}
                    </code>
                  </div>
                </div>

                <details className="mt-3 rounded-xl border border-white/[0.08] bg-[#0e0e11]/70 px-3.5 py-2.5 text-[11px] text-slate-300">
                  <summary className="cursor-pointer select-none font-medium text-slate-400 hover:text-slate-200">
                    Troubleshooting reference (expand only if you see an error during sign-in)
                  </summary>
                  <div className="mt-3 grid gap-2 md:grid-cols-3">
                    <div className="atelier-well rounded-lg p-2.5">
                      <p className="font-semibold text-slate-200">If you see Error 400: origin_mismatch</p>
                      <p className="mt-1 text-slate-400">
                        Paste the exact Current Origin above into Google Auth Platform → Clients → Authorized JavaScript origins.
                      </p>
                    </div>
                    <div className="atelier-well rounded-lg p-2.5">
                      <p className="font-semibold text-slate-200">If you see Error 403: access_denied</p>
                      <p className="mt-1 text-slate-400">
                        Add all 3 Gmail accounts under Google Auth Platform → Audience → Test users.
                      </p>
                    </div>
                    <div className="atelier-well rounded-lg p-2.5">
                      <p className="font-semibold text-slate-200">If you see 403 API not enabled</p>
                      <p className="mt-1 text-slate-400">
                        Enable Gmail, Google Calendar, Google Drive, and Google Tasks APIs in your OAuth project.
                      </p>
                    </div>
                  </div>
                </details>

                <p className="mt-3 text-[11px] text-slate-500">
                  Requested scopes ({SCOPES.length}): {SCOPES.map((s) => s.split('/').pop()).join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: DAILY TO-DO + PERSONAL ACTIVITIES & MULTI-HORIZON TASKS */}
          {activeTab === 'reminders' && (
            <div className="space-y-7">
              <DailyTodoListCard
                reminders={reminders}
                signedIn={Boolean(user)}
                onAddDailyTodo={handleAddDailyTodo}
                onToggleTodo={handleToggleReminder}
                onDeleteTodo={handleDeleteTaskWithFeedback}
                onCarryOverBatch={handleCarryOverBatch}
                onSimulateYesterdayTask={handleSimulateYesterdayTask}
              />
              <ActivitiesTasksHub
                reminders={reminders}
                goals={goals}
                onAddTask={handleAddStructuredTask}
                onToggleTask={handleToggleReminder}
                onUpdateTaskProgress={handleUpdateTaskProgress}
                onDeleteTask={handleDeleteTaskWithFeedback}
              />
            </div>
          )}

          {/* TAB 4: FITNESS COACH & NOTHING SMARTWATCH ANALYTICS */}
          {activeTab === 'health' && (
            <FitnessCoachHub
              healthLogs={healthLogs}
              healthContract={healthContract}
              healthDate={healthDate}
              healthSteps={healthSteps}
              healthActiveMin={healthActiveMin}
              healthRhr={healthRhr}
              healthSleep={healthSleep}
              healthWorkoutType={healthWorkoutType}
              healthWorkoutMin={healthWorkoutMin}
              healthEnergy={healthEnergy}
              healthNotes={healthNotes}
              onChangeDate={setHealthDate}
              onChangeSteps={setHealthSteps}
              onChangeActiveMin={setHealthActiveMin}
              onChangeRhr={setHealthRhr}
              onChangeSleep={setHealthSleep}
              onChangeWorkoutType={setHealthWorkoutType}
              onChangeWorkoutMin={setHealthWorkoutMin}
              onChangeEnergy={setHealthEnergy}
              onChangeNotes={setHealthNotes}
              onSaveHealthLog={handleSaveHealthLog}
              onBulkImportHealthLogs={handleBulkImportHealthLogs}
              simulatingSync={simulatingSync}
              lastSimulatedPayload={lastSimulatedPayload}
              onSimulateWebhookSync={handleSimulateWebhookSync}
              runningSelfTest={runningSelfTest}
              selfTestResult={selfTestResult}
              onRunSignatureSelfTest={handleRunSignatureSelfTest}
              onCopyWithFeedback={copyWithFeedback}
              copiedKey={copiedKey}
              onNotify={(msg, isError) => {
                if (isError) {
                  setAlertMessage(msg);
                } else {
                  setAlertMessage(null);
                  setStatusMessage(msg);
                }
              }}
            />
          )}

          {/* TAB 5: FUTURE GOALS */}
          {activeTab === 'goals' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">Future Goals</h2>
                <p className="text-sm text-slate-400">
                  Keep long-term career, fitness, learning, and personal milestones front and center.
                </p>
              </div>

              <form
                onSubmit={handleAddGoal}
                className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 md:grid-cols-2"
              >
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal title (e.g., Master AI Agent Orchestration)"
                  maxLength={240}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 md:col-span-2"
                />
                <select
                  value={goalDomain}
                  onChange={(e) => setGoalDomain(e.target.value as GoalDomain)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="career">Career</option>
                  <option value="fitness">Fitness</option>
                  <option value="learning">Learning</option>
                  <option value="finance">Finance</option>
                  <option value="personal">Personal</option>
                </select>
                <input
                  type="date"
                  value={goalTargetDate}
                  onChange={(e) => setGoalTargetDate(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <input
                  type="text"
                  value={goalNextAction}
                  onChange={(e) => setGoalNextAction(e.target.value)}
                  placeholder="Immediate next concrete action..."
                  maxLength={300}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 md:col-span-2"
                />
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 md:col-span-2"
                >
                  <Plus className="h-4 w-4" /> Add Goal
                </button>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {goals.map((g) => (
                  <div
                    key={g.id}
                    className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-block rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-300">
                          {g.domain}
                        </span>
                        <h3 className="mt-2 text-base font-semibold text-white">{g.title}</h3>
                        {g.targetDate && (
                          <p className="text-xs text-slate-400">Target: {g.targetDate}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteGoal(g.id)}
                        aria-label="Delete goal"
                        className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {g.nextAction && (
                      <p className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                        <strong className="text-sky-300">Next Action:</strong> {g.nextAction}
                      </p>
                    )}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Progress</span>
                        <span className="font-semibold text-white">{g.progress}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={g.progress}
                        onChange={(e) => void handleGoalProgress(g, Number(e.target.value))}
                        aria-label={`Progress for ${g.title}`}
                        className="w-full accent-sky-500"
                      />
                    </div>
                  </div>
                ))}
                {goals.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-500 md:col-span-2">
                    No goals defined yet. Add your first career or fitness milestone above.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: AI ASSISTANT & PROACTIVE ACTION ENGINE */}
          {activeTab === 'assistant' && (
            <AssistantHub
              messages={assistantMessages}
              running={runningAssistant}
              skills={skills}
              selectedSkillId={selectedSkillId}
              onSelectSkillId={setSelectedSkillId}
              onRunPrompt={handleRunAssistantPrompt}
              onRequestExecuteAction={handleRequestExecuteAction}
              executedActionIds={executedActionIds}
              freeWindows={freeWindows}
              accounts={accounts}
              slotLabels={slotLabels}
              connectedSlots={connectedSlots}
              topGoal={activeGoals[0] || null}
              onQuickBookWindow={handleQuickBookWindow}
              onRequestSaveDraft={handleRequestSaveDraft}
              autoSyncMinutes={autoSyncMinutes}
              onChangeAutoSyncMinutes={setAutoSyncMinutes}
              lastAutoSyncAt={lastAutoSyncAt}
              autoSyncing={autoSyncing}
              onSyncAllConnectedNow={silentSyncAllConnectedSlots}
              notificationsEnabled={notificationsEnabled}
              notificationPermission={notificationPermission}
              onToggleNotifications={handleToggleNotifications}
            />
          )}

          {/* TAB 7: AUTOMATIONS & WORKSPACE STUDIO FLOWS */}
          {activeTab === 'automations' && (
            <AutomationsHub
              accounts={accounts}
              slotLabels={slotLabels}
              activeGoals={activeGoals}
              skills={skills}
              wakeTime={skillWakeTime}
              workWindow={skillWorkWindow}
              automationContract={automationContract}
              automationEvents={automationEvents}
              simulatingEvent={simulatingAutomationEvent}
              loadingEvents={loadingAutomationEvents}
              onSimulateEvent={handleSimulateAutomationEvent}
              onRefreshEvents={handleRefreshAutomationEvents}
              onConvertEventToReminder={handleConvertAutomationEventToReminder}
              onCopyWithFeedback={copyWithFeedback}
              copiedKey={copiedKey}
            />
          )}

          {/* TAB 8: SKILL STUDIO */}
          {activeTab === 'skill' && (
            <SkillStudio
              skills={skills}
              accounts={accounts}
              activeGoals={activeGoals}
              slotLabels={slotLabels}
              wakeTime={skillWakeTime}
              workWindow={skillWorkWindow}
              coachTone={skillCoachTone}
              onChangeWakeTime={setSkillWakeTime}
              onChangeWorkWindow={setSkillWorkWindow}
              onChangeCoachTone={setSkillCoachTone}
              onSaveSkill={handleSaveSkill}
              onToggleSkillStatus={handleToggleSkillStatus}
              onRequestDeleteSkill={handleRequestDeleteSkill}
              onFetchRemoteSkill={handleFetchRemoteSkill}
              onCopyWithFeedback={copyWithFeedback}
              copiedKey={copiedKey}
              onRunSkillInAssistant={handleLaunchSkillInAssistant}
              onNotify={(msg, isError) => {
                if (isError) {
                  setAlertMessage(msg);
                } else {
                  setAlertMessage(null);
                  setStatusMessage(msg);
                }
              }}
            />
          )}

          {/* TAB 9: 3D CINEMA STUDIO */}
          {activeTab === 'studio' && (
            <VideoStudioHub
              onFetchStoryboard={handleFetchVideoStoryboard}
              onGenerateNativeAiVideo={handleGenerateNativeAiVideo}
              onFetchFilmBlueprint={handleFetchFilmBlueprint}
              onSynthesizeFilmTts={handleSynthesizeFilmTts}
              onComposeFilmScore={handleComposeFilmScore}
              onEvaluateVideoQuality={handleEvaluateVideoQuality}
              onRunQualityEnhanceLoop={handleRunQualityEnhanceLoop}
              onCopyWithFeedback={copyWithFeedback}
              copiedKey={copiedKey}
              onNotify={(msg, isError) => {
                if (isError) {
                  setAlertMessage(msg);
                } else {
                  setAlertMessage(null);
                  setStatusMessage(msg);
                }
              }}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (Obsidian Atelier Thumb-Zone Ergonomics) */}
      <nav
        aria-label="Mobile quick navigation"
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-30 md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 pt-1.5">
          {MOBILE_BOTTOM_TABS.map((tabId) => {
            const navItem = NAV_ITEMS.find((item) => item.id === tabId)!;
            const Icon = navItem.icon;
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                aria-current={active ? 'page' : undefined}
                className="mobile-bottom-tab flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium transition"
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{navItem.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ConfirmActionModal
        pending={pendingConfirm}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={() => void executePendingConfirmation()}
      />

      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        canInstallPwa={Boolean(installPromptEvent)}
        isStandalonePwa={isStandalonePwa}
        onInstallPwa={handleInstallPwa}
      />
    </div>
  );
}
