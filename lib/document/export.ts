/**
 * PDF export with no PDF library: the exact page nodes already on screen are
 * cloned into a hidden iframe carrying the same stylesheets, then printed.
 * The browser's print engine produces a vector, text-selectable PDF, so what
 * the user sees is byte-for-byte the layout that is exported.
 */

const PRINT_CSS = `
  @page { size: A4; margin: 0; }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .doc-print-root { margin: 0; padding: 0; }
  .doc-page {
    width: 210mm;
    height: 297mm;
    box-sizing: border-box;
    overflow: hidden;
    box-shadow: none !important;
    border: 0 !important;
    border-radius: 0 !important;
    margin: 0 !important;
    break-after: page;
    page-break-after: always;
  }
  .doc-page:last-child { break-after: auto; page-break-after: auto; }
  [data-print-hide] { display: none !important; }
  table.doc-table { break-inside: auto; page-break-inside: auto; }
  table.doc-table tr { break-inside: avoid; page-break-inside: avoid; }
`;

function collectStyles(): string {
  const parts: string[] = [];
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    parts.push(node.outerHTML);
  });
  return parts.join('\n');
}

async function waitForAssets(doc: Document): Promise<void> {
  try {
    await (doc as Document & { fonts?: FontFaceSet }).fonts?.ready;
  } catch {
    // older engines: carry on
  }
  const images = Array.from(doc.images ?? []);
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) resolve();
          else {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          }
        }),
    ),
  );
}

export async function exportDocToPdf(options: {
  pageSelector?: string;
  title: string;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  // Only rendered document pages are exported: the hidden measuring page and
  // the thumbnail rail are also `.doc-page` nodes and must never print.
  const { pageSelector = '.doc-page[data-doc-page]:not([data-export-skip])', title } = options;
  const pages = Array.from(document.querySelectorAll<HTMLElement>(pageSelector));
  if (pages.length === 0) return { ok: false, reason: 'There is nothing to export yet.' };

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('title', title);
  iframe.style.cssText =
    'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;pointer-events:none;';

  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    return { ok: false, reason: 'The browser blocked the print frame.' };
  }

  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8">
<base href="${escapeHtml(document.baseURI)}">
<title>${escapeHtml(title)}</title>
${collectStyles()}
<style>${PRINT_CSS}</style>
</head><body></body></html>`);
  doc.close();

  const host = doc.createElement('div');
  host.className = 'doc-print-root';
  for (const page of pages) {
    const clone = page.cloneNode(true) as HTMLElement;
    clone.style.transform = 'none';
    clone.querySelectorAll('[data-print-hide]').forEach((el) => el.remove());
    clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
    host.appendChild(clone);
  }
  doc.body.appendChild(host);

  await waitForAssets(doc);

  const cleanup = () => {
    if (iframe.isConnected) iframe.remove();
  };

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { ok: true } | { ok: false; reason: string }) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      win.addEventListener(
        'afterprint',
        () => {
          finish({ ok: true });
          // Give the engine a beat to finish reading the frame, then drop it.
          setTimeout(cleanup, 500);
        },
        { once: true },
      );
      win.focus();
      win.print();
      // The dialog blocks in most browsers; if we get here, printing was offered.
      setTimeout(() => finish({ ok: true }), 1200);
      setTimeout(cleanup, 120_000);
    } catch (err) {
      cleanup();
      finish({ ok: false, reason: err instanceof Error ? err.message : 'Printing failed.' });
    }
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
