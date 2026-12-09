import type { CSSProperties } from 'react';
import type { FontKey, RichRun } from './schema';
import { FONT_KEYS, FONT_STACKS, clamp, fontStack } from './style';

/**
 * Inline formatting is stored as runs, never as HTML: the browser's DOM is
 * only the editing surface. `contentEditable` is converted to runs on blur,
 * runs are rendered back as spans for reading, and both the PDF clone and the
 * public share view go through the same renderer.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function runsToPlain(runs: RichRun[] | undefined): string {
  return (runs ?? []).map((run) => run.text).join('');
}

export function hasFormatting(runs: RichRun[] | undefined): boolean {
  return Boolean(
    runs?.some(
      (run) =>
        run.bold ||
        run.italic ||
        run.underline ||
        run.strike ||
        run.color ||
        run.background ||
        run.size ||
        run.fontFamily,
    ),
  );
}

export function runCss(run: RichRun): CSSProperties {
  const css: CSSProperties = {};
  if (run.bold) css.fontWeight = 600;
  if (run.italic) css.fontStyle = 'italic';
  const decorations = [run.underline ? 'underline' : null, run.strike ? 'line-through' : null].filter(
    Boolean,
  );
  if (decorations.length > 0) {
    css.textDecorationLine = decorations.join(' ') as CSSProperties['textDecorationLine'];
  }
  if (run.color) css.color = run.color;
  if (run.background) css.backgroundColor = run.background;
  if (typeof run.size === 'number') css.fontSize = `${clamp(run.size, 4, 200)}pt`;
  if (run.fontFamily) css.fontFamily = fontStack(run.fontFamily);
  return css;
}

/** Runs → the initial HTML of an editable element. */
export function runsToHtml(runs: RichRun[] | undefined, fallback: string): string {
  if (!runs || runs.length === 0) {
    return escapeHtml(fallback).replace(/\n/g, '<br>');
  }
  return runs
    .map((run) => {
      const text = escapeHtml(run.text).replace(/\n/g, '<br>');
      const css = runCss(run);
      const declarations = Object.entries(css)
        .map(([property, value]) => `${camelToKebab(property)}:${String(value)}`)
        .join(';');
      return declarations ? `<span style="${declarations}">${text}</span>` : text;
    })
    .join('');
}

function camelToKebab(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/* ------------------------------------------------------------------ parsing */

type Inherited = Omit<RichRun, 'text'>;

/** DOM → runs, inheriting formatting down the tree. */
export function htmlToRuns(root: HTMLElement): RichRun[] {
  const runs: RichRun[] = [];

  const push = (text: string, inherited: Inherited) => {
    if (!text) return;
    const last = runs[runs.length - 1];
    if (last && sameFormatting(last, inherited)) last.text += text;
    else runs.push({ text, ...inherited });
  };

  const walk = (node: Node, inherited: Inherited) => {
    if (node.nodeType === Node.TEXT_NODE) {
      push(node.textContent ?? '', inherited);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === 'BR') {
      push('\n', inherited);
      return;
    }

    const next = { ...inherited, ...elementFormatting(el) };
    node.childNodes.forEach((child) => walk(child, next));
  };

  root.childNodes.forEach((child) => walk(child, {}));

  return runs
    .map((run) => ({ ...run, text: run.text.replace(/\u00a0/g, ' ') }))
    .filter((run) => run.text.length > 0);
}

function sameFormatting(a: RichRun, b: Inherited): boolean {
  return (
    Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    Boolean(a.underline) === Boolean(b.underline) &&
    Boolean(a.strike) === Boolean(b.strike) &&
    (a.color ?? '') === (b.color ?? '') &&
    (a.background ?? '') === (b.background ?? '') &&
    (a.size ?? 0) === (b.size ?? 0) &&
    (a.fontFamily ?? '') === (b.fontFamily ?? '')
  );
}

function elementFormatting(el: HTMLElement): Inherited {
  const formatting: Inherited = {};
  const tag = el.tagName;

  if (tag === 'B' || tag === 'STRONG') formatting.bold = true;
  if (tag === 'I' || tag === 'EM') formatting.italic = true;
  if (tag === 'U') formatting.underline = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') formatting.strike = true;

  const style = el.style;
  if (style) {
    if (style.color) {
      const color = cssColorToHex(style.color);
      if (color) formatting.color = color;
    }
    if (style.backgroundColor) {
      const background = cssColorToHex(style.backgroundColor);
      if (background && background !== '#000000') formatting.background = background;
    }
    if (style.fontSize) {
      // The editor writes pt, browsers may report px after a paste. Reading a
      // pt value as px used to shrink every styled run by 25% per commit.
      const pt = parseFontSizeToPt(style.fontSize);
      if (pt) formatting.size = pt;
    }
    if (style.fontFamily) {
      const key = fontKeyFromFamily(style.fontFamily);
      if (key) formatting.fontFamily = key;
    }
    if (style.fontWeight) {
      const weight = Number(style.fontWeight);
      if (Number.isFinite(weight) && weight >= 600) formatting.bold = true;
    }
    if (style.fontStyle === 'italic') formatting.italic = true;
    if (style.textDecorationLine?.includes('underline') || style.textDecoration?.includes('underline')) {
      formatting.underline = true;
    }
    if (style.textDecorationLine?.includes('line-through') || style.textDecoration?.includes('line-through')) {
      formatting.strike = true;
    }
  }

  return formatting;
}

/** A CSS font size as points. `pt` is taken as-is, `px` converted. */
export function parseFontSizeToPt(value: string): number | null {
  const match = /^\s*(-?\d*\.?\d+)\s*(pt|px)?\s*$/i.exec(value);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = (match[2] ?? 'pt').toLowerCase();
  const pt = unit === 'px' ? amount * 0.75 : amount;
  const rounded = Math.round(pt * 10) / 10;
  return rounded > 0 ? rounded : null;
}

/** Steps a run's size, clamped to the same range the toolbar offers. */
export function stepRunSize(size: number | undefined, delta: number, fallback = 10.5): number {
  const base = typeof size === 'number' && size > 0 ? size : fallback;
  return Math.min(200, Math.max(4, Math.round((base + delta) * 10) / 10));
}

export function fontKeyFromFamily(family: string): FontKey | null {
  const first = family.split(',')[0]?.replace(/["']/g, '').trim().toLowerCase() ?? '';
  for (const key of FONT_KEYS) {
    const stackFirst = FONT_STACKS[key].split(',')[0]?.replace(/["']/g, '').trim().toLowerCase() ?? '';
    if (stackFirst && stackFirst === first) return key;
  }
  return null;
}

/** `rgb(180, 67, 46)` and `#b4432e` both end up as a six-digit hex. */
export function cssColorToHex(value: string): string | null {
  const input = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{6})$/.exec(input);
  if (hex) return `#${hex[1]}`;
  const short = /^#([0-9a-f]{3})$/.exec(input);
  if (short) {
    const [r, g, b] = short[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(input);
  if (rgb) {
    const toHex = (part: string) => Number(part).toString(16).padStart(2, '0');
    return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
  }
  return null;
}

/* -------------------------------------------------------- selection editing */

type ActiveEditable = { el: HTMLElement; commit: () => void };

// The toolbar is rendered outside the page, so it needs a way back to the
// element that currently owns the caret.
let active: ActiveEditable | null = null;

export function setActiveEditable(next: ActiveEditable | null): void {
  active = next;
}

export function getActiveEditable(): HTMLElement | null {
  return active?.el ?? null;
}

export function commitActiveEditable(): void {
  active?.commit();
}

export function selectionInsideEditable(): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const node = selection.anchorNode;
  if (!node) return false;
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  const host = element?.closest<HTMLElement>('[contenteditable="true"]');
  return Boolean(host);
}

/** Runs a browser editing command on the live selection. */
export function exec(command: string, value?: string): boolean {
  restoreSavedSelection();
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

/**
 * Wraps the selected text in a styled span. `execCommand` cannot express
 * arbitrary font sizes or families, and this keeps the caret on the selection
 * so the user can see the change before clicking away.
 */
export function wrapSelectionStyle(styles: Record<string, string>): boolean {
  const range = activeRange();
  if (!range || range.collapsed) return false;
  if (!range.toString().trim() && !range.toString().includes(' ')) return false;
  const selection = window.getSelection();

  const span = document.createElement('span');
  Object.entries(styles).forEach(([property, value]) => {
    span.style.setProperty(property, value);
  });

  try {
    const contents = range.extractContents();
    // Drop the same property from anything already inside the selection, so a
    // second size change replaces the first instead of fighting it.
    for (const element of Array.from(contents.querySelectorAll<HTMLElement>('[style]'))) {
      for (const property of Object.keys(styles)) element.style.removeProperty(property);
      if (!element.getAttribute('style')?.trim()) {
        element.replaceWith(...Array.from(element.childNodes));
      }
    }
    span.appendChild(contents);
    range.insertNode(span);

    // Replacing the same run twice used to leave a tower of nested spans.
    // When an ancestor styled span now holds nothing but ours, it goes.
    const host = editableHostOf(span);
    let parent = span.parentElement;
    while (parent && parent !== host && parent.tagName === 'SPAN' && parent.childNodes.length === 1) {
      const next = parent.parentElement;
      parent.replaceWith(span);
      parent = next;
    }
  } catch {
    return false;
  }

  selection?.removeAllRanges();
  const next = document.createRange();
  next.selectNodeContents(span);
  selection?.addRange(next);
  saveRange(next);
  return true;
}

/**
 * Strips formatting from the selection only. Extracting the range, unwrapping
 * the cloned fragment and putting it back keeps every span outside the
 * selection — the old version stripped the whole block.
 */
export function unwrapSelectionFormatting(): boolean {
  const range = activeRange();
  if (!range || range.collapsed) return false;
  try {
    const fragment = range.extractContents();
    const clean = (node: Node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      el.removeAttribute('style');
      el.removeAttribute('color');
      el.removeAttribute('size');
      if (el.tagName === 'FONT') el.replaceWith(...Array.from(el.childNodes));
      Array.from(el.childNodes).forEach(clean);
    };
    Array.from(fragment.childNodes).forEach(clean);
    range.insertNode(fragment);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------- selection memory */

/**
 * The toolbar lives outside the page, so the caret has to survive a click on
 * an input or a select. The last range inside an editable is kept here and
 * restored before every formatting command.
 */
/**
 * The selection is remembered as character offsets inside its block, not as a
 * Range: committing a blur rewrites the editable's markup, which detaches every
 * node a stored Range pointed at. Offsets survive that rewrite.
 */
type SavedSelection = { host: HTMLElement; start: number; end: number };
let saved: SavedSelection | null = null;

function offsetIn(host: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(host);
  try {
    range.setEnd(node, offset);
  } catch {
    return 0;
  }
  return range.toString().length;
}

function saveRange(range: Range): void {
  const host = editableHostOf(range.commonAncestorContainer);
  if (!host) return;
  saved = {
    host,
    start: offsetIn(host, range.startContainer, range.startOffset),
    end: offsetIn(host, range.endContainer, range.endOffset),
  };
}

function nodeAt(host: HTMLElement, offset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  let node = walker.nextNode();
  let last: Node | null = null;
  while (node) {
    const length = node.textContent?.length ?? 0;
    if (remaining <= length) return { node, offset: Math.max(0, remaining) };
    remaining -= length;
    last = node;
    node = walker.nextNode();
  }
  return last ? { node: last, offset: last.textContent?.length ?? 0 } : null;
}

function rangeFromSaved(): Range | null {
  if (!saved || !saved.host.isConnected) return null;
  const start = nodeAt(saved.host, saved.start);
  const end = nodeAt(saved.host, saved.end);
  if (!start || !end) return null;
  const range = document.createRange();
  try {
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
  } catch {
    return null;
  }
  if (range.collapsed) return null;
  return range;
}

export function editableHostOf(node: Node | null | undefined): HTMLElement | null {
  if (!node) return null;
  const element =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : (node as Node).parentElement;
  return element?.closest<HTMLElement>('[contenteditable="true"]') ?? null;
}

function liveRange(): Range | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!editableHostOf(range.commonAncestorContainer)) return null;
  if (range.collapsed) return null;
  return range;
}

/** Remembers the current editable range (called on selectionchange). */
export function rememberSelection(): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  // A collapsed caret (for example after clicking into the size box) must not
  // overwrite the selection the user made: that is exactly the bug that made
  // the toolbar fall back to styling the whole block.
  if (range.collapsed) return false;
  if (!editableHostOf(range.commonAncestorContainer)) return false;
  saveRange(range);
  return true;
}

export function restoreSavedSelection(): Range | null {
  const range = rangeFromSaved();
  const selection = window.getSelection();
  if (!range || !selection) return range;
  selection.removeAllRanges();
  selection.addRange(range);
  return range;
}

/** The range a formatting command should act on: live if possible, else saved. */
export function activeRange(): Range | null {
  return liveRange() ?? restoreSavedSelection();
}

/**
 * Reading must never move the browser's selection: restoring it during render
 * yanked focus back to the page and made the size box unusable.
 */
function rangeForReading(): Range | null {
  return liveRange() ?? rangeFromSaved();
}

export function hasTextSelection(): boolean {
  const range = rangeForReading();
  return Boolean(range && !range.collapsed);
}

export function selectionHost(): HTMLElement | null {
  const range = activeRange();
  return editableHostOf(range?.commonAncestorContainer) ?? saved?.host ?? null;
}

/** The formatting at the start of the selection (and what differs inside it). */
export type SelectionFormat = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  background?: string;
  size?: number;
  fontFamily?: FontKey;
  /** Keys whose values are not uniform across the selection. */
  mixed: string[];
};

export function readSelectionFormat(): SelectionFormat | null {
  const range = rangeForReading();
  if (!range) return null;
  const host = editableHostOf(range.startContainer);
  if (!host) return null;

  let node: Node | null = range.startContainer;
  if (node && node.nodeType !== Node.ELEMENT_NODE) node = node.parentElement;
  const chain: HTMLElement[] = [];
  let current = node as HTMLElement | null;
  while (current && current !== host) {
    chain.push(current);
    current = current.parentElement;
  }

  const format: SelectionFormat = { mixed: [] };
  for (const element of [...chain].reverse()) {
    const value = elementFormatting(element);
    if (value.bold) format.bold = true;
    if (value.italic) format.italic = true;
    if (value.underline) format.underline = true;
    if (value.strike) format.strike = true;
    if (value.color) format.color = value.color;
    if (value.background) format.background = value.background;
    if (value.size) format.size = value.size;
    if (value.fontFamily) format.fontFamily = value.fontFamily;
  }

  // Sample every styled span the range touches to spot a mixed selection.
  const spans = Array.from(host.querySelectorAll<HTMLElement>('span[style]')).filter((span) =>
    range.intersectsNode(span),
  );
  if (spans.length > 1) {
    const sample = (key: keyof SelectionFormat) =>
      new Set(
        spans.map((span) => {
          const value = elementFormatting(span) as Inherited;
          if (key === 'bold') return Boolean(value.bold);
          return String(value[key as keyof Inherited] ?? '');
        }),
      ).size > 1;
    for (const key of ['size', 'fontFamily', 'color', 'background', 'bold', 'italic'] as const) {
      if (sample(key)) format.mixed.push(key);
    }
  }

  return format;
}

/** Inserts text at the caret without letting foreign HTML into the document. */
export function insertPlainText(text: string): boolean {
  const range = activeRange();
  if (!range || !text) return false;
  try {
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    const next = document.createRange();
    next.setStartAfter(node);
    next.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(next);
    saveRange(next);
    return true;
  } catch {
    return false;
  }
}
