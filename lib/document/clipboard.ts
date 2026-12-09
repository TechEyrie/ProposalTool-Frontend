import type { Block } from './schema';
import { newId } from './schema';
import { clampFrame } from './frame';

/**
 * Block clipboard and duplication. A copy gets fresh ids and a small offset so
 * pasting never writes over the original, and frames are clamped back onto the
 * sheet.
 */

const PASTE_OFFSET = 10;
const DUPLICATE_OFFSET = 5;

/** Deep copy: a table's rows or a list's items must never be shared. */
function cloneBlock(block: Block): Block {
  return structuredClone(block);
}

function reissue(block: Block, offset: number): Block {
  const clone = cloneBlock(block);
  return {
    ...clone,
    id: newId(clone.type === 'pagebreak' ? 'brk' : 'blk'),
    frame: clone.frame
      ? clampFrame({ ...clone.frame, x: clone.frame.x + offset, y: clone.frame.y + offset })
      : undefined,
  };
}

/** Copies blocks unchanged, ready to be pasted later. */
export function copyBlocks(blocks: Block[]): Block[] {
  return blocks.map(cloneBlock);
}

/** A duplicate placed next to the original (used by Alt-drag and Duplicate). */
export function duplicateBlocks(blocks: Block[]): Block[] {
  return blocks.map((block) => reissue(block, DUPLICATE_OFFSET));
}

/** Pasted blocks: fresh ids, nudged so they never land exactly on the source. */
export function pasteBlocks(blocks: Block[]): Block[] {
  return blocks.map((block) => reissue(block, PASTE_OFFSET));
}
