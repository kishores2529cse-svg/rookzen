const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

type WakeupListener = (state: { waking: boolean; attempt: number; failed: boolean }) => void;
const listeners = new Set<WakeupListener>();

let wakeupState = { waking: false, attempt: 0, failed: false };
let lastRetryFn: (() => void) | null = null;

export function subscribeWakeup(fn: WakeupListener): () => void {
  listeners.add(fn);
  fn(wakeupState);
  return () => {
    listeners.delete(fn);
  };
}

function setWakeup(next: { waking: boolean; attempt: number; failed: boolean }) {
  wakeupState = next;
  for (const fn of listeners) fn(next);
}

export function triggerWakeupRetry(): void {
  if (lastRetryFn) {
    lastRetryFn();
  } else {
    void pingServerHealth();
  }
}

export async function pingServerHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (res.ok) {
      setWakeup({ waking: false, attempt: 0, failed: false });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryCount = 0,
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const controller = new AbortController();

  // If server takes longer than 3.5s, show "Waking up the server" banner (Render free tier cold start)
  const slowTimer = window.setTimeout(() => {
    setWakeup({ waking: true, attempt: retryCount + 1, failed: false });
  }, 3500);

  const abortTimer = window.setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });

    window.clearTimeout(slowTimer);
    window.clearTimeout(abortTimer);

    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new ApiError(res.status, 'Server is waking up', 'SERVER_WAKING');
    }

    setWakeup({ waking: false, attempt: 0, failed: false });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, data?.error ?? 'Request failed', data?.code ?? 'ERROR');
    }
    return data as T;
  } catch (err) {
    window.clearTimeout(slowTimer);
    window.clearTimeout(abortTimer);

    const isWakeableError =
      (err instanceof ApiError && err.code === 'SERVER_WAKING') ||
      err instanceof TypeError ||
      (err instanceof DOMException && err.name === 'AbortError');

    if (isWakeableError && retryCount < 2) {
      setWakeup({ waking: true, attempt: retryCount + 1, failed: false });
      await new Promise((r) => window.setTimeout(r, 1500 * (retryCount + 1)));
      return apiFetch<T>(path, options, retryCount + 1);
    }

    if (isWakeableError) {
      lastRetryFn = () => {
        setWakeup({ waking: true, attempt: 1, failed: false });
        void pingServerHealth().then((ok) => {
          if (!ok) setWakeup({ waking: true, attempt: 1, failed: true });
        });
      };
      setWakeup({ waking: true, attempt: retryCount + 1, failed: true });
    }

    throw err;
  }
}
