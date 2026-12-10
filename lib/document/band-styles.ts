import type { FurnitureBand } from './schema';

/**
 * Ready-made looks for a header or footer band. Each one sets the rule, the
 * size and the weight in a single step, so a user can restyle a band without
 * knowing what those three controls do.
 */

export type BandStyleId = 'minimal' | 'rule' | 'label' | 'statement';

export type BandStyle = {
  id: BandStyleId;
  label: string;
  hint: string;
  patch: Partial<FurnitureBand>;
};

export const BAND_STYLES: BandStyle[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    hint: 'Small text, no line',
    patch: { rule: false, size: 7.4, bold: false },
  },
  {
    id: 'rule',
    label: 'Rule line',
    hint: 'Thin line against the text',
    patch: { rule: true, size: 7.6, bold: false },
  },
  {
    id: 'label',
    label: 'Label strip',
    hint: 'Small bold label with a line',
    patch: { rule: true, size: 6.8, bold: true },
  },
  {
    id: 'statement',
    label: 'Statement',
    hint: 'Large bold text, no line',
    patch: { rule: false, size: 10.5, bold: true },
  },
];

export function bandStylePatch(id: BandStyleId): Partial<FurnitureBand> {
  return { ...(BAND_STYLES.find((style) => style.id === id)?.patch ?? {}) };
}

/** Which ready-made look the band already matches, if any. */
export function currentBandStyle(band?: FurnitureBand): BandStyleId | null {
  if (!band) return null;
  const rule = band.rule ?? true;
  const size = band.size ?? 7.6;
  const bold = Boolean(band.bold);
  const match = BAND_STYLES.find(
    (style) =>
      (style.patch.rule ?? true) === rule &&
      (style.patch.size ?? 7.6) === size &&
      Boolean(style.patch.bold) === bold,
  );
  return match?.id ?? null;
}
