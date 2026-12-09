import type { CSSProperties } from 'react';
import type { PageBackground, PageMargins, Theme } from './schema';

/**
 * Page setup: margins, the resulting content height and the background a page
 * paints. Pure, so pagination can be tested against the same numbers the page
 * renders with.
 */

export const A4 = { w: 210, h: 297 } as const;

export const DEFAULT_MARGINS: PageMargins = { top: 22, right: 20, bottom: 22, left: 20 };

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** The theme's margins, clamped so a page can never lose its content box. */
export function pageMargins(theme: Theme): PageMargins {
  const supplied = theme.page?.margins ?? {};
  // Noir pages carry a taller bottom band (the print chrome) unless the user
  // has set that edge themselves.
  const bottom = typeof supplied.bottom === 'number' ? supplied.bottom : theme.preset === 'noir' ? 36 : 22;
  return {
    top: clamp(supplied.top ?? DEFAULT_MARGINS.top, 6, 80),
    right: clamp(supplied.right ?? DEFAULT_MARGINS.right, 6, 80),
    bottom: clamp(bottom, 6, 80),
    left: clamp(supplied.left ?? DEFAULT_MARGINS.left, 6, 80),
  };
}

/** The height the flow text may use before a block is pushed to the next page. */
export function contentHeightMm(margins: PageMargins): number {
  return Math.max(40, A4.h - margins.top - margins.bottom);
}

/** Padding for the printed sheet, in the same millimetres the margins store. */
export function pagePaddingCss(margins: PageMargins): CSSProperties {
  return {
    paddingTop: `${margins.top}mm`,
    paddingRight: `${margins.right}mm`,
    paddingBottom: `${margins.bottom}mm`,
    paddingLeft: `${margins.left}mm`,
  };
}

/** A page's own background wins over the document's. */
export function backgroundFor(
  theme: Theme,
  override?: PageBackground,
): PageBackground | undefined {
  const chosen = override ?? theme.pageBackground;
  if (!chosen) return undefined;
  if (!chosen.color && !chosen.url) return undefined;
  return { ...chosen, opacity: chosen.opacity ?? 1 };
}

/** CSS for the background layer, or null when the page has none. */
export function backgroundCss(background?: PageBackground): CSSProperties | null {
  if (!background || (!background.color && !background.url)) return null;
  const css: CSSProperties = { opacity: background.opacity ?? 1 };
  if (background.color) css.backgroundColor = background.color;
  if (background.url) {
    css.backgroundImage = `url("${background.url}")`;
    css.backgroundSize = 'cover';
    css.backgroundPosition = 'center';
  }
  return css;
}
