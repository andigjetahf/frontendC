/**
 * Klienti HTTP i konfiguruar me:
 *   - credentials: 'include' (dergon automatikisht cookie-t HttpOnly)
 *   - auto-refresh transparent te 401 me promise lock (vetem 1 thirrje /auth/refresh)
 *   - ridrejtim te /login nese sesioni nuk mund te rifreskohet
 */
export interface ApiErrorEnvelope {
  code: string;
  message: string;
  details?: unknown;
  trace_id?: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  readonly traceId?: string;

  constructor(status: number, envelope: ApiErrorEnvelope) {
    super(envelope.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = envelope.code;
    this.details = envelope.details;
    this.traceId = envelope.trace_id;
  }
}

// Fallback default drejt IP-se se gatewayC (https://192.168.200.47/api/v1) kur nuk ka DNS klienti
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://192.168.200.47/api/v1';

const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout'];

// Konstanta per sinkronizimin multi-tab te refresh-it qe 2 tab-e njekohesisht
// te mos shkaktojne REFRESH_TOKEN_REUSED dhe revokimin e familjes se sesionit
const REFRESH_LOCK_NAME = 'klubet-auth-refresh';
const REFRESH_CHANNEL_NAME = 'klubet-auth-sync';
const LS_LOCK_KEY = 'klubet_refresh_lock';
const LS_LAST_OK_KEY = 'klubet_last_refresh_ok_at';
const LS_LAST_FAIL_KEY = 'klubet_last_refresh_fail_at';
const LOCK_TTL_MS = 10_000;

// Promise lock lokal: nese disa kerkesa ne te njejtin tab kthejne 401, kryhet 1 refresh
let refreshPromise: Promise<boolean> | null = null;

function readStorageNumber(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStorageValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Injoro nese localStorage nuk eshte i disponueshem (p.sh. modalitet privat i kufizuar)
  }
}

function removeStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Injoro gabimet e storage
  }
}

function broadcastRefreshOutcome(ok: boolean): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(REFRESH_CHANNEL_NAME);
      ch.postMessage({ type: 'refresh_done', ok, at: Date.now() });
      ch.close();
    }
  } catch {
    // BroadcastChannel mund te mungoje ne shfletues te vjeter
  }
}

/**
 * Kryen thirrjen reale POST /auth/refresh dhe njofton tab-et e tjera.
 * Nese nje tab tjeter e perfundoi me sukses refresh-in pas momentit `startedAt`
 * (ndersa ky tab priste lock-un), riperdor cookie-n e ri pa rotacion te dyfishte.
 */
async function performRefreshRequest(startedAt: number): Promise<boolean> {
  if (readStorageNumber(LS_LAST_OK_KEY) >= startedAt) {
    return true;
  }

  let ok = false;
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
    });
    ok = res.ok;
  } catch {
    ok = false;
  }

  const now = String(Date.now());
  if (ok) {
    writeStorageValue(LS_LAST_OK_KEY, now);
  } else {
    writeStorageValue(LS_LAST_FAIL_KEY, now);
  }
  broadcastRefreshOutcome(ok);
  return ok;
}

/**
 * Fallback me localStorage lock + BroadcastChannel per shfletuesit qe nuk
 * suportojne navigator.locks (p.sh. WebViews ose shfletues me te vjeter).
 */
async function runWithStorageLock(startedAt: number): Promise<boolean> {
  const ownerId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + LOCK_TTL_MS;

  let acquired = false;
  let broadcastResult: boolean | null = null;
  let channel: BroadcastChannel | null = null;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(REFRESH_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<{ type?: string; ok?: boolean }>) => {
        if (event.data?.type === 'refresh_done' && typeof event.data.ok === 'boolean') {
          broadcastResult = event.data.ok;
        }
      };
    }
  } catch {
    channel = null;
  }

  try {
    while (Date.now() < deadline) {
      if (broadcastResult !== null) {
        return broadcastResult;
      }
      if (readStorageNumber(LS_LAST_OK_KEY) >= startedAt) {
        return true;
      }
      if (readStorageNumber(LS_LAST_FAIL_KEY) >= startedAt) {
        return false;
      }

      let currentLock: { owner?: string; expiresAt?: number } | null = null;
      try {
        const raw = window.localStorage.getItem(LS_LOCK_KEY);
        currentLock = raw ? (JSON.parse(raw) as { owner?: string; expiresAt?: number }) : null;
      } catch {
        currentLock = null;
      }

      if (!currentLock || !currentLock.expiresAt || currentLock.expiresAt < Date.now()) {
        writeStorageValue(
          LS_LOCK_KEY,
          JSON.stringify({ owner: ownerId, expiresAt: Date.now() + LOCK_TTL_MS }),
        );
        // Kontroll i dyte pas shkrimit per te ulur dritaren e race mes tab-eve
        try {
          const checkRaw = window.localStorage.getItem(LS_LOCK_KEY);
          const checkParsed = checkRaw
            ? (JSON.parse(checkRaw) as { owner?: string })
            : null;
          if (checkParsed?.owner === ownerId) {
            acquired = true;
            break;
          }
        } catch {
          acquired = true;
          break;
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    if (acquired) {
      return await performRefreshRequest(startedAt);
    }

    // Nese priti deri ne skadim te lock-ut, kthe statusin e fundit te njohur
    return readStorageNumber(LS_LAST_OK_KEY) >= startedAt;
  } finally {
    channel?.close();
    if (acquired) {
      try {
        const raw = window.localStorage.getItem(LS_LOCK_KEY);
        const parsed = raw ? (JSON.parse(raw) as { owner?: string }) : null;
        if (parsed?.owner === ownerId) {
          removeStorageKey(LS_LOCK_KEY);
        }
      } catch {
        removeStorageKey(LS_LOCK_KEY);
      }
    }
  }
}

async function attemptTokenRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    const startedAt = Date.now();
    const run = async (): Promise<boolean> => {
      if (typeof window === 'undefined') {
        return false;
      }
      // Prefero Web Locks API (atomike ne te gjitha tab-et e te njejtit origin)
      if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks?.request) {
        return navigator.locks.request(REFRESH_LOCK_NAME, async () => {
          // Kontrollo nese nje tab tjeter e perfundoi refresh-in ndersa ky tab priste lock-un
          if (readStorageNumber(LS_LAST_OK_KEY) >= startedAt) {
            return true;
          }
          return performRefreshRequest(startedAt);
        });
      }
      return runWithStorageLock(startedAt);
    };

    refreshPromise = run()
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function redirectToLogin(): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.startsWith('/login')) return;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.assign(`/login?next=${next}`);
}

export type ApiRequestOptions = RequestInit & {
  skipAuthRefresh?: boolean;
};

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const { skipAuthRefresh = false, ...fetchOptions } = options;

  const headers = new Headers(fetchOptions.headers);
  if (
    fetchOptions.body &&
    !(fetchOptions.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...fetchOptions,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const isRefreshExcluded = NO_REFRESH_PATHS.some((p) => normalizedPath.startsWith(p));

  if (response.status === 401 && !skipAuthRefresh && !isRefreshExcluded) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      return apiRequest<T>(normalizedPath, { ...fetchOptions, skipAuthRefresh: true });
    }
    redirectToLogin();
  }

  if (!response.ok) {
    let envelope: ApiErrorEnvelope = {
      code: 'HTTP_ERROR',
      message: `Kërkesa dështoi (HTTP ${response.status}).`,
    };
    try {
      envelope = (await response.json()) as ApiErrorEnvelope;
    } catch {
      // Mbetet mesazhi default
    }
    throw new ApiClientError(response.status, envelope);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
