import { describe, expect, it } from 'vitest';
import { TEMPLATES, buildTemplate, templateById, templatePageCount } from './templates';

describe('templates', () => {
  it('ships every advertised template', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(17);
    expect(new Set(TEMPLATES.map((template) => template.id)).size).toBe(TEMPLATES.length);
  });

  it('builds each template with real pages and an accent', () => {
    for (const template of TEMPLATES) {
      const doc = buildTemplate(template.id, { title: template.name, client: 'Acme' });
      expect(doc.blocks.length).toBeGreaterThanOrEqual(1);
      expect(templatePageCount(doc)).toBeGreaterThanOrEqual(1);
      expect(doc.theme.accent).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(doc.blocks[0].type).toBe('cover');
    }
  });

  it('gives every template a different accent', () => {
    const accents = TEMPLATES.map(
      (template) => buildTemplate(template.id, { title: 'x' }).theme.accent.toLowerCase(),
    );
    expect(new Set(accents).size).toBe(TEMPLATES.length);
  });

  it('puts the requested title on the cover', () => {
    const doc = buildTemplate('service', { title: 'Northwind retainer', client: 'Northwind' });
    const cover = doc.blocks[0];
    expect(cover.type).toBe('cover');
    if (cover.type === 'cover') {
      expect(cover.title).toContain('Northwind');
    }
  });

  it('counts page breaks as pages', () => {
    const doc = buildTemplate('saqrih', { title: 'V2', client: 'V2' });
    const breaks = doc.blocks.filter((block) => block.type === 'pagebreak').length;
    expect(templatePageCount(doc)).toBe(breaks + 1);
  });

  it('looks a template up by id', () => {
    const first = TEMPLATES[0];
    expect(templateById(first.id).name).toBe(first.name);
  });
});
