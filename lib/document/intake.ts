import { newId, type Block, type Doc, type ListBlock, type TableBlock } from './schema';
import { buildTemplate, type TemplateId } from './templates';

/**
 * The form behind a proposal.
 *
 * Clients are not editors: they answer questions, and this module turns those
 * answers into a finished, designed document. It is deterministic on purpose —
 * no model is involved unless the studio explicitly asks for a rewrite — so the
 * same answers always produce the same proposal.
 */

export type PricingRow = { item: string; qty?: string; price: string };

export type IntakeAnswers = {
  clientName?: string;
  projectTitle?: string;
  summary?: string;
  goals?: string;
  services?: string;
  deliverables?: string;
  timeline?: string;
  pricing?: PricingRow[];
  currency?: string;
  validity?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  brandColor?: string;
  logoUrl?: string;
  /** Print the logo in the header of every body page, not only the cover. */
  logoInHeader?: boolean;
  tone?: 'formal' | 'friendly' | 'concise';
  includeTerms?: boolean;
};

export type IntakePurpose = 'new-client' | 'renewal' | 'sow' | 'estimate';

export type Intake = {
  templateId: TemplateId;
  purpose?: IntakePurpose;
  answers: IntakeAnswers;
  generatedAt?: string;
};

export const PURPOSE_LABEL: Record<IntakePurpose, string> = {
  'new-client': 'New client proposal',
  renewal: 'Renewal / retainer',
  sow: 'Scope of work',
  estimate: 'Estimate',
};

export function emptyAnswers(): IntakeAnswers {
  return {
    clientName: '',
    projectTitle: '',
    summary: '',
    goals: '',
    services: '',
    deliverables: '',
    timeline: '',
    pricing: [{ item: '', qty: '1', price: '' }],
    currency: 'USD',
    validity: '30 days',
    contactName: '',
    contactEmail: '',
    brandColor: '',
    tone: 'formal',
    includeTerms: true,
  };
}

const TBC = 'TBC';

function text(value?: string): string {
  return (value ?? '').trim();
}

/** One per line; bullets and numbering are tolerated. */
export function toLines(value?: string): string[] {
  return text(value)
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 40);
}

export function pricingTotal(answers: IntakeAnswers): number | null {
  const rows = answers.pricing ?? [];
  let total = 0;
  let counted = 0;
  for (const row of rows) {
    const value = Number(String(row.price).replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(value) && value > 0) {
      total += value;
      counted += 1;
    }
  }
  return counted > 0 ? total : null;
}

function moneyLabel(total: number, currency?: string): string {
  const currencyCode = text(currency) || 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).format(total);
  } catch {
    return `${total.toLocaleString('en-US')} ${currencyCode}`;
  }
}

/* ------------------------------------------------------------- replacements */

function mapStrings(block: Block, map: (value: string) => string): Block {
  const walk = (value: unknown, key?: string): unknown => {
    if (typeof value === 'string') {
      // Never touch ids, urls or enum-ish fields.
      if (key === 'id' || key === 'type' || key === 'url' || key === 'level') return value;
      return map(value);
    }
    if (Array.isArray(value)) return value.map((entry) => walk(entry));
    if (value && typeof value === 'object') {
      const next: Record<string, unknown> = {};
      for (const [entryKey, entry] of Object.entries(value as Record<string, unknown>)) {
        next[entryKey] = walk(entry, entryKey);
      }
      return next;
    }
    return value;
  };
  return walk(block) as Block;
}

/** `{{client}}`-style tokens, for custom copy and future templates. */
export function interpolate(
  doc: Doc,
  values: Record<string, string | undefined>,
): Doc {
  const map = (value: string) =>
    value.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
      const replacement = values[key];
      return replacement && replacement.trim() ? replacement : TBC;
    });

  return {
    ...doc,
    blocks: doc.blocks.map((block) => mapStrings(block, map)),
  };
}

export function tokenValues(answers: IntakeAnswers, studioName = 'Studio'): Record<string, string> {
  const total = pricingTotal(answers);
  return {
    client: text(answers.clientName) || TBC,
    project: text(answers.projectTitle) || TBC,
    summary: text(answers.summary) || TBC,
    goals: text(answers.goals) || TBC,
    services: text(answers.services) || TBC,
    deliverables: text(answers.deliverables) || TBC,
    timeline: text(answers.timeline) || TBC,
    currency: text(answers.currency) || 'USD',
    validity: text(answers.validity) || '30 days',
    contact: text(answers.contactName) || studioName,
    email: text(answers.contactEmail) || '',
    phone: text(answers.contactPhone) || '',
    total: total === null ? TBC : moneyLabel(total, answers.currency),
  };
}

/* ---------------------------------------------------------------- sections */

const SECTION_WORDS = {
  summary: /introduction|background|overview|summary|the brief/i,
  scope: /scope|services|what we(?:'|’)ll do|approach/i,
  deliverables: /deliverable|what you (?:get|receive)|outputs/i,
  timeline: /timeline|schedule|phases|milestones|how it works/i,
};

type SectionKey = keyof typeof SECTION_WORDS;

/**
 * Finds the block that follows the heading for a section, so answers land in
 * the template's own structure rather than in a new appendix.
 */
function findSection(blocks: Block[], section: SectionKey): { heading: number; target: number } | null {
  const heading = blocks.findIndex(
    (block) => block.type === 'heading' && SECTION_WORDS[section].test(block.text),
  );
  if (heading < 0) return null;

  for (let index = heading + 1; index < blocks.length && index <= heading + 6; index += 1) {
    const block = blocks[index];
    if (block.type === 'pagebreak' || (block.type === 'heading' && index > heading + 1)) break;
    if (block.type === 'paragraph' || block.type === 'list' || block.type === 'columns') {
      return { heading, target: index };
    }
  }
  return { heading, target: -1 };
}

function insertSection(blocks: Block[], heading: string, body: Block): Block[] {
  const next = [...blocks];
  // Before the signature or terms, so a generated section never lands after them.
  const anchor = next.findIndex(
    (block) => block.type === 'signature' || block.type === 'terms',
  );
  const at = anchor >= 0 ? anchor : next.length;
  next.splice(at, 0, { id: newId(), type: 'heading', text: heading, level: 2 }, body);
  return next;
}

/* ------------------------------------------------------------------ builder */

export function applyAnswers(doc: Doc, answers: IntakeAnswers, studioName = 'Studio'): Doc {
  let blocks = doc.blocks.map((block) => ({ ...block })) as Block[];
  const theme = { ...doc.theme, typography: doc.theme.typography };
  const accent = text(answers.brandColor);

  if (/^#[0-9a-fA-F]{6}$/.test(accent)) theme.accent = accent;

  // One logo, two places: the cover and the header band. A studio that wants
  // a clean header can turn the band off with one checkbox.
  const logo = text(answers.logoUrl);
  if (logo && answers.logoInHeader !== false) {
    theme.furniture = {
      ...(doc.theme.furniture ?? {}),
      header: { ...(doc.theme.furniture?.header ?? {}), logo },
    };
  }

  const client = text(answers.clientName);
  const project = text(answers.projectTitle);
  const summary = text(answers.summary);
  const services = toLines(answers.services);
  const deliverables = toLines(answers.deliverables);
  const timeline = text(answers.timeline);
  const rows = (answers.pricing ?? []).filter((row) => text(row.item) || text(row.price));
  const currency = text(answers.currency);

  /* Cover */
  blocks = blocks.map((block) => {
    if (block.type !== 'cover') return block;
    const meta = [
      client ? `Prepared for: ${client}` : null,
      answers.contactName ? `Prepared by: ${text(answers.contactName)}` : null,
      answers.validity ? `Valid for: ${text(answers.validity)}` : null,
    ].filter((entry): entry is string => Boolean(entry));

    return {
      ...block,
      title: project || client || block.title,
      subtitle: summary && summary.length <= 400 ? summary : block.subtitle,
      meta: meta.length > 0 ? meta : block.meta,
      logo: logo || block.logo,
    };
  });

  /* Introduction */
  if (summary) {
    const found = findSection(blocks, 'summary');
    if (found && found.target >= 0) {
      const target = blocks[found.target];
      if (target.type === 'paragraph') {
        blocks[found.target] = { ...target, text: summary, rich: undefined };
      }
    }
  }

  /* Scope */
  if (services.length > 0) {
    const found = findSection(blocks, 'scope');
    if (found && found.target >= 0 && blocks[found.target].type === 'list') {
      const target = blocks[found.target] as ListBlock;
      blocks[found.target] = { ...target, items: services };
    } else {
      blocks = insertSection(blocks, 'Scope of work', {
        id: newId(),
        type: 'list',
        items: services,
      });
    }
  }

  /* Deliverables */
  if (deliverables.length > 0) {
    const found = findSection(blocks, 'deliverables');
    if (found && found.target >= 0 && blocks[found.target].type === 'list') {
      const target = blocks[found.target] as ListBlock;
      blocks[found.target] = { ...target, items: deliverables };
    } else {
      blocks = insertSection(blocks, 'Deliverables', {
        id: newId(),
        type: 'list',
        items: deliverables,
      });
    }
  }

  /* Timeline */
  if (timeline) {
    const found = findSection(blocks, 'timeline');
    if (found && found.target >= 0) {
      const target = blocks[found.target];
      if (target.type === 'paragraph') {
        blocks[found.target] = { ...target, text: timeline, rich: undefined };
      } else if (target.type === 'list') {
        blocks[found.target] = { ...target, items: toLines(timeline) };
      }
    } else {
      blocks = insertSection(blocks, 'Timeline', { id: newId(), type: 'paragraph', text: timeline });
    }
  }

  /* Pricing — always the document's first table, so the total matches. */
  if (rows.length > 0) {
    const useQty = rows.some((row) => text(row.qty) && text(row.qty) !== '1');
    const columns = useQty ? ['Item', 'Qty', 'Investment'] : ['Item', 'Investment'];
    const tableRows = rows.map((row) =>
      useQty ? [text(row.item) || '—', text(row.qty) || '1', text(row.price) || TBC] : [text(row.item) || '—', text(row.price) || TBC],
    );
    const total = pricingTotal(answers);
    if (total !== null && rows.length > 1) {
      tableRows.push(useQty ? ['Total', '', moneyLabel(total, currency)] : ['Total', moneyLabel(total, currency)]);
    }

    const table: TableBlock = {
      id: newId('price'),
      type: 'table',
      columns,
      rows: tableRows,
      totalRow: total !== null && rows.length > 1,
      caption: `All figures in ${currency || 'USD'}${answers.validity ? `, valid for ${text(answers.validity)}` : ''}.`,
    };

    const index = blocks.findIndex((block) => block.type === 'table');
    if (index >= 0) blocks[index] = { ...table, id: blocks[index].id };
    else blocks = insertSection(blocks, 'Investment', table);
  }

  /* Terms toggle: drop the terms block only when asked explicitly. */
  if (answers.includeTerms === false) {
    blocks = blocks.filter((block) => block.type !== 'terms');
  }

  return interpolate(
    { version: doc.version, blocks, theme },
    tokenValues(answers, studioName),
  );
}

/** Template + answers → the document the studio hands over. */
export function buildProposalDoc(
  templateId: TemplateId,
  answers: IntakeAnswers,
  options: { title?: string; client?: string; studioName?: string } = {},
): Doc {
  const template = buildTemplate(templateId, {
    title: options.title || text(answers.projectTitle) || 'Proposal',
    client: options.client || text(answers.clientName) || 'Your client',
  });
  return applyAnswers(template, answers, options.studioName);
}

export function intakeTitle(intake: Intake | null | undefined, fallback = 'Proposal'): string {
  if (!intake) return fallback;
  return text(intake.answers.projectTitle) || text(intake.answers.clientName) || fallback;
}
