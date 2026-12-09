import type { Block, PageTone } from './schema';

/**
 * Turns a flat block list into A4 pages.
 *
 * Pure on purpose: the editor measures real heights in the DOM and hands them
 * here, so the splitting rules can be unit tested without a browser. Tables are
 * the only block that breaks across pages (row by row, repeating the header).
 * Everything else stays together; a block taller than a whole page gets an
 * automatic fit factor instead of being clipped by the page.
 *
 * A page break marked `layout: 'free'` opens a canvas page: the blocks after it
 * are placed by their own frames instead of being stacked, so they skip the
 * height accounting entirely.
 */

export type TableSlice = {
  rows: string[][];
  rowOffset: number;
  part: number;
  isLast: boolean;
};

export type PageItem = { key: string; block: Block; slice?: TableSlice };

export type PageRender = 'flow' | 'free';

export type PageRecord = {
  items: PageItem[];
  tone: PageTone | 'cover';
  render: PageRender;
  /** This page's own background, when its page break overrides the theme. */
  background?: import('./schema').PageBackground;
  /** The page break that opened this page, so the editor can show its handle. */
  breakId?: string;
  /** 0.94–1: shrink the flow slightly so an oversized block still fits. */
  fit?: number;
};

export type TableMetrics = {
  header: number;
  rows: number[];
  caption: number;
  pad: number;
};

/** What the measuring pass knows about one block. */
export type BlockMetrics = {
  height: number;
  table?: TableMetrics;
};

/** Below this the text becomes too dense to read; clamp instead of squeezing. */
export const MIN_FIT = 0.94;

export function planPages(
  blocks: Block[],
  metrics: Map<string, BlockMetrics>,
  contentHeight: number,
): PageRecord[] {
  const result: PageRecord[] = [];
  let current: PageRecord | null = null;
  let used = 0;
  // Set by the page break that opened the page; the noir preset paints the
  // masthead, black pages and the white timeline from it.
  let tone: PageTone | 'cover' = 'dark';
  let render: PageRender = 'flow';
  // A break opens the next page, but that page is only created by the first
  // block after it. Remember the break so the page can show its handle.
  let pendingBreak: string | undefined;
  let pendingBackground: import('./schema').PageBackground | undefined;

  // `open` mirrors "current is not null" without relying on the type checker's
  // view of a variable that closures assign.
  let open = false;

  const start = (
    nextTone: PageTone | 'cover',
    nextRender: PageRender,
    breakId?: string,
    background?: import('./schema').PageBackground,
  ): PageRecord => {
    const page: PageRecord = { items: [], tone: nextTone, render: nextRender, breakId, background };
    result.push(page);
    current = page;
    used = 0;
    open = true;
    pendingBreak = undefined;
    pendingBackground = undefined;
    return page;
  };

  const flush = () => {
    current = null;
    used = 0;
    open = false;
  };

  const ensure = () => current ?? start(tone, render, pendingBreak, pendingBackground);

  const push = (item: PageItem, height: number) => {
    const page = ensure();
    used += height;
    page.items.push(item);
  };

  const remaining = () => contentHeight - used;

  for (const block of blocks) {
    if (block.type === 'pagebreak') {
      flush();
      tone = block.tone ?? 'dark';
      render = block.layout === 'free' ? 'free' : 'flow';
      pendingBackground = block.background;
      // A canvas page exists even while it is empty: it is a surface, not a
      // consequence of content.
      if (render === 'free') start(tone, 'free', block.id, pendingBackground);
      else pendingBreak = block.id;
      continue;
    }

    // A cover always owns its page — it is a full-bleed introduction.
    if (block.type === 'cover') {
      flush();
      start('cover', 'flow').items.push({ key: block.id, block });
      // The cover owns its page; the next block starts a fresh one.
      flush();
      tone = 'dark';
      render = 'flow';
      continue;
    }

    // Canvas pages place every block themselves; nothing flows or splits.
    if (render === 'free') {
      push({ key: block.id, block }, 0);
      continue;
    }

    const measured = metrics.get(block.id);
    const height = measured?.height ?? 0;
    const table = measured?.table;
    const fits = remaining() >= height - 0.5;
    const canSplit = block.type === 'table' && !!table && table.rows.length > 0;

    if (fits) {
      push({ key: block.id, block }, height);
      continue;
    }

    if (!canSplit) {
      if (open) flush();
      push({ key: block.id, block }, height);
      // A single block taller than the text area would be clipped; fit it.
      if (height > contentHeight + 0.5) {
        const fit = Math.max(MIN_FIT, Math.min(1, contentHeight / height));
        const page = result[result.length - 1];
        if (page) page.fit = fit;
        flush();
      }
      continue;
    }

    if (!table) continue;

    // Split the table row by row, repeating the header on each page. The
    // caption travels with the final row so it can never be orphaned.
    const rowHeights = table.rows.map((rowHeight, index) =>
      index === table.rows.length - 1 ? rowHeight + table.caption : rowHeight,
    );

    let rowIndex = 0;
    let part = 0;

    while (rowIndex < block.rows.length) {
      const space = remaining();
      const firstRow = rowHeights[rowIndex] ?? 0;

      // A page with room for the header but not the next row ends here.
      if (open && space < table.header + firstRow) {
        flush();
        continue;
      }

      const budget = Math.max(0, space - table.header);
      let take = 0;
      let consumed = 0;
      while (rowIndex + take < rowHeights.length && consumed + rowHeights[rowIndex + take] <= budget + 0.5) {
        consumed += rowHeights[rowIndex + take];
        take += 1;
      }
      if (take === 0) {
        // A single row taller than the page still gets its own slice.
        take = 1;
        consumed = firstRow;
      }

      const isLast = rowIndex + take >= block.rows.length;
      push(
        {
          key: `${block.id}:${part}`,
          block,
          slice: {
            rows: block.rows.slice(rowIndex, rowIndex + take),
            rowOffset: rowIndex,
            part,
            isLast,
          },
        },
        table.header + consumed + table.pad,
      );

      rowIndex += take;
      part += 1;
      // Whatever follows no longer fits: continuation starts a fresh page.
      if (!isLast) flush();
    }
  }

  if (result.length === 0) result.push({ items: [], tone, render });
  return result;
}
