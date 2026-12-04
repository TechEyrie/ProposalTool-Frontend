import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDocFromPages, type PdfPageText } from './import';
import type { Block } from './schema';

const fixturePath = path.join(__dirname, '__fixtures__', 'saqrih-pages.json');
const pages = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as PdfPageText[];

describe('buildDocFromPages', () => {
  const doc = buildDocFromPages(pages);

  it('keeps every page of the source document', () => {
    const breaks = doc.blocks.filter((block) => block.type === 'pagebreak').length;
    expect(breaks + 1).toBe(pages.length);
  });

  it('starts with a cover carrying the document title', () => {
    const cover = doc.blocks[0];
    expect(cover.type).toBe('cover');
    if (cover.type === 'cover') expect(cover.title.toUpperCase()).toContain('3D');
  });

  it('produces unique block ids', () => {
    const ids = new Set(doc.blocks.map((block) => block.id));
    expect(ids.size).toBe(doc.blocks.length);
  });

  it('only emits blocks the renderer knows', () => {
    const known = new Set([
      'cover',
      'heading',
      'paragraph',
      'list',
      'callout',
      'table',
      'columns',
      'image',
      'quote',
      'signature',
      'pagebreak',
      'terms',
    ]);
    for (const block of doc.blocks) expect(known.has(block.type)).toBe(true);
  });

  it('never builds a two-up column block out of long prose', () => {
    // Columns cannot break across pages, so long bands must be stacked instead.
    const columns = doc.blocks.filter((block): block is Block & { type: 'columns' } => block.type === 'columns');
    for (const block of columns) {
      for (const column of block.columns) {
        expect(column.body.split('\n').length).toBeLessThanOrEqual(6);
      }
    }
  });

  it('keeps the source text', () => {
    const text = doc.blocks
      .map((block) => {
        if (block.type === 'cover') return block.title;
        if (block.type === 'heading' || block.type === 'paragraph') return block.text;
        if (block.type === 'list') return block.items.join(' ');
        if (block.type === 'table') return block.rows.flat().join(' ');
        return '';
      })
      .join(' ');
    expect(text).toContain('Saqrih');
    expect(text.length).toBeGreaterThan(4000);
  });

  it('is deterministic for the same input', () => {
    const again = buildDocFromPages(pages);
    const shape = (blocks: Block[]) => blocks.map((block) => block.type).join(',');
    expect(shape(again.blocks)).toBe(shape(doc.blocks));
  });
});
