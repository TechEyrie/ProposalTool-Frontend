import type { CSSProperties } from 'react';
import type { FurnitureBand, PageBackground, PageMargins, Theme } from './schema';
import { footerBand, headerBand } from './furniture';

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

/** Air between a header or footer band and the body text, in millimetres. */
export const FURNITURE_GAP_MM = 3;

/** The noir mark sits at 21mm and is 12mm tall; the body starts at 46mm. */
export const CHROME_BOTTOM_MM = 46;

/**
 * How tall a header or footer band is. The band is a grid: an optional logo
 * row on top, then one line of copy. A logo is always 6mm tall (see the
 * stylesheet), so the number is exact and pagination can trust it.
 */
export function bandHeightMm(band?: FurnitureBand): number {
  if (!band) return 0;
  const hasCopy = [band.left, band.center, band.right].some((slot) => Boolean(slot && slot.trim()));
  const hasLogo = Boolean(band.logo);
  if (!hasCopy && !hasLogo) return 0;
  // Point size → millimetres, times the 1.2 line-height the band uses.
  const line = (((band.size ?? 7.6) * 25.4) / 72) * 1.2;
  const logoRow = hasLogo ? 6 + 1 + 3 : 0;
  return logoRow + (hasCopy ? line : 0);
}

/** Extra space a page must give up, beyond its margins, for bands and chrome. */
export type PageInsets = { top: number; bottom: number };

/**
 * The space to add to the top and bottom margins so bands and the noir mark
 * never sit on the copy. A band that fits inside the margin costs nothing.
 */
export function pageInsets(
  theme: Theme,
  options: { header?: boolean; footer?: boolean; chrome?: boolean } = {},
): PageInsets {
  const margins = pageMargins(theme);
  const header = options.header ?? true;
  const footer = options.footer ?? true;
  const chrome = options.chrome ?? false;

  const headerNeed = header ? bandHeightMm(headerBand(theme)) + FURNITURE_GAP_MM : 0;
  const footerNeed = footer ? bandHeightMm(footerBand(theme)) + FURNITURE_GAP_MM : 0;
  const chromeNeed = chrome ? CHROME_BOTTOM_MM : 0;

  return {
    top: Math.max(0, headerNeed - margins.top, chromeNeed - margins.top),
    bottom: Math.max(0, footerNeed - margins.bottom),
  };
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
