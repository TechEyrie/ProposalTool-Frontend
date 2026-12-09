/**
 * Shared plumbing for the end-to-end run: an API session with cookies + CSRF,
 * a real Chromium, and PDF read-back through pdfjs (already a dependency).
 *
 *   cd frontend && ../backend/node_modules/.bin/tsx scripts/e2e/run.mts
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext } from 'playwright';

export const BASE = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
export const API = process.env.E2E_API ?? 'http://127.0.0.1:4000';
export const OUT = path.resolve('.tmp/e2e');

export type Result = { area: string; name: string; ok: boolean; detail?: string };
export const results: Result[] = [];

export function record(area: string, name: string, ok: boolean, detail = ''): void {
  results.push({ area, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${area.padEnd(11)} ${name}${detail ? ` — ${detail}` : ''}`);
}

export class Api {
  readonly jar = new Map<string, string>();
  csrf = '';
  /** Kept so a session whose refresh token was rotated away can be recovered. */
  private credentials: { email: string; password: string } | null = null;

  cookieHeader(): string {
    return [...this.jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  private absorb(res: Response): void {
    for (const raw of res.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const index = pair.indexOf('=');
      if (index > 0) this.jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
  }

  async bootstrap(): Promise<void> {
    const res = await this.send('/auth/csrf');
    const body = (await res.json()) as { token: string };
    this.csrf = body.token;
  }

  private async send(pathname: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      cookie: this.cookieHeader(),
      origin: BASE,
      ...(init.headers as Record<string, string> | undefined),
    };
    if (init.method && init.method !== 'GET') headers['x-csrf-token'] = this.csrf;

    const res = await fetch(`${API}/api${pathname}`, { ...init, headers });
    this.absorb(res);

    // Access tokens are short-lived; a long matrix outlives one.
    if (res.status === 401 && retry && !pathname.startsWith('/auth/')) {
      if (await this.recoverSession()) return this.send(pathname, init, false);
    }

    if (res.status === 403 && retry) {
      const body = await res.clone().text();
      if (body.includes('CSRF')) {
        await this.bootstrap();
        return this.send(pathname, init, false);
      }
    }
    return res;
  }

  /**
   * A browser context opened with contextFor() carries a copy of these cookies.
   * When the page refreshes, the server rotates the refresh token and the jar's
   * copy becomes stale, so the refresh below fails. Logging in again is the only
   * recovery that survives that rotation, and it keeps a long matrix from
   * cascading into 401s.
   */
  private async recoverSession(): Promise<boolean> {
    const refreshed = await fetch(`${API}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: this.cookieHeader(), origin: BASE },
    });
    this.absorb(refreshed);
    if (refreshed.ok) {
      await this.bootstrap();
      return true;
    }
    if (!this.credentials) return false;
    try {
      await this.login(this.credentials.email, this.credentials.password);
      return true;
    } catch {
      return false;
    }
  }

  /** A second client on the same account, with its own refresh-token family. */
  async fork(): Promise<Api> {
    if (!this.credentials) throw new Error('fork() needs a client made with login() or register()');
    const copy = new Api();
    await copy.login(this.credentials.email, this.credentials.password);
    return copy;
  }

  /** Puts a fresh access token in the jar, logging in again if rotation won. */
  async renew(): Promise<void> {
    if (!(await this.recoverSession())) throw new Error('the session could not be renewed');
  }

  /** Status of a request without throwing — used by the role matrix. */
  async status(pathname: string, init: RequestInit = {}): Promise<number> {
    return (await this.send(pathname, init)).status;
  }

  async json<T>(pathname: string, init: RequestInit = {}): Promise<T> {
    const res = await this.send(pathname, init);
    const text = await res.text();
    if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${pathname} → ${res.status} ${text.slice(0, 400)}`);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Raw streaming request — the AI route answers with SSE. */
  async stream(pathname: string, body: unknown): Promise<Response> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      cookie: this.cookieHeader(),
      origin: BASE,
      'x-csrf-token': this.csrf,
    };
    return fetch(`${API}/api${pathname}`, { method: 'POST', headers, body: JSON.stringify(body) });
  }

  /** Raw bytes, for the ImageKit upload route. */
  async postRaw<T>(pathname: string, bytes: Uint8Array, contentType: string): Promise<T> {
    const res = await fetch(`${API}/api${pathname}`, {
      method: 'POST',
      headers: {
        'content-type': contentType,
        cookie: this.cookieHeader(),
        origin: BASE,
        accept: 'application/json',
        'x-csrf-token': this.csrf,
      },
      body: bytes,
    });
    this.absorb(res);
    const text = await res.text();
    if (!res.ok) throw new Error(`POST ${pathname} → ${res.status} ${text.slice(0, 300)}`);
    return JSON.parse(text) as T;
  }

  async register(name: string, email: string, password: string): Promise<void> {
    await this.bootstrap();
    await this.json('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });
    this.credentials = { email, password };
    await this.bootstrap();
  }

  async login(email: string, password: string): Promise<void> {
    await this.bootstrap();
    await this.json('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    this.credentials = { email, password };
    await this.bootstrap();
  }

  async workspaceId(): Promise<string> {
    const { workspaces } = await this.json<{ workspaces: { id: string }[] }>('/workspaces');
    return workspaces[0].id;
  }
}

/** Creates a throwaway proposal from a fixture document and returns its id. */
export async function seedProposal(
  api: Api,
  workspaceId: string,
  title: string,
  doc: unknown,
): Promise<string> {
  const created = await api.json<{ proposal: { id: string } }>(
    `/workspaces/${workspaceId}/proposals`,
    {
      method: 'POST',
      body: JSON.stringify({ title, client: 'E2E fixture', doc }),
    },
  );
  return created.proposal.id;
}

/** Takes a seeded proposal out of the active list (the API archives, not deletes). */
export async function archiveProposal(
  api: Api,
  workspaceId: string,
  proposalId: string,
): Promise<boolean> {
  await api.json(`/workspaces/${workspaceId}/proposals/${proposalId}`, { method: 'DELETE' });
  const { proposals } = await api.json<{ proposals: { id: string }[] }>(
    `/workspaces/${workspaceId}/proposals?archived=1`,
  );
  return proposals.some((proposal) => proposal.id === proposalId);
}

export async function launch(): Promise<Browser> {
  fs.mkdirSync(OUT, { recursive: true });
  // E2E_HEADED=1 runs the suite in visible browser windows; E2E_SLOWMO slows it down.
  const headed = process.env.E2E_HEADED === '1';
  const slowMo = Number(process.env.E2E_SLOWMO ?? 0) || undefined;
  const options = { headless: !headed, slowMo };
  try {
    return await chromium.launch(options);
  } catch {
    // The bundled browser may still be downloading; the installed Chrome works.
    return await chromium.launch({ ...options, channel: 'chrome' });
  }
}

/**
 * A browser context carrying a session for this client, so specs skip the login
 * form. Pages get their own session family: a page that refreshes rotates the
 * refresh token, and handing pages a copy of the API client's own token would
 * make the client's next refresh look like a replay, which the server answers by
 * revoking the whole family and signing the browser out mid-spec. The family is
 * renewed before each handout so pages start with a full-length access token.
 */
const pageSessions = new WeakMap<Api, Api>();

export async function contextFor(browser: Browser, api: Api): Promise<BrowserContext> {
  let session = pageSessions.get(api);
  if (!session) {
    session = await api.fork();
    pageSessions.set(api, session);
  }
  await session.renew();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const cookies = [...session.jar].map(([name, value]) => ({ name, value, url: BASE }));
  if (cookies.length) await context.addCookies(cookies);
  return context;
}

export async function shot(page: import('playwright').Page, name: string): Promise<string> {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

export async function pdfPageCount(buffer: Buffer): Promise<number> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;
  const count = doc.numPages;
  await doc.destroy();
  return count;
}

export async function pdfFirstPageText(buffer: Buffer): Promise<string> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;
  const page = await doc.getPage(1);
  const content = await page.getTextContent();
  const text = content.items.map((item: { str?: string }) => item.str ?? '').join(' ');
  await doc.destroy();
  return text.trim();
}
