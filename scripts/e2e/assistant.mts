/**
 * Assistant suite: selection-aware formatting and a full canvas turn, in real
 * Chromium against the running editor.
 *
 *   cd frontend && node ../backend/node_modules/tsx/dist/cli.mjs scripts/e2e/assistant.mts
 *
 * The model is scripted at the network layer (`route.fulfill`), so the suite is
 * deterministic, spends nothing, and still exercises the real panel, the real
 * request body and the real renderer. Backend stubs in `runner.test.ts` cover
 * the server half of the same contract.
 *
 * Seeds its own proposal and archives it afterwards.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type ConsoleMessage, type Page, type Route } from 'playwright';
import { Api, BASE, archiveProposal, contextFor, seedProposal } from './lib.mjs';
import { DEFAULT_THEME, type Block, type Doc } from '../../lib/document/schema';

const EMAIL = process.env.E2E_EMAIL ?? 'phase5.ui@studio.test';
const PASSWORD = process.env.E2E_PASSWORD ?? 'PhaseFiveUi1234';
const OUT = path.resolve('.tmp/e2e-assistant');
fs.mkdirSync(OUT, { recursive: true });

const PARAGRAPH = 'We will deliver a considered brand system.';

function fixture(): Doc {
  return {
    version: 4,
    blocks: [
      { id: 'head1', type: 'heading', text: 'Assistant parity', level: 1 },
      { id: 'para1', type: 'paragraph', text: PARAGRAPH },
      {
        id: 'table1',
        type: 'table',
        columns: ['Phase', 'Price'],
        rows: [
          ['Discovery', '4,000'],
          ['Build', '9,000'],
        ],
      },
      { id: 'page1', type: 'pagebreak', tone: 'light', layout: 'free' },
      { id: 'para2', type: 'paragraph', text: 'Canvas note.', frame: { x: 20, y: 20, w: 80, h: 30 } },
    ],
    theme: { ...DEFAULT_THEME },
  } as Doc;
}

/** What a correctly-behaving model would have produced after the first turn. */
function formattedDoc(): Doc {
  const doc = fixture();
  const start = PARAGRAPH.indexOf('deliver');
  const end = start + 'deliver'.length;
  return {
    ...doc,
    blocks: doc.blocks.map((block) => {
      if (block.id === 'para1' && block.type === 'paragraph') {
        return {
          ...block,
          rich: [
            { text: PARAGRAPH.slice(0, start) },
            { text: PARAGRAPH.slice(start, end), bold: true, size: 16 },
            { text: PARAGRAPH.slice(end) },
          ],
        };
      }
      if (block.id === 'table1' && block.type === 'table') return { ...block, variant: 'accent' };
      if (block.id === 'page1' && block.type === 'pagebreak') {
        return { ...block, background: { color: '#F7F4EE' } };
      }
      if (block.id === 'para2' && 'frame' in block && block.frame) {
        return { ...block, frame: { ...block.frame, locked: true } };
      }
      return block;
    }),
  };
}

function canvasDoc(): Doc {
  const base = formattedDoc();
  const shape: Block = {
    id: 'shape1',
    type: 'shape',
    kind: 'line',
    stroke: '#B4432E',
    strokeWidth: 1,
    frame: { x: 20, y: 60, w: 120 },
  };
  const index = base.blocks.findIndex((block) => block.id === 'head1');
  return {
    ...base,
    blocks: [...base.blocks.slice(0, index + 1), shape, ...base.blocks.slice(index + 1)],
    guides: { x: [20, 105], y: [40] },
    theme: {
      ...base.theme,
      furniture: {
        header: { left: 'TechEyrie', color: '#1F3A5F', size: 8, rule: true, bold: true },
        footer: { center: 'Page {page} of {pages}' },
        hideOnFirst: false,
        pageNumberStyle: 'x-of-y',
      },
      page: { margins: { top: 24, right: 18, bottom: 24, left: 18 } },
      pageBackground: { color: '#F7F4EE' },
    },
  } as Doc;
}

const QUOTA = {
  allowed: true,
  limit: 40,
  used: 1,
  remaining: 39,
  resetAt: new Date(Date.now() + 86_400_000).toISOString(),
};

function sse(events: Array<[string, unknown]>): string {
  return events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');
}

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

function record(name: string, ok: boolean, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ` · ${detail}` : ''}`);
}

type ChatBody = {
  message?: string;
  revision?: number;
  selection?: { blockId: string; start: number; end: number; text: string };
};

let seeded: { api: Api; workspaceId: string; proposalId: string } | null = null;

async function selectPhrase(page: Page, phrase: string): Promise<string> {
  return page.evaluate((target) => {
    const host = Array.from(document.querySelectorAll<HTMLElement>('.doc-p[contenteditable="true"]')).find(
      (node) => (node.textContent ?? '').includes(target),
    );
    if (!host) return '';
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const text = node.textContent ?? '';
      const at = text.indexOf(target);
      if (at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + target.length);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        host.focus();
        return range.toString();
      }
      node = walker.nextNode();
    }
    return '';
  }, phrase);
}

async function main() {
  const api = new Api();
  await api.login(EMAIL, PASSWORD);
  const workspaceId = await api.workspaceId();
  const proposalId = await seedProposal(api, workspaceId, `Assistant parity ${Date.now()}`, fixture());
  seeded = { api, workspaceId, proposalId };
  const loaded = await api.json<{ proposal: { revision: number } }>(
    `/workspaces/${workspaceId}/proposals/${proposalId}`,
  );

  const browser = await chromium.launch();
  const context = await contextFor(browser, api);
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);

  const problems: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error') problems.push(message.text().slice(0, 200));
  });
  page.on('pageerror', (error) => problems.push(String(error).slice(0, 200)));

  const bodies: ChatBody[] = [];
  let revision = loaded.proposal.revision;
  let turn = 0;
  const reply = () => (turn === 0 ? formattedDoc() : canvasDoc());

  // Registered last so it wins over the generic proposal route below.
  await page.route('**/api/workspaces/*/proposals/*', async (route: Route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    revision += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ proposal: { id: proposalId, revision } }),
    });
  });

  await page.route('**/api/workspaces/*/proposals/*/ai/changes/*/undo', async (route: Route) => {
    if (route.request().method() !== 'POST') return route.continue();
    revision += 1;
    // The change set holds the document as it was before the turn.
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        proposal: { id: proposalId, revision, doc: formattedDoc() },
        changeSetId: 'cs_2',
      }),
    });
  });

  await page.route('**/api/workspaces/*/proposals/*/ai/chat', async (route: Route) => {
    const body = (route.request().postDataJSON() ?? {}) as ChatBody;
    bodies.push(body);
    const doc = reply();
    const summary =
      turn === 0 ? 'Formatted the selection and restyled the table.' : 'Built the canvas furniture.';
    turn += 1;
    revision += 1;
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
      body: sse([
        ['meta', { turnId: `turn_${turn}`, model: 'fake/model', quota: QUOTA }],
        ['status', { message: 'Formatting your selection' }],
        [
          'tool',
          { name: 'text_format', label: 'Formatted the selection', ok: true },
        ],
        ['preview', { doc, changes: [{ kind: 'update', label: 'Formatted the selection' }] }],
        ['delta', { text: 'Applied on the page.' }],
        [
          'done',
          {
            turnId: `turn_${turn}`,
            changed: true,
            changeSetId: `cs_${turn}`,
            doc,
            revision,
            summary,
            changes: [{ kind: 'update', label: 'Formatted the selection' }],
            model: 'fake/model',
            text: 'Applied on the page.',
            quota: { ...QUOTA, used: QUOTA.used + turn, remaining: QUOTA.remaining - turn },
          },
        ],
      ]),
    });
  });

  await page.goto(`${BASE}/dashboard/proposals/${proposalId}`, { waitUntil: 'domcontentloaded' });
  await page.locator('.doc-page[data-doc-page]').first().waitFor();
  await page.waitForTimeout(800);

  const composer = page.locator('textarea[placeholder="Ask for a change…"]');
  record('assistant panel is available', await composer.isVisible(), 'composer visible');

  // ------------------------------------------------- selection-aware formatting
  const selected = await selectPhrase(page, 'deliver');
  record('selection is made in the page', selected === 'deliver', `“${selected}”`);

  await composer.fill('Make this bold at 16pt');
  await composer.press('Enter');
  await page.getByText('Page updated').first().waitFor();
  await page.waitForTimeout(400);

  const first = bodies[0] ?? {};
  record(
    'turn carries the block and offsets',
    first.selection?.blockId === 'para1' &&
      first.selection?.start === PARAGRAPH.indexOf('deliver') &&
      first.selection?.end === PARAGRAPH.indexOf('deliver') + 'deliver'.length,
    JSON.stringify(first.selection),
  );
  record('turn carries the selected words', first.selection?.text === 'deliver', first.selection?.text ?? '');
  record('turn carries the message', first.message === 'Make this bold at 16pt', first.message ?? '');
  record('turn starts from the loaded revision', first.revision === loaded.proposal.revision, String(first.revision));

  const summary = await page.getByText('Formatted the selection and restyled the table.').count();
  record('panel shows the turn summary', summary > 0, `${summary} matches`);
  record(
    'panel shows the tool chip',
    (await page.getByText('Formatted the selection', { exact: true }).count()) > 0,
    'chip rendered',
  );

  const run = await page.evaluate(
    (target) =>
      Array.from(
        document.querySelectorAll<HTMLElement>('.doc-p[contenteditable="true"] span'),
      )
        .filter((span) => span.textContent === target)
        .map((span) => ({
          weight: Number(getComputedStyle(span).fontWeight) || 400,
          size: parseFloat(getComputedStyle(span).fontSize),
        })),
    'deliver',
  );
  record(
    'selected words render bold and 16pt',
    run.some((span) => span.weight >= 600 && span.size > 20),
    JSON.stringify(run),
  );
  const paragraph = await page.evaluate((expected) => {
    const host = Array.from(
      document.querySelectorAll<HTMLElement>('.doc-p[contenteditable="true"]'),
    ).find((node) => (node.textContent ?? '').includes('considered'));
    if (!host) return null;
    return {
      text: host.textContent ?? '',
      matches: (host.textContent ?? '') === expected,
      emphasised: Array.from(host.querySelectorAll<HTMLElement>('span'))
        .filter((span) => (Number(getComputedStyle(span).fontWeight) || 400) >= 600)
        .map((span) => (span.textContent ?? '').trim()),
    };
  }, PARAGRAPH);
  record(
    'the rest of the sentence is untouched',
    paragraph?.matches === true &&
      paragraph.emphasised.length > 0 &&
      paragraph.emphasised.every((text) => text === 'deliver'),
    JSON.stringify(paragraph),
  );

  record(
    'the selection is cleared after the turn',
    (await page.getByTestId('assistant-selection').count()) === 0,
    'no selection chip',
  );

  record(
    'table variant from the assistant renders',
    (await page.locator('table.doc-table[data-variant="accent"]').count()) > 0,
    'accent table',
  );

  // ------------------------------------------------------- full canvas turn
  await page.locator('.doc-h, .doc-page[data-doc-page] h1').first().click({ force: true }).catch(() => {});
  await composer.fill('Set up the header, footer and canvas guides');
  await composer.press('Enter');
  await page.getByText('Built the canvas furniture.').first().waitFor();
  await page.waitForTimeout(500);

  const second = bodies[1] ?? {};
  record('follow-up turn sends no stale selection', second.selection === undefined, JSON.stringify(second.selection));

  const headers = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.doc-furniture--header')).map(
      (node) => node.textContent ?? '',
    ),
  );
  record('header and logo band render', headers.some((text) => text.includes('TechEyrie')), headers[0] ?? 'none');
  const footers = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.doc-furniture--footer')).map(
      (node) => node.textContent ?? '',
    ),
  );
  record(
    'footer resolves page tokens',
    footers.some((text) => /Page \d+ of \d+/.test(text)),
    footers[0] ?? 'none',
  );
  record(
    'shape block renders',
    (await page.locator('.doc-shape').count()) > 0,
    `${await page.locator('.doc-shape').count()} shapes`,
  );

  // ------------------------------------------------------------ undo the turn
  await page.getByRole('button', { name: 'Undo this turn' }).last().click();
  await page.getByText('Undone').first().waitFor();
  await page.waitForTimeout(400);

  const headersAfterUndo = await page.evaluate(
    () => document.querySelectorAll('.doc-furniture--header').length,
  );
  record(
    'undo restores the previous document',
    headersAfterUndo === 0,
    `${headersAfterUndo} headers after undo`,
  );
  record(
    'undo marks the turn undone',
    (await page.getByText('Undone', { exact: true }).count()) > 0,
    'card shows Undone',
  );

  await page.screenshot({ path: path.join(OUT, 'assistant.png'), fullPage: false });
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
