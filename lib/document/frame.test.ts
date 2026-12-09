import { describe, expect, it } from 'vitest';
import {
  CONTENT,
  SHEET,
  clampFrame,
  defaultFrame,
  moveFrames,
  pointToSheet,
  seedCanvasFrames,
  stackFrames,
} from './frame';
import type { Block } from './schema';

const paragraph = (id: string, frame?: Block['frame']): Block =>
  ({ id, type: 'paragraph', text: id, frame }) as Block;

describe('defaultFrame', () => {
  it('lands in the text column, in page millimetres', () => {
    const frame = defaultFrame();
    expect(frame.x).toBe(CONTENT.x);
    expect(frame.y).toBe(CONTENT.y);
    expect(frame.w).toBe(CONTENT.w);
  });

  it('cascades without leaving the sheet', () => {
    const first = defaultFrame(0);
    const second = defaultFrame(1);
    expect(second.y).toBeGreaterThan(first.y! - 1);
    expect(defaultFrame(50).y + 30).toBeLessThanOrEqual(SHEET.h);
  });
});

describe('clampFrame', () => {
  it('keeps a frame that is already on the sheet untouched', () => {
    const frame = { x: 30, y: 40, w: 100, h: 40 };
    expect(clampFrame(frame)).toEqual(frame);
  });

  it('lets a block hang off an edge but keeps a grab area on the sheet', () => {
    const offLeft = clampFrame({ x: -500, y: 100, w: 60 });
    expect(offLeft.x).toBe(14 - 60);
    const offBottom = clampFrame({ x: 20, y: 900, w: 60, h: 40 });
    expect(offBottom.y).toBe(SHEET.h - 14);
  });

  it('snaps to the half millimetre and never changes the width', () => {
    const clamped = clampFrame({ x: 20.2, y: 40.31, w: 80, h: 20 });
    expect(clamped.x).toBe(20);
    expect(clamped.y).toBe(40.5);
    expect(clamped.w).toBe(80);
  });
});

describe('moveFrames', () => {
  const entries = [
    { id: 'a', frame: { x: 20, y: 20, w: 40 } },
    { id: 'b', frame: { x: 90, y: 60, w: 40 } },
  ];

  it('moves every frame by the same delta', () => {
    const moved = moveFrames(entries, 3, -2);
    expect(moved.map((entry) => [entry.frame.x, entry.frame.y])).toEqual([
      [23, 18],
      [93, 58],
    ]);
  });

  it('locks the other axis when one is given', () => {
    const horizontal = moveFrames(entries, 5, 9, 'x');
    expect(horizontal.map((entry) => entry.frame.y)).toEqual([20, 60]);
    const vertical = moveFrames(entries, 5, 9, 'y');
    expect(vertical.map((entry) => entry.frame.x)).toEqual([20, 90]);
  });

  it('clamps each frame independently', () => {
    const moved = moveFrames(entries, 1000, 1000);
    expect(moved[0].frame.x).toBe(SHEET.w - 14);
    expect(moved[1].frame.y).toBe(SHEET.h - 14);
  });
});

describe('stackFrames', () => {
  const entries = [
    { id: 'a', frame: { x: 0, y: 0, w: 20, z: 2 } },
    { id: 'b', frame: { x: 0, y: 0, w: 20, z: 5 } },
    { id: 'c', frame: { x: 0, y: 0, w: 20, z: 5 } },
  ];

  it('brings a frame to the front with a unique, non-negative layer', () => {
    const next = stackFrames(entries, 'a', 'front')!;
    const layers = Object.fromEntries(next.map((entry) => [entry.id, entry.frame.z]));
    expect(layers.a).toBe(2);
    expect(new Set(next.map((entry) => entry.frame.z)).size).toBe(3);
    expect(Math.min(...next.map((entry) => entry.frame.z!))).toBe(0);
  });

  it('sends a frame to the back', () => {
    const next = stackFrames(entries, 'b', 'back')!;
    const layers = Object.fromEntries(next.map((entry) => [entry.id, entry.frame.z]));
    expect(layers.b).toBe(0);
    expect(layers.c).toBe(2);
    expect(layers.a).toBe(1);
  });

  it('returns null for an unknown id', () => {
    expect(stackFrames(entries, 'nope', 'front')).toBeNull();
  });
});

describe('seedCanvasFrames', () => {
  it('frames only the blocks between this break and the next one', () => {
    const blocks = [
      paragraph('before'),
      { id: 'break', type: 'pagebreak', layout: 'free' } as Block,
      paragraph('one'),
      paragraph('two'),
      { id: 'next', type: 'pagebreak' } as Block,
      paragraph('after'),
    ];
    const seeded = seedCanvasFrames(blocks, 'break');
    expect(seeded[0].frame).toBeUndefined();
    expect(seeded[2].frame).toBeTruthy();
    expect(seeded[3].frame).toBeTruthy();
    expect(seeded[5].frame).toBeUndefined();
  });

  it('keeps frames a block already had', () => {
    const existing = { x: 70, y: 90, w: 60 };
    const blocks = [
      { id: 'break', type: 'pagebreak', layout: 'free' } as Block,
      paragraph('one', existing),
      paragraph('two'),
    ];
    const seeded = seedCanvasFrames(blocks, 'break');
    expect(seeded[1].frame).toEqual(existing);
    expect(seeded[2].frame).toBeTruthy();
  });
});

describe('pointToSheet', () => {
  it('maps a pointer fraction onto page millimetres', () => {
    expect(pointToSheet(0, 0)).toEqual({ x: 0, y: 0 });
    expect(pointToSheet(0.5, 0.5)).toEqual({ x: 105, y: 148.5 });
    expect(pointToSheet(1, 1)).toEqual({ x: SHEET.w, y: SHEET.h });
  });

  it('clamps outside positions', () => {
    expect(pointToSheet(-2, 3)).toEqual({ x: 0, y: SHEET.h });
  });
});
