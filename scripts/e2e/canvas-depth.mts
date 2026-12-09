/**
 * Canvas depth suite: selection formatting, page furniture, layers, comments
 * and zoom, against the running app in real Chromium.
 *
 *   cd frontend && node ../backend/node_modules/tsx/dist/cli.mjs scripts/e2e/canvas-depth.mts
 *
 * Seeds its own proposal and archives it afterwards, so runs never touch (or
 * pile up in) real documents.
 *
 * Requires: backend on :4000, frontend on :3000, a seeded account.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type ConsoleMessage } from 'playwright';
import { Api, BASE, archiveProposal, contextFor, seedProposal } from './lib.mjs';
import { DEFAULT_THEME, createBlock, type Block, type Doc } from '../../lib/document/schema';

const EMAIL = process.env.E2E_EMAIL ?? 'phase5.ui@studio.test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'PhaseFiveUi1234';
const OUT = path.resolve('.tmp/e2e-canvas');
fs.mkdirSync(OUT, { recursive: true });

/** A document that exercises every panel in the suite. */
function depthFixture(): Doc {
  const paragraph = (text: string, frame?: Block['frame']): Block => ({
    ...createBlock('paragraph'),
    text,
    ...(frame ? { frame } : {}),
  });
  return {
    version: 1,
    blocks: [
      { ...createBlock('heading'), text: 'Canvas depth', level: 1 },
      paragraph(
        'We will deliver a considered brand system, a site that loads fast, and the handover your team needs to keep it moving.',
      ),
      { ...createBlock('table') } as Block,
      { ...createBlock('pagebreak'), tone: 'light', layout: 'free' } as Block,
      paragraph(
        'Every frame here can be selected, snapped, duplicated and restacked from the layers panel.',
        { x: 20, y: 20, w: 80, h: 30 },
      ),
      paragraph(
        'Copy that outgrows its frame can be scaled to fit, and each frame carries its own opacity, lock and background.',
        { x: 20, y: 80, w: 80, h: 30 },
      ),
    ],
    theme: { ...DEFAULT_THEME, pageNumbers: true },
  };
}

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name} · ${detail}`);
}

let seeded: { api: Api; workspaceId: string; proposalId: string } | null = null;

async function main() {
  const api = new Api();
  await api.login(EMAIL, PASSWORD);
  const workspaceId = await api.workspaceId();
  const proposalId = await seedProposal(api, workspaceId, `Canvas depth ${Date.now()}`, depthFixture());
  seeded = { api, workspaceId, proposalId };

  const browser = await chromium.launch();
  const context = await contextFor(browser, api);
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);

  const problems: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error') problems.push(message.text().slice(0, 200));
  });
  page.on('pageerror', (error) => problems.push(String(error).slice(0, 200)));

  await page.goto(`${BASE}/dashboard/proposals/${proposalId}`, { waitUntil: 'domcontentloaded' });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  await page.waitForTimeout(800);

  // ------------------------------------------------------- selection styling
  const firstParagraph = page.locator('.doc-page[data-doc-page] .doc-p').first();
  await firstParagraph.click();
  const domSize = await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('.doc-p[contenteditable="true"]');
    if (!host) return null;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const text = walker.nextNode();
    if (!text) return null;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, Math.min(8, text.textContent?.length ?? 0));
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return range.toString();
  });
  record('selection', Boolean(domSize && domSize.trim().length > 0), `selected “${domSize ?? ''}”`);

  await page.locator('[aria-label="Font size in points"]').fill('24');
  await page.locator('[aria-label="Font size in points"]').press('Enter');
  await page.waitForTimeout(400);

  const applied = await page.evaluate(() => {
    const spans = Array.from(
      document.querySelectorAll<HTMLElement>('.doc-page[data-doc-page] [contenteditable="true"] span'),
    );
    const sizes = spans
      .map((span) => span.style.fontSize)
      .filter(Boolean)
      .map((value) => value.replace('pt', ''));
    return sizes;
  });
  record('font size applies to the selection', applied.includes('24'), `sizes ${applied.join(', ')}`);

  const toolbarValue = await page.locator('[aria-label="Font size in points"]').inputValue();
  record('toolbar reports the selected size', toolbarValue === '24', `input reads “${toolbarValue}”`);

  // Bold via the bubble/keyboard path: execCommand on the same range.
  await page.locator('[aria-label="Bold"]').first().click();
  // Wait for the autosave to land before reloading, otherwise the check would
  // test the debounce rather than persistence.
  await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(1200);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  await page.waitForTimeout(900);
  const persisted = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>('.doc-page[data-doc-page] [contenteditable="true"] span'),
    )
      .map((span) => span.style.fontSize)
      .filter(Boolean),
  );
  record('font size survives reload', persisted.includes('24pt'), `sizes ${persisted.join(', ')}`);

  // ------------------------------------------------------------ page furniture
  await page.getByRole('button', { name: /Theme/ }).click();
  await page.locator('[aria-label="Header left"]').fill('TechEyrie');
  await page.locator('[aria-label="Footer centre"]').fill('Page {page} of {pages}');
  await page.waitForTimeout(400);
  // The panel is modal: its backdrop closes it.
  await page.locator('.fixed.inset-0.z-30').last().click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(300);

  const furniture = await page.evaluate(() => ({
    headers: Array.from(document.querySelectorAll<HTMLElement>('.doc-furniture--header')).map(
      (node) => node.textContent ?? '',
    ),
    footers: Array.from(document.querySelectorAll<HTMLElement>('.doc-furniture--footer')).map(
      (node) => node.textContent ?? '',
    ),
  }));
  record(
    'header renders with its copy',
    furniture.headers.some((text) => text.includes('TechEyrie')),
    `${furniture.headers.length} headers`,
  );
  record(
    'footer resolves page tokens',
    furniture.footers.some((text) => /Page 1 of \d+/.test(text)),
    furniture.footers[0] ?? 'none',
  );

  // ------------------------------------------------------------------ layers
  await page.getByRole('button', { name: 'Layers' }).click();
  const layers = page.locator('[data-testid="layers-panel"]');
  await layers.waitFor();
  const rowCount = await layers.locator('li').count();
  record('layers list the frames', rowCount > 0, `${rowCount} rows`);

  const framesBefore = await page.locator('.doc-canvas__item').count();
  await layers.getByLabel('Hide layer').first().click();
  await page.waitForTimeout(300);
  const framesHidden = await page.locator('.doc-canvas__item').count();
  record('hiding a layer removes it from the sheet', framesHidden < framesBefore, `${framesBefore} → ${framesHidden}`);
  await layers.getByLabel('Show layer').first().click();
  await page.waitForTimeout(300);
  record(
    'unhiding restores the layer',
    (await page.locator('.doc-canvas__item').count()) === framesBefore,
    `${await page.locator('.doc-canvas__item').count()} frames`,
  );

  // ---------------------------------------------------------------- comments
  await page.getByRole('button', { name: 'Comments' }).first().click();
  const comments = page.locator('[data-testid="comments-panel"]');
  await comments.waitFor();
  await comments.locator('textarea[aria-label="New comment"]').fill('E2E review note');
  await comments.getByRole('button', { name: 'Add comment' }).click();
  await page.waitForTimeout(400);
  const pins = await page.locator('.doc-comment-pin').count();
  record('comment creates a pin', pins > 0, `${pins} pins`);

  await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  await page.waitForTimeout(900);
  const pinsAfter = await page.locator('.doc-comment-pin').count();
  record('comment persists', pinsAfter > 0, `${pinsAfter} pins after reload`);

  // ---------------------------------------------------------- review mode
  await page.getByRole('button', { name: 'Comments' }).first().click();
  const pinsBeforeReview = await page.locator('.doc-comment-pin').count();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.waitForTimeout(300);
  const chrome = await page.locator('.doc-frame-bar').count();
  const pinsInReview = await page.locator('.doc-comment-pin').count();
  record(
    'review mode hides editing chrome and keeps pins',
    chrome === 0 && pinsInReview === pinsBeforeReview,
    `${chrome} bars · ${pinsInReview} pins`,
  );
  await page.getByRole('button', { name: 'Editing' }).click();
  await page.waitForTimeout(200);

  // ------------------------------------------------------------ duplicate page
  const pagesBefore = await page.locator('.doc-page[data-doc-page]').count();
  await page.getByRole('button', { name: /Duplicate page/ }).click();
  await page.waitForTimeout(600);
  const pagesAfter = await page.locator('.doc-page[data-doc-page]').count();
  // A duplicated flow page brings its content with it, so it may take more
  // than one new page; what matters is that the copy landed.
  record('duplicate page appends the copy', pagesAfter > pagesBefore, `${pagesBefore} → ${pagesAfter}`);
  await page.getByLabel('Undo').click();
  await page.waitForTimeout(600);
  record(
    'duplicate page undoes in one step',
    (await page.locator('.doc-page[data-doc-page]').count()) === pagesBefore,
    `${await page.locator('.doc-page[data-doc-page]').count()} pages`,
  );

  // ------------------------------------------------------------ table variant
  await page.locator('select[aria-label="Table style"]').first().selectOption('zebra');
  await page.waitForTimeout(400);
  record(
    'table treatment applies',
    (await page.locator('table.doc-table[data-variant="zebra"]').count()) > 0,
    'zebra set',
  );

  // ---------------------------------------------------------------- minimap
  const minimap = page.locator('[data-testid="minimap"]');
  const minimapVisible = await minimap.isVisible().catch(() => false);
  const viewportBox = await minimap.locator('[data-minimap-viewport]').count().catch(() => 0);
  record('minimap shows a viewport box', !minimapVisible || viewportBox > 0, `${viewportBox} box`);

  // -------------------------------------------------------------------- zoom
  const before = await page.locator('[aria-label="Zoom level"]').inputValue().catch(() => '');
  await page.locator('[aria-label="Fit width"]').click();
  await page.waitForTimeout(300);
  const zoomed = await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('.doc-editing');
    return host?.style.zoom ?? '';
  });
  record('fit width changes the zoom', zoomed !== '', `zoom ${zoomed || before || 'n/a'}`);

  await page.screenshot({ path: path.join(OUT, 'canvas-depth.png'), fullPage: false });

  record('no console errors', problems.length === 0, problems.slice(0, 3).join(' | ') || 'clean');

  await browser.close();
  const archived = await archiveProposal(api, workspaceId, proposalId).catch(() => false);
  record('cleanup archives the seeded proposal', archived, proposalId);

  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((entry) => !entry.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error(error);
  if (seeded) {
    await archiveProposal(seeded.api, seeded.workspaceId, seeded.proposalId).catch(() => {});
  }
  process.exit(1);
});
