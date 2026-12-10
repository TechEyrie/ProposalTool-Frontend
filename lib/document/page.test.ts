import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from './schema';
import {
  A4,
  backgroundCss,
  backgroundFor,
  bandHeightMm,
  contentHeightMm,
  pageInsets,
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

describe('band space', () => {
  it('measures a band with and without a logo', () => {
    expect(bandHeightMm(undefined)).toBe(0);
    expect(bandHeightMm({})).toBe(0);
    const copyOnly = bandHeightMm({ left: 'Studio' });
    const withLogo = bandHeightMm({ left: 'Studio', logo: 'https://example.com/a.png' });
    expect(copyOnly).toBeGreaterThan(3);
    expect(withLogo).toBeGreaterThan(copyOnly + 9);
  });

  it('asks for no extra space when the band fits the margin', () => {
    const theme = {
      ...DEFAULT_THEME,
      furniture: { header: { left: 'Studio' }, footer: { center: 'Page {page}' } },
    };
    expect(pageInsets(theme)).toEqual({ top: 0, bottom: 0 });
  });

  it('reserves space when a band is taller than the margin', () => {
    const theme = {
      ...DEFAULT_THEME,
      page: { margins: { top: 6, bottom: 6 } },
      furniture: {
        header: { left: 'Studio', logo: 'https://example.com/a.png' },
        footer: { left: 'Studio', logo: 'https://example.com/a.png' },
      },
    };
    const insets = pageInsets(theme);
    expect(insets.top).toBeGreaterThan(6);
    expect(insets.bottom).toBeGreaterThan(6);
  });

  it('keeps the noir mark clear of the copy', () => {
    const noir = { ...DEFAULT_THEME, preset: 'noir' as const };
    expect(pageInsets(noir, { chrome: true }).top).toBe(46 - pageMargins(noir).top);
    // Without a mark the noir page keeps its own margins.
    expect(pageInsets(noir, { chrome: false }).top).toBe(0);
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
