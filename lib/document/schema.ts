export const DOC_SCHEMA_VERSION = 1;

export type Align = 'left' | 'center' | 'right';
export type BlockTone = 'plain' | 'accent' | 'muted';
export type BlockSize = 's' | 'm' | 'l';

export type BlockStyle = {
  accent?: string;
  align?: Align;
  tone?: BlockTone;
  size?: BlockSize;
};

type Base = { id: string; style?: BlockStyle };

export type CoverBlock = Base & {
  type: 'cover';
  title: string;
  subtitle?: string;
  meta?: string[];
  /** Noir covers: the studio mark, the date in the top-right corner and the line under the title. */
  logo?: string;
  date?: string;
  kicker?: string;
};

export type HeadingBlock = Base & { type: 'heading'; text: string; level: 1 | 2 | 3 };
export type ParagraphBlock = Base & { type: 'paragraph'; text: string };
export type ListBlock = Base & { type: 'list'; items: string[]; ordered?: boolean };
export type CalloutBlock = Base & { type: 'callout'; title?: string; text: string };
export type TableBlock = Base & {
  type: 'table';
  columns: string[];
  rows: string[][];
  caption?: string;
  totalRow?: boolean;
};
export type ColumnsBlock = Base & {
  type: 'columns';
  columns: { title?: string; body: string }[];
};
export type ImageBlock = Base & { type: 'image'; url: string; alt?: string; caption?: string };
export type QuoteBlock = Base & { type: 'quote'; text: string; attribution?: string };
export type SignatureBlock = Base & { type: 'signature'; name: string; role?: string; dateLabel?: string };
/** The surface a page is printed on, used by the noir identity. */
export type PageTone = 'dark' | 'dark-flat' | 'band' | 'light' | 'split';
export type PagebreakBlock = Base & { type: 'pagebreak'; tone?: PageTone };
export type TermsBlock = Base & { type: 'terms'; heading?: string; text: string };

export type Block =
  | CoverBlock
  | HeadingBlock
  | ParagraphBlock
  | ListBlock
  | CalloutBlock
  | TableBlock
  | ColumnsBlock
  | ImageBlock
  | QuoteBlock
  | SignatureBlock
  | PagebreakBlock
  | TermsBlock;

export type BlockType = Block['type'];

export type ThemePreset = 'slate' | 'ink' | 'crimson' | 'noir';

export type Theme = {
  preset: ThemePreset;
  accent: string;
  pageNumbers: boolean;
  footerLabel: string;
  /** Printed in the noir page chrome when the document has one. */
  siteUrl?: string;
};

export type Doc = {
  version: number;
  blocks: Block[];
  theme: Theme;
};

export const DEFAULT_THEME: Theme = {
  preset: 'slate',
  accent: '#B4432E',
  pageNumbers: true,
  footerLabel: '',
};

export const PRESET_LABEL: Record<ThemePreset, string> = {
  slate: 'Slate & Serif',
  noir: 'Noir',
  ink: 'Ink',
  crimson: 'Executive Crimson',
};

export function newId(prefix = 'blk'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function emptyDoc(): Doc {
  return { version: DOC_SCHEMA_VERSION, blocks: [], theme: { ...DEFAULT_THEME } };
}

const BLOCK_LABEL: Record<BlockType, string> = {
  cover: 'Cover',
  heading: 'Heading',
  paragraph: 'Paragraph',
  list: 'List',
  callout: 'Callout',
  table: 'Pricing table',
  columns: 'Columns',
  image: 'Image',
  quote: 'Quote',
  signature: 'Signature',
  pagebreak: 'Page break',
  terms: 'Terms',
};

export function blockLabel(type: BlockType): string {
  return BLOCK_LABEL[type];
}

export function createBlock(type: BlockType): Block {
  switch (type) {
    case 'cover':
      return {
        id: newId('cover'),
        type,
        title: 'Proposal title',
        subtitle: 'Prepared for your client',
        meta: ['Prepared by', 'Date', 'Valid for 30 days'],
      };
    case 'heading':
      return { id: newId(), type, text: 'New section', level: 2 };
    case 'paragraph':
      return { id: newId(), type, text: 'Write something here…' };
    case 'list':
      return { id: newId(), type, items: ['First point', 'Second point'] };
    case 'callout':
      return { id: newId(), type, title: 'Good to know', text: 'Add a note your client should not miss.' };
    case 'table':
      return {
        id: newId('price'),
        type,
        columns: ['Phase', 'Scope', 'Investment'],
        rows: [
          ['Discovery', 'Audit, interviews and positioning', '$3,000'],
          ['Design system', 'Components, tokens and documentation', '$6,400'],
          ['Build', 'Implementation and handover', '$2,600'],
        ],
        totalRow: true,
        caption: 'All figures in USD, excluding tax.',
      };
    case 'columns':
      return {
        id: newId(),
        type,
        columns: [
          { title: 'What we heard', body: 'Summarise the brief in your client\'s own words.' },
          { title: 'What we propose', body: 'Answer it directly, in one or two sentences.' },
        ],
      };
    case 'image':
      return { id: newId(), type, url: '', alt: '', caption: '' };
    case 'quote':
      return { id: newId(), type, text: 'A line worth pulling out of the page.', attribution: 'Attribution' };
    case 'signature':
      return { id: newId(), type, name: 'Your name', role: 'Role, Studio', dateLabel: 'Date' };
    case 'pagebreak':
      return { id: newId(), type, tone: 'band' };
    case 'terms':
      return {
        id: newId(),
        type,
        heading: 'Terms',
        text: 'Payment is due within 14 days of invoice. Scope changes are quoted separately.',
      };
  }
}

export function docStats(doc: Doc) {
  return { blocks: doc.blocks.length };
}
