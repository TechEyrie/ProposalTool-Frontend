import { describe, expect, it } from 'vitest';
import { parseFontSizeToPt, stepRunSize } from './rich';

describe('font sizes', () => {
  it('keeps pt as points', () => {
    expect(parseFontSizeToPt('18pt')).toBe(18);
    expect(parseFontSizeToPt('24.5pt')).toBe(24.5);
    expect(parseFontSizeToPt('18')).toBe(18);
  });

  it('converts px to points', () => {
    expect(parseFontSizeToPt('24px')).toBe(18);
    expect(parseFontSizeToPt('16px')).toBe(12);
  });

  it('rejects nonsense and never returns zero', () => {
    expect(parseFontSizeToPt('0pt')).toBeNull();
    expect(parseFontSizeToPt('-4pt')).toBeNull();
    expect(parseFontSizeToPt('large')).toBeNull();
  });

  it('steps from the current size, clamped', () => {
    expect(stepRunSize(18, 1)).toBe(19);
    expect(stepRunSize(undefined, 1)).toBe(11.5);
    expect(stepRunSize(4, -1)).toBe(4);
    expect(stepRunSize(200, 1)).toBe(200);
    expect(stepRunSize(13.4, 0.5)).toBe(13.9);
  });
});
