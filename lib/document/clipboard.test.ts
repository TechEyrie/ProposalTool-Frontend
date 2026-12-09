import { describe, expect, it } from 'vitest';
import type { Block } from './schema';
import { copyBlocks, duplicateBlocks, pasteBlocks } from './clipboard';
import { createBlock } from './schema';

const createTable = () => createBlock('table') as Extract<Block, { type: 'table' }>;

const paragraph: Block = {
  id: 'blk_one',
  type: 'paragraph',
  text: 'Hello',
  frame: { x: 40, y: 40, w: 100, h: 20, z: 1 },
  style: { color: '#17181b' },
};

describe('clipboard', () => {
  it('never returns the same object twice', () => {
    const copied = copyBlocks([paragraph]);
    expect(copied[0]).not.toBe(paragraph);
    expect(copied[0].frame).not.toBe(paragraph.frame);
    expect(copied[0].style).not.toBe(paragraph.style);
  });

  it('gives a paste a fresh id and a cascading offset', () => {
    const [pasted] = pasteBlocks([paragraph]);
    expect(pasted.id).not.toBe('blk_one');
    expect(pasted.frame).toMatchObject({ x: 50, y: 50 });
    expect((pasted as typeof paragraph).text).toBe('Hello');
  });

  it('clamps a paste back onto the sheet', () => {
    const edge: Block = { ...paragraph, frame: { x: 205, y: 292, w: 100, h: 20 } };
    const [pasted] = pasteBlocks([edge]);
    expect(pasted.frame?.x).toBeLessThanOrEqual(196);
    expect(pasted.frame?.y).toBeLessThanOrEqual(283);
  });

  it('duplicates with a smaller nudge and independent ids', () => {
    const clones = duplicateBlocks([paragraph, { ...paragraph, id: 'blk_two' }]);
    expect(clones[0].id).not.toBe(clones[1].id);
    expect(clones[0].frame).toMatchObject({ x: 45, y: 45 });
  });

  it('deep-copies nested block content', () => {
    const table: Extract<Block, { type: 'table' }> = {
      ...createTable(),
      frame: { x: 20, y: 20, w: 100, h: 40 },
    };
    const [pasted] = pasteBlocks([table]) as Extract<Block, { type: 'table' }>[];
    expect(pasted).not.toBe(table);
    expect(pasted.rows).not.toBe(table.rows);
  });

  it('keeps frame-less blocks frame-less', () => {
    const flowing: Block = { id: 'blk_flow', type: 'paragraph', text: 'x' };
    expect(pasteBlocks([flowing])[0].frame).toBeUndefined();
  });
});
