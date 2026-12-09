import type { Block, Doc } from './schema';

/**
 * A readable summary of what changed between two documents.
 *
 * Blocks are matched by id, which is stable across saves. A block that kept its
 * id but changed its words is "changed"; a block with a new id is "added" and a
 * missing id is "removed". This is what the version drawer shows before a
 * restore, so nobody has to diff two pages in their head.
 */

export type BlockChange = {
  kind: 'added' | 'removed' | 'changed';
  id: string;
  /** A short name for the block: its heading text, else its type. */
  label: string;
  /** The words that matter most: before for removed/changed, after for added. */
  before?: string;
  after?: string;
};

export type DocDiff = {
  added: BlockChange[];
  removed: BlockChange[];
  changed: BlockChange[];
  /** True when the two documents have the same blocks and text. */
  same: boolean;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** The most human-readable line of a block, capped so a diff stays readable. */
export function blockSummary(block: Block): string {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
    case 'quote':
    case 'callout':
      return text(block.text).replace(/\s+/g, ' ').slice(0, 140);
    case 'cover':
      return [text(block.title), text(block.subtitle)].filter(Boolean).join(' — ').slice(0, 140);
    case 'list':
      return (block.items ?? []).map((item) => text(item)).filter(Boolean).join(' · ').slice(0, 140);
    case 'table': {
      const head = (block.columns ?? []).map((column) => text(column)).filter(Boolean).join(' · ');
      return head.slice(0, 140);
    }
    case 'terms':
      return [text(block.heading), text(block.text)].filter(Boolean).join(' · ').slice(0, 140);
    case 'signature':
      return [text(block.name), text(block.role)].filter(Boolean).join(', ').slice(0, 140);
    default:
      return '';
  }
}

/** A block's heading, when it sits under one: that is the best label there is. */
function labelFor(blocks: Block[], index: number): string {
  for (let i = index; i >= 0; i -= 1) {
    const block = blocks[i];
    if (block.type === 'heading' && text(block.text)) return text(block.text).slice(0, 80);
  }
  const own = blockSummary(blocks[index]);
  if (own) return own.slice(0, 80);
  const type = blocks[index].type;
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/**
 * A key-order independent signature. Two blocks are equal only when every
 * field matches; comparing the short summary alone would miss an edit at the end
 * of a long paragraph, because the display text is truncated.
 */
function signature(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(signature).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${signature(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function diffDocs(before: Doc, after: Doc): DocDiff {
  const beforeById = new Map(before.blocks.map((block) => [block.id, block]));
  const afterById = new Map(after.blocks.map((block) => [block.id, block]));

  const added: BlockChange[] = [];
  const removed: BlockChange[] = [];
  const changed: BlockChange[] = [];

  after.blocks.forEach((block, index) => {
    const previous = beforeById.get(block.id);
    if (!previous) {
      added.push({
        kind: 'added',
        id: block.id,
        label: labelFor(after.blocks, index),
        after: blockSummary(block) || block.type,
      });
      return;
    }
    const beforeText = blockSummary(previous);
    const afterText = blockSummary(block);
    if (signature(previous) !== signature(block)) {
      changed.push({
        kind: 'changed',
        id: block.id,
        label: labelFor(after.blocks, index),
        before: beforeText || previous.type,
        after: afterText || block.type,
      });
    }
  });

  before.blocks.forEach((block, index) => {
    if (afterById.has(block.id)) return;
    removed.push({
      kind: 'removed',
      id: block.id,
      label: labelFor(before.blocks, index),
      before: blockSummary(block) || block.type,
    });
  });

  return {
    added,
    removed,
    changed,
    same: added.length === 0 && removed.length === 0 && changed.length === 0,
  };
}

export function diffCount(diff: DocDiff): number {
  return diff.added.length + diff.removed.length + diff.changed.length;
}
