export const DOC_SCHEMA_VERSION = 4;

export type Align = 'left' | 'center' | 'right' | 'justify';
export type BlockTone = 'plain' | 'accent' | 'muted';
export type BlockSize = 's' | 'm' | 'l';

/**
 * The curated families the editor offers. Each maps to a stack in
 * `lib/document/style.ts`; keeping the key (not the stack) in the document
 * means a family can be swapped without rewriting saved proposals.
 */
export type BuiltInFontKey =
  | 'sans'
  | 'serif'
  | 'display'
  | 'grotesk'
  | 'editorial'
  | 'mono'
  | 'slab'
  | 'humanist';

/**
 * A curated family, or a workspace font referenced by `custom:<fontId>`.
 * The key (not the stack) is stored, so a face can be re-uploaded without
 * rewriting documents.
 */
export type FontKey = BuiltInFontKey | `custom:${string}`;

export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';

export type BlockStyle = {
  accent?: string;
  align?: Align;
  tone?: BlockTone;
  size?: BlockSize;
  fontFamily?: FontKey;
  /** Points. Clamped by the renderer, not by the model. */
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /** Unitless multiplier, e.g. 1.62. */
  lineHeight?: number;
  /** In em, e.g. 0.02. */
  letterSpacing?: number;
  textTransform?: TextTransform;
  /** Text highlight behind the block. */
  background?: string;
  /** Percentage of the text column, 10–100. */
  width?: number;
  /** Flow-mode nudge in millimetres. */
  offsetX?: number;
  offsetY?: number;
  opacity?: number;
  /** Vertical alignment of copy inside a framed text block. */
  valign?: 'top' | 'middle' | 'bottom';
  /** Scale copy down until it fits the frame's height. */
  fitFrame?: boolean;
  /** Space around a flow block, in millimetres. Unset sides keep the rhythm. */
  spacing?: { top?: number; bottom?: number; left?: number; right?: number };
};

/**
 * One inline run. `text` is the only required field: everything else is the
 * formatting the selection toolbar applied to it.
 */
export type RichRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  /** Points. */
  size?: number;
  background?: string;
  fontFamily?: FontKey;
};

/** Absolute placement on a free (canvas) page, in millimetres. */
export type BlockFrame = {
  x: number;
  y: number;
  w: number;
  h?: number;
  /** Degrees, −180…180. */
  rot?: number;
  /** Paint order, higher sits on top. */
  z?: number;
  /** Locked frames cannot be dragged, resized or re-layered from the canvas. */
  locked?: boolean;
  /** Hidden frames stay in the document but are neither shown nor printed. */
  hidden?: boolean;
};

/** A page background, painted full-bleed under the content. */
export type PageBackground = {
  color?: string;
  url?: string;
  /** 0–1. */
  opacity?: number;
};

/** Page setup: the printed margins and the optional full-bleed background. */
export type PageMargins = { top: number; right: number; bottom: number; left: number };

/** One header or footer band: three content slots plus its own look. */
export type FurnitureBand = {
  left?: string;
  center?: string;
  right?: string;
  /** Small studio mark printed at the start of the band. */
  logo?: string;
  color?: string;
  /** Points. */
  size?: number;
  rule?: boolean;
  bold?: boolean;
};

export type PageNumberStyle = 'simple' | 'x-of-y' | 'none';

export type PageFurniture = {
  header?: FurnitureBand;
  footer?: FurnitureBand;
  /** Covers usually suppress furniture on page one. */
  hideOnFirst?: boolean;
  pageNumberStyle?: PageNumberStyle;
};

/** A comment thread anchored to a page position (and a block when there is one). */
export type CommentMessage = { id: string; author: string; body: string; at: number };

export type CommentThread = {
  id: string;
  /** Page index the pin was dropped on. */
  page: number;
  /** Millimetres from the sheet's top-left. */
  x: number;
  y: number;
  blockId?: string;
  resolved?: boolean;
  /** Who started the thread. Client notes are shown back on the share link. */
  from?: 'studio' | 'client';
  messages: CommentMessage[];
};

export type TableVariant = 'plain' | 'zebra' | 'lined' | 'accent';

type Base = { id: string; style?: BlockStyle; frame?: BlockFrame };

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

export type HeadingBlock = Base & { type: 'heading'; text: string; rich?: RichRun[]; level: 1 | 2 | 3 };
export type ParagraphBlock = Base & { type: 'paragraph'; text: string; rich?: RichRun[] };
export type ListBlock = Base & { type: 'list'; items: string[]; ordered?: boolean };
export type CalloutBlock = Base & { type: 'callout'; title?: string; text: string; rich?: RichRun[] };
export type TableBlock = Base & {
  type: 'table';
  columns: string[];
  rows: string[][];
  caption?: string;
  totalRow?: boolean;
  /** No header row: the first row reads as body copy. */
  headerless?: boolean;
  /** Column widths as percentages; the renderer fills in the rest. */
  colWidths?: number[];
  /** Per-column cell alignment. */
  align?: ('left' | 'center' | 'right')[];
  /** Visual treatment; defaults to the theme's plain table. */
  variant?: TableVariant;
};
export type ColumnsBlock = Base & {
  type: 'columns';
  columns: { title?: string; body: string }[];
};
export type ImageBlock = Base & {
  type: 'image';
  url: string;
  alt?: string;
  caption?: string;
  /** Focal point for the crop, as CSS object-position values. */
  position?: string;
  /** `cover` fills the frame (crops), `contain` shows the whole image. */
  fit?: 'cover' | 'contain';
  rounded?: boolean;
  shadow?: boolean;
};
export type QuoteBlock = Base & { type: 'quote'; text: string; rich?: RichRun[]; attribution?: string };
export type SignatureBlock = Base & { type: 'signature'; name: string; role?: string; dateLabel?: string };
/** The surface a page is printed on, used by the noir identity. */
export type PageTone = 'dark' | 'dark-flat' | 'band' | 'light' | 'split';
/** Flow pages stack blocks; free pages place them with `frame`. */
export type PageLayout = 'flow' | 'free';
export type PagebreakBlock = Base & {
  type: 'pagebreak';
  tone?: PageTone;
  layout?: PageLayout;
  /** Overrides the document background for this page only. */
  background?: PageBackground;
};
export type TermsBlock = Base & { type: 'terms'; heading?: string; text: string; rich?: RichRun[] };

/** Vector marks, so a shape prints and clones with the page instead of as a bitmap. */
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow' | 'triangle';

export type ShapeBlock = Base & {
  type: 'shape';
  kind: ShapeKind;
  fill?: string;
  stroke?: string;
  /** Millimetres, 0 for no stroke. */
  strokeWidth?: number;
  /** Corner radius in the 0–50 viewBox units of the shape. */
  radius?: number;
  opacity?: number;
  label?: string;
};

export type GuideLines = { x: number[]; y: number[] };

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
  | TermsBlock
  | ShapeBlock;

export type BlockType = Block['type'];

export type ThemePreset = 'slate' | 'ink' | 'crimson' | 'noir';

/**
 * Document-wide type defaults. Anything left out keeps the preset's own
 * typography, so a half-finished selection never flattens a designed preset.
 */
export type Typography = {
  headingFont?: FontKey;
  bodyFont?: FontKey;
  /** Points, 8–14. */
  baseSize?: number;
  /** Multiplies the heading sizes, 0.7–1.6. */
  scale?: number;
  headingColor?: string;
  bodyColor?: string;
};

export type Theme = {
  preset: ThemePreset;
  accent: string;
  pageNumbers: boolean;
  footerLabel: string;
  /** Printed in the noir page chrome when the document has one. */
  siteUrl?: string;
  typography?: Typography;
  /** Header, footer and page-number treatment. */
  furniture?: PageFurniture;
  /** Printed margins in millimetres. */
  page?: { margins?: Partial<PageMargins> };
  /** Default background for every page. */
  pageBackground?: PageBackground;
};

export type Doc = {
  version: number;
  blocks: Block[];
  theme: Theme;
  /** Document-wide snap lines, in millimetres from the page's top-left. */
  guides?: GuideLines;
  /** Review comments, saved with the document. */
  comments?: CommentThread[];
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
  shape: 'Shape',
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
      return { id: newId(), type, tone: 'band', layout: 'flow' };
    case 'terms':
      return {
        id: newId(),
        type,
        heading: 'Terms',
        text: 'Payment is due within 14 days of invoice. Scope changes are quoted separately.',
      };
    case 'shape':
      return {
        id: newId('shape'),
        type,
        kind: 'rect',
        fill: '#f2ece3',
        stroke: '#b4432e',
        strokeWidth: 0.8,
        radius: 2,
      };
  }
}

export function docStats(doc: Doc) {
  return { blocks: doc.blocks.length };
}
