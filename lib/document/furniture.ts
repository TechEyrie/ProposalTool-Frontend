import type { FurnitureBand, PageFurniture, PageNumberStyle, Theme } from './schema';

/**
 * Header and footer copy. Bands hold plain text with tokens, resolved per page
 * at render time, so one label can say "Page 4 of 9" or carry the document
 * title without storing nine strings.
 */

export type TokenContext = {
  page: number;
  pages: number;
  title?: string;
  date?: string;
  studio?: string;
};

export function replaceTokens(template: string | undefined, context: TokenContext): string {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    switch (key) {
      case 'page':
        return String(context.page);
      case 'pages':
        return String(context.pages);
      case 'title':
        return context.title ?? '';
      case 'date':
        return context.date ?? '';
      case 'studio':
        return context.studio ?? '';
      default:
        return whole;
    }
  });
}

/** Tokens that belong in a band even when the user typed nothing. */
export function hasContent(value: string | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

/**
 * The footer band, with `footerLabel` as the legacy fallback. Documents saved
 * before furniture existed, and the AI's `doc_theme` tool, still write that
 * single string; it belongs in the footer's centre slot.
 */
export function footerBand(theme: Theme): FurnitureBand | undefined {
  const band = theme.furniture?.footer;
  if (band && (hasContent(band.left) || hasContent(band.center) || hasContent(band.right) || band.logo)) {
    return band;
  }
  if (hasContent(theme.footerLabel)) return { ...(band ?? {}), center: theme.footerLabel };
  return band;
}

export function headerBand(theme: Theme): FurnitureBand | undefined {
  return theme.furniture?.header;
}

export function pageNumberStyle(theme: Theme): PageNumberStyle {
  const style = theme.furniture?.pageNumberStyle;
  if (style) return style;
  return theme.pageNumbers ? 'x-of-y' : 'none';
}

/** The page-number slot: filled from the style, replaced by the user's token. */
export function pageNumberLabel(style: PageNumberStyle, page: number, total: number): string {
  if (style === 'none') return '';
  if (style === 'simple') return String(page);
  return `${page} / ${total}`;
}

/**
 * A band is drawn when it has any copy, a logo, or a page number it provides
 * itself. `hideOnFirst` lets a cover stay clean.
 */
export function bandIsVisible(
  band: FurnitureBand | undefined,
  furniture: PageFurniture | undefined,
  pageIndex: number,
  numberLabel: string,
): boolean {
  if (furniture?.hideOnFirst && pageIndex === 0) return false;
  // A document with no footer band still prints its page numbers.
  if (!band) return hasContent(numberLabel);
  return (
    hasContent(band.left) ||
    hasContent(band.center) ||
    hasContent(band.right) ||
    Boolean(band.logo) ||
    hasContent(numberLabel)
  );
}

/**
 * Where the page number lands: the footer's right slot unless the footer
 * already prints a token itself, in which case the user has taken over.
 */
export function pageNumberSlot(
  band: FurnitureBand | undefined,
  style: PageNumberStyle,
): 'left' | 'center' | 'right' | null {
  if (style === 'none') return null;
  const printsOwn = [band?.left, band?.center, band?.right].some(
    (slot) => typeof slot === 'string' && slot.includes('{page}'),
  );
  if (printsOwn) return null;
  if (!band) return 'center';
  if (!hasContent(band.right)) return 'right';
  if (!hasContent(band.left)) return 'left';
  return 'center';
}
