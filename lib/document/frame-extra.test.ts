import { describe, expect, it } from 'vitest';
import { equalGapTargets, frameSnapTargets, resizeFrame, SHEET, snapMm } from './frame';

describe('object snapping', () => {
  const entries = [
    { id: 'a', frame: { x: 20, y: 20, w: 40, h: 20 } },
    { id: 'b', frame: { x: 100, y: 80, w: 30, h: 10 } },
  ];

  it('offers the other frames’ edges and centres', () => {
    const { xs, ys } = frameSnapTargets(entries, ['a']);
    expect(xs).toEqual([100, 115, 130]);
    expect(ys).toEqual([80, 85, 90]);
  });

  it('never targets the moving frame itself', () => {
    const { xs } = frameSnapTargets(entries, ['a', 'b']);
    expect(xs).toEqual([]);
  });

  it('suggests the rhythm of a spaced pair', () => {
    const row = [
      { id: 'a', frame: { x: 20, y: 20, w: 30 } },
      { id: 'b', frame: { x: 60, y: 20, w: 30 } },
    ];
    const moving = { x: 0, y: 100, w: 30 };
    const targets = equalGapTargets(row, moving, 'x', ['moving']);
    // Gap is 10mm. A slot before a would sit off the sheet, so only the slot
    // after b survives.
    expect(targets).toEqual([100]);

    const shifted = [
      { id: 'a', frame: { x: 60, y: 20, w: 30 } },
      { id: 'b', frame: { x: 100, y: 20, w: 30 } },
    ];
    expect(equalGapTargets(shifted, moving, 'x', ['moving'])).toContain(20);
  });

  it('drops targets that would leave the sheet', () => {
    const row = [
      { id: 'a', frame: { x: 180, y: 20, w: 20 } },
      { id: 'b', frame: { x: 190, y: 40, w: 20 } },
    ];
    const targets = equalGapTargets(row, { x: 0, y: 0, w: 40 }, 'x');
    targets.forEach((target) => expect(target + 40).toBeLessThanOrEqual(SHEET.w));
  });
});

describe('resize', () => {
  it('keeps an aspect ratio when one is supplied', () => {
    const next = resizeFrame({ x: 20, y: 20, w: 40, h: 20 }, 20, 100, 2);
    expect(next.w).toBe(60);
    expect(next.h).toBe(30);
  });

  it('resizes both axes without an aspect', () => {
    const next = resizeFrame({ x: 20, y: 20, w: 40, h: 20 }, 10, 10);
    expect(next.w).toBe(50);
    expect(next.h).toBe(30);
    expect(next.w).toBe(snapMm(next.w));
  });

  it('respects the sheet edge', () => {
    const next = resizeFrame({ x: 190, y: 20, w: 15, h: 20 }, 100, 0);
    expect(next.w).toBeLessThanOrEqual(SHEET.w - 190);
  });
});
