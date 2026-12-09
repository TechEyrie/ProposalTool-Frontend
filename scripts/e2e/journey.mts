/**
 * The whole product, start to finish, in a real browser:
 *
 *   guest → marketing → register → verify → invitation → workspace
 *   → proposal → editor → export checklist → share → client verdict
 *   → settings → password reset → client intake → proposal from answers
 *   → archive/restore → failure states → design + accessibility audit.
 *
 *   cd frontend && node ../backend/node_modules/tsx/dist/cli.mjs scripts/e2e/journey.mts
 *
 * Requires the backend on :4000 and the frontend on :3000.
 * Screenshots land in .tmp/e2e/journey/; results in .tmp/e2e/journey-results.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright';
import { Api, BASE, OUT, contextFor, launch, record, results } from './lib.mts';
import { buildTemplate } from '../../lib/document/templates';

const stamp = Date.now();
const owner = { name: 'Journey Owner', email: 'journey.owner@studio.test', password: 'JourneyPass1234' };
const invitee = {
  name: 'Journey Editor',
  email: `journey.editor.${stamp}@studio.test`,
  password: 'JourneyEditor1234',
};

const SHOTS = path.join(OUT, 'journey');
const ownerApi = new Api();
let workspaceId = '';
let inviteToken = '';
let invitationId = '';
let proposalId = '';
let shareToken = '';
let intakeToken = '';
let builtProposalId = '';
let designIntakeToken = '';

const createdProposals: string[] = [];
const consoleErrors: { url: string; text: string }[] = [];

/* ------------------------------------------------------------------ helpers */

/** Records the errors a real visitor would see in the console. */
function watchConsole(page: Page, ignoreNetwork = false): void {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (/favicon|Download the React DevTools|ResizeObserver loop/i.test(text)) return;
    // Network status lines are reported by the checks that provoke them; this
    // list is for JavaScript errors a visitor would see.
    if (/Failed to load resource|net::ERR/i.test(text)) return;
    if (ignoreNetwork && /500 \(Internal Server Error\)/.test(text)) return;
    consoleErrors.push({ url: page.url(), text: text.slice(0, 200) });
  });
  page.on('pageerror', (error) => {
    consoleErrors.push({ url: page.url(), text: `pageerror: ${error.message.slice(0, 200)}` });
  });
}

async function openPage(context: BrowserContext, ignoreNetwork = false): Promise<Page> {
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  watchConsole(page, ignoreNetwork);
  return page;
}

async function openEditor(page: Page, id: string): Promise<void> {
  await page.goto(`${BASE}/dashboard/proposals/${id}`, { waitUntil: 'domcontentloaded' });
  const rendered = page.locator('.doc-page[data-doc-page]:not([data-export-skip])').first();
  try {
    await rendered.waitFor({ timeout: 15_000 });
  } catch {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await rendered.waitFor({ timeout: 30_000 });
  }
  await page.waitForTimeout(500);
}

/** Opens the proposals list, making sure the studio workspace is the active one. */
async function enterStudio(page: Page): Promise<void> {
  await page.goto(`${BASE}/dashboard/proposals`, { waitUntil: 'domcontentloaded' });
  const heading = page.getByRole('heading', { name: 'Proposals' });
  await heading.waitFor({ timeout: 45_000 });

  if (!(await page.locator('header').innerText()).toLowerCase().includes('journey')) {
    await page.locator('button[aria-haspopup="menu"]').first().click();
    const studio = page.getByRole('menuitem').filter({ hasText: 'Journey' }).first();
    await studio.waitFor({ timeout: 15_000 });
    await studio.click();
    await heading.waitFor({ timeout: 45_000 });
  }
}

/**
 * A dev-mode page can be on screen before React has attached its listeners.
 * Typing then leaves the component state empty; the reveal button proves the
 * island is interactive.
 */
async function waitForHydration(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /show password/i }).first();
  await toggle.waitFor({ timeout: 45_000 });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await toggle.click().catch(() => null);
    if ((await page.locator('#password').getAttribute('type').catch(() => null)) === 'text') {
      await toggle.click().catch(() => null);
      return;
    }
    await page.waitForTimeout(250);
  }
}

/** Polls the visible text, dodging animation and hydration timing. */
async function waitForText(page: Page, pattern: RegExp, timeout = 45_000): Promise<boolean> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const body = await page.locator('body').innerText().catch(() => '');
    if (pattern.test(body)) return true;
    await page.waitForTimeout(300);
  }
  return false;
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false });
}

/** Visible text nodes under `min` px, ignoring document pages and decoration. */
async function smallText(page: Page, min = 12): Promise<{ size: number; text: string }[]> {
  return page.evaluate((floor) => {
    const rows: { size: number; text: string }[] = [];
    for (const element of Array.from(document.querySelectorAll('body *'))) {
      if (element.closest('.doc-page, [aria-hidden="true"], [aria-disabled="true"]')) continue;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const box = element.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) continue;
      const own = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim())
        .map((node) => (node.textContent ?? '').trim())
        .join(' ')
        .slice(0, 40);
      if (!own) continue;
      // Micro-labels (uppercase, short control text) are UI, not copy.
      if (style.textTransform === 'uppercase' || own.length < 16) continue;
      rows.push({ size: Number.parseFloat(style.fontSize), text: own });
    }
    return rows.filter((row) => row.size < floor).slice(0, 12);
  }, min);
}

/**
 * WCAG AA contrast for text whose background resolves to an opaque colour.
 *
 * The body is a string on purpose: the TypeScript loader injects a `__name`
 * helper into named functions, which throws inside the page.
 */
const CONTRAST_SCRIPT = `(() => {
    function parse(value) {
      const match = value.match(/rgba?\\(([^)]+)\\)/);
      if (!match) return null;
      const parts = match[1].split(',').map((part) => parseFloat(part.trim()));
      if (parts.length === 3 || (parts.length === 4 && parts[3] === 1)) return [parts[0], parts[1], parts[2]];
      return null;
    }
    function luminance(rgb) {
      const channel = (value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    }
    function ratio(a, b) {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const failures = [];
    for (const element of Array.from(document.querySelectorAll('body *'))) {
      if (element.closest('.doc-page, [aria-hidden="true"], [aria-disabled="true"], .texture-desk')) continue;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const own = Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim())
        .map((node) => (node.textContent ?? '').trim())
        .join(' ')
        .slice(0, 40);
      if (!own) continue;

      const fg = parse(style.color);
      if (!fg) continue;

      // Walk up until a solid background is found.
      let background = null;
      let node = element;
      while (node) {
        const bgStyle = getComputedStyle(node);
        if (bgStyle.backgroundImage !== 'none') break;
        const bg = parse(bgStyle.backgroundColor);
        if (bg) {
          background = bg;
          break;
        }
        node = node.parentElement;
      }
      if (!background) continue;

      const size = Number.parseFloat(style.fontSize);
      const weight = Number.parseInt(style.fontWeight, 10) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const value = ratio(fg, background);
      if (value < (large ? 3 : 4.5)) {
        failures.push({
          text: own,
          ratio: Number(value.toFixed(2)),
          fg: style.color,
          bg: getComputedStyle(node ?? element).backgroundColor,
        });
      }
    }
    return failures.slice(0, 12);
})()`;

async function contrastFailures(page: Page): Promise<{ text: string; ratio: number; fg: string; bg: string }[]> {
  return (await page.evaluate(CONTRAST_SCRIPT)) as { text: string; ratio: number; fg: string; bg: string }[];
}

async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function title(page: Page): Promise<string> {
  return page.evaluate(() => document.title);
}

/* -------------------------------------------------------------------- setup */

async function setup() {
  try {
    await ownerApi.register(owner.name, owner.email, owner.password);
  } catch {
    await ownerApi.login(owner.email, owner.password);
  }

  const { workspaces } = await ownerApi.json<{ workspaces: { id: string; name: string }[] }>('/workspaces');
  workspaceId =
    workspaces[0]?.id ??
    (
      await ownerApi.json<{ workspace: { id: string } }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: 'Journey workspace' }),
      })
    ).workspace.id;

  // A stable starting point: nothing left over from an earlier run.
  const { proposals } = await ownerApi.json<{ proposals: { id: string }[] }>(
    `/workspaces/${workspaceId}/proposals`,
  );
  for (const proposal of proposals) {
    await ownerApi.json(`/workspaces/${workspaceId}/proposals/${proposal.id}`, { method: 'DELETE' });
  }

  const invite = await ownerApi.json<{ devInviteUrl?: string; invite?: { id: string } }>(
    `/workspaces/${workspaceId}/invites`,
    { method: 'POST', body: JSON.stringify({ email: invitee.email, role: 'editor' }) },
  );
  inviteToken = invite.devInviteUrl?.split('/').pop() ?? '';
  invitationId = invite.invite?.id ?? '';

  record('setup', 'workspace + invitation ready', Boolean(workspaceId && inviteToken));
}

/* --------------------------------------------------------- 1. marketing shell */

async function marketingSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await openPage(guest);
  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { level: 1 }).waitFor();

  const body = await page.locator('body').innerText();
  record('marketing', 'the landing page sells the product', body.includes('The proposal writes itself.'));
  record('marketing', 'every promise section is present', ['How it works', 'PDF native', 'Teams'].every((label) => body.includes(label)));
  record('marketing', 'the title is the product title', (await title(page)).startsWith('Proposal Studio'), await title(page));
  await shot(page, 'landing-1440');

  await page.getByRole('link', { name: 'Start free' }).click();
  await page.waitForURL(/\/register/, { timeout: 20_000 });
  record('marketing', 'Start free leads to registration', true, page.url().replace(BASE, ''));
  record('marketing', 'the register tab has its own title', (await title(page)) === 'Create account — Proposal Studio');

  await page.goto(`${BASE}/a-page-that-does-not-exist`);
  await page.getByText('That page is not on the shelf.').waitFor({ timeout: 20_000 });
  record('marketing', 'an unknown URL gets the branded 404', true);
  await shot(page, 'not-found');

  guest.close();
}

/* ------------------------------------------------------- 2. register + verify */

async function accountSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await openPage(guest);

  // Signed out, the app sends you to sign in and remembers where you were going.
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(/\/login/, { timeout: 20_000 });
  const loginUrl = page.url();
  record('auth', 'a guest is sent to sign in', /next=%2Fdashboard|next=\/dashboard/.test(loginUrl), loginUrl.replace(BASE, ''));

  await page.locator('#email').fill(owner.email);
  await page.locator('#password').fill('not-the-password');
  await page.getByRole('button', { name: /sign in/i }).click();
  const alert = page.locator('form').getByRole('alert');
  await alert.waitFor({ timeout: 20_000 });
  record('auth', 'a wrong password explains itself', /incorrect/i.test(await alert.innerText()), await alert.innerText());

  // Registration with the same email is refused before touching the invite.
  await page.goto(`${BASE}/register`);
  await page.locator('#name').fill('Impostor');
  await page.locator('#email').fill(owner.email);
  await page.locator('#password').fill('AnotherPass1234');
  await page.getByRole('button', { name: /create account/i }).click();
  await page.getByText(/already exists/i).waitFor({ timeout: 20_000 });
  record('auth', 'a duplicate email is refused in the form', true);

  // The real registration, aimed at the invitation.
  await page.goto(`${BASE}/register?next=${encodeURIComponent(`/invite/${inviteToken}`)}`);
  await page.locator('#name').fill(invitee.name);
  await page.locator('#email').fill(invitee.email);
  await page.locator('#password').fill(invitee.password);
  await page.getByRole('button', { name: /create account/i }).click();
  await page.getByText('One more step.').waitFor({ timeout: 30_000 });
  const verifyLink = page.locator('a[href*="/verify?token="]').first();
  const verifyHref = await verifyLink.getAttribute('href');
  record('auth', 'registration issues a confirmation link', Boolean(verifyHref));

  await verifyLink.click();
  await page.getByText('Your email is confirmed.').waitFor({ timeout: 30_000 });
  record('auth', 'the confirmation link verifies the account', true);
  record('auth', 'the verify tab has its own title', (await title(page)) === 'Confirm email — Proposal Studio');
  await page.getByRole('button', { name: /go to your workspace/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  record('auth', 'verification lands in the workspace', true);

  // A brand-new account starts with the real first-run state.
  await page.getByText(/Your first proposal is one page away|Your proposals/).waitFor({ timeout: 30_000 });
  const fresh = await page.locator('body').innerText();
  record(
    'auth',
    'a new account sees the first-run state',
    fresh.includes('Your first proposal is one page away'),
  );

  await guest.close();
}

/* ------------------------------------------------------- 3. invitation accept */

async function inviteSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await openPage(guest);

  await page.goto(`${BASE}/invite/${inviteToken}`);
  await page.getByText('Invitation', { exact: true }).waitFor({ timeout: 30_000 });
  const preview = (await page.locator('body').innerText()).toLowerCase();
  record(
    'invite',
    'the invitation shows the workspace, role and recipient',
    // The recipient is shown masked on purpose: j•••••@studio.test.
    preview.includes('journey') && preview.includes('editor') && /\bfor\b[\s\S]{0,20}j\*{3,}/.test(preview),
    preview.replace(/\n/g, ' · ').slice(0, 120),
  );
  record('invite', 'the invite tab has its own title', (await title(page)) === 'Invitation — Proposal Studio');

  await page.getByRole('link', { name: /i already have an account/i }).click();
  await page.waitForURL(/\/login/, { timeout: 20_000 });
  await page.locator('#email').fill(invitee.email);
  await page.locator('#password').fill(invitee.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/invite\//, { timeout: 25_000 });

  await page.getByRole('button', { name: /accept and open workspace/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 25_000 });
  record('invite', 'accepting signs the person into the workspace', true);

  // The invitee now owns two workspaces; switch to the studio's.
  const switcher = page.locator('button[aria-haspopup="menu"]').first();
  await switcher.waitFor({ timeout: 20_000 });
  await switcher.click();
  const studioItem = page.getByRole('menuitem').filter({ hasText: 'Journey' }).first();
  await studioItem.waitFor({ timeout: 10_000 });
  await studioItem.click();
  await page.waitForTimeout(800);

  const header = (await page.locator('header').innerText()).toLowerCase();
  record('invite', 'the workspace switcher moves between workspaces', header.includes('journey'), header.replace(/\n/g, ' · ').slice(0, 80));
  record('invite', 'the role the invitation granted is shown', header.includes('editor'));

  await page.goto(`${BASE}/dashboard`);
  await page
    .getByText(/Your first proposal is one page away|Your proposals/)
    .first()
    .waitFor({ timeout: 45_000 });
  const dashboard = await page.locator('body').innerText();
  record('roles', 'an editor is not offered the invite action', !dashboard.includes('Invite people'));
  record('roles', 'the welcome heading still names the workspace', dashboard.includes('Journey'));

  await shot(page, 'dashboard-editor-1440');
  await guest.close();
}

/* ------------------------------------------------- 4. create + edit + export */

async function proposalSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await openPage(guest);
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill(invitee.email);
  await page.locator('#password').fill(invitee.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 25_000 });

  await enterStudio(page);
  await page.getByRole('button', { name: /^new proposal$/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ timeout: 20_000 });
  await dialog.locator('#prop-title').fill('Northwind rebrand');
  await dialog.locator('#prop-client').fill('Northwind');
  await dialog.getByRole('button', { name: /^create$/i }).click();
  await page.waitForURL(/\/dashboard\/proposals\/[a-f0-9]{24}/, { timeout: 30_000 });
  proposalId = page.url().split('/').pop() ?? '';
  createdProposals.push(proposalId);
  await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1200);
  const pages = await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').count();
  record('proposal', 'a proposal is created and renders real pages', pages > 0, `${pages} pages`);
  record(
    'proposal',
    'the editor tab is named after the proposal',
    (await title(page)).startsWith('Northwind rebrand'),
    await title(page),
  );

  // Rename, autosave, reload.
  const titleInput = page.getByLabel('Proposal title');
  await titleInput.fill('Northwind rebrand v2');
  await page.getByText('Saved', { exact: true }).first().waitFor({ timeout: 20_000 }).catch(() => null);
  await page.waitForTimeout(1200);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('Proposal title').waitFor({ timeout: 30_000 });
  record(
    'proposal',
    'the rename survives a reload',
    (await page.getByLabel('Proposal title').inputValue()) === 'Northwind rebrand v2',
  );

  // Export pre-flight, without opening the native dialog.
  await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  const rendered = await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').count();
  await page.getByRole('button', { name: /export pdf/i }).click();
  const checklist = page.getByRole('dialog');
  await checklist.waitFor({ timeout: 10_000 });
  const checklistText = await checklist.innerText();
  const claimed = Number(/(\d+)\s+pages?/i.exec(checklistText)?.[1] ?? 0);
  record('export', 'the checklist counts the pages that print', claimed === rendered, `${claimed}/${rendered}`);
  record(
    'export',
    'the checklist names the settings that break the page',
    ['A4', 'Margins', 'Scale', 'Background graphics', 'Headers and footers'].every((word) => checklistText.includes(word)),
  );
  await checklist.getByRole('button', { name: /^cancel$/i }).click();
  await checklist.waitFor({ state: 'hidden', timeout: 10_000 });

  // Share link, used by the client-review and design steps.
  await page.getByRole('button', { name: /^share$/i }).click();
  const shareDialog = page.getByRole('dialog');
  await shareDialog.waitFor({ timeout: 10_000 });
  await shareDialog.getByRole('button', { name: /create link/i }).click();
  const shareInput = shareDialog.locator('input[aria-label="Share link"]');
  await shareInput.waitFor({ timeout: 20_000 });
  const shareUrl = await shareInput.inputValue();
  shareToken = shareUrl.split('/').pop() ?? '';
  record('share', 'the editor creates a share link', /\/s\/[0-9a-f]{20,}/i.test(shareUrl), shareUrl.slice(-18));
  await page.keyboard.press('Escape');
  await shareDialog.waitFor({ state: 'hidden', timeout: 10_000 });
  record('design', 'Escape closes a modal', true);

  // Archive + restore from the list.
  await page.goto(`${BASE}/dashboard/proposals`);
  await page.getByRole('heading', { name: 'Proposals' }).waitFor({ timeout: 25_000 });
  await page.locator('h3').first().waitFor({ timeout: 25_000 });
  await page.getByRole('button', { name: /^archive$/i }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /^archived$/i }).first().click();
  await page.locator('h3').first().waitFor({ timeout: 20_000 });
  await page.getByRole('button', { name: /restore/i }).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /^active$/i }).first().click();
  const active = await ownerApi.json<{ proposals: { id: string }[] }>(
    `/workspaces/${workspaceId}/proposals`,
  );
  record(
    'proposal',
    'archive and restore round-trip',
    active.proposals.some((entry) => entry.id === proposalId),
  );
  await shot(page, 'proposals-1440');

  await guest.close();
}

/* -------------------------------------------------------- 5. client verdict */

async function reviewSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await openPage(guest);
  await page.goto(`${BASE}/s/${shareToken}`);
  await page.getByText('Does this work for you?').waitFor({ timeout: 30_000 });
  record('share', 'the shared page opens signed out', true);
  record('share', 'the share tab is the shared-proposal title', (await title(page)) === 'Shared proposal — Proposal Studio');
  await shot(page, 'share-1440');

  await page.getByRole('button', { name: /request changes/i }).click();
  await page.locator('#share-notes').fill('Please swap tier two for a retainer.');
  await page.getByLabel('Your name').fill('Dana Okoye');
  await page.getByRole('button', { name: /send note/i }).click();
  await page.getByText(/You asked for changes/).waitFor({ timeout: 20_000 });
  record('share', 'the client can request changes', true);

  // The open is tracked, and the note reaches the studio.
  let link: { viewCount: number; firstViewedAt: string | null; review: { outcome: string; feedback: string } | null } | null = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const shares = await ownerApi.json<{
      shares: { viewCount: number; firstViewedAt: string | null; review: { outcome: string; feedback: string } | null }[];
    }>(`/workspaces/${workspaceId}/proposals/${proposalId}/shares`);
    link = shares.shares[0] ?? null;
    if (link?.review) break;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  record('share', 'the open is counted', (link?.viewCount ?? 0) > 0, `${link?.viewCount ?? 0} opens`);
  record('share', 'the first open is recorded', Boolean(link?.firstViewedAt));
  record(
    'share',
    'the studio receives the note',
    link?.review?.outcome === 'changes_requested' && (link.review.feedback ?? '').includes('retainer'),
    JSON.stringify(link?.review),
  );

  // The studio sees it in the editor, then can revoke the link.
  const studio = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const editor = await openPage(studio);
  await editor.goto(`${BASE}/login`);
  await editor.locator('#email').fill(invitee.email);
  await editor.locator('#password').fill(invitee.password);
  await editor.getByRole('button', { name: /sign in/i }).click();
  await editor.waitForURL(/\/dashboard/, { timeout: 25_000 });
  await enterStudio(editor);
  await openEditor(editor, proposalId);
  await editor.getByText(/Dana Okoye asked for changes/).waitFor({ timeout: 25_000 });
  const banner = await editor.locator('body').innerText();
  record('share', 'the editor shows the client note', banner.includes('retainer'));

  await editor.getByRole('button', { name: /^share$/i }).click();
  const dialog = editor.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByText(/First opened/).first().waitFor({ timeout: 20_000 });
  const dialogText = await dialog.innerText();
  record('share', 'the share dialog shows opens and the verdict', /Changes requested/i.test(dialogText));
  await dialog.getByRole('button', { name: /revoke/i }).first().click();
  await dialog.getByText(/No links yet|Revoke/).first().waitFor({ timeout: 15_000 }).catch(() => null);
  await editor.waitForTimeout(800);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText(/not available/i).first().waitFor({ timeout: 25_000 });
  record('share', 'revoking closes the link immediately', true);

  // An archived proposal cannot be read through an old link either.
  const archivedDoc = await ownerApi.json<{ proposal: { id: string } }>(`/workspaces/${workspaceId}/proposals`, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Archived link check',
      client: 'Northwind',
      doc: buildTemplate('service', { title: 'Archived link check', client: 'Northwind' }),
    }),
  });
  const archivedId = archivedDoc.proposal.id;
  createdProposals.push(archivedId);
  const archivedShare = await ownerApi.json<{ share: { token: string } }>(
    `/workspaces/${workspaceId}/proposals/${archivedId}/shares`,
    { method: 'POST', body: JSON.stringify({ days: null }) },
  );
  await ownerApi.json(`/workspaces/${workspaceId}/proposals/${archivedId}`, { method: 'DELETE' });
  await page.goto(`${BASE}/s/${archivedShare.share.token}`);
  await page.getByText(/not available/i).first().waitFor({ timeout: 25_000 });
  record('share', 'an archived proposal link is refused', true);

  studio.close();
  guest.close();
}

/* --------------------------------------------------------------- 6. settings */

async function settingsSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await openPage(guest);
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill(invitee.email);
  await page.locator('#password').fill(invitee.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 25_000 });
  await enterStudio(page);

  await page.goto(`${BASE}/dashboard/settings`);
  await page.getByRole('heading', { name: 'Settings' }).waitFor({ timeout: 25_000 });
  record('settings', 'the settings tab has its own title', (await title(page)) === 'Settings — Proposal Studio');
  const body = await page.locator('body').innerText();
  record('settings', 'an editor does not get the owner-only cards', !body.includes('Document defaults') && !body.includes('Custom fonts'));
  const sessionsListed = await waitForText(page, /this device/i, 30_000);
  record('settings', 'the current device is listed', sessionsListed);

  await page.locator('#profile-name').fill('Journey Editor Renamed');
  await page.getByRole('button', { name: /save changes/i }).click();
  await page.getByText('Profile saved.').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(800);
  record('settings', 'the profile rename is saved', (await page.locator('body').innerText()).includes('Journey Editor Renamed'));

  // Signing out another device is the point of the session list.
  const revokeSession = page.getByRole('button', { name: /revoke session/i }).first();
  if (await revokeSession.isVisible().catch(() => false)) {
    const before = await page.getByRole('button', { name: /revoke session/i }).count();
    await revokeSession.click();
    await page.waitForTimeout(1200);
    const after = await page.getByRole('button', { name: /revoke session/i }).count();
    record('settings', 'a session can be revoked', after < before, `${before} → ${after}`);
  }

  const updatedPassword = 'JourneyEditor5678';
  await page.locator('#current-password').fill(invitee.password);
  await page.locator('#new-password').fill(updatedPassword);
  await page.getByRole('button', { name: /update password/i }).click();
  await page.getByText(/Password updated/).first().waitFor({ timeout: 20_000 });
  record('settings', 'the password can be changed', true);

  const check = new Api();
  await check.login(invitee.email, updatedPassword);
  record('settings', 'the new password works on the API', true);
  invitee.password = updatedPassword;

  await shot(page, 'settings-1440');
  await guest.close();
}

/* ----------------------------------------------------- 7. forgot + reset UI */

async function resetSpec(browser: Browser) {
  const guest = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await openPage(guest);
  await page.goto(`${BASE}/forgot`);
  await page.locator('#email').fill(invitee.email);
  await page.getByRole('button', { name: /send reset link/i }).click();
  const resetLink = page.locator('a[href*="/reset?token="]').first();
  await resetLink.waitFor({ timeout: 25_000 });
  record('auth', 'the reset request issues a working link', true);
  await resetLink.click();
  // The first visit compiles the route in dev, so this one is patient.
  await page.getByRole('heading', { name: /choose a new password/i }).waitFor({ timeout: 45_000 });
  await waitForHydration(page);

  await page.locator('#password').fill('MismatchPass1234');
  await page.locator('#confirm').fill('MismatchPass9999');
  await page.getByRole('button', { name: /update password/i }).click();
  const mismatch = await waitForText(page, /passwords do not match/i, 30_000);
  record('auth', 'mismatched passwords are caught before the request', mismatch);

  const finalPassword = 'JourneyEditor9999';
  await page.locator('#password').fill(finalPassword);
  await page.locator('#confirm').fill(finalPassword);
  await page.getByRole('button', { name: /update password/i }).click();
  await page.waitForURL(/\/login/, { timeout: 25_000 });

  await page.locator('#email').fill(invitee.email);
  await page.locator('#password').fill(finalPassword);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 25_000 });
  record('auth', 'the reset password signs in', true);
  invitee.password = finalPassword;
  await guest.close();
}

/* ---------------------------------------------------------- 8. client intake */

async function intakeSpec(browser: Browser) {
  const studio = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await openPage(studio);
  await page.goto(`${BASE}/login`);
  await page.locator('#email').fill(owner.email);
  await page.locator('#password').fill(owner.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 25_000 });

  await page.goto(`${BASE}/dashboard/templates`);
  await page.getByRole('heading', { name: 'Templates' }).waitFor({ timeout: 25_000 });
  await page.getByText('Send a form, get the answers').waitFor({ timeout: 20_000 });
  const intakePanel = page.locator('section', { hasText: 'Send a form, get the answers' });
  await intakePanel.getByRole('button', { name: /new link/i }).click();
  const linkInput = page.locator('input[aria-label="Client form link"]');
  await linkInput.waitFor({ timeout: 25_000 });
  const formUrl = await linkInput.inputValue();
  intakeToken = formUrl.split('/').pop() ?? '';
  record('intake', 'the studio can create a client form link', /\/i\/[0-9a-f]{20,}/i.test(formUrl), formUrl.slice(-18));

  // A second, unanswered link for the design audit.
  const second = await ownerApi.json<{ intakeLink: { path: string } }>(`/workspaces/${workspaceId}/intakes`, {
    method: 'POST',
    body: JSON.stringify({ templateId: 'service', label: 'Design audit form' }),
  });
  designIntakeToken = second.intakeLink.path.split('/').pop() ?? '';

  // The client, signed out.
  const client = await browser.newContext({ viewport: { width: 1280, height: 1100 } });
  const form = await openPage(client);
  await form.goto(`${BASE}/i/${intakeToken}`);
  await form.getByText('Tell us about the project').waitFor({ timeout: 30_000 });
  record('intake', 'the form tab names the questionnaire', (await title(form)) === 'Project questionnaire — Proposal Studio');

  const send = form.getByRole('button', { name: /send to the studio/i });
  record('intake', 'sending is blocked until the required answers exist', await send.isDisabled());

  await form.getByLabel('Client name').fill('Halcyon');
  await form.getByLabel('Project title').fill('Halcyon retainer');

  // A half-filled form survives a reload on the client's own device.
  await form.waitForTimeout(1200);
  await form.reload({ waitUntil: 'domcontentloaded' });
  await form.getByText('Tell us about the project').waitFor({ timeout: 45_000 });
  record(
    'intake',
    'the draft survives a reload',
    (await form.getByLabel('Client name').inputValue()) === 'Halcyon',
  );

  const [sent] = await Promise.all([
    form.waitForResponse(
      (response) => response.url().includes('/api/public/intake/') && response.request().method() === 'POST',
      { timeout: 60_000 },
    ),
    form.getByRole('button', { name: /send to the studio/i }).click(),
  ]);
  record('intake', 'the server accepts the answers', sent.ok(), `${sent.status()}`);
  await form.getByText('Sent. Thank you.').waitFor({ timeout: 30_000 });
  record('intake', 'the client can send the answers', true);

  await form.reload({ waitUntil: 'domcontentloaded' });
  await form.getByText('Already sent — thank you.').waitFor({ timeout: 25_000 });
  record('intake', 'a sent form cannot be submitted twice', true);
  await shot(form, 'intake-1440');

  // Back in the studio: the answers appear, and build a proposal from them.
  await page.reload({ waitUntil: 'domcontentloaded' });
  const panelBack = await waitForText(page, /send a form, get the answers/i, 60_000);
  const answersIn = panelBack && (await waitForText(page, /answers in/i, 60_000));
  record('intake', 'the studio sees the answers arrive', answersIn && (await waitForText(page, /for halcyon/i, 30_000)));

  await page.getByRole('button', { name: /build proposal/i }).first().click();
  const wizard = page.getByRole('dialog');
  await wizard.waitFor({ timeout: 15_000 });
  const wizardText = await wizard.innerText();
  record('intake', 'the wizard opens with the client answers filled in', wizardText.includes('Halcyon'));

  const continueButton = wizard.getByRole('button', { name: /^continue$/i });
  if (await continueButton.isVisible().catch(() => false)) await continueButton.click();

  const build = wizard.getByRole('button', { name: /create proposal/i });
  await build.waitFor({ timeout: 15_000 });
  const buildReady = await build.isEnabled();
  const fieldValues = await wizard
    .locator('input')
    .evaluateAll((nodes) => nodes.map((node) => (node as HTMLInputElement).value).slice(0, 6));
  record('intake', 'the wizard is ready to build', buildReady, JSON.stringify(fieldValues));
  await build.click({ timeout: 20_000 });
  await page.waitForURL(/\/dashboard\/proposals\/[a-f0-9]{24}/, { timeout: 30_000 });
  builtProposalId = page.url().split('/').pop() ?? '';
  createdProposals.push(builtProposalId);
  await page.locator('.doc-page[data-doc-page]:not([data-export-skip])').first().waitFor({ timeout: 30_000 });
  record(
    'intake',
    'the answers become a real proposal',
    (await page.getByLabel('Proposal title').inputValue()) === 'Halcyon retainer',
  );

  client.close();
  studio.close();
}

/* ------------------------------------------------------------- 9. resilience */

async function resilienceSpec(browser: Browser) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context, true);

  await context.route('**/api/workspaces/*/proposals*', (route) =>
    route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'Test failure' } } }),
  );
  await page.goto(`${BASE}/dashboard`);
  await page.getByText('We could not load your proposals').waitFor({ timeout: 30_000 });
  record('resilience', 'a failed proposals request explains itself', true);

  await context.unroute('**/api/workspaces/*/proposals*');
  await page.getByRole('button', { name: /try again/i }).click();
  await page
    .getByText(/Your first proposal is one page away|Your proposals/)
    .first()
    .waitFor({ timeout: 45_000 });
  record('resilience', 'retry recovers without a reload', true);

  // Unknown public links explain themselves rather than crashing.
  await page.goto(`${BASE}/s/${'a'.repeat(48)}`);
  await page.getByText(/not available/i).first().waitFor({ timeout: 25_000 });
  await page.goto(`${BASE}/i/${'b'.repeat(48)}`);
  await page.getByText(/not available/i).first().waitFor({ timeout: 25_000 });
  record('resilience', 'dead public links say so', true);

  await context.close();
}

/* ------------------------------------------------------- 10. design + a11y */

async function auditSurface(page: Page, name: string): Promise<void> {
  const sizes = [
    { width: 390, height: 844, label: '390' },
    { width: 768, height: 1024, label: '768' },
    { width: 1280, height: 900, label: '1280' },
    { width: 1440, height: 1000, label: '1440' },
  ];
  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(500);
    const scroll = await overflow(page);
    record('design', `${name} has no sideways scroll at ${size.label}`, scroll <= 2, `${scroll}px`);
    await shot(page, `${name}-${size.label}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(300);

  const small = await smallText(page);
  record('design', `${name} has no sub-12px copy`, small.length === 0, JSON.stringify(small));

  const contrast = await contrastFailures(page);
  record(
    'design',
    `${name} meets AA contrast`,
    contrast.length === 0,
    contrast.map((row) => `${row.ratio}:1 "${row.text}"`).join(' | '),
  );
}

async function designSpec(browser: Browser) {
  const context = await contextFor(browser, ownerApi);
  const page = await openPage(context);

  await page.goto(`${BASE}/`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await auditSurface(page, 'landing');

  await page.goto(`${BASE}/login`);
  await page.getByRole('heading', { name: /welcome back/i }).waitFor();
  await auditSurface(page, 'login');

  await page.goto(`${BASE}/dashboard`);
  await page
    .getByText(/Your first proposal is one page away|Your proposals/)
    .first()
    .waitFor({ timeout: 45_000 });
  await auditSurface(page, 'dashboard');

  await page.goto(`${BASE}/dashboard/proposals`);
  await page.getByRole('heading', { name: 'Proposals' }).waitFor({ timeout: 25_000 });
  await auditSurface(page, 'proposals');

  await page.goto(`${BASE}/dashboard/templates`);
  await page.getByRole('heading', { name: 'Templates' }).waitFor({ timeout: 25_000 });
  await auditSurface(page, 'templates');

  await page.goto(`${BASE}/dashboard/settings`);
  await page.getByRole('heading', { name: 'Settings' }).waitFor({ timeout: 25_000 });
  await auditSurface(page, 'settings');

  // The editor is the product's centre of gravity; it gets the same treatment.
  if (proposalId) {
    await openEditor(page, proposalId);
    await auditSurface(page, 'editor');
  }

  // A client-facing page, signed out.
  const guest = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const publicPage = await openPage(guest);
  await publicPage.goto(`${BASE}/i/${designIntakeToken}`);
  await publicPage.getByText('Tell us about the project').waitFor({ timeout: 45_000 });
  await auditSurface(publicPage, 'intake');

  if (builtProposalId) {
    const created = await ownerApi.json<{ share: { token: string } }>(
      `/workspaces/${workspaceId}/proposals/${builtProposalId}/shares`,
      { method: 'POST', body: JSON.stringify({ days: null }) },
    );
    await publicPage.goto(`${BASE}/s/${created.share.token}`);
    await publicPage.getByText('Does this work for you?').waitFor({ timeout: 45_000 });
    await auditSurface(publicPage, 'share');
  }

  // Mobile navigation is thumb-sized; primary actions clear 44px.
  await publicPage.setViewportSize({ width: 390, height: 844 });
  const formHeights = await publicPage.evaluate(() => {
    const results: { label: string; height: number }[] = [];
    for (const button of Array.from(document.querySelectorAll('button, a'))) {
      const text = (button.textContent ?? '').trim().slice(0, 30);
      if (!text) continue;
      const box = button.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      results.push({ label: text, height: Math.round(box.height) });
    }
    return results;
  });
  const shortTargets = formHeights.filter((entry) => entry.height < 36);
  record(
    'design',
    'interactive targets on the client form clear 36px',
    shortTargets.length === 0,
    JSON.stringify(shortTargets.slice(0, 5)),
  );

  // Keyboard: tab order reaches the fields, and the focus ring is visible.
  await publicPage.goto(`${BASE}/login`);
  await publicPage.locator('#email').waitFor();
  await publicPage.keyboard.press('Tab');
  await publicPage.keyboard.press('Tab');
  const focusRing = await publicPage.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return null;
    const style = getComputedStyle(element);
    return {
      tag: element.tagName,
      outline: style.outlineStyle,
      width: style.outlineWidth,
      shadow: style.boxShadow !== 'none',
    };
  });
  record(
    'design',
    'keyboard focus is visible',
    Boolean(focusRing && ((focusRing.outline !== 'none' && focusRing.width !== '0px') || focusRing.shadow)),
    JSON.stringify(focusRing),
  );

  guest.close();
  await context.close();
}

/* ------------------------------------------------------------------- run */

async function step(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).split('\n')[0].slice(0, 240);
    record(name, 'completed without throwing', false, message);
  }
}

async function cleanup() {
  const ids = [...new Set(createdProposals)].filter(Boolean);
  for (const id of ids) {
    await ownerApi.json(`/workspaces/${workspaceId}/proposals/${id}`, { method: 'DELETE' }).catch(() => null);
  }
  const { intakeLinks } = await ownerApi.json<{ intakeLinks: { id: string }[] }>(
    `/workspaces/${workspaceId}/intakes`,
  ).catch(() => ({ intakeLinks: [] as { id: string }[] }));
  for (const link of intakeLinks) {
    await ownerApi.json(`/workspaces/${workspaceId}/intakes/${link.id}`, { method: 'DELETE' }).catch(() => null);
  }
  if (invitationId) {
    await ownerApi.json(`/workspaces/${workspaceId}/invites/${invitationId}`, { method: 'DELETE' }).catch(() => null);
  }
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const started = Date.now();
  await setup();

  const browser: Browser = await launch();
  try {
    await step('marketing', () => marketingSpec(browser));
    await step('auth', () => accountSpec(browser));
    await step('invite', () => inviteSpec(browser));
    await step('proposal', () => proposalSpec(browser));
    await step('share', () => reviewSpec(browser));
    await step('settings', () => settingsSpec(browser));
    await step('reset', () => resetSpec(browser));
    await step('intake', () => intakeSpec(browser));
    await step('resilience', () => resilienceSpec(browser));
    await step('design', () => designSpec(browser));
  } finally {
    await browser.close();
    await cleanup();
  }

  record('quality', 'no unexpected console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).map((entry) => entry.text).join(' | '));

  const failed = results.filter((entry) => !entry.ok);
  fs.writeFileSync(
    path.join(OUT, 'journey-results.json'),
    JSON.stringify({ results, consoleErrors }, null, 2),
  );
  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)}s`,
  );
  if (failed.length) console.log('failed:', failed.map((entry) => `${entry.area}/${entry.name}`).join(' | '));
  process.exitCode = failed.length ? 1 : 0;
}

await main();
