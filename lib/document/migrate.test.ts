import { describe, expect, it } from 'vitest';
import { DOC_SCHEMA_VERSION, type Doc } from './schema';
import { migrateDoc } from './migrate';

const v1: Doc = {
  version: 1,
  blocks: [{ id: 'p1', type: 'paragraph', text: 'Hello' }],
  theme: { preset: 'slate', accent: '#B4432E', pageNumbers: true, footerLabel: 'Studio' },
};

describe('migrateDoc', () => {
  it('stamps the current version and keeps content', () => {
    const doc = migrateDoc(v1);
    expect(doc.version).toBe(DOC_SCHEMA_VERSION);
    expect(doc.blocks).toHaveLength(1);
    expect(doc.blocks[0]).toMatchObject({ type: 'paragraph', text: 'Hello' });
  });

  it('fills in theme defaults and drops an empty typography object', () => {
    const doc = migrateDoc({ ...v1, theme: { preset: 'noir' } });
    expect(doc.theme).toMatchObject({ preset: 'noir', accent: '#B4432E', pageNumbers: true });
    expect(doc.theme.typography).toBeUndefined();
  });

  it('is idempotent', () => {
    const once = migrateDoc(v1);
    const twice = migrateDoc(once);
    expect(twice).toEqual(once);
  });

  it('survives junk input', () => {
    expect(migrateDoc(null).blocks).toEqual([]);
    expect(migrateDoc({ blocks: 'nope' }).blocks).toEqual([]);
    expect(migrateDoc({ blocks: [{ id: 'x' }] }).blocks).toEqual([]);
  });

  it('keeps guides and clamps them to the sheet', () => {
    const doc = migrateDoc({ ...v1, guides: { x: [20, 500, -4], y: [30] } });
    expect(doc.guides).toEqual({ x: [20, 210, -4], y: [30] });
  });

  it('omits guides for older documents rather than inventing them', () => {
    expect(migrateDoc(v1).guides).toBeUndefined();
  });

  it('keeps a shape block intact', () => {
    const doc = migrateDoc({
      ...v1,
      blocks: [
        { id: 's1', type: 'shape', kind: 'ellipse', fill: '#eeeeee', frame: { x: 10, y: 20, w: 40 } },
      ],
    });
    expect(doc.blocks[0]).toMatchObject({ type: 'shape', kind: 'ellipse', fill: '#eeeeee' });
  });

  it('keeps only known typography values', () => {
    const doc = migrateDoc({
      ...v1,
      theme: { ...v1.theme, typography: { headingFont: 'display', baseSize: 11, junk: 1 } },
    });
    expect(doc.theme.typography).toEqual({ headingFont: 'display', baseSize: 11 });
  });
});
