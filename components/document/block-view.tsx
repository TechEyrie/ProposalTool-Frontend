'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import type { Block, CoverBlock, ImageBlock } from '@/lib/document/schema';

export type PatchFn = (id: string, patch: Record<string, unknown>) => void;

/** A table that outgrew its page is rendered one row range at a time. */
export type TableSlice = {
  rows: string[][];
  rowOffset: number;
  part: number;
  isLast: boolean;
};

/* ------------------------------------------------------------------ Editable */

export function Editable({
  value,
  onChange,
  editing,
  className,
  as = 'div',
  placeholder,
  multiline = false,
}: {
  value: string;
  onChange: (value: string) => void;
  editing: boolean;
  className?: string;
  as?: 'div' | 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'li' | 'th' | 'dt' | 'dd';
  placeholder?: string;
  multiline?: boolean;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const focused = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    if (el.innerText !== value) el.innerText = value;
  }, [value]);

  const Tag = as as React.ElementType;

  return (
    <Tag
      ref={ref as never}
      className={className}
      contentEditable={editing}
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(event: React.FocusEvent<HTMLElement>) => {
        focused.current = false;
        const next = event.currentTarget.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '');
        if (next !== value) onChange(next);
      }}
      onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Escape') event.currentTarget.blur();
        if (event.key === 'Enter' && !multiline) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

/* ------------------------------------------------------------------ Blocks */

export function BlockView({
  block,
  editing,
  onPatch,
  onUploadImage,
  variant,
  slice,
}: {
  block: Block;
  editing: boolean;
  onPatch: PatchFn;
  onUploadImage?: (blockId: string, file: File) => Promise<void>;
  /** The theme's cover treatment, when it has one (noir). */
  variant?: 'noir';
  slice?: TableSlice;
}) {
  const patch = (fields: Record<string, unknown>) => onPatch(block.id, fields);

  switch (block.type) {
    case 'cover':
      if (variant === 'noir') {
        return <NoirCover block={block} editing={editing} onPatch={onPatch} />;
      }
      return (
        <div className="doc-cover">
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
                  const meta = [...(block.meta ?? [''])];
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
          value={block.text}
          editing={editing}
          placeholder="Section heading"
          onChange={(text) => patch({ text })}
        />
      );
    }

    case 'paragraph':
      return (
        <Editable
          as="p"
          multiline
          className={block.style?.size === 'l' ? 'doc-p doc-p--l' : 'doc-p'}
          value={block.text}
          editing={editing}
          placeholder="Write something…"
          onChange={(text) => patch({ text })}
        />
      );

    case 'list':
      return (
        <ul className="doc-list" data-ordered={block.ordered ? 'true' : 'false'}>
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
        <div className="doc-callout">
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
            editing={editing}
            placeholder="A note worth pulling out…"
            onChange={(text) => patch({ text })}
          />
        </div>
      );

    case 'table': {
      // Slices render a row range but still patch the whole table's rows, so
      // editing a table continues to work across a page break.
      const rows = slice ? slice.rows : block.rows;
      const offset = slice ? slice.rowOffset : 0;
      return (
        <div>
          <table className="doc-table">
            <thead>
              <tr>
                {block.columns.map((column, index) => (
                  <Editable
                    key={index}
                    as="th"
                    value={column}
                    editing={editing}
                    placeholder="Column"
                    onChange={(next) => {
                      const columns = [...block.columns];
                      columns[index] = next;
                      patch({ columns });
                    }}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => {
                const absolute = offset + rowIndex;
                return (
                <tr
                  key={absolute}
                  data-total={block.totalRow && absolute === block.rows.length - 1 ? 'true' : 'false'}
                >
                  {block.columns.map((_, cellIndex) => (
                    <td key={cellIndex}>
                      <Editable
                        as="span"
                        value={row[cellIndex] ?? ''}
                        editing={editing}
                        placeholder="—"
                        onChange={(next) => {
                          const nextRows = block.rows.map((r) => [...r]);
                          nextRows[absolute][cellIndex] = next;
                          patch({ rows: nextRows });
                        }}
                      />
                    </td>
                  ))}
                </tr>
                );
              })}
            </tbody>
          </table>
          {block.caption && (!slice || slice.isLast) ? (
            <Editable
              className="doc-table__caption"
              value={block.caption}
              editing={editing}
              placeholder="Caption"
              onChange={(caption) => patch({ caption })}
            />
          ) : null}
        </div>
      );
    }

    case 'columns':
      return (
        <div className="doc-columns">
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
      return <ImageBlockView block={block} editing={editing} onPatch={onPatch} onUploadImage={onUploadImage} />;

    case 'quote':
      return (
        <blockquote className="doc-quote">
          <Editable
            as="p"
            multiline
            value={block.text}
            editing={editing}
            placeholder="A line worth quoting"
            onChange={(text) => patch({ text })}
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
        <div className="doc-sig">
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
        <div className="doc-terms">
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
            editing={editing}
            placeholder="Terms…"
            onChange={(text) => patch({ text })}
          />
        </div>
      );

    case 'pagebreak':
      return null;

    default:
      return null;
  }
}

function ImageBlockView({
  block,
  editing,
  onPatch,
  onUploadImage,
}: {
  block: ImageBlock;
  editing: boolean;
  onPatch: PatchFn;
  onUploadImage?: (blockId: string, file: File) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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

  return (
    <div>
      {block.url ? (
        <img className="doc-image" src={block.url} alt={block.alt ?? ''} />
      ) : (
        <div className="doc-image--placeholder">
          {busy ? 'Uploading…' : 'No image yet'}
        </div>
      )}

      <div
        data-print-hide
        className="mt-1.5 flex flex-wrap items-center gap-2"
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
              className="inline-flex items-center gap-1 rounded-[4pt] border border-[#e2dbcf] bg-[#fffdf8] px-2 py-1 text-[10.5px] font-medium text-[#4b453d] hover:border-[var(--doc-accent)]/50 disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-3 animate-spin" /> : <ImagePlus className="size-3" />}
              {block.url ? 'Replace image' : 'Upload image'}
            </button>
            {block.url ? (
              <button
                type="button"
                onClick={() => onPatch(block.id, { url: '' })}
                className="text-[10.5px] text-[#8a8275] hover:text-[#a8432f]"
              >
                Remove
              </button>
            ) : null}
          </>
        ) : null}
        {error ? <span className="text-[10.5px] text-[#a8432f]">{error}</span> : null}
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
