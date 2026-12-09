import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from './schema';
import {
  bandIsVisible,
  footerBand,
  hasContent,
  pageNumberLabel,
  pageNumberSlot,
  pageNumberStyle,
  replaceTokens,
} from './furniture';

const context = { page: 3, pages: 9, title: 'Northwind', date: '2026-12-07', studio: 'TechEyrie' };

describe('tokens', () => {
  it('replaces every supported token', () => {
    expect(replaceTokens('{page}/{pages} · {title} · {date} · {studio}', context)).toBe(
      '3/9 · Northwind · 2026-12-07 · TechEyrie',
    );
  });

  it('leaves unknown tokens alone and handles empty copy', () => {
    expect(replaceTokens('{page} {nope}', context)).toBe('3 {nope}');
    expect(replaceTokens(undefined, context)).toBe('');
    expect(replaceTokens('', context)).toBe('');
  });

  it('knows when a slot is worth drawing', () => {
    expect(hasContent('  ')).toBe(false);
    expect(hasContent(' x ')).toBe(true);
  });
});

describe('bands', () => {
  it('falls back to the legacy footer label', () => {
    const band = footerBand({ ...DEFAULT_THEME, footerLabel: 'Confidential' });
    expect(band?.center).toBe('Confidential');
  });

  it('prefers the configured footer over the legacy label', () => {
    const theme = {
      ...DEFAULT_THEME,
      footerLabel: 'Old',
      furniture: { footer: { left: 'TechEyrie' } },
    };
    expect(footerBand(theme)?.left).toBe('TechEyrie');
    expect(footerBand(theme)?.center).toBeUndefined();
  });

  it('hides page one when asked', () => {
    const band = { left: 'Studio' };
    const furniture = { hideOnFirst: true };
    expect(bandIsVisible(band, furniture, 0, '1 / 4')).toBe(false);
    expect(bandIsVisible(band, furniture, 1, '2 / 4')).toBe(true);
  });

  it('draws a band that only carries the page number', () => {
    // No footer band at all: the number still gets its own line.
    expect(bandIsVisible(undefined, undefined, 1, '2 / 4')).toBe(true);
    expect(bandIsVisible(undefined, undefined, 1, '')).toBe(false);
    expect(bandIsVisible({}, undefined, 1, '2 / 4')).toBe(true);
  });
});

describe('page numbers', () => {
  it('formats each style', () => {
    expect(pageNumberLabel('simple', 2, 5)).toBe('2');
    expect(pageNumberLabel('x-of-y', 2, 5)).toBe('2 / 5');
    expect(pageNumberLabel('none', 2, 5)).toBe('');
  });

  it('defaults from the old checkbox', () => {
    expect(pageNumberStyle({ ...DEFAULT_THEME, pageNumbers: true })).toBe('x-of-y');
    expect(pageNumberStyle({ ...DEFAULT_THEME, pageNumbers: false })).toBe('none');
    expect(
      pageNumberStyle({ ...DEFAULT_THEME, furniture: { pageNumberStyle: 'simple' } }),
    ).toBe('simple');
  });

  it('keeps the slot free when the footer prints its own token', () => {
    expect(pageNumberSlot({ center: 'Page {page} of {pages}' }, 'x-of-y')).toBeNull();
    expect(pageNumberSlot({ left: 'TechEyrie' }, 'x-of-y')).toBe('right');
    expect(pageNumberSlot({ left: 'a', right: 'b', center: 'c' }, 'x-of-y')).toBe('center');
  });
});
