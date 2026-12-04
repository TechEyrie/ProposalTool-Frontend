import { DEFAULT_THEME, newId, type Block, type Doc } from './schema';

/** One cell of a PDF text line: a run of words that sits at its own x. */
export type PdfCell = { text: string; x: number; w: number };

/** One text line, already merged from the PDF's character runs. */
export type PdfTextLine = { y: number; x: number; w: number; size: number; cells: PdfCell[] };

export type PdfPageText = { page: number; width: number; height: number; lines: PdfTextLine[] };

const GAP_CELL = 24; // px at scale 1 that separates two columns of a line
const GAP_SPACE = 0.8; // gap above which a space is inserted between runs
const SIZE_EPSILON = 1.6;
const HEADING_RATIO = 1.12;
const COVER_RATIO = 1.9;
const SHORT_LINE = 0.72; // fraction of the band width that still reads as a list item

type RawItem = { str: string; x: number; y: number; w: number; h: number };

/**
 * Turns pdf.js text content (character runs with transforms) into lines with
 * cells. Runs are glued back together — PDFs split words at arbitrary points,
 * so `Pr` + `oduct` has to become `Product`, while a real gap becomes a space
 * or a new cell. Absolutely duplicated on both sides of the editor on purpose:
 * keeping this pure makes the whole importer testable without a browser.
 */
export function pageFromItems(input: {
  page: number;
  width: number;
  height: number;
  items: RawItem[];
}): PdfPageText {
  const items = input.items.filter((item) => item.str.trim().length > 0);
  const byY: { y: number; items: RawItem[] }[] = [];

  for (const item of [...items].sort((a, b) => b.y - a.y)) {
    const bucket = byY.find((row) => Math.abs(row.y - item.y) <= 3);
    if (bucket) bucket.items.push(item);
    else byY.push({ y: item.y, items: [item] });
  }

  const lines: PdfTextLine[] = [];

  for (const row of byY) {
    const runs = row.items.sort((a, b) => a.x - b.x);
    const cells: PdfCell[] = [];
    let current: { text: string; x: number; end: number; w: number } | null = null;

    for (const run of runs) {
      const text = run.str.replace(/\s+/g, ' ');
      if (!current) {
        current = { text, x: run.x, end: run.x + run.w, w: run.w };
        continue;
      }
      const gap = run.x - current.end;
      if (gap > GAP_CELL) {
        cells.push({ text: current.text.trim(), x: current.x, w: current.end - current.x });
        current = { text, x: run.x, end: run.x + run.w, w: run.w };
        continue;
      }
      const joiner = gap > GAP_SPACE ? ' ' : '';
      current.text += joiner + text;
      current.end = Math.max(current.end, run.x + run.w);
      current.w += run.w;
    }
    if (current) cells.push({ text: current.text.trim(), x: current.x, w: current.end - current.x });

    const kept = cells.filter((cell) => cell.text.length > 0);
    if (kept.length === 0) continue;

    lines.push({
      y: Math.round(row.y),
      x: kept[0].x,
      w: kept[kept.length - 1].x + kept[kept.length - 1].w - kept[0].x,
      size: Math.max(...row.items.map((item) => item.h), 0) || 12,
      cells: kept,
    });
  }

  return { page: input.page, width: input.width, height: input.height, lines };
}

/* ------------------------------------------------------------------ helpers */

function median(values: number[]): number {
  if (values.length === 0) return 12;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isBoilerplate(pages: PdfPageText[]): (line: PdfTextLine, page: PdfPageText) => boolean {
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const line of page.lines) {
      const key = cleanText(line.cells.map((c) => c.text).join(' ')).toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.5));
  return (line, page) => {
    const key = cleanText(line.cells.map((c) => c.text).join(' ')).toLowerCase();
    if ((counts.get(key) ?? 0) < threshold) return false;
    const nearTop = line.y > page.height - 110;
    const nearBottom = line.y < 90;
    return nearTop || nearBottom;
  };
}


/**
 * Tables are runs of multi-cell lines, evenly spaced. Row spacing is what tells
 * a table (≈30px between rows) from a two-column bullet list (≈15px) or a pair
 * of stacked labels — and every real table here has at least three rows.
 */
function findTables(lines: PdfTextLine[]): { tables: PdfTextLine[][]; consumed: Set<PdfTextLine> } {
  const candidates = [...lines]
    .filter((line) => line.cells.length >= 2)
    .filter((line) => line.cells.every((cell) => cell.text.length > 0))
    .sort((a, b) => b.y - a.y);

  const groups: PdfTextLine[][] = [];
  const consumed = new Set<PdfTextLine>();

  let run: PdfTextLine[] = [];
  const flush = () => {
    if (run.length >= 3) {
      const gaps = run.slice(1).map((line, index) => run[index].y - line.y);
      const spread = median(gaps);
      const counts = run.map((line) => line.cells.length);
      const modeCount = median(counts);
      const consistent = counts.filter((count) => count === modeCount).length >= run.length * 0.8;
      if (spread >= 24 && Math.min(...gaps) >= 20 && consistent) {
        groups.push(run);
        for (const line of run) consumed.add(line);
      }
    }
    run = [];
  };

  for (const line of candidates) {
    if (run.length === 0) {
      run.push(line);
      continue;
    }
    const last = run[run.length - 1];
    if (last.y - line.y <= 45) run.push(line);
    else {
      flush();
      run.push(line);
    }
  }
  flush();

  return { tables: groups, consumed };
}

/** The top-of-page display heading, which owns the page before any columns. */
function extractPageTitle(lines: PdfTextLine[], bodySize: number): { title: PdfTextLine[]; rest: PdfTextLine[] } {
  const sorted = [...lines].sort((a, b) => b.y - a.y);
  const start = sorted.findIndex((line) => line.size >= bodySize * 1.8);
  if (start === -1 || start > 2) return { title: [], rest: lines };

  const title: PdfTextLine[] = [sorted[start]];
  let index = start + 1;
  while (index < sorted.length) {
    const candidate = sorted[index];
    const previous = title[title.length - 1];
    if (candidate.size < bodySize * 1.55) break;
    if (previous.y - candidate.y > previous.size * 2.4) break;
    title.push(candidate);
    index += 1;
  }

  return { title, rest: lines.filter((line) => !title.includes(line)) };
}

type Band = { lines: PdfTextLine[]; left: number; right: number };

function splitBands(rawLines: PdfTextLine[], pageWidth: number): Band[] {
  // A line can itself straddle the gutter (`WEBSITE & UI/UX   WEBSITE CONTENT`),
  // so explode wide-gap cells into their own fragments before deciding bands.
  const lines = rawLines.flatMap((line) =>
    line.cells.length > 1 ? line.cells.map((cell) => ({ ...line, x: cell.x, w: cell.w, cells: [cell] })) : [line],
  );

  if (lines.length < 6) {
    return [bandOf(lines, pageWidth)];
  }
  const mid = pageWidth * 0.42;
  const left = lines.filter((line) => line.x < mid);
  const right = lines.filter((line) => line.x >= mid);
  if (left.length < 3 || right.length < 3) return [bandOf(lines, pageWidth)];

  // Only a real two-column page has left text that stops before the right one
  // starts; a stray right-aligned number should not split the page.
  // Text that runs across the gutter (a full-width paragraph above or below the
  // columns) means the page is not purely two-column; keep its reading order.
  const gutterEnd = mid + pageWidth * 0.12;
  const spanning = lines.filter((line) => line.x < mid && line.x + line.w > gutterEnd).length;
  if (spanning >= 2) return [bandOf(lines, pageWidth)];

  return [bandOf(left, pageWidth), bandOf(right, pageWidth)];
}

function bandOf(lines: PdfTextLine[], pageWidth: number): Band {
  const left = Math.min(...lines.map((line) => line.x), pageWidth * 0.08);
  const right = Math.max(...lines.map((line) => line.x + line.w), pageWidth * 0.9);
  return { lines, left, right };
}

function outOf(line: PdfTextLine): string {
  return cleanText(line.cells.map((cell) => cell.text).join(' '));
}

/** Joins two visual lines, repairing words hyphenated across the line break. */
function joinLines(previous: string, next: string): string {
  if (/[A-Za-z]-$/.test(previous) && /^[a-z]/.test(next)) {
    return `${previous}${next}`;
  }
  return `${previous} ${next}`;
}

function makeHeading(text: string, size: number, bodySize: number): Block {
  const ratio = size / bodySize;
  const level: 1 | 2 | 3 = ratio >= 2.1 ? 1 : ratio >= 1.55 ? 2 : 3;
  return { id: newId(), type: 'heading', text: cleanText(text), level };
}

function paragraphBlock(text: string): Block {
  return { id: newId(), type: 'paragraph', text: cleanText(text) };
}

function listBlock(items: string[]): Block {
  return { id: newId(), type: 'list', items: items.map(cleanText).filter(Boolean) };
}

/** Groups the lines of one band into headings, lists and paragraphs. */
function blocksFromBand(band: Band, bodySize: number): Block[] {
  const blocks: Block[] = [];
  const width = Math.max(band.right - band.left, 1);
  const lines = [...band.lines].sort((a, b) => b.y - a.y);

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const text = outOf(line);

    if (line.size >= bodySize * HEADING_RATIO && text.length <= 90) {
      const parts = [text];
      let next = index + 1;
      while (next < lines.length) {
        const candidate = lines[next];
        const candidateText = outOf(candidate);
        const gap = Math.abs(lines[next - 1].y - candidate.y);
        if (
          candidate.size >= bodySize * HEADING_RATIO &&
          Math.abs(candidate.size - line.size) <= 3.5 &&
          candidateText.length <= 90 &&
          gap <= line.size * 2.6
        ) {
          parts.push(candidateText);
          next += 1;
        } else break;
      }
      blocks.push(makeHeading(parts.join(' '), line.size, bodySize));
      index = next;
      continue;
    }

    // Short consecutive lines read as a list; long ones are wrapped prose.
    if (line.w < width * SHORT_LINE && text.length < 120) {
      const items = [text];
      let next = index + 1;
      let leadIn = /:$/.test(text);
      while (next < lines.length) {
        const candidate = lines[next];
        const candidateText = outOf(candidate);
        if (candidate.size >= bodySize * HEADING_RATIO) break;
        if (candidate.w >= width * SHORT_LINE || candidateText.length >= 120) break;
        if (lines[next - 1].y - candidate.y > line.size * 3.4) break;
        if (candidateText.length <= 2) break;
        items.push(candidateText);
        if (/:$/.test(candidateText)) leadIn = true;
        next += 1;
        // A line ending in a colon introduces the list rather than being one.
        if (leadIn) break;
      }
      if (items.length >= 2 && !leadIn) {
        blocks.push(listBlock(items));
        index = next;
        continue;
      }
      if (leadIn) {
        blocks.push(paragraphBlock(joinLines(items[0], items.slice(1).join(' '))));
        index = Math.max(next, index + 1);
        continue;
      }
    }

    // A paragraph runs until the previous line reached the right margin (so it
    // was the paragraph's last line), a gap, or a heading.
    const parts = [text];
    let next = index + 1;
    while (next < lines.length) {
      const candidate = lines[next];
      const previous = lines[next - 1];
      if (candidate.size >= bodySize * HEADING_RATIO) break;
      if (previous.w < width * 0.55) break;
      if (previous.y - candidate.y > bodySize * 1.9) break;
      parts[parts.length - 1] = joinLines(parts[parts.length - 1], outOf(candidate));
      next += 1;
    }
    blocks.push(paragraphBlock(parts.join(' ')));
    index = next;
  }

  return blocks;
}

function coverBlock(page: PdfPageText, bodySize: number): Block {
  const lines = [...page.lines].sort((a, b) => b.y - a.y);
  const biggest = Math.max(...lines.map((line) => line.size));
  const titleLines = lines.filter((line) => line.size >= biggest - SIZE_EPSILON);
  const rest = lines.filter((line) => !titleLines.includes(line));

  const title = cleanText(titleLines.map((line) => cleanText(line.cells.map((c) => c.text).join(' '))).join(' '));
  const subtitleLine = rest.find((line) => line.size >= bodySize * 1.1);
  const subtitle = subtitleLine
    ? cleanText(subtitleLine.cells.map((cell) => cell.text).join(' '))
    : undefined;
  const meta = rest
    .filter((line) => line !== subtitleLine)
    .map((line) => cleanText(line.cells.map((cell) => cell.text).join(' ')))
    .filter((entry) => entry.length > 0)
    .slice(0, 6);

  return {
    id: newId('cover'),
    type: 'cover',
    title: title || 'Untitled proposal',
    ...(subtitle ? { subtitle } : {}),
    ...(meta.length ? { meta } : {}),
  };
}

/* ------------------------------------------------------------------ builder */

/**
 * Converts extracted pages into editable document blocks: cover on page one,
 * tables where cells align, columns where the page has two text bands, and
 * headings/lists/paragraphs everywhere else, with a page break between pages.
 */
export function buildDocFromPages(pages: PdfPageText[]): Doc {
  const sizes = pages
    .flatMap((page) => page.lines)
    .filter((line) => line.cells.map((cell) => cell.text).join(' ').trim().length > 12)
    .map((line) => line.size);
  const bodySize = median(sizes) || 12;
  const isBoiler = isBoilerplate(pages);
  const blocks: Block[] = [];

  pages.forEach((page, pageIndex) => {
    let lines = page.lines.filter((line) => !isBoiler(line, page));
    if (lines.length === 0) return;

    if (blocks.length > 0) blocks.push({ id: newId(), type: 'pagebreak' });

    const biggest = Math.max(...lines.map((line) => line.size));
    const looksLikeCover = pageIndex === 0 && biggest >= bodySize * COVER_RATIO && lines.length <= 22;
    if (looksLikeCover) {
      blocks.push(coverBlock({ ...page, lines }, bodySize));
      return;
    }

    // Body size is measured per page: some pages set their prose at 15px, and a
    // single global average would turn every paragraph there into a heading.
    const pageBody = median(lines.filter((line) => outOf(line).length > 12).map((line) => line.size)) || bodySize;

    const pageTitle = extractPageTitle(lines, pageBody);
    if (pageTitle.title.length > 0) {
      const text = pageTitle.title.map((line) => outOf(line)).join(' ');
      const size = Math.max(...pageTitle.title.map((line) => line.size));
      blocks.push(makeHeading(text, size, pageBody));
      lines = pageTitle.rest;
    }

    const { tables, consumed } = findTables(lines);
    lines = lines.filter((line) => !consumed.has(line));

    // Order: content above the first table, the table, then content below it.
    const tableAnchors = tables
      .map((rows) => ({ rows, top: rows[0].y }))
      .sort((a, b) => b.top - a.top);

    let remaining = [...lines].sort((a, b) => b.y - a.y);
    for (const table of tableAnchors) {
      const above = remaining.filter((line) => line.y > table.top + 2);
      remaining = remaining.filter((line) => line.y <= table.top + 2);
      blocks.push(...blocksFromLines(above, page, pageBody));
      blocks.push(tableBlock(table.rows));
    }
    blocks.push(...blocksFromLines(remaining, page, pageBody));

    if (blocks.length === 0) return;
  });

  if (blocks.length === 0) {
    blocks.push({
      id: newId('cover'),
      type: 'cover',
      title: 'Imported document',
      subtitle: 'This PDF had no selectable text — it may be a scan.',
    });
  }

  return { version: 1, blocks, theme: { ...DEFAULT_THEME } };
}

function blocksFromLines(lines: PdfTextLine[], page: PdfPageText, bodySize: number): Block[] {
  if (lines.length === 0) return [];
  const bands = splitBands(lines, page.width);
  if (bands.length === 1) return blocksFromBand(bands[0], bodySize);

  // Two text bands side by side become one columns block so the layout survives
  // and every column stays editable on the canvas.
  const [left, right] = bands;
  const summarise = (band: Band) => {
    const sorted = [...band.lines].sort((a, b) => b.y - a.y);
    const heading = sorted.find(
      (line) => line.size >= bodySize * HEADING_RATIO || /^[A-Z0-9 &,'’/-]{6,}$/.test(line.cells[0].text),
    );
    const rest = sorted.filter((line) => line !== heading);
    const title = heading ? cleanText(heading.cells.map((cell) => cell.text).join(' ')) : undefined;
    const body = rest
      .map((line) => cleanText(line.cells.map((cell) => cell.text).join(' ')))
      .filter(Boolean)
      .join('\n');
    return { title, body };
  };

  const columns = [summarise(left), summarise(right)].filter((column) => column.body.length > 0);
  // Columns cannot break across pages, so long prose is stacked instead: a tall
  // two-up block is exactly what used to overflow the bottom of an A4 page.
  const longForm = columns.some((column) => column.body.split('\n').length > 6);
  if (columns.length < 2 || longForm) {
    return [...blocksFromBand(left, bodySize), ...blocksFromBand(right, bodySize)];
  }
  return [{ id: newId(), type: 'columns', columns }];
}

function tableBlock(rows: PdfTextLine[]): Block {
  const columns = rows[0].cells.map((cell) => cleanText(cell.text)).slice(0, 6);
  const width = columns.length;
  const body = rows.slice(1).map((row) =>
    Array.from({ length: width }, (_, index) => {
      const cell = row.cells[index];
      // A row may have merged cells: fold anything extra into the last column.
      if (index === width - 1) {
        return row.cells
          .slice(width - 1)
          .map((c) => cleanText(c.text))
          .filter(Boolean)
          .join(' ');
      }
      return cleanText(cell?.text ?? '');
    }),
  );
  return { id: newId('price'), type: 'table', columns, rows: body, totalRow: false };
}

/* ------------------------------------------------------------- browser read */

let workerReady = false;

/** Reads a PDF in the browser into positioned lines. Dynamic import keeps pdf.js out of the server bundle. */
export async function readPdfPages(file: File): Promise<PdfPageText[]> {
  const pdfjs = await import('pdfjs-dist');
  if (!workerReady) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    workerReady = true;
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: PdfPageText[] = [];

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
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
              // run height scales with the font size; the transform's scaleY is
              // more reliable than `height` for single-line runs
              h: Math.abs(item.transform[3]) || item.height,
            },
          ]
        : [],
    );

    pages.push(
      pageFromItems({ page: pageNumber, width: viewport.width, height: viewport.height, items }),
    );
    page.cleanup();
  }

  await doc.destroy();
  return pages;
}
