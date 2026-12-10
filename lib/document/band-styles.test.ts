import { describe, expect, it } from 'vitest';
import { BAND_STYLES, bandStylePatch, currentBandStyle } from './band-styles';

describe('band styles', () => {
  it('gives each look a full patch', () => {
    for (const style of BAND_STYLES) {
      const patch = bandStylePatch(style.id);
      expect(typeof patch.rule).toBe('boolean');
      expect(typeof patch.size).toBe('number');
      expect(typeof patch.bold).toBe('boolean');
    }
  });

  it('recognises a band that still carries a look', () => {
    expect(currentBandStyle(bandStylePatch('label'))).toBe('label');
    expect(currentBandStyle(bandStylePatch('statement'))).toBe('statement');
  });

  it('returns null for a hand-tuned band', () => {
    expect(currentBandStyle({ size: 9, rule: true, bold: false })).toBeNull();
  });

  it('treats a band with no rule set as ruled, like the stylesheet does', () => {
    expect(currentBandStyle({ size: 7.6 })).toBe('rule');
  });
});
