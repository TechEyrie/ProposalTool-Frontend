/**
 * Stores the sample proposal's extracted text as a JSON fixture so the importer
 * can be unit tested without pdf.js or a browser.
 *   ../backend/node_modules/.bin/tsx scripts/make-import-fixture.mts "../../saqrih-export-check.pdf"
 */
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageFromItems, type PdfPageText } from '../lib/document/import';

const file = process.argv[2];
if (!file) throw new Error('Pass a PDF path');

const pdf = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: true }).promise;

const pages: PdfPageText[] = [];
for (let n = 1; n <= pdf.numPages; n += 1) {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.flatMap((item) =>
    'str' in item && item.str.trim()
      ? [
          {
            str: item.str,
            x: item.transform[4],
            y: item.transform[5],
            w: item.width,
            h: Math.abs(item.transform[3]) || item.height,
          },
        ]
      : [],
  );
  pages.push(pageFromItems({ page: n, width: viewport.width, height: viewport.height, items }));
}

const out = path.join(import.meta.dirname, '..', 'lib', 'document', '__fixtures__', 'saqrih-pages.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(pages));
console.log(`wrote ${pages.length} pages to ${path.relative(process.cwd(), out)}`);
