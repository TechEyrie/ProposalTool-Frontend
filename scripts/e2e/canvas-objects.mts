/**
 * Objects on the canvas: real image uploads by drag and paste, Alt-drag
 * duplicate, block copy/paste, equal-gap snapping, fit-to-frame and a header
 * logo upload — against the running app in real Chromium.
 *
 *   cd frontend && node ../backend/node_modules/tsx/dist/cli.mjs scripts/e2e/canvas-objects.mts
 *
 * Requires: backend on :4000, frontend on :3000, a seeded account, ImageKit
 * configured (uploads go to the real service).
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type ConsoleMessage, type Page } from 'playwright';
import { Api, BASE, archiveProposal, contextFor, seedProposal } from './lib.mjs';
import { DEFAULT_THEME, createBlock, type Block, type Doc } from '../../lib/document/schema';

const EMAIL = process.env.E2E_EMAIL ?? 'phase5.ui@studio.test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'PhaseFiveUi1234';
const OUT = path.resolve('.tmp/e2e-canvas');
fs.mkdirSync(OUT, { recursive: true });

// A 1×1 PNG: enough to prove the bytes travel through ImageKit and back.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

// The page rail renders scaled copies with the same classes; the sheet is the
// only one inside the scrolling canvas.
const SHEET = '[data-canvas-scroll] .doc-page[data-page-index="1"]';

const LONG = Array.from(
  { length: 14 },
  (_, index) =>
    `Line ${index + 1}: a paragraph long enough to outgrow a twelve millimetre frame, so the fit rule has real work to do.`,
).join(' ');

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name} · ${detail}`);
}

/** A document whose canvas page has three blocks at known positions. */
function fixture(): Doc {
  const text = (value: string, frame: { x: number; y: number; w: number; h: number }): Block => ({
    ...createBlock('paragraph'),
    text: value,
    frame,
  });
  return {
    version: 1,
    blocks: [
      { ...createBlock('cover'), title: 'Canvas objects', subtitle: 'E2E fixture' },
      { ...createBlock('pagebreak'), tone: 'light', layout: 'free' } as Block,
      text(LONG, { x: 20, y: 20, w: 40, h: 30 }),
      text(LONG, { x: 80, y: 20, w: 40, h: 30 }),
      text(LONG, { x: 20, y: 120, w: 40, h: 30 }),
    ],
    theme: { ...DEFAULT_THEME, pageNumbers: false },
  };
}

type Placed = { id: string; x: number; y: number; w: number; h: number };

async function placed(page: Page): Promise<Placed[]> {
  return page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>('[data-canvas-scroll] .doc-page[data-page-index="1"]');
    if (!sheet) return [];
    const rect = sheet.getBoundingClientRect();
    return Array.from(sheet.querySelectorAll<HTMLElement>('.doc-canvas__item')).map((item) => {
      const box = item.getBoundingClientRect();
      const x = ((box.left - rect.left) / rect.width) * 210;
      const y = ((box.top - rect.top) / rect.height) * 297;
      return {
        id: item.dataset.mid ?? '',
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        w: Math.round((box.width / rect.width) * 2100) / 10,
        h: Math.round((box.height / rect.height) * 2970) / 10,
      };
    });
  });
}

async function pxPerMm(page: Page): Promise<number> {
  const width = await page.locator(SHEET).evaluate((node) => node.getBoundingClientRect().width);
  return width / 210;
}

/** Drags a frame's grip by a millimetre delta, optionally holding a modifier. */
async function dragGrip(
  page: Page,
  id: string,
  dxMm: number,
  dyMm: number,
  options: { alt?: boolean; during?: () => Promise<void> } = {},
) {
  const sheet = page.locator(SHEET);
  const item = sheet.locator(`[data-mid="${id}"]`);
  // Centre it: a frame near the top of a page can otherwise sit under the
  // sticky format toolbar, and the grip above it goes with it.
  await item.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await item.hover();
  const grip = item.locator('[data-drag-handle]');
  const box = await grip.boundingBox();
  if (!box) throw new Error('no drag handle for ' + id);
  const scale = await pxPerMm(page);
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;

  if (options.alt) await page.keyboard.down('Alt');
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dxMm * scale, startY + dyMm * scale, { steps: 14 });
  await page.waitForTimeout(250);
  if (options.during) await options.during();
  await page.mouse.up();
  if (options.alt) await page.keyboard.up('Alt');
  await page.waitForTimeout(450);
}

let seeded: { api: Api; workspaceId: string; proposalId: string } | null = null;

async function main() {
  const api = new Api();
  await api.login(EMAIL, PASSWORD);
  const workspaceId = await api.workspaceId();
  const proposalId = await seedProposal(api, workspaceId, `Canvas objects ${Date.now()}`, fixture());
  seeded = { api, workspaceId, proposalId };

  const browser = await chromium.launch();
  const context = await contextFor(browser, api);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const problems: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error') problems.push(message.text().slice(0, 200));
  });
  page.on('pageerror', (error) => problems.push(String(error).slice(0, 200)));

  await page.goto(`${BASE}/dashboard/proposals/${proposalId}`, { waitUntil: 'domcontentloaded' });
  await page.locator(SHEET).waitFor();
  await page.waitForTimeout(1200);

  const sheet = page.locator(SHEET);
  const items = sheet.locator('.doc-canvas__item');
  record('fixture renders a canvas page', (await items.count()) === 3, `${await items.count()} frames`);

  // Zoom to 100% so millimetres map predictably, then pin each frame to the
  // coordinates the fixture asked for.
  const zoom = page.locator('[aria-label="Zoom level"]');
  if (await zoom.count()) {
    await zoom.selectOption('1');
    await page.waitForTimeout(400);
  }
  const start = await placed(page);
  const near = (value: number, target: number) => Math.abs(value - target) < 0.6;
  const A = start.find((entry) => near(entry.x, 20) && near(entry.y, 20));
  const B = start.find((entry) => near(entry.x, 80) && near(entry.y, 20));
  const C = start.find((entry) => near(entry.x, 20) && near(entry.y, 120));
  record(
    'fixture frames sit where asked',
    Boolean(A && B && C),
    `${start.map((entry) => `${entry.x},${entry.y}`).join(' | ')}`,
  );
  if (!A || !B || !C) throw new Error('fixture frames missing');

  // ------------------------------------------------------- equal-gap snapping
  // A and B are 40mm wide with a 20mm gap, so the slot after B is x=140.
  const beforeSnap = await placed(page);
  const movingBefore = beforeSnap.find((entry) => entry.id === C.id)!;
  let sawGuide = false;
  let sawLabel = '';
  await dragGrip(page, C.id, 139.4 - movingBefore.x, 0, {
    during: async () => {
      sawGuide = (await page.locator('.doc-snap-label').count()) > 0;
      sawLabel = sawGuide ? ((await page.locator('.doc-snap-label').first().textContent()) ?? '') : '';
    },
  });
  const afterSnap = await placed(page);
  const moved = afterSnap.find((entry) => entry.id === C.id)!;
  record('equal-gap guide shows while dragging', sawGuide, sawLabel ? `label ${sawLabel}` : 'no label');
  record(
    'drag snaps onto the equal-gap slot',
    Math.abs(moved.x - 140) < 0.3,
    `x ${moved.x} (wanted 140)`,
  );

  // ------------------------------------------------------------- drop an image
  const beforeDrop = await items.count();
  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'drop-test.png', { type: 'image/png' }));
    return transfer;
  }, PNG.toString('base64'));

  const dropUpload = page.waitForResponse(
    (response) => response.url().includes('/uploads') && response.request().method() === 'POST',
    { timeout: 30_000 },
  );
  await sheet.dispatchEvent('dragover', { dataTransfer });
  const sheetBox = (await sheet.boundingBox())!;
  await sheet.dispatchEvent('drop', {
    dataTransfer,
    clientX: sheetBox.x + sheetBox.width * 0.62,
    clientY: sheetBox.y + sheetBox.height * 0.72,
  });
  const dropResponse = await dropUpload.catch(() => null);
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll('[data-canvas-scroll] .doc-page[data-page-index="1"] .doc-canvas__item').length >
      expected,
    beforeDrop,
    { timeout: 20_000 },
  );
  const dropped = await items.count();
  // The 1×1 PNG comes back from ImageKit, so give the network a moment to land.
  await page
    .waitForFunction(
      () => {
        const nodes = Array.from(
          document.querySelectorAll<HTMLImageElement>(
            '[data-canvas-scroll] .doc-page[data-page-index="1"] .doc-canvas__item img',
          ),
        );
        const image = nodes[nodes.length - 1];
        return Boolean(image && image.complete && image.naturalWidth > 0);
      },
      undefined,
      { timeout: 15_000 },
    )
    .catch(() => {});
  const droppedImage = await page.evaluate(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLImageElement>(
        '[data-canvas-scroll] .doc-page[data-page-index="1"] .doc-canvas__item img',
      ),
    );
    const image = nodes[nodes.length - 1];
    return image
      ? { src: image.currentSrc || image.src, loaded: image.naturalWidth > 0, complete: image.complete }
      : null;
  });
  record(
    'dropping an image uploads and places it',
    Boolean(dropResponse && dropResponse.ok() && dropped === beforeDrop + 1 && droppedImage?.src.startsWith('http')),
    `${dropResponse?.status() ?? 'no response'} · ${dropped} frames · ${droppedImage?.src?.slice(0, 48) ?? 'no img'}`,
  );
  record(
    'dropped image renders',
    Boolean(droppedImage?.loaded),
    droppedImage ? `natural ${droppedImage.loaded} · complete ${droppedImage.complete}` : 'missing',
  );

  // ------------------------------------------------------- paste an image (⌘V)
  const beforePaste = await items.count();
  const pasteUpload = page.waitForResponse(
    (response) => response.url().includes('/uploads') && response.request().method() === 'POST',
    { timeout: 30_000 },
  );
  await page.evaluate((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'paste-test.png', { type: 'image/png' }));
    const target = document.querySelector('[data-canvas-scroll] .doc-page[data-page-index="1"]');
    target?.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  }, PNG.toString('base64'));
  const pasteResponse = await pasteUpload.catch(() => null);
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll('[data-canvas-scroll] .doc-page[data-page-index="1"] .doc-canvas__item').length >
      expected,
    beforePaste,
    { timeout: 20_000 },
  );
  record(
    'pasting an image uploads and places it',
    Boolean(pasteResponse?.ok()) && (await items.count()) === beforePaste + 1,
    `${pasteResponse?.status() ?? 'no response'} · ${await items.count()} frames`,
  );

  // ----------------------------------------------------------- Alt-drag clone
  const beforeClone = await items.count();
  await dragGrip(page, A.id, 30, 60, { alt: true });
  const cloned = await placed(page);
  // The copy starts 5mm offset from the original, then the drag moves it.
  const clone = cloned.find(
    (entry) =>
      entry.id !== A.id &&
      Math.abs(entry.x - (A.x + 35)) < 1.5 &&
      Math.abs(entry.y - (A.y + 65)) < 1.5,
  );
  record(
    'Alt-drag leaves the original and moves a copy',
    cloned.length === beforeClone + 1 && Boolean(clone) && cloned.some((entry) => entry.id === A.id),
    `${beforeClone} → ${cloned.length}${clone ? ` · copy ${clone.x},${clone.y}` : ' · no copy'}`,
  );

  // ------------------------------------------------------------- copy and paste
  const beforeCopy = await items.count();
  await sheet.locator(`[data-mid="${B.id}"]`).hover();
  await sheet.locator(`[data-mid="${B.id}"] [data-drag-handle]`).click();
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(600);
  record(
    'copy and paste duplicates the selected block',
    (await items.count()) === beforeCopy + 1,
    `${beforeCopy} → ${await items.count()} frames`,
  );

  // ----------------------------------------------------------- fit to frame
  // Undo the pasted copy: it sits exactly on top of B and would eat the click.
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(500);
  await sheet.locator(`[data-mid="${B.id}"] [contenteditable="true"]`).first().click();
  const layoutTab = page.getByRole('button', { name: 'Layout' }).first();
  if ((await layoutTab.getAttribute('aria-pressed')) !== 'true') await layoutTab.click();
  const inspector = page.locator('[aria-label="Block inspector"]');
  await inspector.waitFor();
  await inspector.getByLabel(/^H/).first().fill('12');
  await page.waitForTimeout(300);
  const fitBox = inspector.getByLabel('Fit text to frame');
  await fitBox.check();
  await page.waitForTimeout(500);
  const fit = await page.evaluate((id) => {
    const item = document.querySelector<HTMLElement>(
      `[data-canvas-scroll] .doc-page[data-page-index="1"] [data-mid="${id}"]`,
    );
    const holder = item?.querySelector<HTMLElement>('[data-fit-frame]');
    const inner = holder?.firstElementChild as HTMLElement | null;
    return holder && inner ? { zoom: Number(inner.style.zoom || 1) } : null;
  }, B.id);
  record('fit-to-frame scales overflow down', Boolean(fit && fit.zoom < 1), fit ? `zoom ${fit.zoom}` : 'not wrapped');
  await inspector.getByLabel('Vertical middle').click();
  await page.waitForTimeout(300);
  const justify = await sheet
    .locator(`[data-mid="${B.id}"]`)
    .evaluate((node) => getComputedStyle(node).justifyContent);
  record('vertical alignment centres the copy', justify === 'center', justify);

  // --------------------------------------------------------- header logo upload
  await page.getByRole('button', { name: /Theme/ }).click();
  const band = page.locator('[data-band="header"]');
  await band.waitFor();
  const logoUpload = page.waitForResponse(
    (response) => response.url().includes('/uploads') && response.request().method() === 'POST',
    { timeout: 30_000 },
  );
  await band.locator('input[type="file"]').setInputFiles({
    name: 'band-logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  const logoResponse = await logoUpload.catch(() => null);
  // The file comes back from ImageKit; wait for the band's <img> to decode.
  await page
    .waitForFunction(
      () => {
        const node = document.querySelector<HTMLImageElement>('.doc-furniture--header img');
        return Boolean(node && node.complete && node.naturalWidth > 0);
      },
      undefined,
      { timeout: 15_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(300);
  const logo = await page.evaluate(() => {
    const node = document.querySelector<HTMLImageElement>('.doc-furniture--header img');
    return node ? { src: node.currentSrc || node.src, loaded: node.naturalWidth > 0 } : null;
  });
  record(
    'header logo uploads and prints on every page',
    Boolean(logoResponse?.ok() && logo?.src.startsWith('http') && logo.loaded),
    `${logoResponse?.status() ?? 'no response'} · ${logo?.src?.slice(0, 48) ?? 'no img'}`,
  );
  await page.locator('.fixed.inset-0.z-30').last().click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(300);

  // -------------------------------------------------------------- persistence
  await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 25_000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const beforeReload = await items.count();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator(SHEET).waitFor();
  await page.waitForTimeout(1200);
  const afterReload = await items.count();
  const saved = await api.json<{ proposal: { doc: Doc } }>(
    `/workspaces/${workspaceId}/proposals/${proposalId}`,
  );
  const savedLogo = saved.proposal.doc.theme.furniture?.header?.logo ?? '';
  record('header logo is stored on the document', savedLogo.startsWith('http'), savedLogo.slice(0, 48) || 'none');
  const persisted = await page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>(
      '[data-canvas-scroll] .doc-page[data-page-index="1"]',
    );
    const images = Array.from(sheet?.querySelectorAll('img') ?? []).filter((image) =>
      image.src.startsWith('http'),
    ).length;
    const logo = document.querySelector<HTMLImageElement>('.doc-furniture--header img');
    const fitted = sheet?.querySelector('[data-fit-frame]') !== null;
    return { images, logo: Boolean(logo), fitted };
  });
  record(
    'image blocks and the logo survive reload',
    afterReload === beforeReload && persisted.images >= 2 && persisted.logo,
    `${afterReload}/${beforeReload} frames · ${persisted.images} images · logo ${persisted.logo}`,
  );
  record('fit-to-frame survives reload', persisted.fitted, persisted.fitted ? 'wrapped' : 'missing');

  await page.getByLabel('Fit width').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'canvas-objects.png') });

  record('no console errors', problems.length === 0, problems.slice(0, 3).join(' | ') || 'clean');

  await browser.close();
  const archived = await archiveProposal(api, workspaceId, proposalId).catch(() => false);
  record('cleanup archives the seeded proposal', archived, proposalId);

  fs.writeFileSync(path.join(OUT, 'objects-results.json'), JSON.stringify(results, null, 2));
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
