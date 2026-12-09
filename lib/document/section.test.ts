import { describe, expect, it } from 'vitest';
import type { Block } from './schema';
import { insertSectionBlocks, sectionBlocks, sectionRange } from './section';

const pagebreak = (id: string): Block => ({ id, type: 'pagebreak', tone: 'band', layout: 'free' });
const paragraph = (id: string): Block => ({ id, type: 'paragraph', text: id });

const blocks: Block[] = [
  paragraph('a'),
  paragraph('b'),
  pagebreak('brk1'),
  paragraph('c'),
  pagebreak('brk2'),
  paragraph('d'),
];

describe('page sections', () => {
  it('finds the first page, which has no break', () => {
    expect(sectionRange(blocks, null)).toEqual({ start: 0, end: 2 });
  });

  it('finds a canvas section between two breaks', () => {
    expect(sectionRange(blocks, 'brk1')).toEqual({ start: 3, end: 4 });
    expect(sectionBlocks(blocks, 'brk1').map((block) => block.id)).toEqual(['c']);
  });

  it('ends at the document when there is no next break', () => {
    expect(sectionRange(blocks, 'brk2')).toEqual({ start: 5, end: 6 });
  });

  it('inserts at the end of the chosen section', () => {
    const next = insertSectionBlocks(blocks, 'brk1', [paragraph('new')]);
    expect(next.map((block) => block.id)).toEqual(['a', 'b', 'brk1', 'c', 'new', 'brk2', 'd']);
  });

  it('inserts right after a given block', () => {
    const next = insertSectionBlocks(blocks, 'brk1', [paragraph('new')], 'c');
    expect(next.map((block) => block.id)).toEqual(['a', 'b', 'brk1', 'c', 'new', 'brk2', 'd']);
  });

  it('never inserts into another page when the anchor is missing', () => {
    const next = insertSectionBlocks(blocks, null, [paragraph('new')]);
    expect(next.map((block) => block.id)).toEqual(['a', 'b', 'new', 'brk1', 'c', 'brk2', 'd']);
  });

  it('keeps an empty insert a no-op', () => {
    expect(insertSectionBlocks(blocks, 'brk1', [])).toBe(blocks);
  });
});
