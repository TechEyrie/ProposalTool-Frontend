import { describe, expect, it } from 'vitest';
import { MIN_FIT, planPages, type BlockMetrics } from './paginate';
import type { Block } from './schema';

const PAGE = 900;

const heading = (id: string): Block => ({ id, type: 'heading', text: id, level: 2 }) as Block;
const paragraph = (id: string): Block => ({ id, type: 'paragraph', text: id }) as Block;
const cover = (id: string): Block => ({ id, type: 'cover', title: id }) as Block;
const pagebreak = (id: string, tone?: 'dark' | 'paper'): Block =>
  ({ id, type: 'pagebreak', tone }) as Block;

function table(id: string, rows: string[][]): Block {
  return { id, type: 'table', columns: ['A', 'B'], rows } as Block;
}

function heightMap(entries: Record<string, number>): Map<string, BlockMetrics> {
  return new Map(Object.entries(entries).map(([id, height]) => [id, { height }]));
}

describe('planPages', () => {
  it('keeps blocks that fit together on one page', () => {
    const blocks = [heading('h1'), paragraph('p1'), paragraph('p2')];
    const pages = planPages(blocks, heightMap({ h1: 100, p1: 200, p2: 200 }), PAGE);
    expect(pages).toHaveLength(1);
    expect(pages[0].items.map((item) => item.block.id)).toEqual(['h1', 'p1', 'p2']);
  });

  it('starts a new page when the next block no longer fits', () => {
    const blocks = [paragraph('p1'), paragraph('p2')];
    const pages = planPages(blocks, heightMap({ p1: 500, p2: 500 }), PAGE);
    expect(pages).toHaveLength(2);
    expect(pages[1].items[0].block.id).toBe('p2');
  });

  it('gives a cover its own page', () => {
    const blocks = [heading('h1'), cover('c1'), paragraph('p1')];
    const pages = planPages(blocks, heightMap({ h1: 100, c1: 800, p1: 100 }), PAGE);
    expect(pages).toHaveLength(3);
    expect(pages[1].tone).toBe('cover');
    expect(pages[1].items).toHaveLength(1);
    expect(pages[2].items[0].block.id).toBe('p1');
  });

  it('honours a page break and its tone', () => {
    const blocks = [paragraph('p1'), pagebreak('pb1', 'paper'), paragraph('p2')];
    const pages = planPages(blocks, heightMap({ p1: 100, p2: 100 }), PAGE);
    expect(pages).toHaveLength(2);
    expect(pages[1].tone).toBe('paper');
    expect(pages.flatMap((page) => page.items).some((item) => item.block.type === 'pagebreak')).toBe(false);
  });

  it('gives the page after a flow break its handle, exactly once', () => {
    const blocks = [paragraph('p1'), pagebreak('pb1'), paragraph('p2'), paragraph('p3')];
    const pages = planPages(blocks, heightMap({ p1: 100, p2: 100, p3: 100 }), PAGE);
    expect(pages[1].breakId).toBe('pb1');
    expect(pages[0].breakId).toBeUndefined();
  });

  it('does not leak a break handle onto later overflow pages', () => {
    const blocks = [paragraph('p1'), pagebreak('pb1'), paragraph('p2'), paragraph('p3')];
    const pages = planPages(blocks, heightMap({ p1: 100, p2: 600, p3: 600 }), PAGE);
    expect(pages[1].breakId).toBe('pb1');
    expect(pages[2].breakId).toBeUndefined();
  });

  it('scales a single block that only just overflows', () => {
    const blocks = [paragraph('tall')];
    // 961px of content in a 956px text area: the case the importer hit.
    const pages = planPages(blocks, heightMap({ tall: PAGE * 1.005 }), PAGE);
    expect(pages).toHaveLength(1);
    expect(pages[0].fit).toBeCloseTo(1 / 1.005, 5);
    expect(pages[0].fit!).toBeLessThan(1);
  });

  it('never shrinks text below the readability floor', () => {
    const blocks = [paragraph('giant')];
    const pages = planPages(blocks, heightMap({ giant: 5000 }), PAGE);
    expect(pages[0].fit).toBe(MIN_FIT);
  });

  it('leaves normal pages unscaled', () => {
    const pages = planPages([paragraph('p1')], heightMap({ p1: 200 }), PAGE);
    expect(pages[0].fit).toBeUndefined();
  });

  it('splits a table across pages, repeating the header', () => {
    const rows = Array.from({ length: 10 }, (_, index) => [`${index}`, 'x']);
    const blocks = [table('t1', rows)];
    const metrics: Map<string, BlockMetrics> = new Map([
      [
        't1',
        {
          height: 200 + 10 * 100,
          table: {
            header: 60,
            rows: Array.from({ length: 10 }, () => 100),
            caption: 0,
            pad: 20,
          },
        },
      ],
    ]);

    const pages = planPages(blocks, metrics, PAGE);
    expect(pages.length).toBeGreaterThan(1);
    const slices = pages.map((page) => page.items[0].slice!);
    expect(slices.every((slice) => slice !== undefined)).toBe(true);
    expect(slices.reduce((total, slice) => total + slice.rows.length, 0)).toBe(10);
    expect(slices.at(-1)!.isLast).toBe(true);
    expect(slices.filter((slice) => slice.isLast)).toHaveLength(1);
    // Every slice but the last one starts where the previous stopped.
    expect(slices[1].rowOffset).toBe(slices[0].rows.length);
  });

  it('keeps the table caption with the final rows', () => {
    const rows = Array.from({ length: 4 }, (_, index) => [`${index}`, 'x']);
    const blocks = [paragraph('before'), table('t1', rows)];
    const metrics: Map<string, BlockMetrics> = new Map<string, BlockMetrics>([
      ['before', { height: 700 }],
      ['t1', { height: 300, table: { header: 50, rows: [100, 100, 100, 100], caption: 40, pad: 10 } }],
    ]);

    const pages = planPages(blocks, metrics, PAGE);
    const slices = pages.flatMap((page) => page.items.filter((item) => item.slice));
    const last = slices.at(-1)!.slice!;
    expect(last.isLast).toBe(true);
    // The final slice owns the last row, so the caption cannot be orphaned.
    expect(last.rows.at(-1)).toEqual(['3', 'x']);
    expect(slices.reduce((total, item) => total + item.slice!.rows.length, 0)).toBe(4);
  });

  it('still returns a page for an empty document', () => {
    expect(planPages([], new Map(), PAGE)).toHaveLength(1);
  });
});
