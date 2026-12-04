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
      const refreshed = await fetch(`${API}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: this.cookieHeader(), origin: BASE },
      });
      this.absorb(refreshed);
      if (refreshed.ok) {
        await this.bootstrap();
        return this.send(pathname, init, false);
      }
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
    await this.bootstrap();
  }

  async login(email: string, password: string): Promise<void> {
    await this.bootstrap();
    await this.json('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    await this.bootstrap();
  }

  async workspaceId(): Promise<string> {
    const { workspaces } = await this.json<{ workspaces: { id: string }[] }>('/workspaces');
    return workspaces[0].id;
  }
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

/** A browser context carrying an API session, so specs skip the login form. */
export async function contextFor(browser: Browser, api: Api): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const cookies = [...api.jar].map(([name, value]) => ({ name, value, url: BASE }));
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
