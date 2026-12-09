import { describe, expect, it } from 'vitest';
import type { Doc } from './schema';
import { countMatches, matchingBlocks, replaceAll, replaceFirst } from './find';
import { DEFAULT_THEME } from './schema';

function doc(): Doc {
  return {
    version: 3,
    theme: { ...DEFAULT_THEME },
    blocks: [
      { id: 'h1', type: 'heading', level: 2, text: 'Nordwell scope' },
      { id: 'p1', type: 'paragraph', text: 'We will build the Nordwell site.' },
      {
        id: 'p2',
        type: 'paragraph',
        text: 'Nordwell again',
        rich: [
          { text: 'Nordwell ', bold: true },
          { text: 'again', italic: true },
        ],
      },
      { id: 'l1', type: 'list', items: ['Nordwell audit', 'Build'] },
      {
        id: 't1',
        type: 'table',
        columns: ['Item', 'Nordwell price'],
        rows: [['Discovery', 'Nordwell retainer']],
      },
    ],
  };
}

describe('find', () => {
  it('counts matches case-sensitively when asked', () => {
    expect(countMatches(doc(), 'Nordwell')).toBe(6);
    expect(countMatches(doc(), 'nordwell')).toBe(6);
    expect(countMatches(doc(), 'nordwell', true)).toBe(0);
  });

  it('lists the blocks that match, in order', () => {
    expect(matchingBlocks(doc(), 'Build')).toEqual(['p1', 'l1']);
  });

  it('ignores an empty query', () => {
    expect(countMatches(doc(), '')).toBe(0);
    expect(matchingBlocks(doc(), '')).toEqual([]);
  });
});

describe('replaceAll', () => {
  it('replaces every occurrence and reports the count', () => {
    const result = replaceAll(doc(), 'Nordwell', 'Northwind');
    expect(result.count).toBe(6);
    expect(JSON.stringify(result.doc)).not.toContain('Nordwell');
    expect(JSON.stringify(result.doc)).toContain('Northwind audit');
  });

  it('leaves inline formatting in place', () => {
    const result = replaceAll(doc(), 'again', 'once more');
    const block = result.doc.blocks.find((entry) => entry.id === 'p2');
    expect(block && 'rich' in block ? block.rich : []).toEqual([
      { text: 'Nordwell ', bold: true },
      { text: 'once more', italic: true },
    ]);
    expect(block && 'text' in block ? block.text : '').toBe('Nordwell once more');
  });

  it('edits table cells and headers', () => {
    const result = replaceAll(doc(), 'retainer', 'deposit');
    const table = result.doc.blocks.find((entry) => entry.id === 't1');
    expect(JSON.stringify(table)).toContain('deposit');
  });

  it('keeps the document when nothing matches', () => {
    const input = doc();
    const result = replaceAll(input, 'nothing-here', 'x');
    expect(result.count).toBe(0);
    expect(result.doc).toBe(input);
  });

  it('treats the query literally', () => {
    const input = doc();
    const result = replaceAll(input, 'Nordwell.', 'N.');
    expect(result.count).toBe(0);
  });
});

describe('replaceFirst', () => {
  it('changes one occurrence per call', () => {
    const first = replaceFirst(doc(), 'Nordwell', 'Northwind');
    expect(first.count).toBe(1);
    expect(countMatches(first.doc, 'Nordwell')).toBe(5);
    const second = replaceFirst(first.doc, 'Nordwell', 'Northwind');
    expect(countMatches(second.doc, 'Nordwell')).toBe(4);
  });
});
