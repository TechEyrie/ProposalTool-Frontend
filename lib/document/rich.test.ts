import { describe, expect, it } from 'vitest';
import { cssColorToHex, fontKeyFromFamily, hasFormatting, runsToHtml, runsToPlain } from './rich';

describe('runs', () => {
  it('joins runs back into plain text', () => {
    expect(runsToPlain([{ text: 'Hello ' }, { text: 'world', bold: true }])).toBe('Hello world');
    expect(runsToPlain(undefined)).toBe('');
  });

  it('knows when formatting is worth storing', () => {
    expect(hasFormatting([{ text: 'plain' }])).toBe(false);
    expect(hasFormatting([{ text: 'bold', bold: true }])).toBe(true);
    expect(hasFormatting([{ text: 'red', color: '#b4432e' }])).toBe(true);
    expect(hasFormatting(undefined)).toBe(false);
  });

  it('escapes text when building editor HTML', () => {
    const html = runsToHtml([{ text: '<script>alert(1)</script>' }], '');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders formatting as inline styles', () => {
    const html = runsToHtml([{ text: 'hi', bold: true, color: '#b4432e', size: 14 }], '');
    expect(html).toContain('font-weight:600');
    expect(html).toContain('color:#b4432e');
    expect(html).toContain('font-size:14pt');
  });

  it('turns line breaks into br', () => {
    expect(runsToHtml(undefined, 'one\ntwo')).toBe('one<br>two');
  });
});

describe('colour parsing', () => {
  it('accepts hex, short hex and rgb', () => {
    expect(cssColorToHex('#B4432E')).toBe('#b4432e');
    expect(cssColorToHex('#abc')).toBe('#aabbcc');
    expect(cssColorToHex('rgb(180, 67, 46)')).toBe('#b4432e');
    expect(cssColorToHex('rgba(0, 0, 0, 0.5)')).toBe('#000000');
  });

  it('rejects values that are not colours', () => {
    expect(cssColorToHex('not-a-colour')).toBeNull();
  });
});

describe('font families', () => {
  it('maps a stored stack back to its key', () => {
    expect(fontKeyFromFamily('Fraunces, ui-serif, Georgia')).toBe('serif');
    expect(fontKeyFromFamily('"Playfair Display", Georgia')).toBe('display');
  });

  it('returns null for an unknown family', () => {
    expect(fontKeyFromFamily('Comic Sans MS')).toBeNull();
  });
});
