import type { Doc, Theme } from './schema';

export type WorkspaceDefaults = { theme?: Partial<Theme> | null } | null;

/**
 * Workspace defaults are branding for new documents, not a retheme of existing
 * ones. Type and footer apply everywhere; the preset and accent only replace
 * the neutral Slate palette, so a designed template keeps its own identity.
 */
export function applyWorkspaceDefaults(doc: Doc, defaults?: WorkspaceDefaults): Doc {
  const theme = defaults?.theme;
  if (!theme) return doc;

  const next: Theme = { ...doc.theme };

  if (theme.typography) {
    next.typography = { ...(doc.theme.typography ?? {}), ...theme.typography };
  }
  if (theme.footerLabel) next.footerLabel = theme.footerLabel;
  if (typeof theme.pageNumbers === 'boolean') next.pageNumbers = theme.pageNumbers;
  if (theme.siteUrl) next.siteUrl = theme.siteUrl;
  if (theme.furniture) next.furniture = { ...(doc.theme.furniture ?? {}), ...theme.furniture };
  if (theme.page) next.page = { ...(doc.theme.page ?? {}), ...theme.page };
  if (theme.pageBackground) next.pageBackground = theme.pageBackground;

  if (doc.theme.preset === 'slate') {
    if (theme.preset) next.preset = theme.preset;
    if (theme.accent) next.accent = theme.accent;
  }

  return { ...doc, theme: next };
}
