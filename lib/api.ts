export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
const BASE = API_BASE;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let csrfToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)ps_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function rememberCsrf(res: Response): void {
  const header = res.headers.get('X-CSRF-Token');
  if (header) csrfToken = header;
}

async function ensureCsrf(): Promise<string | null> {
  if (csrfToken) return csrfToken;
  const fromCookie = readCsrfCookie();
  if (fromCookie) {
    csrfToken = fromCookie;
    return csrfToken;
  }
  try {
    const res = await fetch(`${BASE}/api/auth/csrf`, { credentials: 'include' });
    if (res.ok) {
      const data = (await res.json()) as { token?: string };
      if (data.token) csrfToken = data.token;
    }
  } catch {
    // ignored: the request will surface the real error
  }
  return csrfToken;
}

async function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const res = await fetch(`${BASE}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      rememberCsrf(res);
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Milliseconds before the request gives up. AI calls need more than 25s. */
  timeoutMs?: number;
  /** Internal: prevents infinite refresh loops. */
  retry?: boolean;
};

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body, retry = true, timeoutMs = 25_000 } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (method !== 'GET') {
    const token = await ensureCsrf();
    if (token) headers['X-CSRF-Token'] = token;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      // A request that never settles would leave the auth gate spinning.
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. It may be waking up — try again in a moment.');
  }

  rememberCsrf(res);

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed) return api<T>(path, { ...options, retry: false });
  }

  if (res.status === 403 && retry) {
    const payload = await res.clone().json().catch(() => null);
    if (payload?.error?.code === 'CSRF_FAILED') {
      csrfToken = null;
      await ensureCsrf();
      return api<T>(path, { ...options, retry: false });
    }
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const error = payload?.error ?? {};
    throw new ApiError(
      res.status,
      error.code ?? 'INTERNAL',
      error.message ?? 'Something went wrong.',
      error.fields ?? {},
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function resetCsrf(): void {
  csrfToken = null;
}

export type UploadedImage = {
  url: string;
  thumbnailUrl: string;
  fileId: string;
  width?: number;
  height?: number;
  size: number;
};

/** Sends raw image bytes to the workspace's ImageKit upload route. */
export async function uploadImage(workspaceId: string, file: File): Promise<UploadedImage> {
  const token = await ensureCsrf();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (file.type) headers['Content-Type'] = file.type;
  if (token) headers['X-CSRF-Token'] = token;

  let res: Response;
  try {
    res = await fetch(`${BASE}/api/workspaces/${workspaceId}/uploads`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: file,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Try again in a moment.');
  }

  rememberCsrf(res);

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'INTERNAL',
      payload?.error?.message ?? 'That image could not be uploaded.',
    );
  }

  const data = (await res.json()) as { image: UploadedImage };
  return data.image;
}

/** Shared with the SSE chat client, which needs the same double-submit header. */
export async function getCsrfToken(): Promise<string | null> {
  return ensureCsrf();
}

export type LibraryImage = {
  id: string;
  url: string;
  thumbnailUrl: string;
  name: string;
  width: number | null;
  height: number | null;
  size: number;
  createdAt: string;
};

export type WorkspaceFontInfo = {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
  /** `custom:<id>`, the value stored in a document's font fields. */
  key: string;
  url: string;
};

/** Sends raw font bytes (WOFF2/WOFF/TTF/OTF) to the workspace font route. */
export async function uploadFont(workspaceId: string, file: File): Promise<WorkspaceFontInfo> {
  const token = await ensureCsrf();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (file.type) headers['Content-Type'] = file.type;
  if (token) headers['X-CSRF-Token'] = token;

  let res: Response;
  try {
    res = await fetch(
      `${BASE}/api/workspaces/${workspaceId}/fonts?name=${encodeURIComponent(
        file.name.replace(/\.[^.]+$/, ''),
      )}`,
      { method: 'POST', credentials: 'include', headers, body: file },
    );
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Try again in a moment.');
  }

  rememberCsrf(res);

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'INTERNAL',
      payload?.error?.message ?? 'That font could not be uploaded.',
    );
  }

  const data = (await res.json()) as { font: WorkspaceFontInfo };
  return data.font;
}
