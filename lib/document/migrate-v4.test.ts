import { describe, expect, it } from 'vitest';
import { migrateDoc } from './migrate';
import { DOC_SCHEMA_VERSION } from './schema';

describe('v4 migration', () => {
  it('carries the legacy footer label into a footer band', () => {
    const doc = migrateDoc({
      version: 3,
      blocks: [],
      theme: { preset: 'slate', accent: '#B4432E', pageNumbers: true, footerLabel: 'TechEyrie' },
    });
    expect(doc.version).toBe(DOC_SCHEMA_VERSION);
    expect(doc.theme.furniture?.footer?.center).toBe('TechEyrie');
  });

  it('keeps page numbers off when the old toggle was off', () => {
    const doc = migrateDoc({
      version: 3,
      blocks: [],
      theme: { preset: 'slate', accent: '#B4432E', pageNumbers: false, footerLabel: '' },
    });
    expect(doc.theme.furniture?.pageNumberStyle).toBe('none');
  });

  it('normalises comments and clamps their anchors', () => {
    const doc = migrateDoc({
      version: 4,
      blocks: [],
      theme: {},
      comments: [
        {
          id: 'cmt_1',
          page: 2,
          x: 999,
          y: -5,
          messages: [{ id: 'm1', author: 'Ada', body: 'Hello', at: 10 }],
        },
        { id: 'broken', messages: [] },
      ],
    });
    expect(doc.comments).toHaveLength(1);
    expect(doc.comments?.[0]).toMatchObject({ page: 2, x: 210, y: 0 });
  });

  it('is stable when run twice', () => {
    const once = migrateDoc({ version: 1, blocks: [], theme: {} });
    const twice = migrateDoc(once);
    expect(twice).toEqual(once);
  });
});
