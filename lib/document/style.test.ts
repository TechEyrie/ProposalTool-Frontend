import { describe, expect, it } from 'vitest';
import { frameToCss, spacingToCss, styleToCss, themeVars } from './style';
import { DEFAULT_THEME } from './schema';

describe('styleToCss', () => {
  it('maps the typography fields', () => {
    const css = styleToCss({
      fontFamily: 'display',
      fontSize: 18,
      color: '#8f2d4c',
      bold: true,
      italic: true,
      underline: true,
      strike: true,
      align: 'center',
      lineHeight: 1.4,
      letterSpacing: 0.04,
      textTransform: 'uppercase',
      background: '#fdf1cc',
      opacity: 0.8,
      width: 60,
      offsetX: 4,
      offsetY: -2,
    });

    expect(css.fontSize).toBe('18pt');
    expect(css.color).toBe('#8f2d4c');
    expect(css.fontWeight).toBe(600);
    expect(css.textDecorationLine).toBe('underline line-through');
    expect(css.textAlign).toBe('center');
    expect(css.letterSpacing).toBe('0.04em');
    expect(css.transform).toBe('translateX(4mm) translateY(-2mm)');
    expect(css.width).toBe('60%');
    expect(String(css.fontFamily)).toContain('Playfair Display');
  });

  it('clamps values that would break the page', () => {
    const css = styleToCss({ fontSize: 900, letterSpacing: 9, width: 1, opacity: 0, lineHeight: 9 });
    expect(css.fontSize).toBe('140pt');
    expect(css.letterSpacing).toBe('0.6em');
    expect(css.width).toBe('10%');
    expect(css.opacity).toBe(0.1);
    expect(css.lineHeight).toBe(3);
  });

  it('returns an empty object for no style', () => {
    expect(styleToCss(undefined)).toEqual({});
  });
});

describe('spacingToCss', () => {
  it('emits only the sides that were set', () => {
    expect(spacingToCss({ spacing: { top: 4, bottom: 0 } })).toEqual({
      paddingTop: '4mm',
      paddingBottom: '0mm',
    });
  });

  it('returns nothing without spacing', () => {
    expect(spacingToCss(undefined)).toEqual({});
    expect(spacingToCss({})).toEqual({});
  });

  it('clamps a value that would swallow the page', () => {
    expect(spacingToCss({ spacing: { left: 200, right: -4 } })).toEqual({
      paddingLeft: '60mm',
      paddingRight: '0mm',
    });
  });
});

describe('themeVars', () => {
  it('emits nothing when typography is unset', () => {
    expect(themeVars(DEFAULT_THEME)).toEqual({});
  });

  it('emits only the values the user changed', () => {
    const vars = themeVars({ ...DEFAULT_THEME, typography: { bodyFont: 'serif', baseSize: 11 } });
    expect(vars['--doc-font-body']).toContain('Fraunces');
    expect(vars['--doc-body-size']).toBe('11pt');
    expect(vars['--doc-font-heading']).toBeUndefined();
  });

  it('passes the heading scale through as a ratio', () => {
    const vars = themeVars({ ...DEFAULT_THEME, typography: { scale: 1.25 } });
    expect(vars['--doc-heading-scale']).toBe('1.25');
  });
});

describe('frameToCss', () => {
  it('places a block in millimetres', () => {
    const css = frameToCss({ x: 12, y: 30, w: 80, h: 40, rot: 5, z: 3 });
    expect(css.position).toBe('absolute');
    expect(css.left).toBe('12mm');
    expect(css.top).toBe('30mm');
    expect(css.width).toBe('80mm');
    expect(css.height).toBe('40mm');
    expect(css.transform).toBe('rotate(5deg)');
    expect(css.zIndex).toBe(3);
  });

  it('falls back to the width when no frame exists', () => {
    expect(frameToCss(undefined)).toEqual({});
  });
});
