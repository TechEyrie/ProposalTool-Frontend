/**
 * The user-facing round of work, checked in a real browser:
 *
 *   1. mobile navigation
 *   2. the overview built around recent proposals + a New proposal CTA
 *   3. no invented plan card
 *   4. a real first-run state
 *   5. the export pre-flight checklist
 *   6. share-link open tracking
 *   7. client approve / request changes from the shared link
 *   8. intake answers survive a reload
 *  10. no 10–11px body copy on the reading surfaces
 *
 *   cd frontend && node ../backend/node_modules/tsx/dist/cli.mjs scripts/e2e/product.mts
 *
 * Requires the backend on :4000 and the frontend on :3000.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { Api, BASE, OUT, contextFor, launch, record, results } from './lib.mts';
import { buildTemplate } from '../../lib/document/templates';

const owner = { name: 'Product Owner', email: 'product.owner@studio.test', password: 'ProductPass1234' };

const ownerApi = new Api();
let workspaceId = '';
let proposalId = '';
let shareToken = '';
let intakeToken = '';
let pages = 0;

async function openEditor(page: Page, id: string): Promise<void> {
  await page.goto(`${BASE}/dashboard/proposals/${id}`, { waitUntil: 'domcontentloaded' });
  // The hidden measuring page is also a .doc-page; only the real pages count.
  const rendered = page.locator('.doc-page[data-doc-page]:not([data-export-skip])').first();
  try {
    await rendered.waitFor({ timeout: 12_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await rendered.waitFor({ timeout: 25_000 });
  }
  await page.waitForTimeout(400);
}

/** Visible text nodes below the `min` size, so the claim is measured, not felt. */
async function smallText(page: Page, min = 11.5): Promise<{ size: number; text: string }[]> {
  return page.evaluate((floor) => {
    const rows: { size: number; text: string }[] = [];
    for (const element of Array.from(document.querySelectorAll('body *'))) {
      // Document pages carry their own typography by design, and avatars are
      // decoration with proportional initials: neither is UI copy.
      if (element.closest('.doc-page, [aria-hidden="true"]')) continue;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const box = element.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) continue;
      const own = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim())
        .map((node) => (node.textContent ?? '').trim())
        .join(' ')
        .slice(0, 48);
      if (!own) continue;
      rows.push({ size: Number.parseFloat(style.fontSize), text: own });
    }
    return rows.filter((row) => row.size < floor).slice(0, 12);
  }, min);
}

async function setup() {
  // The account is stable across runs so the hourly registration limit is not
  // part of the test; a fresh one is registered the first time.
  try {
    await ownerApi.register(owner.name, owner.email, owner.password);
  } catch {
    await ownerApi.login(owner.email, owner.password);
  }
  // A registration can land the account without its first workspace if the
  // server hiccups halfway; the fixture repairs that instead of dying.
  const { workspaces } = await ownerApi.json<{ workspaces: { id: string }[] }>('/workspaces');
  workspaceId =
    workspaces[0]?.id ??
    (
      await ownerApi.json<{ workspace: { id: string } }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: 'Product workspace' }),
      })
    ).workspace.id;

  const doc = buildTemplate('service', { title: 'Nordwell rebrand', client: 'Nordwell' });
  const created = await ownerApi.json<{ proposal: { id: string } }>(`/workspaces/${workspaceId}/proposals`, {
    method: 'POST',
    body: JSON.stringify({ title: 'Nordwell rebrand', client: 'Nordwell', doc }),
  });
  proposalId = created.proposal.id;

  const share = await ownerApi.json<{ share: { token: string } }>(
    `/workspaces/${workspaceId}/proposals/${proposalId}/shares`,
    { method: 'POST', body: JSON.stringify({ days: null }) },
  );
  shareToken = share.share.token;

  const intake = await ownerApi.json<{ intakeLink: { token: string } }>(`/workspaces/${workspaceId}/intakes`, {
    method: 'POST',
    body: JSON.stringify({ templateId: 'service', label: 'Product review intake' }),
  });
  intakeToken = intake.intakeLink.token;

  record('setup', 'workspace, proposal, share link and intake link', Boolean(shareToken && intakeToken));
}

/* ------------------------------------------------------------ 2, 3, 4, 10 */

async function overviewSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${BASE}/dashboard`);
  await page.getByText('Your proposals').waitFor({ timeout: 25_000 });

  const body = await page.locator('body').innerText();
  record('dashboard', 'the overview lists recent work', body.includes('Nordwell rebrand'));
  record(
    'dashboard',
    'no invented plan card',
    !/Plan\s*\n?\s*Free/i.test(body) && !body.includes('5 workspaces, unlimited documents'),
  );

  const newProposal = page.getByRole('link', { name: /new proposal/i }).first();
  record('dashboard', 'a New proposal action is on the overview', (await newProposal.count()) > 0);
  await newProposal.click();
  await page.waitForURL(/\/dashboard\/proposals/, { timeout: 20_000 });
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ timeout: 15_000 });
  record('dashboard', 'the CTA opens the create dialog', (await dialog.innerText()).includes('Start from'));
  await dialog.getByRole('button', { name: /^cancel$/i }).click();
  await dialog.waitFor({ state: 'hidden', timeout: 10_000 });

  const small = await smallText(page);
  record('type', 'proposals list has no sub-11.5px copy', small.length === 0, JSON.stringify(small));

  await page.goto(`${BASE}/dashboard`);
  await page.getByText('Your proposals').waitFor({ timeout: 25_000 });
  await page.waitForTimeout(400);
  const smallDash = await smallText(page);
  record('type', 'overview has no sub-11.5px copy', smallDash.length === 0, JSON.stringify(smallDash));
  await context.close();
}

async function firstRunSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  // A brand-new workspace, without needing a brand-new account.
  await context.route('**/api/workspaces/*/proposals*', (route) =>
    route.fulfill({ json: { proposals: [] } }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${BASE}/dashboard`);
  await page.getByText('Your first proposal is one page away.').waitFor({ timeout: 25_000 });
  const body = await page.locator('body').innerText();
  record(
    'first-run',
    'a real empty state with three ways in',
    body.includes('Start from a template') && body.includes('Import a PDF') && body.includes('Answer a guided form'),
  );
  await page.getByRole('link', { name: /import a pdf/i }).click();
  await page.waitForURL(/\/dashboard\/proposals/, { timeout: 20_000 });
  await page.getByRole('dialog').waitFor({ timeout: 15_000 });
  record('first-run', 'the empty-state action opens the right tool', true, page.url());
  await context.close();
}

/* ------------------------------------------------------------------- 1 */

async function mobileSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/dashboard`);
  await page.getByText('Your proposals').waitFor({ timeout: 25_000 });

  const nav = page.getByRole('navigation', { name: 'Primary' });
  record('mobile', 'the phone nav is visible', await nav.isVisible());
  const links = nav.getByRole('link');
  record('mobile', 'it carries every destination', (await links.count()) === 4, `${await links.count()} links`);

  await links.filter({ hasText: 'Templates' }).click();
  await page.waitForURL(/\/dashboard\/templates/, { timeout: 20_000 });
  record('mobile', 'tapping a tab navigates', true, page.url());

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  record('mobile', 'no sideways scroll at 390px', overflow <= 2, `${overflow}px`);

  const headerNew = page.getByRole('link', { name: 'New proposal' });
  record('mobile', 'the header offers New proposal', await headerNew.isVisible());
  await page.screenshot({ path: path.join(OUT, 'product-mobile.png') });

  // The editor is the one surface a phone tab bar would cover.
  await openEditor(page, proposalId);
  record('mobile', 'the tab bar steps aside in the editor', (await nav.count()) === 0);
  record(
    'mobile',
    'the canvas still renders at 390px',
    (await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').count()) > 0,
  );
  await page.screenshot({ path: path.join(OUT, 'product-mobile-editor.png') });
  const editorOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  record('mobile', 'the editor still fits at 390px', editorOverflow <= 2, `${editorOverflow}px`);
  await context.close();
}

/* ------------------------------------------------------------------- 5 */

async function exportSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const context = await contextFor(browser, ownerApi);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await openEditor(page, proposalId);

  pages = await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').count();
  await page.getByRole('button', { name: /export pdf/i }).click();

  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ timeout: 10_000 });
  const text = await dialog.innerText();
  const claimed = Number(/(\d+)\s+pages?/i.exec(text)?.[1] ?? 0);
  record('export', 'the checklist counts the pages that will print', claimed === pages, `${claimed}/${pages}`);
  record(
    'export',
    'it names the settings that break the layout',
    ['A4', 'Margins', 'Scale', 'Background graphics', 'Headers and footers'].every((word) => text.includes(word)),
  );
  // Cancelling must not open the browser's print dialog.
  await dialog.getByRole('button', { name: /^cancel$/i }).click();
  await page.waitForTimeout(500);
  record('export', 'cancel returns to the editor', (await page.getByRole('dialog').count()) === 0);
  await page.screenshot({ path: path.join(OUT, 'product-export.png') });
  await context.close();
}

/* ---------------------------------------------------------------- 6, 7 */

async function clientSpec(browser: Awaited<ReturnType<typeof launch>>) {
  // A visitor with no session at all.
  const stranger = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await stranger.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${BASE}/s/${shareToken}`);
  await page.getByText('Does this work for you?').waitFor({ timeout: 25_000 });
  record('review', 'the client sees a verdict prompt', true);

  await page.getByRole('button', { name: /request changes/i }).click();
  await page.locator('#share-notes').fill('Swap the second tier for a monthly retainer.');
  await page.getByLabel('Your name').fill('Dana Okoye');
  await page.getByRole('button', { name: /send note/i }).click();
  await page.getByText(/You asked for changes/).waitFor({ timeout: 15_000 });
  record('review', 'the client can ask for changes', true);

  // The studio's side.
  const shares = await ownerApi.json<{
    shares: { id: string; viewCount: number; firstViewedAt: string | null; review: { outcome: string; feedback: string } | null }[];
  }>(`/workspaces/${workspaceId}/proposals/${proposalId}/shares`);
  const link = shares.shares[0];
  record('share', 'the open is counted', link.viewCount > 0, `${link.viewCount} opens`);
  record('share', 'the first open is recorded', Boolean(link.firstViewedAt), link.firstViewedAt ?? '');
  record(
    'review',
    'the studio receives the note',
    link.review?.outcome === 'changes_requested' && link.review.feedback.includes('monthly retainer'),
    JSON.stringify(link.review),
  );

  const detail = await ownerApi.json<{ proposal: { review: { outcome: string } | null } }>(
    `/workspaces/${workspaceId}/proposals/${proposalId}`,
  );
  record('review', 'the proposal itself carries the verdict', detail.proposal.review?.outcome === 'changes_requested');

  const context = await contextFor(browser, ownerApi);
  const editor = await context.newPage();
  editor.setDefaultTimeout(30_000);
  await openEditor(editor, proposalId);
  const banner = editor.getByText(/Dana Okoye asked for changes/);
  await banner.waitFor({ timeout: 20_000 });
  const bannerText = await editor.locator('body').innerText();
  record('review', 'the editor shows the client note', bannerText.includes('monthly retainer'));

  await editor.getByRole('button', { name: /^share$/i }).click();
  const dialog = editor.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByText(/First opened|Not opened yet/i).first().waitFor({ timeout: 15_000 }).catch(() => null);
  const dialogText = await dialog.innerText();
  record(
    'share',
    'the share dialog shows opens and the verdict',
    /First opened/i.test(dialogText) && /Changes requested/i.test(dialogText),
    dialogText.replace(/\n+/g, ' | ').slice(0, 400),
  );
  await editor.screenshot({ path: path.join(OUT, 'product-review-banner.png') });
  await context.close();

  // The client changes their mind; the studio sees the newer answer.
  await page.getByRole('button', { name: /^approve$/i }).click();
  await page.getByText(/You approved this/).waitFor({ timeout: 15_000 });
  const after = await ownerApi.json<{ shares: { review: { outcome: string } | null }[] }>(
    `/workspaces/${workspaceId}/proposals/${proposalId}/shares`,
  );
  record('review', 'a changed answer replaces the earlier one', after.shares[0].review?.outcome === 'approved');
  await page.screenshot({ path: path.join(OUT, 'product-share-approved.png') });
  await stranger.close();
}

/* ------------------------------------------------------------------- 8 */

async function intakeSpec(browser: Awaited<ReturnType<typeof launch>>) {
  const stranger = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await stranger.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${BASE}/i/${intakeToken}`);
  await page.getByText('Tell us about the project').waitFor({ timeout: 25_000 });

  await page.getByLabel('Client name').fill('Nordwell');
  await page.getByLabel('Project title').fill('Nordwell rebrand');
  await page.waitForTimeout(1200);
  const savedNote = await page.getByText(/Draft saved on this device|Answers are kept in this browser/).count();
  record('intake', 'a draft is kept while typing', savedNote > 0);

  await page.reload();
  await page.getByText('Tell us about the project').waitFor({ timeout: 25_000 });
  const values = await page.locator('main input').evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLInputElement).value),
  );
  record(
    'intake',
    'the answers survive a reload',
    values.includes('Nordwell') && values.includes('Nordwell rebrand'),
    JSON.stringify(values.filter(Boolean)),
  );
  record('intake', 'the restore is announced', (await page.getByText(/Draft restored on this device/).count()) > 0);
  const smallIntake = await smallText(page);
  record('type', 'the client form has no sub-11.5px copy', smallIntake.length === 0, JSON.stringify(smallIntake));
  await page.screenshot({ path: path.join(OUT, 'product-intake.png') });
  await stranger.close();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const started = Date.now();
  await setup();

  const browser = await launch();
  try {
    await overviewSpec(browser);
    await firstRunSpec(browser);
    await mobileSpec(browser);
    await exportSpec(browser);
    await clientSpec(browser);
    await intakeSpec(browser);
  } finally {
    await browser.close();
  }

  const failed = results.filter((entry) => !entry.ok);
  fs.writeFileSync(path.join(OUT, 'product-results.json'), JSON.stringify({ results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)}s`);
  if (failed.length) console.log('failed:', failed.map((entry) => `${entry.area}/${entry.name}`).join(' | '));
  process.exitCode = failed.length ? 1 : 0;
}

await main();
