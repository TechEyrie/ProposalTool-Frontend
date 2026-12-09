/**
 * The end-to-end matrix: real Chromium against the running app, real AI turns
 * through OpenRouter, real ImageKit uploads, real PDF import and export.
 *
 *   cd frontend && ../backend/node_modules/.bin/tsx scripts/e2e/run.mts
 *
 * Requires: backend on :4000, frontend on :3000, a working MONGODB_URI.
 * Writes screenshots, exported HTML/PDF and results.json into .tmp/e2e.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { Api, OUT, BASE, launch, contextFor, record, results, shot, pdfPageCount } from './lib.mjs';
import { TEMPLATES, buildTemplate, templatePageCount } from '../../lib/document/templates';
import type { Doc } from '../../lib/document/schema';

const stamp = Date.now();
// E2E_REUSE=<stamp> logs an earlier generation back in instead of registering,
// so every account below must point at that generation's emails.
const generation = process.env.E2E_REUSE ?? stamp;
const owner = { name: 'E2E Owner', email: `e2e.owner.${generation}@studio.test`, password: 'E2eOwnerPass1234' };
const teammate = { name: 'E2E Editor', email: `e2e.editor.${generation}@studio.test`, password: 'E2eEditorPass1234' };
const guest = { name: 'E2E Viewer', email: `e2e.viewer.${generation}@studio.test`, password: 'E2eViewerPass1234' };
const sourcePdf = path.resolve('../saqrih-export-check.pdf');

type ProposalRow = { id: string; template: string; pages: number; title: string };

const seeded: ProposalRow[] = [];
let workspaceId = '';
const ownerApi = new Api();

/* ------------------------------------------------------------------ helpers */

async function openPage(context: Awaited<ReturnType<typeof contextFor>>): Promise<Page> {
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  return page;
}

function expectPages(doc: Doc): number {
  return templatePageCount(doc);
}

/** Opens a proposal, recovering from the workspace gate stalling on a hard nav. */
async function openEditor(page: Page, id: string): Promise<void> {
  await page.goto(`${BASE}/dashboard/proposals/${id}`, { waitUntil: 'domcontentloaded' });
  // The gate waits on /me and the proposal fetch, and the database is remote:
  // a cold list query of a few seconds must not read as a broken editor.
  try {
    await page.locator('.doc-page[data-doc-page]').first().waitFor({ timeout: 30_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.doc-page[data-doc-page]').first().waitFor({ timeout: 60_000 });
  }
  await page.waitForTimeout(500);
}

async function measurePages(page: Page) {
  // The editor also renders a hidden measuring page; only the real pages count.
  return page.$$eval('.doc-page[data-doc-page]:not([data-export-skip])', (nodes) =>
    nodes.map((node) => {
      const el = node as HTMLElement;
      const flow = el.querySelector('.doc-flow') as HTMLElement | null;
      const tone = el.getAttribute('data-tone') ?? '';
      return {
        // offsetWidth ignores the editor zoom transform.
        width: el.offsetWidth,
        height: el.offsetHeight,
        tone,
        // The cover lays its blocks out absolutely on purpose; every other page
        // clips content inside .doc-flow, so that is the real overflow signal.
        overflow: tone === 'cover' || !flow ? 0 : flow.scrollHeight - flow.clientHeight,
        text: (el.textContent ?? '').trim().slice(0, 40),
      };
    }),
  );
}

/* ---------------------------------------------------------------- 1. accounts */

async function setupAccounts() {
  // E2E_REUSE=<stamp> logs the accounts of an earlier generation back in, so a
  // re-run is not blocked by the register rate limit.
  if (process.env.E2E_REUSE) {
    await ownerApi.login(owner.email, owner.password);
    workspaceId = await ownerApi.workspaceId();
    const editorApi = new Api();
    await editorApi.login(teammate.email, teammate.password);
    const viewerApi = new Api();
    await viewerApi.login(guest.email, guest.password);
    record('accounts', 'reused an earlier generation', true, owner.email);
    return { editorApi, viewerApi };
  }

  await ownerApi.register(owner.name, owner.email, owner.password);
  workspaceId = await ownerApi.workspaceId();

  const editorApi = new Api();
  await editorApi.register(teammate.name, teammate.email, teammate.password);
  const viewerApi = new Api();
  await viewerApi.register(guest.name, guest.email, guest.password);

  for (const [api, person, role] of [
    [editorApi, teammate, 'editor'],
    [viewerApi, guest, 'viewer'],
  ] as const) {
    const invite = await ownerApi.json<{ devInviteUrl?: string }>(`/workspaces/${workspaceId}/invites`, {
      method: 'POST',
      body: JSON.stringify({ email: person.email, role }),
    });
    const token = invite.devInviteUrl?.split('/').pop() ?? '';
    await api.json('/invites/accept', { method: 'POST', body: JSON.stringify({ token }) });
  }

  record('accounts', 'owner + invited editor + viewer', true, owner.email);
  return { editorApi, viewerApi };
}

async function seedProposals() {
  for (const template of TEMPLATES) {
    const doc = buildTemplate(template.id, { title: `${template.name} — E2E`, client: 'E2E Client' });
    const title = `${template.name} — E2E`;
    const created = await ownerApi.json<{ proposal: { id: string } }>(`/workspaces/${workspaceId}/proposals`, {
      method: 'POST',
      body: JSON.stringify({ title, client: 'E2E Client', doc }),
    });
    seeded.push({ id: created.proposal.id, template: template.id, pages: expectPages(doc), title });
  }
  record('seed', `${seeded.length} proposals from templates`, seeded.length === TEMPLATES.length);
}

/* ------------------------------------------------------------------ 2. auth */

async function authSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  // The form is controlled, so a value typed before hydration is wiped by the
  // first React render (and the click then never reaches onSubmit). Only submit
  // once the typed values survive a render.
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.locator('#email').fill(owner.email);
    await page.locator('#password').fill(owner.password);
    await page.waitForTimeout(500);
    if ((await page.locator('#email').inputValue()) === owner.email) break;
  }
  if (process.env.E2E_DEBUG) {
    page.on('response', (res) => {
      if (res.url().includes('/api/')) console.log('DBG', res.status(), res.url().replace(BASE, ''));
    });
    page.on('requestfailed', (req) => console.log('DBGreqlost', req.url().replace(BASE, '')));
    page.on('request', (req) => {
      if (req.url().includes('/api/auth/login')) console.log('DBGbody-sent', req.postData());
    });
  }
  await page.locator('button[type="submit"]').click();
  try {
    await page.waitForURL(/\/dashboard/, { timeout: 25_000 });
  } catch (err) {
    if (process.env.E2E_DEBUG) {
      console.log('DBGurl', page.url());
      console.log('DBGalerts', JSON.stringify(await page.getByRole('alert').allInnerTexts()));
      console.log('DBGbody', (await page.locator('body').innerText()).slice(0, 300).replace(/\n+/g, ' | '));
    }
    throw err;
  }
  record('auth', 'login through the form', true, page.url().replace(BASE, ''));

  await page.reload();
  await page.waitForURL(/\/dashboard/);
  record('auth', 'session survives reload', true);

  const duplicate = await new Api().status('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Dup', email: owner.email, password: 'E2eOwnerPass1234' }),
  });
  record('auth', 'duplicate email refused', duplicate === 400 || duplicate === 409, `status ${duplicate}`);

  const forgot = await new Api().json<{ devResetUrl?: string }>('/auth/forgot', {
    method: 'POST',
    body: JSON.stringify({ email: owner.email }),
  });
  record('auth', 'password reset link issued', Boolean(forgot.devResetUrl));

  await page.getByRole('button', { name: /sign out/i }).click();
  await page.waitForURL(/\/login/, { timeout: 20_000 });
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(/\/login/, { timeout: 20_000 });
  record('auth', 'logout ends the session', true);

  await ownerApi.login(owner.email, owner.password);
  record('auth', 'login through the API', true);

  await context.close();
}

/* ----------------------------------------------------------------- 3. roles */

async function rolesSpec(apis: Awaited<ReturnType<typeof setupAccounts>>) {
  const target = seeded[0];
  const patch = (api: Api, title: string) =>
    api.status(`/workspaces/${workspaceId}/proposals/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ revision: 1, title }),
    });

  record('roles', 'owner may edit', (await patch(ownerApi, target.title)) === 200);
  record('roles', 'viewer is refused', (await patch(apis.viewerApi, 'nope')) === 403);

  const viewerCreate = await apis.viewerApi.status(`/workspaces/${workspaceId}/proposals`, {
    method: 'POST',
    body: JSON.stringify({ title: 'Viewer attempt' }),
  });
  record('roles', 'viewer cannot create', viewerCreate === 403, `status ${viewerCreate}`);

  const noCsrf = await fetch(`${BASE.replace(':3000', ':4000')}/api/workspaces/${workspaceId}/proposals`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: ownerApi.cookieHeader(), origin: BASE },
    body: JSON.stringify({ title: 'No CSRF' }),
  });
  record('roles', 'missing CSRF header refused', noCsrf.status === 403, `status ${noCsrf.status}`);

  const foreign = await fetch(`${BASE.replace(':3000', ':4000')}/api/workspaces/${workspaceId}/proposals`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: ownerApi.cookieHeader(),
      origin: 'https://evil.example',
      'x-csrf-token': ownerApi.csrf,
    },
    body: JSON.stringify({ title: 'Foreign origin' }),
  });
  record('roles', 'foreign origin refused', foreign.status === 403, `status ${foreign.status}`);
}

/* -------------------------------------------------------------- 4. gallery */

async function gallerySpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await page.goto(`${BASE}/dashboard/proposals`);
  await page.getByRole('button', { name: /new proposal/i }).click();

  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const cards = dialog.locator('button[aria-pressed]');
  const count = await cards.count();
  record('gallery', 'every template is offered', count === TEMPLATES.length, `${count} cards`);

  const counts = await dialog.getByText(/^\d+ pg$/).allTextContents();
  const shownPages = counts.map((label) => Number(label.replace(/\D/g, '')));
  // The selected card shows a tick instead of its page count; the summary line
  // under the grid states that one.
  const selectedPages = Number(/across (\d+) pages?/.exec(await dialog.innerText())?.[1] ?? 0);
  if (selectedPages) shownPages.push(selectedPages);
  const expected = TEMPLATES.map((template) => templatePageCount(buildTemplate(template.id, { title: 'x' })));
  const sortedShown = [...shownPages].sort((a, b) => a - b);
  const sortedExpected = [...expected].sort((a, b) => a - b);
  record(
    'gallery',
    'page counts on the cards are the real ones',
    JSON.stringify(sortedShown) === JSON.stringify(sortedExpected),
    sortedShown.join(','),
  );

  await shot(page, 'gallery');

  await cards.nth(4).click();
  await dialog.locator('#prop-title').fill('From the gallery');
  await dialog.locator('#prop-client').fill('Gallery client');
  await dialog.getByRole('button', { name: /^create$/i }).click();
  await page.waitForURL(/\/dashboard\/proposals\/[a-f0-9]{24}/, { timeout: 30_000 });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  record('gallery', 'creating from the gallery opens the editor', true, page.url().split('/').pop());

  const created = page.url().split('/').pop() ?? '';
  await context.close();
  return created;
}

/* --------------------------------------------------------------- 5. layout */

async function layoutSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  let clean = 0;

  for (const row of seeded) {
    await openEditor(page, row.id);
    const pages = await measurePages(page);
    const overflowing = pages.filter((entry) => entry.overflow > 1);
    const width = pages[0]?.width ?? 0;
    const heights = new Set(pages.map((entry) => entry.height));
    const ok =
      pages.length === row.pages &&
      overflowing.length === 0 &&
      Math.abs(width - 794) <= 2 &&
      heights.size === 1;

    if (ok) clean += 1;
    else {
      record(
        'layout',
        `${row.template} renders clean`,
        false,
        `${pages.length}/${row.pages} pages · width ${width}px · ${overflowing.length} overflowing`,
      );
    }

    if (['saqrih', 'sow', 'estimate', 'service', 'ecommerce'].includes(row.template)) {
      await shot(page, `template-${row.template}`);
    }
  }

  record('layout', `${clean}/${seeded.length} templates: A4, no clipped page`, clean === seeded.length);
  await context.close();
}

/* --------------------------------------------------------------- 6. editor */

async function editorSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  const row = seeded.find((entry) => entry.template === 'service')!;

  await openEditor(page, row.id);
  const titleInput = page.getByLabel('Proposal title');
  await titleInput.waitFor();
  await titleInput.fill('Renamed by the test');
  await page.waitForTimeout(1800);
  await page.reload();
  await page.getByLabel('Proposal title').waitFor();
  const persisted = await page.getByLabel('Proposal title').inputValue();
  record('editor', 'title saves and survives reload', persisted === 'Renamed by the test', persisted);

  // Theme change through the theme panel, then verify it persisted on the doc.
  await page.getByRole('button', { name: /theme/i }).first().click();
  // Page numbers are a style choice now: "2 / 9" or none.
  const pageNumbers = page.getByLabel('Page number style');
  await pageNumbers.waitFor({ timeout: 15_000 });
  const before = await pageNumbers.inputValue();
  await pageNumbers.selectOption(before === 'none' ? 'x-of-y' : 'none');
  await page.waitForTimeout(600);
  const toggled = await pageNumbers.inputValue();
  await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 12_000 }).catch(() => null);
  await page.waitForTimeout(800);
  const fresh = await ownerApi.json<{ proposal: { doc: Doc } }>(`/workspaces/${workspaceId}/proposals/${row.id}`);
  record(
    'editor',
    'theme panel writes to the document',
    toggled !== before && fresh.proposal.doc.theme.pageNumbers === (toggled !== 'none'),
    `checkbox ${before}→${toggled} · saved ${fresh.proposal.doc.theme.pageNumbers}`,
  );

  // Two-tab conflict: hold a stale revision and try to save over it.
  const stale = await ownerApi.status(`/workspaces/${workspaceId}/proposals/${row.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ revision: 1, title: 'stale write' }),
  });
  record('editor', 'stale revision is refused', stale === 409, `status ${stale}`);

  await context.close();
}

/* ------------------------------------------------------------------- 7. AI */

type AiTurn = { changed: boolean; revision: number; doc: Doc; model: string; text: string; summary: string };

async function aiTurn(message: string, proposalId: string, doc: Doc, revision: number): Promise<AiTurn | { error: string }> {
  const res = await ownerApi.stream(`/workspaces/${workspaceId}/proposals/${proposalId}/ai/chat`, {
    message,
    revision,
    history: [],
  });

  if (!res.ok) return { error: `${res.status} ${(await res.text()).slice(0, 300)}` };

  const reader = res.body?.getReader();
  if (!reader) return { error: 'no stream' };
  const decoder = new TextDecoder();
  let raw = '';
  const deadline = Date.now() + 150_000;

  while (Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    if (raw.includes('event: done') || raw.includes('event: error')) break;
  }
  try {
    await reader.cancel();
  } catch {
    // already closed
  }

  const events = raw.split('\n\n').map((chunk) => {
    const name = /event: (.+)/.exec(chunk)?.[1];
    const data = /data: (.+)/.exec(chunk)?.[1];
    return { name, data: data ? JSON.parse(data) : null };
  });

  const failure = events.find((event) => event.name === 'error');
  if (failure) return { error: JSON.stringify(failure.data).slice(0, 300) };

  const done = events.find((event) => event.name === 'done')?.data;
  if (!done) return { error: 'stream ended without a done event' };

  void doc;
  return {
    changed: Boolean(done.changed),
    revision: done.revision,
    doc: done.doc as Doc,
    model: done.model ?? '',
    text: done.text ?? '',
    summary: done.summary ?? '',
  };
}

async function aiSpec() {
  const row = seeded.find((entry) => entry.template === 'estimate')!;
  let payload = await ownerApi.json<{ proposal: { doc: Doc; revision: number } }>(
    `/workspaces/${workspaceId}/proposals/${row.id}`,
  );

  const cases: { name: string; message: string; check: (doc: Doc) => string | null }[] = [
    {
      name: 'adds an executive summary page',
      message: 'Add an executive summary as a new page right after the cover: a heading and two short paragraphs.',
      check: (doc) =>
        doc.blocks.some((block) => block.type === 'heading' && /executive/i.test(block.text ?? ''))
          ? null
          : 'no executive summary heading',
    },
    {
      name: 'builds a three-tier pricing table',
      message:
        'Add a pricing table with three tiers: Starter, Studio and Scale, with one-time price and what is included for each.',
      check: (doc) => {
        const tables = doc.blocks.filter((block) => block.type === 'table');
        const tiers = tables.find((table) => /starter/i.test(table.rows.flat().join(' ')) && /scale/i.test(table.rows.flat().join(' ')));
        if (!tiers) return `no tier table (${tables.length} tables)`;
        if (tiers.rows.length < 3) return `tier table has ${tiers.rows.length} rows`;
        return null;
      },
    },
    {
      name: 'changes theme and studio URL',
      message: 'Set the theme preset to ink, the accent to #123456 and the studio URL to www.example.com.',
      check: (doc) =>
        doc.theme.preset === 'ink' && doc.theme.accent.toLowerCase() === '#123456' && doc.theme.siteUrl === 'www.example.com'
          ? null
          : `theme ${doc.theme.preset}/${doc.theme.accent}/${doc.theme.siteUrl ?? '-'}`,
    },
  ];

  for (const entry of cases) {
    const before = payload.proposal.revision;
    const turn = await aiTurn(entry.message, row.id, payload.proposal.doc, before);
    if ('error' in turn) {
      record('ai', entry.name, false, turn.error);
      payload = await ownerApi.json(`/workspaces/${workspaceId}/proposals/${row.id}`);
      continue;
    }
    const problem = entry.check(turn.doc);
    record('ai', entry.name, !problem, problem ?? `${turn.model} · rev ${before}→${turn.revision} · ${turn.summary.slice(0, 60)}`);
    payload = await ownerApi.json(`/workspaces/${workspaceId}/proposals/${row.id}`);
  }

  // An invalid theme preset must be refused rather than silently applied.
  const before = payload.proposal.doc.theme.preset;
  const bad = await aiTurn('Set the theme preset to neon please.', row.id, payload.proposal.doc, payload.proposal.revision);
  const after = (await ownerApi.json<{ proposal: { doc: Doc } }>(`/workspaces/${workspaceId}/proposals/${row.id}`)).proposal.doc;
  record(
    'ai',
    'unknown preset does not corrupt the theme',
    after.theme.preset === before,
    'error' in bad ? `turn error: ${bad.error.slice(0, 80)}` : `preset ${before} → ${after.theme.preset}`,
  );

  const quota = await ownerApi.json<{ quota: { used: number; limit: number } }>(
    `/workspaces/${workspaceId}/proposals/${row.id}/ai/quota`,
  );
  record('ai', 'quota counts the turns', quota.quota.used > 0, `${quota.quota.used}/${quota.quota.limit}`);
}

/* ---------------------------------------------------------------- 8. images */

async function imageSpec() {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAIAQMAAAD+wSzIAAAABlBMVEX///+/v7+jQ3Y5AAAADklEQVQI12P4AIX8EAgALgAD/aNpbtEAAAAASUVORK5CYII=',
    'base64',
  );
  try {
    const upload = await ownerApi.postRaw<{ image: { url: string; fileId: string } }>(
      `/workspaces/${workspaceId}/uploads`,
      png,
      'image/png',
    );
    const head = await fetch(upload.image.url, { method: 'GET' });
    record('images', 'ImageKit upload returns a live URL', head.ok, upload.image.url.slice(0, 60));
  } catch (err) {
    record('images', 'ImageKit upload returns a live URL', false, (err as Error).message.slice(0, 200));
  }
}

/* ------------------------------------------------------------ 9. PDF import */

async function importSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await page.goto(`${BASE}/dashboard/proposals`);
  await page.getByRole('button', { name: /import pdf/i }).click();

  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.locator('input[type="file"]').setInputFiles(sourcePdf);
  await page.waitForTimeout(4000);

  const bodyText = await dialog.innerText();
  const detected = /(\d+)\s+pages?/i.exec(bodyText)?.[1];
  record('import', 'PDF text is read in the browser', Boolean(detected), `${detected ?? '?'} pages detected`);

  const createButton = dialog.getByRole('button', { name: /create proposal/i });
  const enabled = await createButton.isEnabled();
  if (!enabled) {
    record('import', 'imported PDF becomes a proposal', false, 'create stayed disabled');
    await context.close();
    return;
  }

  await createButton.click();
  await page.waitForURL(/\/dashboard\/proposals\/[a-f0-9]{24}/, { timeout: 30_000 });
  const id = page.url().split('/').pop() ?? '';
  await page.locator('.doc-page[data-doc-page]').first().waitFor();

  const imported = await ownerApi.json<{ proposal: { doc: Doc } }>(`/workspaces/${workspaceId}/proposals/${id}`);
  const sourcePages = await pdfPageCount(fs.readFileSync(sourcePdf));
  const docPages = templatePageCount(imported.proposal.doc);
  const pages = await measurePages(page);
  const overflowing = pages.filter((entry) => entry.overflow > 1).length;

  record(
    'import',
    'imported PDF becomes a proposal',
    docPages >= sourcePages && overflowing === 0,
    `${sourcePages} PDF pages → ${docPages} document pages · ${overflowing} overflowing`,
  );
  await shot(page, 'import-saqrih');
  await context.close();
}

/* ---------------------------------------------------------------- 10. export */

async function exportSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  // A document whose sections all fit: the layout matrix owns the page-count
  // contract, this spec owns the exporter and the checklist in front of it.
  const row = seeded.find((entry) => entry.template === 'service')!;

  await openEditor(page, row.id);
  await page.waitForTimeout(1500);

  await page.getByRole('button', { name: /export pdf/i }).click();

  // The pre-flight checklist is the last stop before the print dialog.
  const preflight = page.getByRole('dialog');
  await preflight.waitFor({ timeout: 10_000 });
  const checklist = await preflight.innerText();
  const claimedPages = Number(/(\d+)\s+pages?/i.exec(checklist)?.[1] ?? 0);
  record(
    'export',
    'pre-flight counts the pages and names the print settings',
    claimedPages === row.pages && checklist.includes('Background graphics') && checklist.includes('A4'),
    `${claimedPages}/${row.pages} pages`,
  );
  await preflight.getByRole('button', { name: /print \/ save as pdf/i }).click();

  // The exporter clones the pages into a print frame; that frame is the PDF.
  let html = '';
  for (let attempt = 0; attempt < 30 && !html; attempt += 1) {
    await page.waitForTimeout(400);
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue;
      try {
        const hasPages = await frame.evaluate(() => Boolean(document.querySelector('.doc-print-root .doc-page')));
        if (hasPages) {
          html = await frame.evaluate(() => document.documentElement.outerHTML);
          break;
        }
      } catch {
        // frame went away
      }
    }
  }

  if (!html) {
    record('export', 'export builds a print document', false, 'no print frame appeared');
    await context.close();
    return;
  }

  const htmlPath = path.join(OUT, 'export-saqrih.html');
  fs.writeFileSync(htmlPath, html);
  record('export', 'export builds a print document', true, `${html.length} chars`);

  const printPage = await context.newPage();
  await printPage.setContent(html, { waitUntil: 'load' });
  await printPage.emulateMedia({ media: 'print' });
  const pdf = await printPage.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfPath = path.join(OUT, 'export-saqrih.pdf');
  fs.writeFileSync(pdfPath, pdf);

  const pdfPages = await pdfPageCount(pdf);
  record('export', 'exported PDF has one page per document page', pdfPages === row.pages, `${pdfPages}/${row.pages} pages`);

  // The audit POST is fired alongside the print, so poll instead of racing it.
  let labels: string[] = [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const detail = await ownerApi.json<{ versions: { label: string }[] }>(
      `/workspaces/${workspaceId}/proposals/${row.id}/versions`,
    );
    labels = detail.versions.map((version) => version.label);
    if (labels.some((label) => /export/i.test(label))) break;
    await page.waitForTimeout(500);
  }
  record(
    'export',
    'export is recorded on the proposal',
    labels.some((label) => /export/i.test(label)),
    labels.join(', ').slice(0, 120),
  );

  await printPage.close();
  await context.close();
}

/* ------------------------------------------------------------ 11. persistence */

async function persistenceSpec(browser: Awaited<ReturnType<typeof launch>>, galleryId: string, apis: Awaited<ReturnType<typeof setupAccounts>>) {
  if (!galleryId) {
    record('persistence', 'gallery-created proposal available', false, 'the gallery step did not create one');
    return;
  }
  const list = await ownerApi.json<{ proposals: { id: string; blockCount: number }[] }>(
    `/workspaces/${workspaceId}/proposals`,
  );
  record('persistence', 'dashboard lists every proposal', list.proposals.length >= seeded.length + 1, `${list.proposals.length} rows`);

  // A user who is not a member of this workspace must not read its proposals.
  const outsider = new Api();
  await outsider.register('E2E Outsider', `e2e.outsider.${stamp}@studio.test`, 'E2eOutsiderPass1234');
  const outsiderWorkspace = await outsider.workspaceId();
  const blocked = await outsider.status(`/workspaces/${workspaceId}/proposals/${seeded[0].id}`);
  const viaOwnWorkspace = await outsider.status(`/workspaces/${outsiderWorkspace}/proposals/${seeded[0].id}`);
  record(
    'persistence',
    'non-members cannot read a proposal',
    (blocked === 403 || blocked === 404) && (viaOwnWorkspace === 404 || viaOwnWorkspace === 403),
    `status ${blocked} / own workspace ${viaOwnWorkspace}`,
  );
  void apis;

  const versions = await ownerApi.json<{ versions: { id: string; label: string }[] }>(
    `/workspaces/${workspaceId}/proposals/${seeded[0].id}/versions`,
  );
  record('persistence', 'version history is readable', Array.isArray(versions.versions), `${versions.versions.length} snapshots`);

  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await openEditor(page, galleryId);
  await page.reload();
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  record('persistence', 'deep link survives a reload', true);

  // Mobile width, still usable.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  record('persistence', 'editor fits a 390px screen', mobileOverflow <= 2, `${mobileOverflow}px overflow`);
  await shot(page, 'editor-mobile');
  await context.close();

  const archived = await ownerApi.status(`/workspaces/${workspaceId}/proposals/${galleryId}`, { method: 'DELETE' });
  const after = await ownerApi.json<{ proposals: { id: string }[] }>(`/workspaces/${workspaceId}/proposals`);
  record(
    'persistence',
    'archiving removes it from the list',
    archived === 200 && !after.proposals.some((entry) => entry.id === galleryId),
    `status ${archived}`,
  );
}

/* --------------------------------------------------------- 12. templates page */

async function templatesSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await page.goto(`${BASE}/dashboard/templates`);
  await page.getByRole('heading', { name: 'Templates' }).waitFor({ timeout: 20_000 });

  const cards = page.getByRole('button', { name: /use template/i });
  const cardCount = await cards.count();
  const thumbnails = await page.locator('.doc-page[data-doc-page]').count();
  record(
    'templates',
    'every template renders a real A4 cover',
    cardCount === TEMPLATES.length && thumbnails >= TEMPLATES.length,
    `${cardCount} cards · ${thumbnails} rendered pages`,
  );

  const expectations = await page.locator('section').evaluateAll((sections) =>
    sections.map((section) => (section.textContent ?? '').trim().slice(0, 40)),
  );
  record('templates', 'cards are grouped by category', expectations.length >= 5, expectations.join(' | ').slice(0, 120));

  await page.getByRole('button', { name: /^preview$/i }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ timeout: 10_000 });
  // Pages are measured after mount, so give the modal a beat to finish.
  await page.waitForTimeout(1500);
  const previewPages = await dialog.locator('.doc-page[data-doc-page]').count();
  const previewText = await dialog.innerText();
  const claimed = Number(/(\d+) pages?/.exec(previewText)?.[1] ?? 0);
  record(
    'templates',
    'preview modal renders every page',
    claimed > 0 && previewPages === claimed,
    `${previewPages} rendered · ${claimed} claimed`,
  );
  await shot(page, 'templates-preview');
  await dialog.getByRole('button', { name: /close/i }).first().click();

  await page.getByRole('button', { name: /use template/i }).first().click();
  const createDialog = page.getByRole('dialog');
  await createDialog.waitFor();
  const title = `Template use ${stamp}`;
  await createDialog.locator('#tpl-title').fill(title);
  await createDialog.locator('#tpl-client').fill('E2E Client');
  await createDialog.getByRole('button', { name: /^create$/i }).click();
  await page.waitForURL(/\/dashboard\/proposals\/[a-f0-9]{24}/, { timeout: 30_000 });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  const createdId = page.url().split('/').pop() ?? '';
  const created = await ownerApi.json<{ proposal: { title: string; doc: Doc } }>(
    `/workspaces/${workspaceId}/proposals/${createdId}`,
  );
  record(
    'templates',
    'use template creates that document',
    created.proposal.title === title && created.proposal.doc.blocks.length >= 1,
    `${created.proposal.doc.blocks.length} blocks`,
  );
  await context.close();
}

/* ------------------------------------------------------------ 13. history */

async function historySpec(browser: Awaited<ReturnType<typeof launch>>) {
  const row = seeded.find((entry) => entry.template === 'service')!;
  const base = `/workspaces/${workspaceId}/proposals/${row.id}`;
  const before = await ownerApi.json<{ proposal: { revision: number; doc: Doc } }>(base);

  const version = await ownerApi.json<{ version: { id: string; revision: number } }>(`${base}/checkpoint`, {
    method: 'POST',
    body: JSON.stringify({ label: `E2E snapshot ${stamp}` }),
  });

  // Change the document so a restore has something to undo.
  const edited = structuredClone(before.proposal.doc) as Doc;
  const heading = edited.blocks.find((block) => block.type === 'heading');
  if (heading && heading.type === 'heading') heading.text = `Changed by e2e ${stamp}`;
  const patched = await ownerApi.json<{ proposal: { revision: number } }>(base, {
    method: 'PATCH',
    body: JSON.stringify({ doc: edited, revision: before.proposal.revision }),
  });
  record(
    'history',
    'a version is saved and the document moves on',
    patched.proposal.revision === before.proposal.revision + 1,
    `r${before.proposal.revision} → r${patched.proposal.revision}`,
  );

  const list = await ownerApi.json<{ versions: { id: string; label: string; author: string }[] }>(
    `${base}/versions`,
  );
  const snapshot = list.versions.find((entry) => entry.id === version.version.id);
  record(
    'history',
    'the list shows the label and the author',
    Boolean(snapshot && snapshot.author.length > 0),
    `${list.versions.length} snapshots · author "${snapshot?.author ?? ''}"`,
  );

  const preview = await ownerApi.json<{ version: { doc: Doc } }>(`${base}/versions/${version.version.id}`);
  const previewHeading = preview.version.doc.blocks.find((block) => block.type === 'heading');
  record(
    'history',
    'the snapshot keeps the document it was taken from',
    Boolean(previewHeading && previewHeading.type === 'heading' && previewHeading.text !== `Changed by e2e ${stamp}`),
    previewHeading && 'text' in previewHeading ? previewHeading.text.slice(0, 40) : '',
  );

  // Restore through the drawer, which is what a user actually clicks.
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await openEditor(page, row.id);
  await page.getByRole('button', { name: /history/i }).click();
  const drawer = page.locator('aside').filter({ hasText: 'Version history' });
  await drawer.waitFor({ timeout: 10_000 });
  // The list arrives from the API: wait for the row itself, not just the shell.
  await drawer.getByText(`E2E snapshot ${stamp}`).first().waitFor({ timeout: 15_000 }).catch(() => null);
  const drawerText = await drawer.innerText();
  record('history', 'the drawer lists snapshots', drawerText.includes(`E2E snapshot ${stamp}`), `${list.versions.length} rows`);

  await page.locator('#version-label').fill(`Drawer snapshot ${stamp}`);
  await drawer.getByRole('button', { name: /^save$/i }).click();
  await page.waitForTimeout(1200);
  const afterSave = await ownerApi.json<{ versions: { label: string }[] }>(`${base}/versions`);
  record(
    'history',
    'saving a version from the drawer works',
    afterSave.versions.some((entry) => entry.label === `Drawer snapshot ${stamp}`),
    `${afterSave.versions.length} snapshots`,
  );

  page.on('dialog', (dialogEvent) => void dialogEvent.accept());
  await drawer
    .locator('li')
    .filter({ hasText: `E2E snapshot ${stamp}` })
    .getByRole('button', { name: /restore/i })
    .click();

  // Restore writes and reloads the canvas: wait for the revision to move.
  let restored: { proposal: { revision: number; doc: Doc } } | null = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.waitForTimeout(500);
    restored = await ownerApi.json<{ proposal: { revision: number; doc: Doc } }>(base);
    if (restored.proposal.revision > patched.proposal.revision) break;
  }
  if (!restored) throw new Error('restore never answered');
  const restoredHeading = restored.proposal.doc.blocks.find((block) => block.type === 'heading');
  record(
    'history',
    'restore brings the earlier document back',
    Boolean(restoredHeading && 'text' in restoredHeading && restoredHeading.text !== `Changed by e2e ${stamp}`),
    `now r${restored.proposal.revision}`,
  );

  const finalList = await ownerApi.json<{ versions: { label: string }[] }>(`${base}/versions`);
  record(
    'history',
    'the replaced document is kept as “Before restore”',
    finalList.versions.some((entry) => entry.label === 'Before restore'),
    finalList.versions.map((entry) => entry.label).slice(0, 4).join(', '),
  );
  await shot(page, 'history-drawer');
  await context.close();
}

/* --------------------------------------------------------------- 14. share */

async function shareSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const row = seeded.find((entry) => entry.template === 'service')!;
  const base = `/workspaces/${workspaceId}/proposals/${row.id}`;
  const created = await ownerApi.json<{ share: { id: string; token: string } }>(`${base}/shares`, {
    method: 'POST',
    body: JSON.stringify({ days: null }),
  });

  const listed = await ownerApi.json<{ shares: { id: string; viewCount: number }[] }>(`${base}/shares`);
  record(
    'share',
    'a link is created and listed without its token',
    listed.shares.some((entry) => entry.id === created.share.id) && !JSON.stringify(listed).includes(created.share.token),
    `${listed.shares.length} active links`,
  );

  // A signed-out browser, with no cookies at all.
  const stranger = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await stranger.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${BASE}/s/${created.share.token}`);
  await page.locator('.doc-page[data-doc-page]').first().waitFor({ timeout: 25_000 });
  await page.waitForTimeout(2000);
  const pages = await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').count();
  const text = await page.locator('body').innerText();
  record(
    'share',
    'a signed-out visitor reads the whole document',
    pages === row.pages && /read only/i.test(text),
    `${pages}/${row.pages} pages`,
  );

  // Print, through the same exporter the editor uses.
  await page.getByRole('button', { name: /print \/ pdf/i }).click();
  let printHtml = '';
  for (let attempt = 0; attempt < 25 && !printHtml; attempt += 1) {
    await page.waitForTimeout(400);
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue;
      try {
        if (await frame.evaluate(() => Boolean(document.querySelector('.doc-print-root .doc-page')))) {
          printHtml = await frame.evaluate(() => document.documentElement.outerHTML);
          break;
        }
      } catch {
        // frame went away
      }
    }
  }
  record('share', 'the visitor can print the document', printHtml.length > 0, `${printHtml.length} chars`);
  await shot(page, 'share-public');

  const views = await ownerApi.json<{ shares: { id: string; viewCount: number }[] }>(`${base}/shares`);
  record(
    'share',
    'the view is counted',
    (views.shares.find((entry) => entry.id === created.share.id)?.viewCount ?? 0) > 0,
    `views ${views.shares.find((entry) => entry.id === created.share.id)?.viewCount ?? 0}`,
  );

  const revoke = await ownerApi.status(`${base}/shares/${created.share.id}`, { method: 'DELETE' });
  const apiAfter = await new Api().status(`/public/shares/${created.share.token}`);
  await page.goto(`${BASE}/s/${created.share.token}`, { waitUntil: 'domcontentloaded' });
  await page.getByText(/not available/i).first().waitFor({ timeout: 20_000 }).catch(() => null);
  const after = await page.locator('body').innerText();
  record(
    'share',
    'revoking kills the link immediately',
    revoke === 200 && /not available/i.test(after) && apiAfter === 404,
    `ui ${/not available/i.test(after) ? 'closed' : 'open'} · api ${apiAfter}`,
  );

  // The modal itself, in the editor.
  const context = await contextFor(browser, ownerApi);
  const editor = await openPage(context);
  await openEditor(editor, row.id);
  await editor.getByRole('button', { name: /^share$/i }).click();
  const dialog = editor.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: /create link/i }).click();
  await editor.waitForTimeout(2000);
  const link = await dialog.locator('input[aria-label="Share link"]').inputValue().catch(() => '');
  record('share', 'the editor creates a link with one click', /\/s\/[0-9a-f]{20,}$/i.test(link), link.slice(-24));
  await context.close();
  await stranger.close();
}

/* --------------------------------------------------- 15. archive and search */

async function archiveSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await page.goto(`${BASE}/dashboard/proposals`);
  await page.getByRole('heading', { name: 'Proposals' }).waitFor({ timeout: 20_000 });

  await page.locator('h3').first().waitFor({ timeout: 20_000 });
  const firstTitle = seeded[0].title;
  await page.getByLabel('Search proposals').fill(firstTitle);
  await page.waitForTimeout(800);
  const filtered = await page.locator('h3').count();
  record('archive', 'search filters the list live', filtered >= 1 && filtered < seeded.length, `${filtered} of ${seeded.length} cards`);
  await page.getByLabel('Search proposals').fill('');
  await page.waitForTimeout(400);

  // Bulk archive two rows in one request.
  await page.locator('h3').first().waitFor({ timeout: 20_000 });
  const boxes = page.getByRole('checkbox');
  const total = await boxes.count();
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole('button', { name: /^archive$/i }).first().click();
  await page.waitForTimeout(1500);

  const archivedList = await ownerApi.json<{ proposals: { id: string; title: string }[] }>(
    `/workspaces/${workspaceId}/proposals?archived=1`,
  );
  record(
    'archive',
    'bulk archive moves the selected rows',
    archivedList.proposals.length >= 2,
    `${archivedList.proposals.length} archived · ${total} rows seen`,
  );

  await page.getByRole('button', { name: /^archived$/i }).click();
  await page.locator('h3').first().waitFor({ timeout: 20_000 }).catch(() => null);
  await page.waitForTimeout(800);
  const archivedCards = await page.locator('h3').count();
  record('archive', 'the Archived tab lists them', archivedCards >= 2, `${archivedCards} cards`);
  await shot(page, 'archive-tab');

  // Restore the first archived row from its card.
  await page.getByRole('button', { name: /restore/i }).first().click();
  await page.waitForTimeout(1500);
  let stillArchived = await ownerApi.json<{ proposals: { id: string }[] }>(
    `/workspaces/${workspaceId}/proposals?archived=1`,
  );
  for (let attempt = 0; attempt < 10 && stillArchived.proposals.length === archivedList.proposals.length; attempt += 1) {
    await page.waitForTimeout(500);
    stillArchived = await ownerApi.json<{ proposals: { id: string }[] }>(
      `/workspaces/${workspaceId}/proposals?archived=1`,
    );
  }
  record(
    'archive',
    'a row restores back to Active',
    stillArchived.proposals.length === archivedList.proposals.length - 1,
    `${archivedList.proposals.length} → ${stillArchived.proposals.length}`,
  );

  const active = await ownerApi.json<{ proposals: { id: string }[] }>(`/workspaces/${workspaceId}/proposals`);
  record(
    'archive',
    'restored rows are readable again',
    active.proposals.length >= seeded.length - 1,
    `${active.proposals.length} active`,
  );

  await page.getByRole('button', { name: /^active$/i }).click();
  await page.waitForTimeout(800);
  await context.close();
}

/* ---------------------------------------------------------- 16. live sync */

async function liveSpec(browser: Awaited<ReturnType<typeof launch>>, apis: Awaited<ReturnType<typeof setupAccounts>>) {
  const row = seeded.find((entry) => entry.template === 'quote') ?? seeded[1];
  const a = await contextFor(browser, ownerApi);
  // A second account, so presence has someone to show.
  const b = await contextFor(browser, apis.editorApi);
  const c = await contextFor(browser, ownerApi);
  const pageA = await openPage(a);
  const pageB = await openPage(b);
  const pageC = await openPage(c);

  await openEditor(pageA, row.id);
  await openEditor(pageB, row.id);
  // The third tab watches a different proposal, so its dirty state is its own.
  await openEditor(pageC, seeded[1].id);
  await pageB.waitForTimeout(2500);

  const presence = await pageA.locator('[title^="Also here"]').count();
  record('live', 'two viewers see each other', presence > 0, `${presence} presence badges`);

  const title = `Saved in A ${stamp}`;
  await pageA.getByLabel('Proposal title').fill(title);

  // The feed can take up to three seconds to poll a change through.
  let bTitle = '';
  for (let attempt = 0; attempt < 16; attempt += 1) {
    bTitle = await pageB.getByLabel('Proposal title').inputValue();
    if (bTitle === title) break;
    await pageB.waitForTimeout(1000);
  }
  record('live', 'a save in one tab reaches the other', bTitle === title, `B shows "${bTitle.slice(0, 40)}"`);

  // A third tab with unsaved edits must be told, not silently overwritten.
  // The tab types first, then someone else writes, so its save is already stale.
  const other = seeded[1];
  const fresh = await ownerApi.json<{ proposal: { revision: number } }>(
    `/workspaces/${workspaceId}/proposals/${other.id}`,
  );
  await pageC.getByLabel('Proposal title').fill(`Dirty in C ${stamp}`);
  await ownerApi.json(`/workspaces/${workspaceId}/proposals/${other.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ title: `Written elsewhere ${stamp}`, revision: fresh.proposal.revision }),
  });

  let conflict = 0;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    conflict = await pageC.getByText(/changed somewhere else/i).count();
    if (conflict > 0) break;
    await pageC.waitForTimeout(500);
  }
  const keptText = await pageC.getByLabel('Proposal title').inputValue();
  record(
    'live',
    'a dirty tab gets the conflict banner',
    conflict > 0 && keptText === `Dirty in C ${stamp}`,
    `${conflict} banner(s) · title "${keptText.slice(0, 30)}"`,
  );
  await shot(pageC, 'live-conflict');

  await a.close();
  await b.close();
  await c.close();
}

/* -------------------------------------------------------- 17. activity feed */

async function activitySpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);
  await page.goto(`${BASE}/dashboard`);
  await page.getByText('Recent activity').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const rows = await page.locator('li', { hasText: /created|archived|restored|shared|updated/i }).count();
  record('activity', 'the overview lists recent actions', rows > 0, `${rows} entries`);
  await context.close();
}

/* -------------------------------------------------------------------- run */

/** One broken step must not take the rest of the matrix down with it. */
async function step(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    const message = (err instanceof Error ? err.message : String(err)).split('\n')[0].slice(0, 220);
    record(name, 'completed without throwing', false, message);
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const started = Date.now();
  const apis = await setupAccounts();
  await seedProposals();

  // E2E_ONLY=live,activity re-runs just those sections; E2E_SKIP=export,share
  // leaves them out. The PDF checks need a headless browser, so a headed run skips them.
  const list = (value: string | undefined) =>
    (value ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  const only = list(process.env.E2E_ONLY);
  const skip = list(process.env.E2E_SKIP);
  const run = (name: string, fn: () => Promise<void>) =>
    (only.length && !only.includes(name)) || skip.includes(name) ? Promise.resolve() : step(name, fn);

  const browser = await launch();
  let galleryId = '';
  try {
    await run('auth', () => authSpec(browser));
    await run('roles', () => rolesSpec(apis));
    await run('gallery', async () => {
      galleryId = await gallerySpec(browser);
    });
    await run('layout', () => layoutSpec(browser));
    await run('editor', () => editorSpec(browser));
    await run('ai', () => aiSpec());
    await run('images', () => imageSpec());
    await run('import', () => importSpec(browser));
    await run('export', () => exportSpec(browser));
    await run('templates', () => templatesSpec(browser));
    await run('history', () => historySpec(browser));
    await run('share', () => shareSpec(browser));
    await run('archive', () => archiveSpec(browser));
    await run('live', () => liveSpec(browser, apis));
    await run('activity', () => activitySpec(browser));
    await run('persistence', () => persistenceSpec(browser, galleryId, apis));
  } finally {
    await browser.close();
  }

  const failed = results.filter((entry) => !entry.ok);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, minutes: (Date.now() - started) / 60000 }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)}s`);
  if (failed.length) console.log('failed:', failed.map((entry) => `${entry.area}/${entry.name}`).join(' | '));
  process.exitCode = failed.length ? 1 : 0;
}

await main();
