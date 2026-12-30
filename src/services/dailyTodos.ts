import type { Reminder } from '../types';

export interface DailyTodoMeta {
  isDailyTodo: boolean;
  todoDate: string; // Local calendar date YYYY-MM-DD
  carriedFromDate?: string;
  userNotes: string;
}

export interface DailyTodoItem {
  reminder: Reminder;
  todoDate: string;
  carriedFromDate?: string;
  userNotes: string;
}

export interface DailyTodoPartition {
  todayDate: string;
  todayTodos: DailyTodoItem[];
  pendingCarryOverTodos: DailyTodoItem[];
  completedTodayCount: number;
  totalTodayCount: number;
}

const TODO_META_PREFIX = '<!-- todo-json:';
const TODO_META_REGEX = /^<!--\s*todo-json:(\{[\s\S]*?\})\s*-->\n?/;
const MAX_FIRESTORE_NOTES_LEN = 1000;

/**
 * Returns local calendar date in YYYY-MM-DD format (so midnight rollover matches the user's clock, not UTC).
 */
export function getLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getOffsetLocalDateISO(daysOffset: number, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset);
  return getLocalDateISO(d);
}

export function parseDailyTodo(reminder: Reminder): DailyTodoMeta {
  const raw = typeof reminder.notes === 'string' ? reminder.notes : '';
  const match = raw.match(TODO_META_REGEX);
  if (!match) {
    return {
      isDailyTodo: false,
      todoDate: '',
      userNotes: raw.trim(),
    };
  }
  try {
    const parsed = JSON.parse(match[1]) as Record<string, unknown>;
    if (parsed.kind !== 'daily_todo') {
      return { isDailyTodo: false, todoDate: '', userNotes: raw.trim() };
    }
    const todoDate =
      typeof parsed.todoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.todoDate)
        ? parsed.todoDate
        : getLocalDateISO(new Date(reminder.createdAt || Date.now()));
    const carriedFromDate =
      typeof parsed.carriedFromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.carriedFromDate)
        ? parsed.carriedFromDate
        : undefined;
    const userNotes = raw.slice(match[0].length).trim();
    return {
      isDailyTodo: true,
      todoDate,
      carriedFromDate,
      userNotes,
    };
  } catch {
    return { isDailyTodo: false, todoDate: '', userNotes: raw.trim() };
  }
}

/**
 * Encodes Daily To-Do metadata inside reminder.notes while honoring the 1000-char Firestore rule bound.
 */
export function encodeDailyTodoNotes(
  todoDate: string,
  userNotes = '',
  carriedFromDate?: string
): string {
  const payload: Record<string, string> = {
    kind: 'daily_todo',
    todoDate,
  };
  if (carriedFromDate && /^\d{4}-\d{2}-\d{2}$/.test(carriedFromDate)) {
    payload.carriedFromDate = carriedFromDate;
  }
  const header = `${TODO_META_PREFIX}${JSON.stringify(payload)} -->`;
  const clean = userNotes.trim();
  if (!clean) return header.slice(0, MAX_FIRESTORE_NOTES_LEN);
  const remaining = Math.max(0, MAX_FIRESTORE_NOTES_LEN - header.length - 1);
  return `${header}\n${clean.slice(0, remaining)}`;
}

/**
 * Splits Daily To-Do reminders into:
 * - todayTodos: items assigned to today (or future)
 * - pendingCarryOverTodos: UNFINISHED items from any earlier day (< todayIso),
 *   so the next morning the user is automatically asked which unfinished tasks to Keep for Today or Delete.
 */
export function partitionDailyTodos(
  reminders: Reminder[],
  todayIso: string = getLocalDateISO()
): DailyTodoPartition {
  const todayTodos: DailyTodoItem[] = [];
  const pendingCarryOverTodos: DailyTodoItem[] = [];

  for (const reminder of reminders) {
    const meta = parseDailyTodo(reminder);
    if (!meta.isDailyTodo) continue;

    const item: DailyTodoItem = {
      reminder,
      todoDate: meta.todoDate,
      carriedFromDate: meta.carriedFromDate,
      userNotes: meta.userNotes,
    };

    if (meta.todoDate < todayIso) {
      // Only unfinished prior-day tasks trigger the next-day Keep/Delete review prompt
      if (!reminder.completed) {
        pendingCarryOverTodos.push(item);
      }
    } else {
      todayTodos.push(item);
    }
  }

  // Sort open tasks first, then high -> medium -> low priority
  const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  todayTodos.sort((a, b) => {
    if (a.reminder.completed !== b.reminder.completed) {
      return a.reminder.completed ? 1 : -1;
    }
    return (rank[a.reminder.priority] ?? 1) - (rank[b.reminder.priority] ?? 1);
  });

  pendingCarryOverTodos.sort((a, b) => a.todoDate.localeCompare(b.todoDate));

  const completedTodayCount = todayTodos.filter((t) => t.reminder.completed).length;

  return {
    todayDate: todayIso,
    todayTodos,
    pendingCarryOverTodos,
    completedTodayCount,
    totalTodayCount: todayTodos.length,
  };
}

export function formatFriendlyTodoDate(isoDate: string, todayIso: string = getLocalDateISO()): string {
  if (isoDate === todayIso) return 'Today';
  const yesterdayIso = getOffsetLocalDateISO(-1);
  if (isoDate === yesterdayIso) return 'Yesterday';
  return isoDate;
}
