/**
 * Verification for the PDF importer, run against the real sample proposal.
 *   ../backend/node_modules/.bin/tsx scripts/verify-import.mts "<pdf>"
 */
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildDocFromPages, pageFromItems, type PdfPageText } from '../lib/document/import';
import type { Block } from '../lib/document/schema';

const file = process.argv[2];
if (!file) throw new Error('Pass a PDF path');
const buf = new Uint8Array(fs.readFileSync(file));
const pdf = await getDocument({ data: buf, useSystemFonts: true }).promise;

const pages: PdfPageText[] = [];
for (let n = 1; n <= pdf.numPages; n += 1) {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.flatMap((item) =>
    'str' in item && item.str.trim()
      ? [{ str: item.str, x: item.transform[4], y: item.transform[5], w: item.width, h: Math.abs(item.transform[3]) || item.height }]
      : [],
  );
  pages.push(pageFromItems({ page: n, width: viewport.width, height: viewport.height, items }));
}

const doc = buildDocFromPages(pages);
const counts = new Map<string, number>();
for (const block of doc.blocks) counts.set(block.type, (counts.get(block.type) ?? 0) + 1);

const ids = new Set(doc.blocks.map((b) => b.id));
const textOf = (b: Block): string => {
  if (b.type === 'cover') return `${b.title} ${b.subtitle ?? ''} ${(b.meta ?? []).join(' ')}`;
  if ('text' in b) return b.text;
  if (b.type === 'list') return b.items.join(' ');
  if (b.type === 'table') return `${b.columns.join(' ')} ${b.rows.flat().join(' ')}`;
  if (b.type === 'columns') return b.columns.map((c) => `${c.title ?? ''} ${c.body}`).join(' ');
  if (b.type === 'signature') return b.name;
  return '';
};

const failures: string[] = [];
if (pages.length !== 14) failures.push(`expected 14 pages, got ${pages.length}`);
if (ids.size !== doc.blocks.length) failures.push('duplicate block ids');
if (!doc.blocks.some((b) => b.type === 'cover')) failures.push('no cover block');
if (!doc.blocks.some((b) => b.type === 'table')) failures.push('no table block');
if (!doc.blocks.some((b) => b.type === 'list')) failures.push('no list block');
if (!doc.blocks.some((b) => b.type === 'columns')) failures.push('no columns block');
if (doc.blocks.filter((b) => b.type === 'heading').length < 6) failures.push('too few headings');
if (doc.blocks.filter((b) => b.type === 'pagebreak').length < 8) failures.push('too few page breaks');
for (const block of doc.blocks) {
  const text = textOf(block).trim();
  if (block.type !== 'pagebreak' && text.length === 0) failures.push(`empty ${block.type} block`);
  if (block.type === 'table' && block.rows.some((row) => row.every((c) => !c.trim()))) {
    failures.push('table with an empty row');
  }
}

console.log('PAGES', pages.length);
console.log('BLOCKS', doc.blocks.length, Object.fromEntries(counts));
console.log('\n--- STRUCTURE ---');
for (const block of doc.blocks) {
  const text = textOf(block).replace(/\s+/g, ' ');
  console.log(`${block.type.padEnd(9)} ${block.type === 'heading' ? `h${block.level}` : '  '} ${text.slice(0, 90)}`);
}

fs.mkdirSync('../backend/.tmp', { recursive: true });
fs.writeFileSync('../backend/.tmp/imported.json', JSON.stringify(doc, null, 2));
console.log('\nfailures:', failures.length ? failures : 'none');
process.exitCode = failures.length ? 1 : 0;
