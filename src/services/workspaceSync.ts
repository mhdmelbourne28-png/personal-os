import type {
  AccountSlot,
  FreeTimeWindow,
  PriorityLevel,
  ScheduleConflict,
  WorkspaceItem,
} from '../types';
import {
  clearSlotAccessToken,
  fetchSlotWorkspaceApi,
  getSlotAccessToken,
  setSlotAccessToken,
} from './googleAuth';

export interface SyncedSlotResult {
  email: string;
  unreadCount: number;
  upcomingEventsCount: number;
  recentFilesCount: number;
  items: Omit<WorkspaceItem, 'id' | 'ownerId'>[];
  warnings: string[];
}

interface GmailListResponse {
  messages?: Array<{ id: string; threadId: string }>;
  resultSizeEstimate?: number;
}

interface GmailLabelResponse {
  id?: string;
  messagesTotal?: number;
  messagesUnread?: number;
  threadsTotal?: number;
  threadsUnread?: number;
}

interface GmailMessageResponse {
  id: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: {
    headers?: Array<{ name: string; value: string }>;
  };
}

interface CalendarEventsResponse {
  items?: Array<{
    id: string;
    summary?: string;
    description?: string;
    htmlLink?: string;
    hangoutLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  }>;
}

interface DriveFilesResponse {
  files?: Array<{
    id: string;
    name?: string;
    mimeType?: string;
    modifiedTime?: string;
    webViewLink?: string;
  }>;
}

interface TasksListResponse {
  items?: Array<{
    id: string;
    title?: string;
    notes?: string;
    due?: string;
    status?: string;
    selfLink?: string;
  }>;
}

function getHeader(msg: GmailMessageResponse, name: string): string {
  return (
    msg.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || ''
  );
}

function inferPriority(text: string): PriorityLevel {
  const lower = text.toLowerCase();
  if (/(urgent|asap|action required|deadline|invoice|interview|overdue|critical)/.test(lower)) {
    return 'high';
  }
  if (/(review|meeting|sync|update|follow up|reminder|schedule)/.test(lower)) {
    return 'medium';
  }
  return 'low';
}

function friendlyMime(mime = ''): string {
  if (mime.includes('document')) return 'Google Doc';
  if (mime.includes('spreadsheet')) return 'Google Sheet';
  if (mime.includes('presentation')) return 'Google Slides';
  if (mime.includes('folder')) return 'Drive Folder';
  if (mime.includes('pdf')) return 'PDF';
  return 'Drive File';
}

function safeHttpsUrl(raw?: string, maxLen = 1000): string {
  if (!raw || raw.length > maxLen) return '';
  return /^https:\/\/[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(\/.*)?$/.test(
    raw
  )
    ? raw
    : '';
}

function safeExternalId(raw?: string, fallback = 'item'): string {
  return (raw || fallback).slice(0, 256);
}

export function buildAccountGmailMessageUrl(email: string, messageId: string): string {
  return safeHttpsUrl(
    `https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#inbox/${encodeURIComponent(messageId)}`
  );
}

export async function syncWorkspaceSlot(
  slot: AccountSlot,
  label: string,
  options: { forceAccountPicker?: boolean; interactive?: boolean; loginHint?: string } = {}
): Promise<SyncedSlotResult> {
  const interactive = options.interactive ?? true;
  const token = await getSlotAccessToken(slot, {
    interactive,
    forceAccountPicker: options.forceAccountPicker,
    prompt: options.forceAccountPicker ? 'select_account' : undefined,
    loginHint: options.loginHint,
  });

  // Identify which Google account authorized this slot
  const userInfo = await fetchSlotWorkspaceApi<{ email?: string }>(
    slot,
    'https://www.googleapis.com/oauth2/v3/userinfo',
    {},
    { interactive: false }
  );
  const email = userInfo.email || `account-${slot}@gmail.com`;
  setSlotAccessToken(slot, token, 3599, email);

  const nowIso = new Date().toISOString();
  const timeMin = encodeURIComponent(nowIso);
  const items: Omit<WorkspaceItem, 'id' | 'ownerId'>[] = [];

  // Run Gmail INBOX label count, newest UNREAD inbox messages, recent inbox fallback,
  // Calendar, Drive, and Tasks reads in parallel for speed & accuracy.
  const [gmailLabelRes, gmailUnreadRes, gmailRecentRes, calRes, driveRes, tasksRes] =
    await Promise.allSettled([
      fetchSlotWorkspaceApi<GmailLabelResponse>(
        slot,
        'https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX',
        {},
        { interactive: false }
      ),
      fetchSlotWorkspaceApi<GmailListResponse>(
        slot,
        'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=15&q=in%3Ainbox%20is%3Aunread',
        {},
        { interactive: false }
      ),
      fetchSlotWorkspaceApi<GmailListResponse>(
        slot,
        'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=in%3Ainbox',
        {},
        { interactive: false }
      ),
      fetchSlotWorkspaceApi<CalendarEventsResponse>(
        slot,
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=10&timeMin=${timeMin}`,
        {},
        { interactive: false }
      ),
      fetchSlotWorkspaceApi<DriveFilesResponse>(
        slot,
        'https://www.googleapis.com/drive/v3/files?pageSize=6&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=trashed%3Dfalse',
        {},
        { interactive: false }
      ),
      fetchSlotWorkspaceApi<TasksListResponse>(
        slot,
        'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=false&maxResults=8',
        {},
        { interactive: false }
      ),
    ]);

  const warnings: string[] = [];
  const describeErr = (reason: unknown): string => {
    const raw = reason instanceof Error ? reason.message : String(reason);
    if (/SERVICE_DISABLED|has not been used|not enabled/i.test(raw)) {
      return 'API disabled in your OAuth project (enable it in APIs & Services -> Library)';
    }
    if (/insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(raw)) {
      return 'Permission checkbox was unchecked during Google sign-in — click Switch Account and allow all';
    }
    return raw.slice(0, 180);
  };

  if (gmailUnreadRes.status === 'rejected' && gmailRecentRes.status === 'rejected') {
    warnings.push(`Gmail: ${describeErr(gmailUnreadRes.reason)}`);
  } else if (gmailLabelRes.status === 'rejected') {
    warnings.push(`Gmail Label Count: ${describeErr(gmailLabelRes.reason)}`);
  }
  if (calRes.status === 'rejected') warnings.push(`Calendar: ${describeErr(calRes.reason)}`);
  if (driveRes.status === 'rejected') warnings.push(`Drive: ${describeErr(driveRes.reason)}`);
  if (tasksRes.status === 'rejected') warnings.push(`Tasks: ${describeErr(tasksRes.reason)}`);

  // Merge newest UNREAD messages first + recent inbox messages (deduplicated, up to 15 emails/slot)
  const mergedMessageIds: string[] = [];
  const seenIds = new Set<string>();
  const appendIds = (list?: Array<{ id: string }>) => {
    if (!list) return;
    for (const m of list) {
      if (m.id && !seenIds.has(m.id) && mergedMessageIds.length < 15) {
        seenIds.add(m.id);
        mergedMessageIds.push(m.id);
      }
    }
  };
  if (gmailUnreadRes.status === 'fulfilled') appendIds(gmailUnreadRes.value.messages);
  if (gmailRecentRes.status === 'fulfilled') appendIds(gmailRecentRes.value.messages);

  let fetchedUnreadCount = 0;
  if (mergedMessageIds.length > 0) {
    const detailResults = await Promise.allSettled(
      mergedMessageIds.map((id) =>
        fetchSlotWorkspaceApi<GmailMessageResponse>(
          slot,
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          {},
          { interactive: false }
        )
      )
    );
    for (const detail of detailResults) {
      if (detail.status !== 'fulfilled') continue;
      const msg = detail.value;
      const subject = getHeader(msg, 'Subject') || '(No subject)';
      const from = getHeader(msg, 'From') || 'Unknown sender';
      const isUnread = Boolean(msg.labelIds?.includes('UNREAD'));
      if (isUnread) fetchedUnreadCount += 1;

      const internalMs = msg.internalDate ? Number(msg.internalDate) : Number.NaN;
      const receivedIso =
        Number.isFinite(internalMs) && internalMs > 0
          ? new Date(internalMs).toISOString()
          : '';

      items.push({
        accountSlot: slot,
        accountLabel: label,
        accountEmail: email,
        kind: 'email',
        externalId: safeExternalId(msg.id, `mail-${items.length}`),
        title: subject.slice(0, 290),
        subtitle: `${isUnread ? 'Unread • ' : ''}${from}`.slice(0, 480),
        url: buildAccountGmailMessageUrl(email, msg.id),
        ...(receivedIso ? { eventTime: receivedIso } : {}),
        priority: isUnread ? 'high' : inferPriority(`${subject} ${msg.snippet || ''}`),
        status: 'active',
        updatedAt: nowIso,
      });
    }
  }

  // True inbox unread total from Gmail labels/INBOX metadata (clamped safely to Firestore rules max 100,000)
  const labelUnread =
    gmailLabelRes.status === 'fulfilled' && typeof gmailLabelRes.value.messagesUnread === 'number'
      ? gmailLabelRes.value.messagesUnread
      : null;
  const unreadCount = Math.min(
    100000,
    Math.max(0, Math.round(labelUnread !== null ? labelUnread : fetchedUnreadCount))
  );

  let upcomingEventsCount = 0;
  if (calRes.status === 'fulfilled' && calRes.value.items?.length) {
    upcomingEventsCount = calRes.value.items.length;
    for (const ev of calRes.value.items) {
      const startIso = ev.start?.dateTime || ev.start?.date || '';
      const endIso = ev.end?.dateTime || ev.end?.date || '';
      const isMeet = Boolean(ev.hangoutLink);
      items.push({
        accountSlot: slot,
        accountLabel: label,
        accountEmail: email,
        kind: isMeet ? 'meet' : 'event',
        externalId: safeExternalId(ev.id, `event-${items.length}`),
        title: (ev.summary || 'Untitled event').slice(0, 290),
        subtitle: (ev.description || (isMeet ? 'Google Meet video session' : 'Calendar event')).slice(0, 480),
        url: safeHttpsUrl(ev.htmlLink),
        meetLink: safeHttpsUrl(ev.hangoutLink),
        eventTime: startIso,
        eventEndTime: endIso,
        priority: isMeet ? 'high' : 'medium',
        status: 'active',
        updatedAt: nowIso,
      });
    }
  }

  let recentFilesCount = 0;
  if (driveRes.status === 'fulfilled' && driveRes.value.files?.length) {
    recentFilesCount = driveRes.value.files.length;
    for (const f of driveRes.value.files) {
      items.push({
        accountSlot: slot,
        accountLabel: label,
        accountEmail: email,
        kind: 'drive',
        externalId: safeExternalId(f.id, `drive-${items.length}`),
        title: (f.name || 'Untitled file').slice(0, 290),
        subtitle: `${friendlyMime(f.mimeType)} • Modified ${f.modifiedTime ? f.modifiedTime.slice(0, 10) : 'recently'}`.slice(0, 480),
        url: safeHttpsUrl(f.webViewLink),
        priority: 'low',
        status: 'active',
        updatedAt: nowIso,
      });
    }
  }

  if (tasksRes.status === 'fulfilled' && tasksRes.value.items?.length) {
    for (const t of tasksRes.value.items) {
      if (!t.title) continue;
      items.push({
        accountSlot: slot,
        accountLabel: label,
        accountEmail: email,
        kind: 'task',
        externalId: safeExternalId(t.id, `task-${items.length}`),
        title: t.title.slice(0, 290),
        subtitle: (t.notes || 'Google Task').slice(0, 480),
        eventTime: t.due || '',
        priority: inferPriority(t.title),
        status: t.status === 'completed' ? 'done' : 'active',
        updatedAt: nowIso,
      });
    }
  }

  return {
    email,
    unreadCount,
    upcomingEventsCount,
    recentFilesCount,
    items,
    warnings,
  };
}

export async function createCalendarEvent(
  slot: AccountSlot,
  payload: { summary: string; startIso: string; endIso: string; description?: string }
): Promise<{ id?: string; htmlLink?: string }> {
  return fetchSlotWorkspaceApi(
    slot,
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      body: JSON.stringify({
        summary: payload.summary,
        description: payload.description || 'Scheduled via Personal OS',
        start: { dateTime: payload.startIso },
        end: { dateTime: payload.endIso },
      }),
    },
    { interactive: true }
  );
}

export async function createGoogleTask(
  slot: AccountSlot,
  payload: { title: string; notes?: string; dueIso?: string }
): Promise<{ id?: string }> {
  return fetchSlotWorkspaceApi(
    slot,
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        notes: payload.notes || 'Created via Personal OS',
        ...(payload.dueIso ? { due: payload.dueIso } : {}),
      }),
    },
    { interactive: true }
  );
}

/**
 * Pure orchestration helper: compares timed Calendar/Meet events across
 * ALL connected accounts to flag cross-account double-bookings.
 */
export function detectScheduleConflicts(items: WorkspaceItem[]): ScheduleConflict[] {
  const timedEvents = items
    .filter((i) => (i.kind === 'event' || i.kind === 'meet') && i.eventTime && i.eventTime.includes('T'))
    .map((item) => {
      const startMs = Date.parse(item.eventTime!);
      const endMs = item.eventEndTime && item.eventEndTime.includes('T')
        ? Date.parse(item.eventEndTime)
        : startMs + 60 * 60 * 1000;
      return { item, startMs, endMs };
    })
    .filter((e) => Number.isFinite(e.startMs) && Number.isFinite(e.endMs) && e.endMs > e.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < timedEvents.length; i++) {
    for (let j = i + 1; j < timedEvents.length; j++) {
      const a = timedEvents[i];
      const b = timedEvents[j];
      if (b.startMs >= a.endMs) break;
      const overlapStart = new Date(Math.max(a.startMs, b.startMs)).toISOString();
      const overlapEnd = new Date(Math.min(a.endMs, b.endMs)).toISOString();
    conflicts.push({
        id: `${a.item.id}__${b.item.id}`,
        eventA: a.item,
        eventB: b.item,
        overlapStart,
        overlapEnd,
      });
    }
  }
  return conflicts;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function toBase64UrlUtf8(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Extracts a clean email address from a Gmail "From" subtitle like
 * "Unread • Jane Doe <jane@example.com>" when drafting replies.
 */
export function extractSenderEmail(subtitle = ''): string {
  const angle = subtitle.match(/<([^>\s]+@[^>\s]+)>/);
  if (angle) return angle[1];
  const bare = subtitle.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return bare ? bare[1] : '';
}

export function buildGmailComposeUrl(payload: {
  to?: string;
  subject?: string;
  body?: string;
}): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
  });
  if (payload.to?.trim()) params.set('to', payload.to.trim());
  if (payload.subject?.trim()) params.set('su', payload.subject.trim());
  if (payload.body?.trim()) params.set('body', payload.body.trim());
  return `https://mail.google.com/mail/?${params.toString()}`;
}

/**
 * Creates a safe Gmail DRAFT only (never sends automatically).
 * Requires explicit user confirmation in ConfirmActionModal before calling.
 */
export async function createGmailDraft(
  slot: AccountSlot,
  payload: { to: string; subject: string; body: string }
): Promise<{ id?: string }> {
  const cleanTo = sanitizeHeaderValue(payload.to || '');
  const cleanSubject = sanitizeHeaderValue(payload.subject || 'Follow-up');
  const mimeLines = [
    ...(cleanTo ? [`To: ${cleanTo}`] : []),
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    payload.body || '',
  ];
  const raw = toBase64UrlUtf8(mimeLines.join('\r\n'));

  try {
    return await fetchSlotWorkspaceApi<{ id?: string }>(
      slot,
      'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
      {
        method: 'POST',
        body: JSON.stringify({ message: { raw } }),
      },
      { interactive: true }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/403|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient/i.test(msg)) {
      clearSlotAccessToken(slot);
      throw new Error(
        `Slot ${slot} needs fresh Gmail draft permission. Click Confirm again to approve drafts, or use "Open in Gmail Compose".`
      );
    }
    throw err;
  }
}

/**
 * Interval-merge orchestration helper:
 * Merges busy timed events across ALL 3 connected Google accounts over today and tomorrow
 * and returns conflict-free windows (default 07:00–21:00 local time) ready for deep work
 * or workout scheduling.
 */
export function findFreeWindowsAcrossAccounts(
  items: WorkspaceItem[],
  options: {
    minDurationMinutes?: number;
    dayStartHour?: number;
    dayEndHour?: number;
    maxResults?: number;
  } = {}
): FreeTimeWindow[] {
  const minDurationMs = (options.minDurationMinutes ?? 30) * 60_000;
  const dayStartHour = options.dayStartHour ?? 7;
  const dayEndHour = options.dayEndHour ?? 21;
  const maxResults = options.maxResults ?? 6;

  // Collect and merge all busy intervals across all 3 accounts
  const rawBusy = items
    .filter((i) => (i.kind === 'event' || i.kind === 'meet') && i.eventTime && i.eventTime.includes('T'))
    .map((item) => {
      const start = Date.parse(item.eventTime!);
      const end =
        item.eventEndTime && item.eventEndTime.includes('T')
          ? Date.parse(item.eventEndTime)
          : start + 60 * 60_000;
      return { start, end };
    })
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const mergedBusy: Array<{ start: number; end: number }> = [];
  for (const interval of rawBusy) {
    const prev = mergedBusy[mergedBusy.length - 1];
    if (prev && interval.start <= prev.end) {
      prev.end = Math.max(prev.end, interval.end);
    } else {
      mergedBusy.push({ ...interval });
    }
  }

  // Round current time up to next 15-minute boundary (+15 min buffer)
  const now = Date.now();
  const minCursor = Math.ceil((now + 15 * 60_000) / (15 * 60_000)) * (15 * 60_000);
  const results: FreeTimeWindow[] = [];

  for (let dayOffset = 0; dayOffset < 2 && results.length < maxResults; dayOffset++) {
    const dayDate = new Date();
    dayDate.setDate(dayDate.getDate() + dayOffset);
    const windowStartDate = new Date(
      dayDate.getFullYear(),
      dayDate.getMonth(),
      dayDate.getDate(),
      dayStartHour,
      0,
      0,
      0
    );
    const windowEndDate = new Date(
      dayDate.getFullYear(),
      dayDate.getMonth(),
      dayDate.getDate(),
      dayEndHour,
      0,
      0,
      0
    );

    let cursor = Math.max(windowStartDate.getTime(), minCursor);
    const dayEnd = windowEndDate.getTime();
    if (cursor >= dayEnd) continue;

    const dayLabel = dayOffset === 0 ? 'Today' : 'Tomorrow';

    const pushGap = (gapStart: number, gapEnd: number) => {
      if (results.length >= maxResults) return;
      const durMs = gapEnd - gapStart;
      if (durMs < minDurationMs) return;
      const startD = new Date(gapStart);
      const endD = new Date(gapEnd);
      const fmt = (d: Date) =>
        d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      results.push({
        id: `free_${gapStart}_${gapEnd}`,
        startIso: startD.toISOString(),
        endIso: endD.toISOString(),
        durationMinutes: Math.round(durMs / 60_000),
        dayLabel,
        timeRangeLabel: `${dayLabel} ${fmt(startD)} – ${fmt(endD)}`,
      });
    };

    for (const busy of mergedBusy) {
      if (busy.end <= cursor) continue;
      if (busy.start >= dayEnd) break;
      if (busy.start > cursor) {
        pushGap(cursor, Math.min(busy.start, dayEnd));
      }
      cursor = Math.max(cursor, busy.end);
      if (cursor >= dayEnd) break;
    }

    if (cursor < dayEnd) {
      pushGap(cursor, dayEnd);
    }
  }

  return results;
}

