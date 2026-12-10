import { describe, expect, it } from 'vitest';
import { buildTemplate } from './templates';
import {
  applyAnswers,
  buildProposalDoc,
  emptyAnswers,
  interpolate,
  pricingTotal,
  toLines,
  tokenValues,
} from './intake';
import type { TableBlock } from './schema';

function templateDoc() {
  return buildTemplate('service', { title: 'Untitled', client: 'Unnamed' });
}

describe('toLines', () => {
  it('strips bullets, numbering and blank lines', () => {
    expect(toLines('- Website\n2. Build\n\n• CMS')).toEqual(['Website', 'Build', 'CMS']);
  });

  it('caps runaway input', () => {
    const many = Array.from({ length: 60 }, (_, index) => `Line ${index}`).join('\n');
    expect(toLines(many)).toHaveLength(40);
  });
});

describe('logo', () => {
  it('prints the uploaded logo on the cover and in the header', () => {
    const doc = applyAnswers(templateDoc(), {
      clientName: 'V2 3D Printing',
      logoUrl: 'https://example.com/logo.png',
    });
    const cover = doc.blocks[0];
    expect(cover.type === 'cover' ? cover.logo : '').toBe('https://example.com/logo.png');
    expect(doc.theme.furniture?.header?.logo).toBe('https://example.com/logo.png');
  });

  it('can keep the header clean', () => {
    const doc = applyAnswers(templateDoc(), {
      clientName: 'V2 3D Printing',
      logoUrl: 'https://example.com/logo.png',
      logoInHeader: false,
    });
    expect(doc.theme.furniture?.header?.logo).toBeUndefined();
  });
});

describe('pricing', () => {
  it('totals the numeric rows', () => {
    expect(
      pricingTotal({ pricing: [{ item: 'A', price: '1,200' }, { item: 'B', price: '$800' }] }),
    ).toBe(2000);
  });

  it('ignores rows that are not numbers', () => {
    expect(pricingTotal({ pricing: [{ item: 'A', price: 'TBC' }] })).toBeNull();
  });
});

describe('applyAnswers', () => {
  const answers = {
    clientName: 'Nordwell',
    projectTitle: 'Packaging site',
    summary: 'A five-page site that makes the range easy to browse.',
    services: 'Website design\nFront-end build',
    deliverables: 'Five page designs\nResponsive build',
    timeline: 'Design in weeks 1–3, build in weeks 4–6.',
    pricing: [
      { item: 'Discovery', qty: '1', price: '2,400' },
      { item: 'Build', qty: '1', price: '3,600' },
    ],
    currency: 'USD',
    validity: '30 days',
    contactName: 'Ayesha',
    brandColor: '#123456',
  };

  it('writes the client, project and summary into the cover', () => {
    const doc = applyAnswers(templateDoc(), answers);
    const cover = doc.blocks.find((block) => block.type === 'cover');
    expect(cover && cover.type === 'cover' ? cover.title : '').toBe('Packaging site');
    expect(JSON.stringify(doc.blocks[0])).toContain('Nordwell');
  });

  it('applies the brand colour as the accent', () => {
    expect(applyAnswers(templateDoc(), answers).theme.accent).toBe('#123456');
  });

  it('replaces the pricing table and adds a total row', () => {
    const doc = applyAnswers(templateDoc(), answers);
    const table = doc.blocks.find((block): block is TableBlock => block.type === 'table');
    expect(table).toBeTruthy();
    expect(table!.rows[0]).toContain('Discovery');
    expect(table!.rows.at(-1)?.[0]).toBe('Total');
    expect(table!.totalRow).toBe(true);
    expect(JSON.stringify(table!.rows.at(-1))).toContain('6,000');
  });

  it('puts services into the scope section when there is one', () => {
    const doc = applyAnswers(templateDoc(), answers);
    const lists = doc.blocks.filter((block) => block.type === 'list');
    expect(lists.some((block) => block.type === 'list' && block.items.includes('Front-end build'))).toBe(
      true,
    );
  });

  it('never leaves an empty string where an answer was expected', () => {
    const doc = applyAnswers(templateDoc(), { ...answers, summary: '   ' });
    expect(JSON.stringify(doc)).not.toContain('{{');
  });

  it('drops terms only when asked', () => {
    const doc = applyAnswers(templateDoc(), { ...answers, includeTerms: false });
    expect(doc.blocks.some((block) => block.type === 'terms')).toBe(false);
  });

  it('is deterministic', () => {
    const first = applyAnswers(templateDoc(), answers);
    const second = applyAnswers(templateDoc(), answers);
    expect(second.theme).toEqual(first.theme);
    expect(second.blocks.map((block) => block.type)).toEqual(first.blocks.map((block) => block.type));
  });
});

describe('interpolate', () => {
  it('replaces tokens and marks missing ones as TBC', () => {
    const doc = templateDoc();
    doc.blocks[0] = { ...doc.blocks[0], id: 'x', type: 'paragraph', text: 'Hi {{client}} — {{missing}}' } as never;
    const out = interpolate(doc, { client: 'Nordwell' });
    expect(JSON.stringify(out.blocks[0])).toContain('Hi Nordwell');
    expect(JSON.stringify(out.blocks[0])).toContain('TBC');
  });
});

describe('buildProposalDoc', () => {
  it('builds the requested template with the answers applied', () => {
    const doc = buildProposalDoc('website', { ...emptyAnswers(), clientName: 'Nordwell', projectTitle: 'Site' });
    expect(doc.blocks.length).toBeGreaterThan(3);
    expect(JSON.stringify(doc.blocks)).toContain('Nordwell');
  });

  it('exposes token values for custom copy', () => {
    const values = tokenValues({ pricing: [{ item: 'A', price: '100' }], currency: 'EUR' });
    expect(values.total).toContain('€');
    expect(values.validity).toBe('30 days');
  });
});
