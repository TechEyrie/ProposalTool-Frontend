import type { TableVariant } from './schema';

/** Table treatments. The classes are the whole contract; CSS does the rest. */

export const TABLE_VARIANTS: TableVariant[] = ['plain', 'zebra', 'lined', 'accent'];

export const TABLE_VARIANT_LABEL: Record<TableVariant, string> = {
  plain: 'Plain',
  zebra: 'Striped rows',
  lined: 'Ruled cells',
  accent: 'Accent header',
};
