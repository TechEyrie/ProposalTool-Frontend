'use client';

import { API_BASE } from '@/lib/api';
import type { Doc } from '@/lib/document/schema';
import { customFontFamily, customFontId, isCustomFont } from '@/lib/document/style';

/**
 * Emits @font-face rules for every workspace font a document references.
 * It lives inside DocPages, so the editor, thumbnails, public shares, intake
 * previews and printed pages all load the same faces without extra plumbing.
 */
export function FontFaces({ doc }: { doc: Doc }) {
  const ids = new Set<string>();

  const add = (key: unknown) => {
    if (isCustomFont(key as never)) ids.add(customFontId(key as `custom:${string}`));
  };

  add(doc.theme.typography?.headingFont);
  add(doc.theme.typography?.bodyFont);

  for (const block of doc.blocks) {
    add(block.style?.fontFamily);
    if ('rich' in block && Array.isArray(block.rich)) {
      for (const run of block.rich) add(run.fontFamily);
    }
  }

  if (ids.size === 0) return null;

  const css = Array.from(ids)
    .map(
      (id) =>
        `@font-face{font-family:"${customFontFamily(
          id,
        )}";src:url("${API_BASE}/api/public/fonts/${id}/file");font-display:swap;}`,
    )
    .join('\n');

  return <style data-doc-fonts="">{css}</style>;
}
