import { describe, expect, it } from 'vitest';
import { applyWorkspaceDefaults } from './defaults';
import { DEFAULT_THEME, type Doc } from './schema';

function doc(preset: Doc['theme']['preset'] = 'slate'): Doc {
  return {
    version: 3,
    blocks: [],
    theme: { ...DEFAULT_THEME, preset, accent: '#111111', typography: { baseSize: 10 } },
  };
}

const defaults = {
  theme: {
    preset: 'ink' as const,
    accent: '#123456',
    pageNumbers: false,
    footerLabel: 'TechEyrie',
    typography: { bodyFont: 'humanist' as const, headingFont: 'display' as const },
  },
};

describe('applyWorkspaceDefaults', () => {
  it('applies typography, footer and page numbers', () => {
    const next = applyWorkspaceDefaults(doc(), defaults);
    expect(next.theme.typography).toEqual({
      baseSize: 10,
      bodyFont: 'humanist',
      headingFont: 'display',
    });
    expect(next.theme.footerLabel).toBe('TechEyrie');
    expect(next.theme.pageNumbers).toBe(false);
  });

  it('takes the workspace preset and accent on a Slate document', () => {
    const next = applyWorkspaceDefaults(doc('slate'), defaults);
    expect(next.theme.preset).toBe('ink');
    expect(next.theme.accent).toBe('#123456');
  });

  it('keeps a designed preset and its accent', () => {
    const next = applyWorkspaceDefaults(doc('noir'), defaults);
    expect(next.theme.preset).toBe('noir');
    expect(next.theme.accent).toBe('#111111');
  });

  it('returns the document untouched without defaults', () => {
    const input = doc();
    expect(applyWorkspaceDefaults(input, null)).toBe(input);
    expect(applyWorkspaceDefaults(input, {})).toBe(input);
  });

  it('does not mutate the original', () => {
    const input = doc();
    applyWorkspaceDefaults(input, defaults);
    expect(input.theme.footerLabel).toBe('');
    expect(input.theme.typography).toEqual({ baseSize: 10 });
  });
});
