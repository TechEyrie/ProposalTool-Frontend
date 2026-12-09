'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AlignCenter, AlignLeft, AlignRight, ImagePlus, Loader2, Maximize2, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import type { Block, CoverBlock, ImageBlock, RichRun } from '@/lib/document/schema';
import { styleToCss } from '@/lib/document/style';
import { TableView } from './table-view';
import {
  commitActiveEditable,
  hasFormatting,
  htmlToRuns,
  insertPlainText,
  readSelectionFormat,
  runsToHtml,
  runsToPlain,
  setActiveEditable,
  stepRunSize,
  wrapSelectionStyle,
} from '@/lib/document/rich';

export type PatchFn = (id: string, patch: Record<string, unknown>) => void;

/** A table that outgrew its page is rendered one row range at a time. */
export type TableSlice = {
  rows: string[][];
  rowOffset: number;
  part: number;
  isLast: boolean;
};

/* ------------------------------------------------------------------ Editable */

/**
 * The editing surface. Plain text is the stored source of truth; inline
 * formatting is stored beside it as runs and rebuilt from the DOM on blur, so
 * what the page prints is what the document holds.
 */
export function Editable({
  value,
  rich,
  onChange,
  editing,
  className,
  as = 'div',
  placeholder,
  multiline = false,
  style,
}: {
  value: string;
  rich?: RichRun[];
  onChange: (value: string, runs?: RichRun[]) => void;
  editing: boolean;
  className?: string;
  as?: 'div' | 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'li' | 'th' | 'dt' | 'dd';
  placeholder?: string;
  multiline?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const focused = useRef(false);

  const read = () => {
    const el = ref.current;
    if (!el) return { text: value, runs: rich };
    const runs = htmlToRuns(el);
    const text = (runs.length > 0 ? runsToPlain(runs) : el.innerText)
      .replace(/\u00a0/g, ' ')
      .replace(/\n+$/, '');
    return { text, runs: hasFormatting(runs) ? runs : undefined };
  };

  const commit = () => {
    const next = read();
    const runsChanged = JSON.stringify(next.runs ?? null) !== JSON.stringify(rich ?? null);
    if (next.text !== value || runsChanged) onChange(next.text, next.runs);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    const html = runsToHtml(rich, value);
    if (el.innerHTML !== html) el.innerHTML = html;
  }, [value, rich]);

  const Tag = as as React.ElementType;

  return (
    <Tag
      ref={ref as never}
      className={className}
      style={style}
      contentEditable={editing}
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      onFocus={() => {
        focused.current = true;
        const el = ref.current;
        if (el) setActiveEditable({ el, commit });
      }}
      onBlur={() => {
        focused.current = false;
        commit();
        // The commit closure stays registered on purpose: formatting applied
        // from the toolbar after the caret left still needs a way to write.
      }}
      onPaste={(event: React.ClipboardEvent<HTMLElement>) => {
        // Only words come in, with the formatting the caret already has. Raw
        // HTML would smuggle styles the document cannot store.
        const text = event.clipboardData.getData('text/plain');
        if (!text) return;
        event.preventDefault();
        if (!insertPlainText(text)) return;
        commit();
      }}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') event.currentTarget.blur();
        if (event.key === 'Enter' && !multiline) {
          event.preventDefault();
          event.currentTarget.blur();
        }

        const mod = event.metaKey || event.ctrlKey;
        if (!mod || !event.shiftKey) return;
        const grow = event.key === '.' || event.key === '>';
        const shrink = event.key === ',' || event.key === '<';
        if (grow || shrink) {
          event.preventDefault();
          const format = readSelectionFormat();
          const next = stepRunSize(format?.size, grow ? 1 : -1);
          if (wrapSelectionStyle({ 'font-size': `${next}pt` })) commitActiveEditable();
          commit();
          return;
        }
        if (event.key.toLowerCase() === 'h') {
          event.preventDefault();
          if (wrapSelectionStyle({ 'background-color': '#fdf1cc' })) commitActiveEditable();
          commit();
        }
      }}
    />
  );
}

/* ------------------------------------------------------------------ Shape */

/**
 * Shapes are SVG in a 0–100 box stretched to the frame, so they stay sharp in
 * print and the PDF clone carries them without a raster round-trip.
 */
function ShapeView({
  block,
  editing,
  onPatch,
  css,
}: {
  block: Extract<Block, { type: 'shape' }>;
  editing: boolean;
  onPatch: PatchFn;
  css: CSSProperties;
}) {
  const stroke = block.stroke ?? '#b4432e';
  const strokeWidth = block.strokeWidth ?? 0.8;
  const fill = block.fill ?? '#f2ece3';
  const inset = strokeWidth / 2;
  const span = 100 - strokeWidth;

  return (
    <div className="doc-shape" style={{ ...css, opacity: block.opacity ?? 1 }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {block.kind === 'rect' ? (
          <rect
            x={inset}
            y={inset}
            width={span}
            height={span}
            rx={block.radius ?? 0}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {block.kind === 'ellipse' ? (
          <ellipse
            cx={50}
            cy={50}
            rx={50 - inset}
            ry={50 - inset}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {block.kind === 'triangle' ? (
          <polygon
            points={`50,${inset + 1} ${span},${span} ${inset},${span}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {block.kind === 'line' || block.kind === 'arrow' ? (
          <g stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" vectorEffect="non-scaling-stroke">
            <line x1={2} y1={50} x2={block.kind === 'arrow' ? 90 : 98} y2={50} />
            {block.kind === 'arrow' ? <polygon points="98,50 86,43 86,57" fill={stroke} stroke="none" /> : null}
          </g>
        ) : null}
      </svg>
      {editing || block.label ? (
        <Editable
          className="doc-shape__label"
          value={block.label ?? ''}
          editing={editing}
          placeholder={editing ? 'Label' : ''}
          onChange={(label) => onPatch(block.id, { label })}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Blocks */

export function BlockView({
  block,
  editing,
  onPatch,
  onUploadImage,
  onOpenImageLibrary,
  variant,
  slice,
  fillHeight,
}: {
  block: Block;
  editing: boolean;
  onPatch: PatchFn;
  onUploadImage?: (blockId: string, file: File) => Promise<void>;
  onOpenImageLibrary?: () => void;
  /** The theme's cover treatment, when it has one (noir). */
  variant?: 'noir';
  slice?: TableSlice;
  /** A canvas frame with a height: media fills it instead of sitting in it. */
  fillHeight?: boolean;
}) {
  const patch = (fields: Record<string, unknown>) => onPatch(block.id, fields);
  const css = styleToCss(block.style);

  switch (block.type) {
    case 'cover':
      if (variant === 'noir') {
        return <NoirCover block={block} editing={editing} onPatch={onPatch} />;
      }
      return (
        <div className="doc-cover" style={css}>
          <div>
            {block.logo ? (
              <img className="doc-cover__logo doc-cover__logo--paper" src={block.logo} alt="Studio mark" />
            ) : null}
            <div className="doc-cover__rule" />
            <p className="doc-cover__eyebrow">Proposal</p>
            <Editable
              as="h1"
              className="doc-cover__title"
              value={block.title}
              editing={editing}
              placeholder="Proposal title"
              onChange={(title) => patch({ title })}
            />
            <Editable
              as="p"
              className="doc-cover__subtitle"
              value={block.subtitle ?? ''}
              editing={editing}
              placeholder="Prepared for…"
              onChange={(subtitle) => patch({ subtitle })}
            />
          </div>
          <div className="doc-cover__meta">
            {(block.meta && block.meta.length > 0 ? block.meta : ['']).map((item, index) => (
              <Editable
                key={index}
                as="span"
                value={item}
                editing={editing}
                placeholder="Detail"
                onChange={(next) => {
                  const meta = [...(block.meta ?? [''])] ;
                  meta[index] = next;
                  patch({ meta });
                }}
              />
            ))}
          </div>
        </div>
      );

    case 'heading': {
      const Tag = (block.level === 1 ? 'h1' : block.level === 3 ? 'h3' : 'h2') as 'h1' | 'h2' | 'h3';
      const cls = block.level === 1 ? 'doc-h1' : block.level === 3 ? 'doc-h3' : 'doc-h2';
      return (
        <Editable
          as={Tag}
          className={cls}
          style={css}
          value={block.text}
          rich={block.rich}
          editing={editing}
          placeholder="Section heading"
          onChange={(text, rich) => patch({ text, rich })}
        />
      );
    }

    case 'paragraph':
      return (
        <Editable
          as="p"
          multiline
          className={block.style?.size === 'l' ? 'doc-p doc-p--l' : 'doc-p'}
          style={css}
          value={block.text}
          rich={block.rich}
          editing={editing}
          placeholder="Write something…"
          onChange={(text, rich) => patch({ text, rich })}
        />
      );

    case 'list':
      return (
        <ul className="doc-list" data-ordered={block.ordered ? 'true' : 'false'} style={css}>
          {block.items.map((item, index) => (
            <Editable
              key={index}
              as="li"
              value={item}
              editing={editing}
              placeholder="List item"
              onChange={(next) => {
                const items = [...block.items];
                items[index] = next;
                patch({ items });
              }}
            />
          ))}
        </ul>
      );

    case 'callout':
      return (
        <div className="doc-callout" style={css}>
          <Editable
            className="doc-callout__title"
            value={block.title ?? ''}
            editing={editing}
            placeholder="Label"
            onChange={(title) => patch({ title })}
          />
          <Editable
            as="p"
            multiline
            className="doc-p"
            value={block.text}
            rich={block.rich}
            editing={editing}
            placeholder="A note worth pulling out…"
            onChange={(text, rich) => patch({ text, rich })}
          />
        </div>
      );

    case 'table': {
      return (
        <TableView
          block={block}
          editing={editing}
          onPatch={onPatch}
          css={css}
          slice={slice}
        />
      );
    }

    case 'columns':
      return (
        <div className="doc-columns" style={css}>
          {block.columns.map((column, index) => (
            <div key={index}>
              <Editable
                className="doc-columns__title"
                value={column.title ?? ''}
                editing={editing}
                placeholder="Label"
                onChange={(title) => {
                  const columns = block.columns.map((c) => ({ ...c }));
                  columns[index].title = title;
                  patch({ columns });
                }}
              />
              <Editable
                as="p"
                multiline
                className="doc-columns__body"
                value={column.body}
                editing={editing}
                placeholder="Body"
                onChange={(body) => {
                  const columns = block.columns.map((c) => ({ ...c }));
                  columns[index].body = body;
                  patch({ columns });
                }}
              />
            </div>
          ))}
        </div>
      );

    case 'image':
      return (
        <ImageBlockView
          block={block}
          editing={editing}
          onPatch={onPatch}
          onUploadImage={onUploadImage}
          onOpenLibrary={onOpenImageLibrary}
          fillHeight={fillHeight}
        />
      );

    case 'quote':
      return (
        <blockquote className="doc-quote" style={css}>
          <Editable
            as="p"
            multiline
            value={block.text}
            rich={block.rich}
            editing={editing}
            placeholder="A line worth quoting"
            onChange={(text, rich) => patch({ text, rich })}
          />
          <Editable
            className="doc-quote__by"
            value={block.attribution ?? ''}
            editing={editing}
            placeholder="Attribution"
            onChange={(attribution) => patch({ attribution })}
          />
        </blockquote>
      );

    case 'signature':
      return (
        <div className="doc-sig" style={css}>
          <div className="doc-sig__field">
            <div className="doc-sig__line" />
            <Editable
              className="doc-sig__name"
              value={block.name}
              editing={editing}
              placeholder="Name"
              onChange={(name) => patch({ name })}
            />
            <Editable
              className="doc-sig__meta"
              value={block.role ?? ''}
              editing={editing}
              placeholder="Role"
              onChange={(role) => patch({ role })}
            />
          </div>
          <div className="doc-sig__field">
            <div className="doc-sig__line" />
            <Editable
              className="doc-sig__meta"
              value={block.dateLabel ?? ''}
              editing={editing}
              placeholder="Date accepted"
              onChange={(dateLabel) => patch({ dateLabel })}
            />
          </div>
        </div>
      );

    case 'terms':
      return (
        <div className="doc-terms" style={css}>
          <Editable
            className="doc-terms__heading"
            value={block.heading ?? 'Terms'}
            editing={editing}
            placeholder="Terms"
            onChange={(heading) => patch({ heading })}
          />
          <Editable
            as="p"
            multiline
            className="doc-terms__text"
            value={block.text}
            rich={block.rich}
            editing={editing}
            placeholder="Terms…"
            onChange={(text, rich) => patch({ text, rich })}
          />
        </div>
      );

    case 'shape':
      return <ShapeView block={block} editing={editing} onPatch={onPatch} css={css} />;

    case 'pagebreak':
      // A break is page furniture, not content: DocPages draws its handle
      // between the page cards.
      return null;

    default:
      return null;
  }
}

/* ------------------------------------------------------------------ Image */

function ImageBlockView({
  block,
  editing,
  onPatch,
  onUploadImage,
  onOpenLibrary,
  fillHeight,
}: {
  block: ImageBlock;
  editing: boolean;
  onPatch: PatchFn;
  onUploadImage?: (blockId: string, file: File) => Promise<void>;
  onOpenLibrary?: () => void;
  fillHeight?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const style = block.style ?? {};
  const width = style.width ?? 100;
  const align = style.align ?? 'left';

  async function pick(file: File | undefined) {
    if (!file || !onUploadImage) return;
    setError('');
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setError('Use a PNG, JPEG, WebP or GIF image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Images must be 8 MB or smaller.');
      return;
    }
    setBusy(true);
    try {
      await onUploadImage(block.id, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That image could not be uploaded.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const patchStyle = (next: Record<string, unknown>) =>
    onPatch(block.id, { style: { ...style, ...next } });

  const imageStyle: CSSProperties = {
    width: '100%',
    height: fillHeight ? '100%' : undefined,
    objectPosition: block.position ?? '50% 50%',
    objectFit: block.fit ?? 'cover',
    borderRadius: block.rounded ? '3mm' : undefined,
    boxShadow: block.shadow ? '0 6mm 14mm -8mm rgba(0,0,0,0.45)' : undefined,
  };

  // Dragging the image edge resizes it in the flow, like a word processor.
  const startWidthDrag = (event: React.PointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const host = event.currentTarget.closest<HTMLElement>('[data-image-frame]')?.parentElement;
    const available = host?.getBoundingClientRect().width || 1;
    const startX = event.clientX;
    const base = width;

    const move = (ev: PointerEvent) => {
      const next = Math.max(20, Math.min(100, base + ((ev.clientX - startX) / available) * 100));
      patchStyle({ width: Math.round(next) });
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div style={styleToCss({ ...style, width: undefined, align: undefined })}>
      <div
        data-image-frame=""
        className="doc-image-wrap"
        style={{
          width: `${width}%`,
          marginLeft: align === 'center' || align === 'right' ? 'auto' : undefined,
          marginRight: align === 'center' ? 'auto' : undefined,
        }}
      >
        {block.url ? (
          <img className="doc-image" src={block.url} alt={block.alt ?? ''} style={imageStyle} />
        ) : (
          <div className="doc-image--placeholder" style={{ width: '100%' }}>
            {busy ? 'Uploading…' : 'No image yet'}
          </div>
        )}
        {editing ? (
          <span
            data-print-hide
            data-no-drag
            aria-hidden
            title="Drag to resize the image"
            className="doc-image__handle"
            onPointerDown={startWidthDrag}
          />
        ) : null}
      </div>

      <div
        data-print-hide
        className="mt-1.5 flex flex-wrap items-center gap-1.5"
        contentEditable={false}
      >
        {editing && onUploadImage ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(event) => pick(event.target.files?.[0])}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-[4pt] border border-[#e2dbcf] bg-[#fffdf8] px-2 py-1 text-[12px] font-medium text-[#4b453d] hover:border-[var(--doc-accent)]/50 disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-3 animate-spin" /> : <ImagePlus className="size-3" />}
              {block.url ? 'Replace' : 'Upload'}
            </button>

            {onOpenLibrary ? (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-1 rounded-[4pt] border border-[#e2dbcf] bg-[#fffdf8] px-2 py-1 text-[12px] font-medium text-[#4b453d] hover:border-[var(--doc-accent)]/50"
              >
                Library
              </button>
            ) : null}

            <span className="mx-1 h-4 w-px bg-[#e2dbcf]" />

            <IconToggle
              label="Align left"
              active={align === 'left'}
              onClick={() => patchStyle({ align: 'left' })}
            >
              <AlignLeft className="size-3" />
            </IconToggle>
            <IconToggle
              label="Centre"
              active={align === 'center'}
              onClick={() => patchStyle({ align: 'center' })}
            >
              <AlignCenter className="size-3" />
            </IconToggle>
            <IconToggle
              label="Align right"
              active={align === 'right'}
              onClick={() => patchStyle({ align: 'right' })}
            >
              <AlignRight className="size-3" />
            </IconToggle>

            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={width}
              aria-label="Image width"
              onChange={(event) => patchStyle({ width: Number(event.target.value) })}
              className="h-1 w-20 cursor-pointer accent-[var(--doc-accent)]"
            />
            <span className="w-8 text-[10px] tabular-nums text-[#8a8275]">{width}%</span>

            <select
              value={block.fit ?? 'cover'}
              onChange={(event) => onPatch(block.id, { fit: event.target.value })}
              aria-label="Image fit"
              title="Fill crops to the frame; fit shows the whole image"
              className="rounded-[4px] border border-[#e2dbcf] bg-white/80 px-1 py-0.5 text-[12px]"
            >
              <option value="cover">Fill</option>
              <option value="contain">Fit</option>
            </select>

            <input
              value={block.alt ?? ''}
              onChange={(event) => onPatch(block.id, { alt: event.target.value })}
              placeholder="Alt text"
              aria-label="Image alt text"
              className="min-w-[92px] flex-1 rounded-[4px] border border-[#e2dbcf] bg-white/80 px-1.5 py-0.5 text-[12px]"
            />

            <select
              value={block.position ?? '50% 50%'}
              onChange={(event) => onPatch(block.id, { position: event.target.value })}
              aria-label="Image focal point"
              className="rounded-[4px] border border-[#e2dbcf] bg-white/80 px-1 py-0.5 text-[12px]"
            >
              <option value="50% 50%">Centre</option>
              <option value="50% 20%">Top</option>
              <option value="50% 80%">Bottom</option>
              <option value="20% 50%">Left</option>
              <option value="80% 50%">Right</option>
            </select>

            <IconToggle
              label="Rounded corners"
              active={Boolean(block.rounded)}
              onClick={() => onPatch(block.id, { rounded: !block.rounded })}
            >
              <Maximize2 className="size-3" />
            </IconToggle>

            {block.url ? (
              <button
                type="button"
                onClick={() => onPatch(block.id, { url: '' })}
                className="ml-auto inline-flex items-center gap-1 text-[12px] text-[#8a8275] hover:text-[#a8432f]"
              >
                <Trash2 className="size-3" /> Remove
              </button>
            ) : null}
          </>
        ) : null}
        {error ? <span className="text-[12px] text-[#a8432f]">{error}</span> : null}
      </div>

      {block.caption || editing ? (
        <Editable
          className="doc-image__caption"
          value={block.caption ?? ''}
          editing={editing}
          placeholder="Caption"
          onChange={(caption) => onPatch(block.id, { caption })}
        />
      ) : null}
    </div>
  );
}

function IconToggle({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'rounded-[4px] border px-1 py-1 transition',
        active
          ? 'border-[#17181b] bg-[#17181b] text-white'
          : 'border-[#e2dbcf] bg-[#fffdf8] text-[#6b645a] hover:border-[#b9ad9c]',
      )}
    >
      {children}
    </button>
  );
}

/**
 * The dark cover from the studio's proposal: mark and date up top, oversized
 * title across a hairline, the pink-ruled tagline, dotted grid, meta pairs and
 * the diagonal gradient bands. Every string is editable in place.
 */
function NoirCover({
  block,
  editing,
  onPatch,
}: {
  block: CoverBlock;
  editing: boolean;
  onPatch: PatchFn;
}) {
  const patch = (fields: Record<string, unknown>) => onPatch(block.id, fields);
  const lines = (block.subtitle ?? '').split('\n');
  const pairs = (block.meta ?? []).map((item) => {
    const split = item.indexOf(':');
    return split > 0
      ? { label: `${item.slice(0, split)}:`, value: item.slice(split + 1).trim() }
      : { label: '', value: item };
  });

  return (
    <div className="doc-cover doc-cover--noir">
      <div className="doc-cover__art" aria-hidden>
        <span className="doc-cover__band doc-cover__band--a" />
        <span className="doc-cover__band doc-cover__band--b" />
        <span className="doc-cover__glow" />
      </div>

      <div className="doc-cover__noir-head">
        {block.logo ? (
          <img className="doc-cover__logo" src={block.logo} alt="Studio mark" />
        ) : (
          <span className="doc-cover__logo doc-cover__logo--empty" aria-hidden />
        )}
        <Editable
          className="doc-cover__date"
          value={block.date ?? ''}
          editing={editing}
          placeholder="Date"
          onChange={(date) => patch({ date })}
        />
      </div>

      <Editable
        as="h1"
        className="doc-cover__display"
        value={block.title}
        editing={editing}
        placeholder="Client or project"
        onChange={(title) => patch({ title })}
      />

      <span className="doc-cover__hairline doc-cover__hairline--top" aria-hidden />
      <span className="doc-cover__spine" aria-hidden />

      <div className="doc-cover__tagline">
        <span className="doc-cover__tagline-bar" aria-hidden />
        <div>
          {lines.map((line, index) => (
            <Editable
              key={index}
              className="doc-cover__tagline-line"
              value={line}
              editing={editing}
              placeholder="What this is"
              onChange={(next) => {
                const nextLines = [...lines];
                nextLines[index] = next;
                patch({ subtitle: nextLines.join('\n') });
              }}
            />
          ))}
        </div>
      </div>

      <span className="doc-cover__hairline doc-cover__hairline--mid" aria-hidden />

      <Editable
        className="doc-cover__kicker"
        value={block.kicker ?? ''}
        editing={editing}
        placeholder="Commercial proposal"
        onChange={(kicker) => patch({ kicker })}
      />

      <span className="doc-cover__dots" aria-hidden />
      <span className="doc-cover__hairline doc-cover__hairline--meta" aria-hidden />

      <dl className="doc-cover__pairs">
        {pairs.map((pair, index) => (
          <div key={index} className="doc-cover__pair">
            {pair.label ? (
              <Editable
                as="dt"
                className="doc-cover__pair-label"
                value={pair.label}
                editing={editing}
                placeholder="Label"
                onChange={(label) => {
                  const meta = [...(block.meta ?? [])];
                  meta[index] = `${label.replace(/:$/, '')}: ${pair.value}`;
                  patch({ meta });
                }}
              />
            ) : null}
            <Editable
              as="dd"
              className="doc-cover__pair-value"
              value={pair.value}
              editing={editing}
              placeholder="Value"
              onChange={(value) => {
                const meta = [...(block.meta ?? [])];
                meta[index] = pair.label ? `${pair.label.replace(/:$/, '')}: ${value}` : value;
                patch({ meta });
              }}
            />
          </div>
        ))}
      </dl>

      <span className="doc-cover__hairline doc-cover__hairline--foot" aria-hidden />
    </div>
  );
}
