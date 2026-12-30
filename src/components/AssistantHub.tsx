import { useId, useState, type FormEvent } from 'react';
import {
  Bell,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartPulse,
  Mail,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import type {
  AccountSlot,
  AssistantMessage,
  FreeTimeWindow,
  Goal,
  PortableSkill,
  ProposedAction,
  WorkspaceAccount,
} from '../types';
import { buildGmailComposeUrl } from '../services/workspaceSync';

const ACTION_META: Record<
  ProposedAction['kind'],
  { label: string; badgeClass: string; icon: typeof Calendar }
> = {
  create_calendar_event: {
    label: 'Calendar Event',
    badgeClass: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200',
    icon: Calendar,
  },
  create_google_task: {
    label: 'Google Task',
    badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-200',
    icon: CheckCircle2,
  },
  create_gmail_draft: {
    label: 'Safe Gmail Draft',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-200',
    icon: Mail,
  },
  create_reminder: {
    label: 'Personal Reminder',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    icon: Bell,
  },
};

const QUICK_PLAYBOOKS = [
  {
    id: 'brief',
    label: 'Brief My Day & Future Goals',
    prompt:
      'Give me a full daily briefing across all 3 accounts, flag conflicts, anchor my top Future Goal, and propose my best actions today.',
    icon: Sparkles,
  },
  {
    id: 'emails',
    label: 'Triage Urgent Emails -> Tasks & Drafts',
    prompt:
      'Triage my priority unread emails across Personal, Work, and Projects and propose Google Tasks and safe Gmail reply drafts.',
    icon: Mail,
  },
  {
    id: 'conflicts',
    label: 'Resolve Calendar Conflicts',
    prompt:
      'Check all 3 calendars for overlapping meetings and propose conflict-free reschedule slots and draft messages.',
    icon: Calendar,
  },
  {
    id: 'workout',
    label: 'Schedule Recovery-Matched Workout',
    prompt:
      'Check my sleep, resting heart rate, and meeting load, then schedule a recovery-matched workout in my next conflict-free window.',
    icon: HeartPulse,
  },
];

export function AssistantHub({
  messages,
  running,
  skills,
  selectedSkillId,
  onSelectSkillId,
  onRunPrompt,
  onRequestExecuteAction,
  executedActionIds,
  freeWindows,
  accounts,
  slotLabels,
  connectedSlots,
  topGoal,
  onQuickBookWindow,
  onRequestSaveDraft,
  autoSyncMinutes,
  onChangeAutoSyncMinutes,
  lastAutoSyncAt,
  autoSyncing,
  onSyncAllConnectedNow,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
}: {
  messages: AssistantMessage[];
  running: boolean;
  skills: PortableSkill[];
  selectedSkillId: string;
  onSelectSkillId: (id: string) => void;
  onRunPrompt: (prompt: string) => Promise<void>;
  onRequestExecuteAction: (action: ProposedAction) => void;
  executedActionIds: Record<string, boolean>;
  freeWindows: FreeTimeWindow[];
  accounts: WorkspaceAccount[];
  slotLabels: Record<AccountSlot, string>;
  connectedSlots: Record<AccountSlot, boolean>;
  topGoal: Goal | null;
  onQuickBookWindow: (window: FreeTimeWindow, mode: 'goal' | 'workout', slot: AccountSlot) => void;
  onRequestSaveDraft: (slot: AccountSlot, payload: { to: string; subject: string; body: string }) => void;
  autoSyncMinutes: 0 | 10 | 12 | 15;
  onChangeAutoSyncMinutes: (val: 0 | 10 | 12 | 15) => void;
  lastAutoSyncAt: string | null;
  autoSyncing: boolean;
  onSyncAllConnectedNow: () => Promise<void>;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onToggleNotifications: () => Promise<void>;
}) {
  const [promptInput, setPromptInput] = useState('');
  const [bookSlot, setBookSlot] = useState<AccountSlot>(1);

  // Safe Gmail Draft Composer state
  const [draftSlot, setDraftSlot] = useState<AccountSlot>(1);
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');

  const skillSelectId = useId();
  const promptInputId = useId();
  const bookSlotId = useId();
  const draftSlotId = useId();
  const draftToId = useId();
  const draftSubjectId = useId();
  const draftBodyId = useId();

  const activeSkills = skills.filter((s) => s.status === 'active');
  const selectedSkill = activeSkills.find((s) => s.id === selectedSkillId) || null;
  const connectedCount = ([1, 2, 3] as AccountSlot[]).filter((s) => connectedSlots[s]).length;

  async function handleSubmitPrompt(e: FormEvent) {
    e.preventDefault();
    const cleaned = promptInput.trim();
    if (!cleaned || running) return;
    setPromptInput('');
    await onRunPrompt(cleaned);
  }

  function handleDraftSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draftSubject.trim() && !draftBody.trim()) return;
    onRequestSaveDraft(draftSlot, {
      to: draftTo.trim(),
      subject: draftSubject.trim() || 'Follow-up',
      body: draftBody.trim(),
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            AI Assistant &amp; Action Engine
          </h2>
          <p className="text-sm text-slate-400">
            Run any skill from your library against all 3 connected accounts, review proposed actions, and execute with explicit confirmation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span className="text-slate-300">
            Human-in-the-loop: <strong className="text-emerald-300">Drafts &amp; confirmed writes only</strong>
          </span>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT (7 cols): Interactive Assistant Chat + Action Cards */}
        <section
          aria-label="Personal Assistant conversation"
          className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-7"
        >
          {/* Active Skill Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <label
                  htmlFor={skillSelectId}
                  className="block text-[11px] font-medium text-slate-400"
                >
                  Active Skill Runtime
                </label>
                <select
                  id={skillSelectId}
                  value={selectedSkillId}
                  onChange={(e) => onSelectSkillId(e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="">Personal OS Orchestrator (Built-in Default)</option>
                  {activeSkills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} (/{s.slug})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {selectedSkill && (
              <span className="rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-200">
                Custom Skill Loaded
              </span>
            )}
          </div>

          {/* 1-Click Orchestration Playbooks */}
          <div className="grid gap-2 sm:grid-cols-2">
            {QUICK_PLAYBOOKS.map(({ id, label, prompt, icon: Icon }) => (
              <button
                key={id}
                type="button"
                disabled={running}
                onClick={() => void onRunPrompt(prompt)}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-left text-xs font-medium text-slate-200 transition hover:border-sky-500/40 hover:bg-slate-900 disabled:opacity-50"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {/* Conversation Stream */}
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            className="scrollbar-thin max-h-[470px] min-h-[260px] flex-1 space-y-4 overflow-y-auto rounded-xl border border-slate-800/80 bg-slate-950/60 p-4"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                <Bot className="h-8 w-8 text-sky-400" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-white">
                  Your Personal OS Assistant is ready
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  Pick a playbook above or ask a question below. I will analyze your 3 synced Google accounts, open reminders, recovery score, and Future Goals—then propose ready-to-run actions you approve with one click.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <article
                  key={msg.id}
                  className={`space-y-2.5 rounded-xl p-3.5 text-xs ${
                    msg.role === 'user'
                      ? 'ml-6 border border-sky-500/30 bg-sky-500/10 text-sky-50'
                      : 'mr-2 border border-slate-800 bg-slate-900/90 text-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span className="font-semibold text-slate-200">
                      {msg.role === 'user' ? 'You' : 'Personal OS Assistant'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msg.skillLabel && (
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          /{msg.skillLabel}
                        </span>
                      )}
                      {msg.mode && (
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {msg.mode === 'gemini' ? 'Live AI' : 'Orchestration Engine'}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                  {/* Proposed Executable Actions */}
                  {msg.proposedActions && msg.proposedActions.length > 0 && (
                    <div className="space-y-2 border-t border-slate-800 pt-3">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                        Proposed Actions (Click to Review &amp; Run)
                      </p>
                      <ul className="space-y-2">
                        {msg.proposedActions.map((act) => {
                          const meta = ACTION_META[act.kind];
                          const Icon = meta.icon;
                          const done = Boolean(executedActionIds[act.id]);
                          const slotAcc = act.slot
                            ? accounts.find((a) => a.slot === act.slot)
                            : null;
                          return (
                            <li
                              key={act.id}
                              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 p-3"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                                  >
                                    <Icon className="h-3 w-3" aria-hidden="true" />
                                    {meta.label}
                                  </span>
                                  {act.slot && (
                                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                                      Slot {act.slot} ({slotLabels[act.slot]}
                                      {slotAcc?.email ? ` • ${slotAcc.email}` : ''})
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-white">{act.label}</p>
                                <p className="text-[11px] text-slate-400">{act.reason}</p>
                              </div>

                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                {act.kind === 'create_gmail_draft' && (
                                  <a
                                    href={buildGmailComposeUrl({
                                      to: act.payload.to,
                                      subject: act.payload.subject,
                                      body: act.payload.body,
                                    })}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    <span>Gmail Web</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  disabled={done}
                                  onClick={() => onRequestExecuteAction(act)}
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
                                    done
                                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                      : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                  }`}
                                >
                                  {done ? (
                                    <>
                                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Executed</span>
                                    </>
                                  ) : (
                                    <>
                                      <Play className="h-3 w-3" aria-hidden="true" />
                                      <span>Review &amp; Run</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          {/* Prompt Composer */}
          <form onSubmit={handleSubmitPrompt} className="space-y-2">
            <label htmlFor={promptInputId} className="visually-hidden">
              Ask your Personal OS Assistant
            </label>
            <div className="flex gap-2">
              <input
                id={promptInputId}
                type="text"
                maxLength={2000}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Ask: 'Plan my day around my conflicts and top goal' or 'Draft replies for urgent emails'..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={running || !promptInput.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{running ? 'Running...' : 'Run'}</span>
              </button>
            </div>
            {running && (
              <div role="progressbar" aria-label="Running assistant orchestration" className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-400" />
              </div>
            )}
          </form>
        </section>

        {/* RIGHT (5 cols): Free Windows, Safe Gmail Draft Composer, Auto-Sync Pulse */}
        <div className="space-y-5 lg:col-span-5">
          {/* 1. Conflict-Free Windows Across All 3 Accounts */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Clock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Conflict-Free Windows (All 3 Accounts)</span>
              </h3>
              <div className="flex items-center gap-1.5">
                <label htmlFor={bookSlotId} className="text-[11px] text-slate-400">
                  Book on:
                </label>
                <select
                  id={bookSlotId}
                  value={bookSlot}
                  onChange={(e) => setBookSlot(Number(e.target.value) as AccountSlot)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white"
                >
                  {([1, 2, 3] as AccountSlot[]).map((s) => (
                    <option key={s} value={s}>
                      Slot {s} ({slotLabels[s]})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Computed by merging busy intervals across Slots 1–3 (07:00–21:00). Book a Focus Block{topGoal ? ` for "${topGoal.title}"` : ''} or Workout in one click.
            </p>

            {freeWindows.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {freeWindows.slice(0, 4).map((w) => (
                  <li
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{w.timeRangeLabel}</p>
                      <p className="text-[11px] text-emerald-300">
                        {w.durationMinutes} min open across all calendars
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onQuickBookWindow(w, 'goal', bookSlot)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                      >
                        <Target className="h-3 w-3" aria-hidden="true" />
                        <span>Goal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onQuickBookWindow(w, 'workout', bookSlot)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <HeartPulse className="h-3 w-3" aria-hidden="true" />
                        <span>Workout</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-slate-800 p-3 text-xs text-slate-400">
                No remaining 30+ minute windows found in today/tomorrow’s 07:00–21:00 range.
              </p>
            )}
          </section>

          {/* 2. Real-Time Auto-Sync Pulse & Meeting Alerts */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Zap className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Live Auto-Sync Pulse &amp; Alerts</span>
              </h3>
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                {connectedCount}/3 Live Sessions
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Silently refreshes active account slots while this tab is visible (pauses automatically in background tabs to save battery).
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {([0, 10, 12, 15] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={autoSyncMinutes === mins}
                  onClick={() => onChangeAutoSyncMinutes(mins)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    autoSyncMinutes === mins
                      ? 'bg-[#d8a84e]/20 text-[#f4dfb4] ring-1 ring-[#d8a84e]/45'
                      : 'border border-white/[0.1] bg-[#0e0e11] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mins === 0 ? 'Manual Only' : `Every ${mins} min`}
                </button>
              ))}
              <button
                type="button"
                disabled={autoSyncing || connectedCount === 0}
                onClick={() => void onSyncAllConnectedNow()}
                className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${autoSyncing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{autoSyncing ? 'Syncing...' : 'Pulse Now'}</span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px]">
              <span className="text-slate-400">
                {lastAutoSyncAt
                  ? `Last pulse: ${new Date(lastAutoSyncAt).toLocaleTimeString()}`
                  : 'Connect 1+ slots in 3-Account Hub to enable silent pulses.'}
              </span>
              <button
                type="button"
                disabled={notificationPermission === 'unsupported'}
                aria-pressed={notificationsEnabled}
                onClick={() => void onToggleNotifications()}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 font-medium transition disabled:opacity-50 ${
                  notificationsEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Bell className="h-3 w-3" aria-hidden="true" />
                <span>
                  {notificationPermission === 'unsupported'
                    ? 'Alerts Unsupported'
                    : notificationsEnabled
                      ? 'Meet Alerts On'
                      : 'Enable Meet Alerts'}
                </span>
              </button>
            </div>
          </section>

          {/* 3. Safe 3-Account Gmail Draft Composer */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Mail className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Safe Gmail Draft Composer</span>
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Saves a draft inside any of your 3 Gmail accounts for final review—never auto-sends.
            </p>

            <form onSubmit={handleDraftSubmit} className="mt-3 space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor={draftSlotId} className="block text-[11px] font-medium text-slate-300">
                    Account Slot
                  </label>
                  <select
                    id={draftSlotId}
                    value={draftSlot}
                    onChange={(e) => setDraftSlot(Number(e.target.value) as AccountSlot)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    {([1, 2, 3] as AccountSlot[]).map((s) => {
                      const acc = accounts.find((a) => a.slot === s);
                      return (
                        <option key={s} value={s}>
                          Slot {s} ({slotLabels[s]}{acc?.email ? ` • ${acc.email}` : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor={draftToId} className="block text-[11px] font-medium text-slate-300">
                    Recipient Email
                  </label>
                  <input
                    id={draftToId}
                    type="email"
                    autoComplete="email"
                    value={draftTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                    placeholder="colleague@example.com"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={draftSubjectId} className="block text-[11px] font-medium text-slate-300">
                  Subject
                </label>
                <input
                  id={draftSubjectId}
                  type="text"
                  maxLength={240}
                  required
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  placeholder="Quick follow-up on tomorrow's sync"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                />
              </div>

              <div>
                <label htmlFor={draftBodyId} className="block text-[11px] font-medium text-slate-300">
                  Draft Message
                </label>
                <textarea
                  id={draftBodyId}
                  rows={3}
                  maxLength={3000}
                  required
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="Write your draft note..."
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href={buildGmailComposeUrl({
                    to: draftTo,
                    subject: draftSubject,
                    body: draftBody,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-sky-300"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>Open in Gmail Web</span>
                </a>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Review &amp; Save Draft</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
