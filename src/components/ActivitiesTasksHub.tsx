import { useMemo, useState, type FormEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Layers,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  ACTIVITY_PRESETS,
  HORIZON_OPTIONS,
  computeDefaultTargetDate,
  getHorizonOption,
  parseTaskNotes,
  type ActivityPreset,
  type NewTaskInput,
  type TaskHorizon,
} from '../services/taskHorizons';
import type { Goal, PriorityLevel, Reminder, ReminderCategory } from '../types';

interface ActivitiesTasksHubProps {
  reminders: Reminder[];
  goals: Goal[];
  onAddTask: (input: NewTaskInput) => Promise<boolean>;
  onToggleTask: (reminder: Reminder) => Promise<void>;
  onUpdateTaskProgress: (reminder: Reminder, progress: number) => Promise<void>;
  onDeleteTask: (reminder: Reminder) => Promise<void>;
}

function formatDueShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function priorityBadge(p: PriorityLevel): string {
  if (p === 'high') return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  if (p === 'medium') return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
  return 'border-slate-600 bg-slate-800 text-slate-300';
}

export function ActivitiesTasksHub({
  reminders,
  goals,
  onAddTask,
  onToggleTask,
  onUpdateTaskProgress,
  onDeleteTask,
}: ActivitiesTasksHubProps) {
  // Form state
  const [title, setTitle] = useState('');
  const [activityTag, setActivityTag] = useState('');
  const [category, setCategory] = useState<ReminderCategory>('personal');
  const [horizon, setHorizon] = useState<TaskHorizon>('one_time');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [dueLocal, setDueLocal] = useState('');
  const [targetEndDate, setTargetEndDate] = useState('');
  const [initialProgress, setInitialProgress] = useState(0);
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Filter state
  const [filterHorizon, setFilterHorizon] = useState<'all' | TaskHorizon>('all');
  const [filterTag, setFilterTag] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(true);

  const enriched = useMemo(
    () =>
      reminders.map((reminder) => ({
        reminder,
        meta: parseTaskNotes(reminder.notes, reminder.completed),
      })),
    [reminders]
  );

  const horizonCounts = useMemo(() => {
    const counts: Record<'all' | TaskHorizon, number> = {
      all: enriched.length,
      one_time: 0,
      week: 0,
      month: 0,
      multi_month: 0,
    };
    for (const entry of enriched) {
      counts[entry.meta.horizon] += 1;
    }
    return counts;
  }, [enriched]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const entry of enriched) {
      if (entry.meta.activityTag) set.add(entry.meta.activityTag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [enriched]);

  const activeCount = useMemo(
    () => reminders.filter((r) => !r.completed).length,
    [reminders]
  );
  const multiPeriodEntries = useMemo(
    () => enriched.filter((e) => e.meta.horizon !== 'one_time' && !e.reminder.completed),
    [enriched]
  );
  const avgMultiProgress = useMemo(() => {
    if (multiPeriodEntries.length === 0) return 0;
    const sum = multiPeriodEntries.reduce((acc, e) => acc + e.meta.progress, 0);
    return Math.round(sum / multiPeriodEntries.length);
  }, [multiPeriodEntries]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter(({ reminder, meta }) => {
      if (!showCompleted && reminder.completed) return false;
      if (filterHorizon !== 'all' && meta.horizon !== filterHorizon) return false;
      if (filterTag !== 'all' && meta.activityTag !== filterTag) return false;
      if (q) {
        const hay = `${reminder.title} ${meta.activityTag} ${meta.userNotes} ${reminder.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, showCompleted, filterHorizon, filterTag, searchQuery]);

  function applyPreset(preset: ActivityPreset) {
    setSelectedPresetId(preset.id);
    setTitle(preset.suggestedTitle);
    setActivityTag(preset.activityTag);
    setCategory(preset.category);
    setHorizon(preset.horizon);
    setPriority(preset.priority);
    setTargetEndDate(computeDefaultTargetDate(preset.horizon));
    setInitialProgress(0);
    setNotes(preset.defaultNotes);
  }

  function handleHorizonSelect(next: TaskHorizon) {
    setHorizon(next);
    if (next !== 'one_time' && !targetEndDate) {
      setTargetEndDate(computeDefaultTargetDate(next));
    } else if (next === 'one_time' && selectedPresetId === null) {
      setTargetEndDate('');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAddTask({
        title: title.trim(),
        category,
        priority,
        dueAt: dueLocal ? new Date(dueLocal).toISOString() : '',
        linkedGoalId,
        horizon,
        activityTag: activityTag.trim(),
        progress: horizon === 'one_time' ? 0 : initialProgress,
        targetEndDate,
        notes: notes.trim(),
      });
      if (ok) {
        setTitle('');
        setActivityTag('');
        setDueLocal('');
        setTargetEndDate('');
        setInitialProgress(0);
        setLinkedGoalId('');
        setNotes('');
        setSelectedPresetId(null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Personal Activities & Multi-Horizon Tasks
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Track social plans, dinners, Outskill sessions, Wealth Mastery, PTE Exam progress, and any One-Time, Week-Long, Month-Long, or Multi-Month task — add or remove directly anytime.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-slate-300">
            <strong className="text-white">{activeCount}</strong> open
          </span>
          <span className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-slate-300">
            <strong className="text-sky-300">{multiPeriodEntries.length}</strong> multi-day track(s)
          </span>
          {multiPeriodEntries.length > 0 && (
            <span className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-slate-300">
              Avg progress: <strong className="text-emerald-300">{avgMultiProgress}%</strong>
            </span>
          )}
        </div>
      </div>

      {/* 1-Click Personal Activity Quick Presets */}
      <section
        aria-label="Personal activity quick templates"
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">Quick Personal Activity Presets</h3>
          </div>
          <span className="text-xs text-slate-400">
            Tap a preset to prefill the form below, then customize and save
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {ACTIVITY_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            const horizonInfo = getHorizonOption(preset.horizon);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/50'
                    : 'border-slate-700/80 bg-slate-950/70 text-slate-200 hover:border-sky-500/40 hover:bg-slate-900'
                }`}
              >
                <span>{preset.label}</span>
                <span className="rounded-md bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300">
                  {horizonInfo.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Add Task / Activity Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Add Personal Activity or Task</h3>
          <span className="text-xs text-slate-400">Synced live to Firestore & mobile PWA</span>
        </div>

        {/* Duration Horizon Selector */}
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-slate-300">Task Duration Horizon</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {HORIZON_OPTIONS.map((opt) => {
              const selected = horizon === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleHorizonSelect(opt.id)}
                  aria-pressed={selected}
                  className={`flex cursor-pointer flex-col items-start rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-sky-400 bg-sky-500/15 text-white ring-1 ring-sky-400/40'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="studio-field space-y-1 md:col-span-2">
            <label htmlFor="task-title" className="text-xs font-medium text-slate-300">
              Activity / Task Title
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Dinner with friends, Outskill Session #4, PTE Mock Test #3..."
              maxLength={240}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="task-activity-tag" className="text-xs font-medium text-slate-300">
              Activity Tag (customizable)
            </label>
            <input
              id="task-activity-tag"
              type="text"
              value={activityTag}
              onChange={(e) => setActivityTag(e.target.value)}
              placeholder="e.g., Social Gathering, Dinner, Wealth Mastery, PTE Exam Preparation"
              maxLength={60}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="task-category" className="text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                id="task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="personal">Personal</option>
                <option value="work">Work</option>
                <option value="health">Health & Fitness</option>
                <option value="goal">Learning & Goals</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="task-priority" className="text-xs font-medium text-slate-300">
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="task-due" className="text-xs font-medium text-slate-300">
              Next Reminder Date & Time (optional)
            </label>
            <input
              id="task-due"
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="task-end-date" className="text-xs font-medium text-slate-300">
              Target Finish Date (for Week / Month / Multi-Month)
            </label>
            <input
              id="task-end-date"
              type="date"
              value={targetEndDate}
              onChange={(e) => setTargetEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="task-goal-link" className="text-xs font-medium text-slate-300">
              Link to Future Goal (optional)
            </label>
            <select
              id="task-goal-link"
              value={linkedGoalId}
              onChange={(e) => setLinkedGoalId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="">No linked goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>

          {horizon !== 'one_time' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="task-initial-progress" className="font-medium text-slate-300">
                  Starting Progress
                </label>
                <span className="font-semibold text-sky-300">{initialProgress}%</span>
              </div>
              <input
                id="task-initial-progress"
                type="range"
                min={0}
                max={100}
                step={5}
                value={initialProgress}
                aria-valuetext={`${initialProgress}% complete`}
                onChange={(e) => setInitialProgress(Number(e.target.value))}
                className="os-range w-full"
              />
            </div>
          )}

          <div className="space-y-1 md:col-span-2">
            <label htmlFor="task-notes" className="text-xs font-medium text-slate-300">
              Notes / Milestones (optional)
            </label>
            <input
              id="task-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Location, syllabus link, target score (e.g., PTE 79+), or checklist..."
              maxLength={700}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Saving...' : 'Add Activity / Task'}</span>
        </button>
      </form>

      {/* Filters & Search Bar */}
      <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterHorizon('all')}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              filterHorizon === 'all'
                ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            All ({horizonCounts.all})
          </button>
          {HORIZON_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterHorizon(opt.id)}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                filterHorizon === opt.id
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.shortLabel} ({horizonCounts[opt.id]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, PTE, Outskill, Wealth Mastery..."
              aria-label="Search activities and tasks"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {availableTags.length > 0 && (
            <select
              value={filterTag}
              onChange={(e) => setFilterTag(e.target.value)}
              aria-label="Filter by activity tag"
              className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              <option value="all">All Activity Tags</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="accent-sky-500"
            />
            <span>Show completed</span>
          </label>
        </div>
      </div>

      {/* Task & Activity List */}
      <div className="space-y-3">
        {visibleEntries.map(({ reminder: r, meta }) => {
          const linked = goals.find((g) => g.id === r.linkedGoalId);
          const horizonOpt = getHorizonOption(meta.horizon);
          const showProgress = meta.horizon !== 'one_time' || meta.progress > 0;

          return (
            <article
              key={r.id}
              className={`rounded-2xl border p-4 transition ${
                r.completed
                  ? 'border-slate-800/50 bg-slate-900/35 opacity-70'
                  : 'border-slate-800 bg-slate-900/75'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void onToggleTask(r)}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
                >
                  {r.completed ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={`text-sm font-semibold ${
                          r.completed ? 'text-slate-400 line-through' : 'text-white'
                        }`}
                      >
                        {r.title}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${horizonOpt.badgeClass}`}
                      >
                        <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                        {horizonOpt.shortLabel}
                      </span>
                      {meta.activityTag && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                          {meta.activityTag}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                      <span className="capitalize">{r.category}</span>
                      {r.dueAt && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Clock className="h-3 w-3 text-sky-400" aria-hidden="true" />
                          Remind: {formatDueShort(r.dueAt)}
                        </span>
                      )}
                      {meta.targetEndDate && (
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Calendar className="h-3 w-3 text-amber-400" aria-hidden="true" />
                          Target: {meta.targetEndDate}
                        </span>
                      )}
                      {linked && <span className="text-sky-400">→ {linked.title}</span>}
                    </div>

                    {meta.userNotes && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                        {meta.userNotes}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${priorityBadge(
                      r.priority
                    )}`}
                  >
                    {r.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(r)}
                    aria-label={`Remove ${r.title}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Remove</span>
                  </button>
                </div>
              </div>

              {showProgress && (
                <div className="mt-3.5 space-y-2 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-300">Track Progress</span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sky-300">{meta.progress}%</span>
                      {!r.completed && meta.progress < 100 && (
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateTaskProgress(r, Math.min(100, meta.progress + 10))
                          }
                          className="cursor-pointer rounded-md border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
                        >
                          +10%
                        </button>
                      )}
                    </div>
                  </div>
                  <progress
                    max={100}
                    value={meta.progress}
                    aria-label={`Completion progress for ${r.title}`}
                    className="os-progress w-full"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={meta.progress}
                    aria-label={`Adjust progress percentage for ${r.title}`}
                    aria-valuetext={`${meta.progress}% complete`}
                    onChange={(e) => void onUpdateTaskProgress(r, Number(e.target.value))}
                    className="os-range w-full"
                  />
                </div>
              )}
            </article>
          );
        })}

        {visibleEntries.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-800 px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-300">
              {reminders.length === 0
                ? 'No personal activities or tasks yet.'
                : 'No tasks match the selected horizon or filter.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tap one of the presets above (Social Gathering, Dinner, Outskill, Wealth Mastery, or PTE Exam Prep) or add your own One-Time, Week-Long, Month-Long, or Multi-Month task.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
