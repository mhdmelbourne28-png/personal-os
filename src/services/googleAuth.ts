import type { AccountSlot } from '../types';

declare global {
  interface ImportMeta {
    readonly env?: Record<string, string>;
  }
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (res: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => { requestAccessToken: (cfg?: { prompt?: string; hint?: string }) => void };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

/**
 * Least-privilege Google Workspace scopes:
 * - userinfo.email: identify which of the 3 accounts authorized this slot
 * - gmail.readonly: read/triage inbox messages across accounts (no inbox delete scope)
 * - gmail.compose: save safe Gmail drafts on explicit confirmation (app never auto-sends)
 * - calendar.events: read upcoming events + Meet links, and create events on explicit confirm
 * - drive.metadata.readonly: list recent Drive file names/links (no full file download)
 * - tasks: read and add Google Tasks on explicit confirm
 */
export const SCOPES: string[] = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/tasks',
];

const DEFAULT_EXPIRY_S = 3599;
const EXPIRY_BUFFER_S = 300;
const AUTH_TIMEOUT_MS = 60_000;

interface SlotTokenEntry {
  token: string;
  expiryTime: number;
  email?: string;
}

/**
 * In-memory ONLY token store keyed by account slot (1, 2, or 3).
 * Never persisted to localStorage, sessionStorage, IndexedDB, or Firestore.
 */
const slotTokens = new Map<AccountSlot, SlotTokenEntry>();

let tokenClient: { requestAccessToken: (cfg?: { prompt?: string; hint?: string }) => void } | null = null;
let authInitialized = false;
let activeSlotRequest: AccountSlot | null = null;
let inFlightRequest: Promise<{ token: string; email?: string }> | null = null;
let pendingResolve: ((res: { token: string; email?: string }) => void) | null = null;
let pendingReject: ((err: Error) => void) | null = null;

export function resolveClientId(): string {
  return (
    import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
    (typeof process !== 'undefined' ? process.env?.GOOGLE_CLIENT_ID : '') ||
    ''
  );
}

export function isClientIdConfigured(): boolean {
  const id = resolveClientId();
  return Boolean(id && !id.includes('YOUR_CLIENT_ID') && id.endsWith('.apps.googleusercontent.com'));
}

export function setSlotAccessToken(
  slot: AccountSlot,
  token: string,
  expiresInSeconds = DEFAULT_EXPIRY_S,
  email?: string
): void {
  const expiryTime = Date.now() + (expiresInSeconds - EXPIRY_BUFFER_S) * 1000;
  slotTokens.set(slot, { token, expiryTime, email });
}

export function getSlotEmail(slot: AccountSlot): string | undefined {
  return slotTokens.get(slot)?.email;
}

export function hasValidSlotToken(slot: AccountSlot): boolean {
  const entry = slotTokens.get(slot);
  return Boolean(entry && entry.token && Date.now() < entry.expiryTime);
}

export function getSlotTokenRemainingSeconds(slot: AccountSlot): number {
  const entry = slotTokens.get(slot);
  if (!entry || !entry.token) return 0;
  return Math.max(0, Math.floor((entry.expiryTime - Date.now()) / 1000));
}

export function clearSlotAccessToken(slot: AccountSlot): void {
  slotTokens.delete(slot);
  if (activeSlotRequest === slot && pendingReject) {
    const reject = pendingReject;
    pendingResolve = pendingReject = inFlightRequest = null;
    activeSlotRequest = null;
    reject(new Error('Authentication cleared'));
  }
}

export function clearAllAccessTokens(): void {
  slotTokens.clear();
  if (pendingReject) {
    const reject = pendingReject;
    pendingResolve = pendingReject = inFlightRequest = null;
    activeSlotRequest = null;
    reject(new Error('Authentication cleared'));
  }
}

export function revokeSlotAccessToken(slot: AccountSlot): void {
  const entry = slotTokens.get(slot);
  clearSlotAccessToken(slot);
  if (entry?.token && typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(entry.token, () => {});
  }
}

export function initGoogleAuth(clientId = resolveClientId()): void {
  if (authInitialized || typeof window === 'undefined' || !window.google?.accounts?.oauth2) return;
  if (!clientId || clientId.includes('YOUR_CLIENT_ID')) {
    console.warn('VITE_GOOGLE_CLIENT_ID is not configured with a real OAuth Web Client ID.');
    return;
  }

  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES.join(' '),
    callback: (res) => {
      const [resolve, reject, slot] = [pendingResolve, pendingReject, activeSlotRequest];
      pendingResolve = pendingReject = inFlightRequest = null;
      activeSlotRequest = null;
      if (res.error) return reject?.(new Error(res.error_description || res.error));
      if (!res.access_token) return reject?.(new Error('No access_token returned by Google Identity Services.'));
      if (!resolve || !slot) return;
      setSlotAccessToken(slot, res.access_token, res.expires_in || DEFAULT_EXPIRY_S);
      resolve({ token: res.access_token });
    },
    error_callback: (err) => {
      const reject = pendingReject;
      pendingResolve = pendingReject = inFlightRequest = null;
      activeSlotRequest = null;
      reject?.(new Error(err.message || err.type || 'popup_closed_or_blocked'));
    },
  });
  authInitialized = true;
}

export async function getSlotAccessToken(
  slot: AccountSlot,
  options: {
    interactive?: boolean;
    prompt?: string;
    forceAccountPicker?: boolean;
    loginHint?: string;
  } = { interactive: true }
): Promise<string> {
  if (!options.forceAccountPicker && hasValidSlotToken(slot)) {
    return slotTokens.get(slot)!.token;
  }
  if (!options.interactive) {
    throw new Error('Not authenticated');
  }
  if (!isClientIdConfigured()) {
    throw new Error(
      'Google OAuth Client ID is not configured yet. Set VITE_GOOGLE_CLIENT_ID in .env and rebuild to connect live Gmail, Calendar, Drive, and Tasks.'
    );
  }
  if (!authInitialized) initGoogleAuth();
  if (!tokenClient) {
    throw new Error('Google Identity Services script is still loading. Wait a moment and try again.');
  }
  if (inFlightRequest) {
    throw new Error('Another Google account authorization popup is already open.');
  }

  const client = tokenClient;
  activeSlotRequest = slot;
  inFlightRequest = new Promise<{ token: string; email?: string }>((resolve, reject) => {
    const tid = window.setTimeout(() => {
      if (!pendingReject) return;
      pendingResolve = pendingReject = inFlightRequest = null;
      activeSlotRequest = null;
      reject(new Error('timeout: Google authorization popup timed out.'));
    }, AUTH_TIMEOUT_MS);

    pendingResolve = (result) => {
      window.clearTimeout(tid);
      resolve(result);
    };
    pendingReject = (err) => {
      window.clearTimeout(tid);
      reject(err);
    };

    try {
      const promptValue =
        options.prompt !== undefined
          ? options.prompt
          : options.forceAccountPicker
            ? 'select_account'
            : '';
      const cfg: { prompt?: string; hint?: string } = {};
      if (promptValue) cfg.prompt = promptValue;
      if (options.loginHint && !options.forceAccountPicker) {
        cfg.hint = options.loginHint;
      }
      client.requestAccessToken(cfg);
    } catch (err) {
      window.clearTimeout(tid);
      pendingResolve = pendingReject = inFlightRequest = null;
      activeSlotRequest = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });

  const result = await inFlightRequest;
  return result.token;
}

export async function fetchSlotWorkspaceApi<T = unknown>(
  slot: AccountSlot,
  url: string,
  init: RequestInit = {},
  options: { interactive?: boolean } = { interactive: false }
): Promise<T> {
  const token = await getSlotAccessToken(slot, { interactive: options.interactive });
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearSlotAccessToken(slot);
    throw new Error(`401 Unauthorized: Account ${slot} session expired. Please reconnect this account.`);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Workspace API Error (${res.status}): ${text || res.statusText}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
