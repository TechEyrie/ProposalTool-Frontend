import { describe, expect, it } from 'vitest';
import { planPages, type BlockMetrics } from './paginate';
import type { Block } from './schema';

const PAGE = 900;

function heights(entries: Record<string, number>): Map<string, BlockMetrics> {
  return new Map(Object.entries(entries).map(([id, height]) => [id, { height }]));
}

describe('free (canvas) pages', () => {
  const blocks: Block[] = [
    { id: 'p1', type: 'paragraph', text: 'flow page' },
    { id: 'pb', type: 'pagebreak', layout: 'free' },
    { id: 'p2', type: 'paragraph', text: 'on the canvas' },
    { id: 'p3', type: 'image', url: 'https://example.test/a.png' },
  ];

  it('puts everything after the break on one canvas page', () => {
    // Heights are irrelevant on a canvas page, so they are deliberately huge.
    const pages = planPages(blocks, heights({ p1: 100, p2: 5000, p3: 5000 }), PAGE);
    expect(pages).toHaveLength(2);
    expect(pages[0].render).toBe('flow');
    expect(pages[1].render).toBe('free');
    expect(pages[1].items.map((item) => item.block.id)).toEqual(['p2', 'p3']);
  });

  it('remembers the break that opened the page', () => {
    const pages = planPages(blocks, heights({ p1: 100 }), PAGE);
    expect(pages[1].breakId).toBe('pb');
  });

  it('keeps an empty canvas page as a surface', () => {
    const pages = planPages(
      [
        { id: 'pb', type: 'pagebreak', layout: 'free' },
        { id: 'pb2', type: 'pagebreak', layout: 'flow' },
      ],
      new Map(),
      PAGE,
    );
    expect(pages.some((page) => page.render === 'free' && page.items.length === 0)).toBe(true);
  });

  it('returns to flow after a following break', () => {
    const pages = planPages(
      [
        { id: 'pb', type: 'pagebreak', layout: 'free' },
        { id: 'p2', type: 'paragraph', text: 'canvas' },
        { id: 'pb2', type: 'pagebreak', layout: 'flow' },
        { id: 'p3', type: 'paragraph', text: 'back to flow' },
      ],
      heights({ p2: 40, p3: 40 }),
      PAGE,
    );
    expect(pages).toHaveLength(2);
    expect(pages[0].render).toBe('free');
    expect(pages[1].render).toBe('flow');
    expect(pages[1].items.map((item) => item.block.id)).toEqual(['p3']);
  });
});
