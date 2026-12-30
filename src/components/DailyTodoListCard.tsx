import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRightCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  ListTodo,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  formatFriendlyTodoDate,
  getLocalDateISO,
  partitionDailyTodos,
} from '../services/dailyTodos';
import type { PriorityLevel, Reminder } from '../types';

interface DailyTodoListCardProps {
  reminders: Reminder[];
  signedIn: boolean;
  onAddDailyTodo: (title: string, priority: PriorityLevel) => Promise<boolean>;
  onToggleTodo: (reminder: Reminder) => Promise<void>;
  onDeleteTodo: (reminder: Reminder) => Promise<void>;
  onCarryOverBatch: (keepIds: string[], deleteIds: string[]) => Promise<void>;
  onSimulateYesterdayTask?: (reminder: Reminder) => Promise<void>;
}

export function DailyTodoListCard({
  reminders,
  signedIn,
  onAddDailyTodo,
  onToggleTodo,
  onDeleteTodo,
  onCarryOverBatch,
  onSimulateYesterdayTask,
}: DailyTodoListCardProps) {
  const [todayIso, setTodayIso] = useState<string>(() => getLocalDateISO());
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('medium');
  const [submitting, setSubmitting] = useState(false);
  const [resolvingCarryOver, setResolvingCarryOver] = useState(false);

  // Track which unfinished previous-day tasks are checked to KEEP for today
  const [selectedToKeep, setSelectedToKeep] = useState<Record<string, boolean>>({});

  // Re-check local date every minute so midnight rollover automatically triggers the carry-over prompt!
  useEffect(() => {
    const id = window.setInterval(() => {
      const latest = getLocalDateISO();
      setTodayIso((prev) => (prev === latest ? prev : latest));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const partition = useMemo(
    () => partitionDailyTodos(reminders, todayIso),
    [reminders, todayIso]
  );

  // Default every newly detected previous-day unfinished task to checked ("Keep") so the user can toggle individually
  useEffect(() => {
    if (partition.pendingCarryOverTodos.length === 0) return;
    setSelectedToKeep((prev) => {
      const next: Record<string, boolean> = {};
      for (const item of partition.pendingCarryOverTodos) {
        next[item.reminder.id] = prev[item.reminder.id] ?? true;
      }
      return next;
    });
  }, [partition.pendingCarryOverTodos]);

  const keepCount = partition.pendingCarryOverTodos.filter(
    (t) => selectedToKeep[t.reminder.id] !== false
  ).length;
  const deleteCount = partition.pendingCarryOverTodos.length - keepCount;

  const completionPct =
    partition.totalTodayCount > 0
      ? Math.round((partition.completedTodayCount / partition.totalTodayCount) * 100)
      : 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onAddDailyTodo(clean, newPriority);
      if (ok) setNewTitle('');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApplySelection() {
    if (resolvingCarryOver || partition.pendingCarryOverTodos.length === 0) return;
    const keepIds: string[] = [];
    const deleteIds: string[] = [];
    for (const item of partition.pendingCarryOverTodos) {
      if (selectedToKeep[item.reminder.id] !== false) {
        keepIds.push(item.reminder.id);
      } else {
        deleteIds.push(item.reminder.id);
      }
    }
    setResolvingCarryOver(true);
    try {
      await onCarryOverBatch(keepIds, deleteIds);
    } finally {
      setResolvingCarryOver(false);
    }
  }

  async function handleKeepSingle(id: string) {
    if (resolvingCarryOver) return;
    setResolvingCarryOver(true);
    try {
      await onCarryOverBatch([id], []);
    } finally {
      setResolvingCarryOver(false);
    }
  }

  async function handleDeleteSingleCarryOver(id: string) {
    if (resolvingCarryOver) return;
    setResolvingCarryOver(true);
    try {
      await onCarryOverBatch([], [id]);
    } finally {
      setResolvingCarryOver(false);
    }
  }

  const firstOpenToday = partition.todayTodos.find((t) => !t.reminder.completed);

  return (
    <section
      aria-label="Daily To-Do List with Next-Day Carry-Over"
      className="atelier-surface space-y-5 rounded-2xl p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
              Daily Execution Ledger • {todayIso}
            </p>
          </div>
          <h2 className="text-lg font-medium text-slate-100">
            Today&rsquo;s To-Do List
          </h2>
          <p className="text-xs text-slate-400">
            Add today&rsquo;s tasks. Any unfinished items automatically prompt you the next morning so you can selectively keep or delete each one.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="atelier-mono rounded-full border border-white/[0.1] bg-[#0e0e11] px-3 py-1 text-xs font-semibold text-slate-200">
            {partition.completedTodayCount}/{partition.totalTodayCount} Done ({completionPct}%)
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <progress
        className="os-progress"
        value={partition.completedTodayCount}
        max={Math.max(1, partition.totalTodayCount)}
        aria-label="Today's to-do completion progress"
      />

      {/* ================================================================= */}
      {/* NEXT-DAY UNFINISHED TASK CARRY-OVER REVIEW BANNER                 */}
      {/* ================================================================= */}
      {partition.pendingCarryOverTodos.length > 0 && (
        <div
          role="region"
          aria-label="Unfinished tasks from previous day"
          className="space-y-3.5 rounded-2xl border border-[#d8a84e]/45 bg-[#d8a84e]/[0.07] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#f4dfb4]">
                <CalendarClock className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
                <span>
                  Morning Rollover Check • {partition.pendingCarryOverTodos.length} Unfinished Task
                  {partition.pendingCarryOverTodos.length === 1 ? '' : 's'}
                </span>
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                Choose which unfinished task(s) from earlier days to <strong className="text-slate-100">Keep for Today</strong> and which to <strong className="text-rose-300">Delete</strong>. Check only the ones you want to keep—or use the quick buttons on each row.
              </p>
            </div>
          </div>

          <ul className="space-y-2">
            {partition.pendingCarryOverTodos.map((item) => {
              const checked = selectedToKeep[item.reminder.id] !== false;
              return (
                <li
                  key={item.reminder.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#0e0e11]/90 px-3.5 py-2.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedToKeep((prev) => ({
                          ...prev,
                          [item.reminder.id]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 shrink-0 accent-[#d8a84e]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {item.reminder.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        From {formatFriendlyTodoDate(item.todoDate, todayIso)} •{' '}
                        <span className={checked ? 'text-emerald-300' : 'text-rose-300'}>
                          {checked ? 'Will Keep for Today' : 'Marked for Delete'}
                        </span>
                      </p>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resolvingCarryOver}
                      onClick={() => void handleKeepSingle(item.reminder.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <ArrowRightCircle className="h-3 w-3" aria-hidden="true" />
                      <span>Keep</span>
                    </button>
                    <button
                      type="button"
                      disabled={resolvingCarryOver}
                      onClick={() => void handleDeleteSingleCarryOver(item.reminder.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
            <button
              type="button"
              disabled={resolvingCarryOver}
              onClick={() => void handleApplySelection()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {resolvingCarryOver
                  ? 'Applying...'
                  : `Apply Selection (Keep ${keepCount} · Delete ${deleteCount})`}
              </span>
            </button>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={resolvingCarryOver}
                onClick={() =>
                  void onCarryOverBatch(
                    partition.pendingCarryOverTodos.map((t) => t.reminder.id),
                    []
                  )
                }
                className="cursor-pointer rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-50"
              >
                Keep All
              </button>
              <button
                type="button"
                disabled={resolvingCarryOver}
                onClick={() =>
                  void onCarryOverBatch(
                    [],
                    partition.pendingCarryOverTodos.map((t) => t.reminder.id)
                  )
                }
                className="cursor-pointer rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Today's To-Do Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add a task to today's To-Do list (e.g. Finish PTE mock test, Call client)..."
          aria-label="New daily to-do task"
          maxLength={220}
          className="flex-1 rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-[#d8a84e] focus:outline-none"
        />
        <div className="flex gap-2">
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
            aria-label="Daily to-do priority"
            className="rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-2.5 text-xs font-medium text-slate-200"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button
            type="submit"
            disabled={submitting || !newTitle.trim()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-4 py-2.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Adding...' : 'Add To-Do'}</span>
          </button>
        </div>
      </form>

      {/* Today's List */}
      {partition.todayTodos.length === 0 ? (
        <div className="atelier-well rounded-xl px-4 py-5 text-center text-xs text-slate-400">
          {signedIn
            ? 'Your Daily To-Do list for today is clear. Add your top 3–5 wins above!'
            : 'Sign in with Google above so your Daily To-Do list syncs in real time across your PC and Android phone.'}
        </div>
      ) : (
        <ul className="space-y-2">
          {partition.todayTodos.map((item) => {
            const { reminder } = item;
            return (
              <li
                key={reminder.id}
                className="atelier-well flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 transition hover:border-white/[0.16]"
              >
                <button
                  type="button"
                  onClick={() => void onToggleTodo(reminder)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                >
                  {reminder.completed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm ${
                        reminder.completed ? 'text-slate-500 line-through' : 'font-medium text-slate-100'
                      }`}
                    >
                      {reminder.title}
                    </p>
                    {item.carriedFromDate && (
                      <p className="text-[10px] text-[#d8a84e]">
                        Carried over from {item.carriedFromDate}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      reminder.priority === 'high'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : reminder.priority === 'medium'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-white/[0.1] bg-white/[0.04] text-slate-400'
                    }`}
                  >
                    {reminder.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDeleteTodo(reminder)}
                    aria-label={`Delete to-do ${reminder.title}`}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Subtle Preview Helper so the user can immediately verify the next-day Keep/Delete flow */}
      {signedIn && onSimulateYesterdayTask && firstOpenToday && partition.pendingCarryOverTodos.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-500">
          <span>Want to preview tomorrow morning&rsquo;s unfinished-task review right now?</span>
          <button
            type="button"
            onClick={() => void onSimulateYesterdayTask(firstOpenToday.reminder)}
            className="inline-flex cursor-pointer items-center gap-1 text-[#d8a84e] hover:underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Preview Next-Day Prompt</span>
          </button>
        </div>
      )}
    </section>
  );
}
