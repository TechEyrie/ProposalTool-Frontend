import { describe, expect, it } from 'vitest';
import { diffDocs } from './diff';
import type { Doc, ParagraphBlock } from './schema';

function doc(blocks: Doc['blocks']): Doc {
  return { version: 4, blocks, theme: {} as Doc['theme'] };
}

function paragraph(id: string, text: string): ParagraphBlock {
  return { id, type: 'paragraph', text };
}

describe('diffDocs', () => {
  it('reports no change for the same document', () => {
    const before = doc([paragraph('a', 'Hello')]);
    expect(diffDocs(before, before).same).toBe(true);
  });

  it('matches blocks by id and reports changed text', () => {
    const diff = diffDocs(doc([paragraph('a', 'Hello')]), doc([paragraph('a', 'Hello there')]));
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0].before).toBe('Hello');
    expect(diff.changed[0].after).toBe('Hello there');
    expect(diff.same).toBe(false);
  });

  it('reports added and removed blocks', () => {
    const diff = diffDocs(
      doc([paragraph('a', 'One'), paragraph('b', 'Two')]),
      doc([paragraph('a', 'One'), paragraph('c', 'Three')]),
    );
    expect(diff.added.map((entry) => entry.id)).toEqual(['c']);
    expect(diff.removed.map((entry) => entry.id)).toEqual(['b']);
    expect(diff.changed).toHaveLength(0);
  });

  it('labels a block by the heading above it', () => {
    const diff = diffDocs(
      doc([
        { id: 'h', type: 'heading', level: 2, text: 'Pricing' } as Doc['blocks'][number],
        paragraph('a', 'Old line'),
      ]),
      doc([
        { id: 'h', type: 'heading', level: 2, text: 'Pricing' } as Doc['blocks'][number],
        paragraph('a', 'New line'),
      ]),
    );
    expect(diff.changed[0].label).toBe('Pricing');
  });

  it('detects an edit at the end of a long paragraph', () => {
    const long = 'word '.repeat(80).trim();
    const diff = diffDocs(doc([paragraph('a', long)]), doc([paragraph('a', `${long} more`)]));
    expect(diff.changed).toHaveLength(1);
  });

  it('treats a moved block as changed', () => {
    const before = doc([{ ...paragraph('a', 'Hi'), frame: { x: 10, y: 10, w: 100, h: 20 } }]);
    const after = doc([{ ...paragraph('a', 'Hi'), frame: { x: 30, y: 10, w: 100, h: 20 } }]);
    expect(diffDocs(before, after).changed).toHaveLength(1);
  });
});
