import type { CSSProperties } from 'react';
import type { BlockFrame, BlockStyle, BuiltInFontKey, FontKey, Theme } from './schema';

/**
 * The curated families. Keys live in the document, stacks live here, so the
 * editor can swap a family's implementation without touching saved proposals.
 * Every stack is loaded once in `app/layout.tsx`.
 */
export const FONT_STACKS: Record<BuiltInFontKey, string> = {
  sans: '"Inter Tight", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  serif: '"Fraunces", ui-serif, Georgia, "Times New Roman", serif',
  display: '"Playfair Display", "Fraunces", Georgia, serif',
  grotesk: '"Space Grotesk", "Inter Tight", system-ui, sans-serif',
  editorial: '"Newsreader", Georgia, "Times New Roman", serif',
  mono: '"JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace',
  slab: '"Roboto Slab", Rockwell, Georgia, serif',
  humanist: '"Source Sans 3", "Inter Tight", system-ui, sans-serif',
};

export const FONT_LABEL: Record<BuiltInFontKey, string> = {
  sans: 'Inter Tight',
  serif: 'Fraunces',
  display: 'Playfair Display',
  grotesk: 'Space Grotesk',
  editorial: 'Newsreader',
  mono: 'JetBrains Mono',
  slab: 'Roboto Slab',
  humanist: 'Source Sans 3',
};

export const FONT_KEYS = Object.keys(FONT_STACKS) as BuiltInFontKey[];

/** `custom:<id>` keys carry their family name in the id, so CSS needs no lookup. */
export const CUSTOM_FONT_PREFIX = 'custom:';

export function isCustomFont(key: FontKey | undefined): key is `custom:${string}` {
  return Boolean(key && key.startsWith(CUSTOM_FONT_PREFIX));
}

export function customFontId(key: `custom:${string}`): string {
  return key.slice(CUSTOM_FONT_PREFIX.length);
}

export function customFontFamily(id: string): string {
  return `ProposalFont-${id}`;
}

/** A stable family name for a custom font key. */
export function customFontKeyLabel(key: FontKey): string {
  return isCustomFont(key) ? customFontFamily(customFontId(key)) : FONT_LABEL[key as BuiltInFontKey];
}

export const FONT_SIZE_RANGE = { min: 5, max: 140 } as const;
export const LINE_HEIGHT_RANGE = { min: 0.8, max: 3 } as const;
export const LETTER_SPACING_RANGE = { min: -0.08, max: 0.6 } as const;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function fontStack(key: FontKey | undefined, fallback = FONT_STACKS.sans): string {
  if (!key) return fallback;
  if (isCustomFont(key)) {
    return `"${customFontFamily(customFontId(key))}", ${FONT_STACKS.sans}`;
  }
  return FONT_STACKS[key as BuiltInFontKey];
}

/** Turns a stored block style into the inline CSS the page and the PDF share. */
export function styleToCss(style?: BlockStyle): CSSProperties {
  if (!style) return {};
  const css: CSSProperties = {};

  if (style.fontFamily) css.fontFamily = fontStack(style.fontFamily);
  if (typeof style.fontSize === 'number') {
    css.fontSize = `${clamp(style.fontSize, FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max)}pt`;
  }
  if (style.color) css.color = style.color;
  if (style.bold) css.fontWeight = 600;
  if (style.italic) css.fontStyle = 'italic';

  const decorations = [
    style.underline ? 'underline' : null,
    style.strike ? 'line-through' : null,
  ].filter(Boolean);
  if (decorations.length > 0) {
    css.textDecorationLine = decorations.join(' ') as CSSProperties['textDecorationLine'];
  }

  if (style.align) css.textAlign = style.align;
  if (typeof style.lineHeight === 'number') {
    css.lineHeight = clamp(style.lineHeight, LINE_HEIGHT_RANGE.min, LINE_HEIGHT_RANGE.max);
  }
  if (typeof style.letterSpacing === 'number' && style.letterSpacing !== 0) {
    css.letterSpacing = `${clamp(
      style.letterSpacing,
      LETTER_SPACING_RANGE.min,
      LETTER_SPACING_RANGE.max,
    )}em`;
  }
  if (style.textTransform && style.textTransform !== 'none') css.textTransform = style.textTransform;
  if (style.background) css.backgroundColor = style.background;
  if (typeof style.opacity === 'number') css.opacity = clamp(style.opacity, 0.1, 1);

  const transforms: string[] = [];
  if (style.offsetX) transforms.push(`translateX(${style.offsetX}mm)`);
  if (style.offsetY) transforms.push(`translateY(${style.offsetY}mm)`);
  if (transforms.length > 0) css.transform = transforms.join(' ');

  if (typeof style.width === 'number') css.width = `${clamp(style.width, 10, 100)}%`;

  return css;
}

/**
 * Flow spacing → padding in millimetres. A side that was not set emits
 * nothing, so the block keeps the document's rhythm on that side.
 */
export function spacingToCss(style?: BlockStyle): CSSProperties {
  const spacing = style?.spacing;
  if (!spacing) return {};
  const css: CSSProperties = {};
  const mm = (value: number) => `${Math.min(60, Math.max(0, value))}mm`;
  if (typeof spacing.top === 'number') css.paddingTop = mm(spacing.top);
  if (typeof spacing.bottom === 'number') css.paddingBottom = mm(spacing.bottom);
  if (typeof spacing.left === 'number') css.paddingLeft = mm(spacing.left);
  if (typeof spacing.right === 'number') css.paddingRight = mm(spacing.right);
  return css;
}

/** Absolute-placement CSS for a free page. Frame values are millimetres. */
export function frameToCss(frame?: BlockFrame): CSSProperties {
  if (!frame) return {};
  const css: CSSProperties = {
    position: 'absolute',
    left: `${frame.x}mm`,
    top: `${frame.y}mm`,
    width: `${Math.max(4, frame.w)}mm`,
  };
  if (typeof frame.h === 'number' && frame.h > 0) css.height = `${frame.h}mm`;
  if (frame.rot) css.transform = `rotate(${frame.rot}deg)`;
  if (typeof frame.z === 'number') css.zIndex = frame.z;
  return css;
}

/**
 * Document typography → CSS variables on the page. Only the values the user
 * actually changed are emitted, so untouched presets keep their own type.
 */
export function themeVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {};
  const type = theme.typography;
  if (!type) return vars;

  if (type.bodyFont) vars['--doc-font-body'] = fontStack(type.bodyFont);
  if (type.headingFont) vars['--doc-font-heading'] = fontStack(type.headingFont);
  if (typeof type.baseSize === 'number') {
    vars['--doc-body-size'] = `${clamp(type.baseSize, 8, 16)}pt`;
  }
  if (type.headingColor) vars['--doc-heading-color'] = type.headingColor;
  if (type.bodyColor) vars['--doc-body-color'] = type.bodyColor;

  if (typeof type.scale === 'number') {
    // A ratio, not finished sizes: each preset keeps its own heading scale.
    vars['--doc-heading-scale'] = String(clamp(type.scale, 0.7, 1.6));
  }

  return vars;
}

export function hexOrNull(value: string): string | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(value.trim());
  return match ? `#${match[1].toLowerCase()}` : null;
}

/** Palette used by the colour controls (kept short on purpose). */
export const TEXT_COLORS = [
  '#17181b',
  '#2f2b26',
  '#5d5952',
  '#8a8275',
  '#b4432e',
  '#8f2d4c',
  '#1f3a5f',
  '#2f6b57',
  '#8a6a2f',
  '#ffffff',
] as const;

export const HIGHLIGHTS = ['#fdf1cc', '#f6ded6', '#dfeee6', '#e3e9f7', '#f1e6f5', '#f2ede3'] as const;
