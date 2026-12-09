import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from './schema';
import {
  A4,
  backgroundCss,
  backgroundFor,
  contentHeightMm,
  pageMargins,
  pagePaddingCss,
} from './page';

describe('page margins', () => {
  it('uses the preset defaults', () => {
    expect(pageMargins({ ...DEFAULT_THEME, preset: 'slate' })).toEqual({
      top: 22,
      right: 20,
      bottom: 22,
      left: 20,
    });
    // Noir reserves the bottom band for its print chrome.
    expect(pageMargins({ ...DEFAULT_THEME, preset: 'noir' }).bottom).toBe(36);
  });

  it('honours custom margins and clamps them', () => {
    const theme = { ...DEFAULT_THEME, page: { margins: { top: 30, bottom: 30, left: 400 } } };
    expect(pageMargins(theme)).toMatchObject({ top: 30, bottom: 30, left: 80 });
  });

  it('derives the content height the paginator uses', () => {
    expect(contentHeightMm(pageMargins(DEFAULT_THEME))).toBe(253);
    expect(contentHeightMm(pageMargins({ ...DEFAULT_THEME, preset: 'noir' }))).toBe(239);
    expect(contentHeightMm({ top: 20, right: 20, bottom: 20, left: 20 })).toBe(A4.h - 40);
  });

  it('turns margins into print padding', () => {
    expect(pagePaddingCss({ top: 11, right: 12, bottom: 13, left: 14 })).toMatchObject({
      paddingTop: '11mm',
      paddingRight: '12mm',
      paddingBottom: '13mm',
      paddingLeft: '14mm',
    });
  });
});

describe('page backgrounds', () => {
  it('prefers the page override to the document background', () => {
    const theme = { ...DEFAULT_THEME, pageBackground: { color: '#ffffff' } };
    expect(backgroundFor(theme, { color: '#17181b' })?.color).toBe('#17181b');
    expect(backgroundFor(theme)?.color).toBe('#ffffff');
    expect(backgroundFor(DEFAULT_THEME)).toBeUndefined();
  });

  it('builds a full-bleed css layer', () => {
    expect(backgroundCss({ color: '#000000' })).toMatchObject({ backgroundColor: '#000000' });
    expect(backgroundCss({ url: 'https://example.com/a.jpg' })?.backgroundSize).toBe('cover');
    expect(backgroundCss(undefined)).toBeNull();
    expect(backgroundCss({})).toBeNull();
  });
});
