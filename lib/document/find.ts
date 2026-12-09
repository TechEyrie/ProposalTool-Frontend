import type { Block, Doc } from './schema';

type Field = { field: string; value: string };

/**
 * Every editable string on a block, addressed with a small path so a
 * replacement can be written straight back. Rich text is addressed per run so
 * formatting survives a find and replace.
 */
export function blockFields(block: Block): Field[] {
  const fields: Field[] = [];

  const push = (field: string, value: string | undefined) => {
    if (typeof value === 'string') fields.push({ field, value });
  };

  switch (block.type) {
    case 'cover':
      push('title', block.title);
      push('subtitle', block.subtitle);
      push('kicker', block.kicker);
      push('date', block.date);
      (block.meta ?? []).forEach((value, index) => push(`meta.${index}`, value));
      break;
    case 'heading':
    case 'paragraph':
    case 'terms':
      push('text', block.text);
      push('heading', 'heading' in block ? block.heading : undefined);
      break;
    case 'list':
      block.items.forEach((value, index) => push(`items.${index}`, value));
      break;
    case 'callout':
      push('title', block.title);
      push('text', block.text);
      break;
    case 'table':
      block.columns.forEach((value, index) => push(`columns.${index}`, value));
      block.rows.forEach((row, rowIndex) =>
        row.forEach((value, cellIndex) => push(`rows.${rowIndex}.${cellIndex}`, value)),
      );
      push('caption', block.caption);
      break;
    case 'columns':
      block.columns.forEach((column, index) => {
        push(`columns.${index}.title`, column.title);
        push(`columns.${index}.body`, column.body);
      });
      break;
    case 'image':
      push('alt', block.alt);
      push('caption', block.caption);
      break;
    case 'quote':
      push('text', block.text);
      push('attribution', block.attribution);
      break;
    case 'signature':
      push('name', block.name);
      push('role', block.role);
      push('dateLabel', block.dateLabel);
      break;
    case 'shape':
      push('label', block.label);
      break;
    case 'pagebreak':
      break;
  }

  // A rich block's text is derived from its runs, so editing runs keeps both
  // the stored text and the inline formatting in step.
  if ('rich' in block && Array.isArray(block.rich) && block.rich.length > 0) {
    const withoutText = fields.filter((entry) => entry.field !== 'text');
    block.rich.forEach((run, index) => {
      withoutText.push({ field: `rich.${index}`, value: run.text });
    });
    return withoutText;
  }

  return fields;
}

function writeField(block: Block, field: string, value: string): Block {
  const parts = field.split('.');

  if (parts[0] === 'rich') {
    if (!('rich' in block) || !Array.isArray(block.rich)) return block;
    const index = Number(parts[1]);
    const rich = block.rich.map((run, runIndex) =>
      runIndex === index ? { ...run, text: value } : run,
    );
    return {
      ...block,
      rich,
      text: rich.map((run) => run.text).join(''),
    } as Block;
  }

  if (parts[0] === 'meta' && block.type === 'cover') {
    const meta = [...(block.meta ?? [])];
    meta[Number(parts[1])] = value;
    return { ...block, meta };
  }

  if (parts[0] === 'items' && block.type === 'list') {
    const items = [...block.items];
    items[Number(parts[1])] = value;
    return { ...block, items };
  }

  if (parts[0] === 'columns' && block.type === 'table') {
    const columns = [...block.columns];
    columns[Number(parts[1])] = value;
    return { ...block, columns };
  }

  if (parts[0] === 'rows' && block.type === 'table') {
    const rows = block.rows.map((row) => [...row]);
    rows[Number(parts[1])][Number(parts[2])] = value;
    return { ...block, rows };
  }

  if (parts[0] === 'columns' && block.type === 'columns') {
    const columns = block.columns.map((column) => ({ ...column }));
    const index = Number(parts[1]);
    if (parts[2] === 'title') columns[index].title = value;
    else columns[index].body = value;
    return { ...block, columns };
  }

  return { ...block, [parts[0]]: value } as Block;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pattern(query: string, caseSensitive: boolean): RegExp {
  return new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
}

export function countMatches(doc: Doc, query: string, caseSensitive = false): number {
  if (!query) return 0;
  const rx = pattern(query, caseSensitive);
  let total = 0;
  for (const block of doc.blocks) {
    for (const entry of blockFields(block)) {
      total += valueMatches(entry.value, rx);
    }
  }
  return total;
}

function valueMatches(value: string, rx: RegExp): number {
  rx.lastIndex = 0;
  let count = 0;
  while (rx.exec(value) !== null) {
    count += 1;
    // Zero-length matches cannot happen with an escaped non-empty query.
  }
  return count;
}

/** Blocks with at least one match, in document order. */
export function matchingBlocks(doc: Doc, query: string, caseSensitive = false): string[] {
  if (!query) return [];
  const rx = pattern(query, caseSensitive);
  return doc.blocks
    .filter((block) => blockFields(block).some((entry) => valueMatches(entry.value, rx) > 0))
    .map((block) => block.id);
}

export type ReplaceResult = { doc: Doc; count: number };

/** Replaces every occurrence, preserving inline runs. */
export function replaceAll(
  doc: Doc,
  query: string,
  replacement: string,
  caseSensitive = false,
): ReplaceResult {
  if (!query) return { doc, count: 0 };
  let count = 0;

  const blocks = doc.blocks.map((block) => {
    let next = block;
    for (const entry of blockFields(block)) {
      const rx = pattern(query, caseSensitive);
      const matches = valueMatches(entry.value, rx);
      if (matches === 0) continue;
      const value = entry.value.replace(rx, () => replacement);
      next = writeField(next, entry.field, value);
      count += matches;
    }
    return next;
  });

  return { doc: count > 0 ? { ...doc, blocks } : doc, count };
}

/** Replaces only the first occurrence in the document. */
export function replaceFirst(
  doc: Doc,
  query: string,
  replacement: string,
  caseSensitive = false,
): ReplaceResult {
  if (!query) return { doc, count: 0 };

  for (let blockIndex = 0; blockIndex < doc.blocks.length; blockIndex += 1) {
    const block = doc.blocks[blockIndex];
    for (const entry of blockFields(block)) {
      const rx = pattern(query, caseSensitive);
      const match = rx.exec(entry.value);
      if (!match) continue;
      const value =
        entry.value.slice(0, match.index) +
        replacement +
        entry.value.slice(match.index + match[0].length);
      const nextBlock = writeField(block, entry.field, value);
      const blocks = [...doc.blocks];
      blocks[blockIndex] = nextBlock;
      return { doc: { ...doc, blocks }, count: 1 };
    }
  }

  return { doc, count: 0 };
}
