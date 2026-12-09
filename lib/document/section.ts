import type { Block } from './schema';

/**
 * Slices of the flat block list that belong to one page. Canvas pages own
 * everything after their page break; the first page starts at the top of the
 * document. Inserting and duplicating a page both work on these slices, so a
 * paste can never land inside the next page's section.
 */

export function sectionRange(blocks: Block[], breakId: string | null): { start: number; end: number } {
  if (!breakId) {
    const end = blocks.findIndex((block) => block.type === 'pagebreak');
    return { start: 0, end: end < 0 ? blocks.length : end };
  }
  const index = blocks.findIndex((block) => block.id === breakId);
  if (index < 0) return { start: blocks.length, end: blocks.length };
  let end = index + 1;
  while (end < blocks.length && blocks[end].type !== 'pagebreak') end += 1;
  return { start: index + 1, end };
}

export function sectionBlocks(blocks: Block[], breakId: string | null): Block[] {
  const { start, end } = sectionRange(blocks, breakId);
  return blocks.slice(start, end);
}

/**
 * Inserts blocks into one page's section. `afterId` places them right after a
 * specific block (dropping an image beside the one under the pointer); without
 * it they join the end of the section.
 */
export function insertSectionBlocks(
  blocks: Block[],
  breakId: string | null,
  incoming: Block[],
  afterId?: string | null,
): Block[] {
  if (incoming.length === 0) return blocks;
  const next = [...blocks];
  if (afterId) {
    const index = next.findIndex((block) => block.id === afterId);
    if (index >= 0) {
      next.splice(index + 1, 0, ...incoming);
      return next;
    }
  }
  const { end } = sectionRange(blocks, breakId);
  next.splice(end, 0, ...incoming);
  return next;
}
