import {
  DOC_SCHEMA_VERSION,
  DEFAULT_THEME,
  type Block,
  type CommentThread,
  type Doc,
  type GuideLines,
  type Theme,
  type Typography,
} from './schema';
import { clampAnchor } from './comments';

/**
 * Brings any stored document up to the current schema.
 *
 * Older proposals are version 1: no block styles, no typography and no frames.
 * Those fields are optional everywhere, so the only real work is filling in
 * defaults and stamping the version. Running it twice changes nothing.
 */
export function migrateDoc(input: unknown): Doc {
  const raw = (input ?? {}) as Partial<Doc> & { theme?: Partial<Theme> };

  const theme: Theme = {
    ...DEFAULT_THEME,
    ...(raw.theme ?? {}),
    typography: cleanTypography(raw.theme?.typography),
  };
  if (!theme.typography) delete theme.typography;
  // v4 furniture: carry the old single footer label into the new band so a
  // saved document keeps printing the same line. A document that came with
  // furniture keeps exactly what it had.
  if (!raw.theme?.furniture) {
    const furniture: NonNullable<Theme['furniture']> = {
      pageNumberStyle: theme.pageNumbers ? 'x-of-y' : 'none',
    };
    if (theme.footerLabel.trim()) furniture.footer = { center: theme.footerLabel };
    theme.furniture = furniture;
  }

  const blocks = Array.isArray(raw.blocks) ? (raw.blocks as Block[]).filter(isBlock) : [];

  const doc: Doc = {
    version: DOC_SCHEMA_VERSION,
    blocks,
    theme,
  };

  // v3 guides are optional: a v2 document simply has none.
  const guides = cleanGuides(raw.guides);
  if (guides) doc.guides = guides;

  const comments = cleanComments(raw.comments);
  if (comments) doc.comments = comments;

  return doc;
}

function cleanGuides(input: unknown): GuideLines | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const source = input as GuideLines;
  const x = numbers(source.x, -210, 210);
  const y = numbers(source.y, -297, 297);
  if (x.length === 0 && y.length === 0) return undefined;
  return { x, y };
}

function numbers(input: unknown, min: number, max: number): number[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    .map((value) => Math.min(max, Math.max(min, value)))
    .slice(0, 40);
}

function cleanComments(input: unknown): CommentThread[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const threads = input.filter(
    (thread): thread is CommentThread =>
      Boolean(
        thread &&
          typeof thread === 'object' &&
          'messages' in thread &&
          Array.isArray((thread as CommentThread).messages) &&
          (thread as CommentThread).messages.length > 0,
      ),
  );
  if (threads.length === 0) return undefined;
  return threads.slice(0, 300).map((thread) => {
    const anchor = clampAnchor({ page: thread.page, x: thread.x, y: thread.y });
    return {
      ...thread,
      page: anchor.page,
      x: anchor.x,
      y: anchor.y,
      messages: thread.messages.slice(0, 200).map((message) => ({
        ...message,
        body: String(message.body ?? '').slice(0, 4000),
        author: String(message.author ?? '').slice(0, 120),
        at: Number.isFinite(message.at) ? message.at : Date.now(),
      })),
    };
  });
}

function isBlock(value: unknown): value is Block {
  return Boolean(value && typeof value === 'object' && 'type' in value && 'id' in value);
}

function cleanTypography(input: unknown): Typography | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const source = input as Typography;
  const typography: Typography = {};

  if (source.headingFont) typography.headingFont = source.headingFont;
  if (source.bodyFont) typography.bodyFont = source.bodyFont;
  if (typeof source.baseSize === 'number' && Number.isFinite(source.baseSize)) {
    typography.baseSize = source.baseSize;
  }
  if (typeof source.scale === 'number' && Number.isFinite(source.scale)) {
    typography.scale = source.scale;
  }
  if (source.headingColor) typography.headingColor = source.headingColor;
  if (source.bodyColor) typography.bodyColor = source.bodyColor;

  return Object.keys(typography).length > 0 ? typography : undefined;
}
