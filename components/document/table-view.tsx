'use client';

import { useState, type CSSProperties } from 'react';
import type { Block } from '@/lib/document/schema';
import { Editable, type PatchFn, type TableSlice } from './block-view';
import { TABLE_VARIANTS, TABLE_VARIANT_LABEL } from '@/lib/document/table-variant';
import {
  deleteColumn,
  deleteRow,
  insertColumn,
  insertRow,
  parseRows,
  spliceRows,
} from '@/lib/document/table';

/**
 * Word-style table editing: insert and remove rows or columns around the cell
 * you are in, toggle the header and total rows, drag column widths, align a
 * column, Tab/Enter between cells and paste a block of rows from a spreadsheet.
 * A sliced table (one that spans a page break) still patches the whole table.
 */
export function TableView({
  block,
  editing,
  onPatch,
  css,
  slice,
}: {
  block: Extract<Block, { type: 'table' }>;
  editing: boolean;
  onPatch: PatchFn;
  css: CSSProperties;
  slice?: TableSlice;
}) {
  const rows = slice ? slice.rows : block.rows;
  const offset = slice ? slice.rowOffset : 0;
  const [active, setActive] = useState({ row: offset, col: 0 });
  const [preview, setPreview] = useState<number[] | null>(null);

  const patch = (fields: Record<string, unknown>) => onPatch(block.id, fields);
  const widths =
    preview ??
    block.colWidths ??
    block.columns.map(() => Math.round((100 / block.columns.length) * 10) / 10);

  const focusCell = (row: number, col: number) => {
    const el = document.querySelector<HTMLElement>(
      `[data-cell="${block.id}:${row}:${col}"] [contenteditable="true"]`,
    );
    if (!el) return;
    el.focus();
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  };

  const addRow = () => {
    const at = offset + active.row + 1;
    patch({ rows: insertRow(block.rows, at, block.columns.length) });
    setActive({ row: Math.min(at, block.rows.length), col: active.col });
  };

  const removeRow = () => {
    const at = offset + active.row;
    patch({ rows: deleteRow(block.rows, at) });
    setActive({ row: Math.max(offset, Math.min(at, block.rows.length - 2)), col: active.col });
  };

  const addColumn = () => {
    const at = active.col + 1;
    const next = insertColumn(block.columns, block.rows, at);
    patch(next);
    setActive({ row: active.row, col: Math.min(at, block.columns.length) });
  };

  const removeColumn = () => {
    const next = deleteColumn(block.columns, block.rows, active.col);
    patch(next);
    setActive({ row: active.row, col: Math.max(0, Math.min(active.col, next.columns.length - 1)) });
  };

  const setAlign = (align: 'left' | 'center' | 'right') => {
    const next = block.columns.map((_, index) => block.align?.[index] ?? 'left');
    next[active.col] = align;
    patch({ align: next });
  };

  const startResize = (event: React.PointerEvent<HTMLSpanElement>, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    const table = event.currentTarget.closest('table');
    if (!table || index >= block.columns.length - 1) return;
    const tableWidth = table.getBoundingClientRect().width || 1;
    const startX = event.clientX;
    const base = [...widths];
    let latest = base;

    const move = (ev: PointerEvent) => {
      const delta = ((ev.clientX - startX) / tableWidth) * 100;
      const left = Math.min(85, Math.max(10, base[index] + delta));
      const right = Math.min(85, Math.max(10, base[index + 1] - delta));
      const next = [...base];
      next[index] = Math.round(left * 10) / 10;
      next[index + 1] = Math.round(right * 10) / 10;
      latest = next;
      setPreview(next);
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setPreview(null);
      if (latest !== base) patch({ colWidths: latest });
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const pasteRows = (event: React.ClipboardEvent<HTMLTableElement>) => {
    if (!editing) return;
    const text = event.clipboardData.getData('text/plain');
    if (!text.includes('\t') && !text.includes('\n')) return;
    event.preventDefault();
    const parsed = parseRows(text, block.columns.length);
    if (parsed.length === 0) return;
    const at = offset + active.row + 1;
    patch({ rows: spliceRows(block.rows, at, parsed) });
  };

  const navigate = (event: React.KeyboardEvent<HTMLTableElement>) => {
    if (!editing || (event.key !== 'Tab' && event.key !== 'Enter')) return;
    const holder = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]');
    if (!holder?.dataset.cell) return;
    event.preventDefault();
    const [, rawRow, rawCol] = holder.dataset.cell.split(':');
    let row = Number(rawRow);
    let col = Number(rawCol);
    if (event.key === 'Tab') {
      col += event.shiftKey ? -1 : 1;
      if (col >= block.columns.length) {
        col = 0;
        row += 1;
      } else if (col < 0) {
        col = block.columns.length - 1;
        row -= 1;
      }
    } else {
      row += 1;
    }
    row = Math.max(offset, Math.min(block.rows.length - 1 + offset, row));
    setActive({ row, col });
    focusCell(row, col);
  };

  return (
    <div style={css}>
      {editing && !slice ? (
        <div
          data-print-hide
          data-no-drag
          contentEditable={false}
          className="doc-table-tools"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button type="button" onClick={addRow} title="Insert a row below the current cell">
            + Row
          </button>
          <button type="button" onClick={removeRow} title="Delete the current row">
            − Row
          </button>
          <button type="button" onClick={addColumn} title="Insert a column after the current cell">
            + Col
          </button>
          <button type="button" onClick={removeColumn} title="Delete the current column">
            − Col
          </button>
          <span className="doc-table-tools__sep" />
          {(['left', 'center', 'right'] as const).map((align) => (
            <button
              key={align}
              type="button"
              aria-pressed={(block.align?.[active.col] ?? 'left') === align}
              onClick={() => setAlign(align)}
              title={`Align column ${align}`}
            >
              {align === 'left' ? 'L' : align === 'center' ? 'C' : 'R'}
            </button>
          ))}
          <span className="doc-table-tools__sep" />
          <label>
            <input
              type="checkbox"
              checked={!block.headerless}
              onChange={(event) => patch({ headerless: !event.target.checked })}
            />
            Header
          </label>
          <label>
            <input
              type="checkbox"
              checked={Boolean(block.totalRow)}
              onChange={(event) => patch({ totalRow: event.target.checked })}
            />
            Total
          </label>
          <span className="doc-table-tools__sep" />
          <label title="Table treatment">
            <select
              value={block.variant ?? 'plain'}
              aria-label="Table style"
              onChange={(event) => patch({ variant: event.target.value })}
            >
              {TABLE_VARIANTS.map((variant) => (
                <option key={variant} value={variant}>
                  {TABLE_VARIANT_LABEL[variant]}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <table
        className="doc-table"
        data-variant={block.variant ?? 'plain'}
        onKeyDownCapture={navigate}
        onPaste={pasteRows}
      >
        {block.colWidths || preview ? (
          <colgroup>
            {block.columns.map((_, index) => (
              <col key={index} style={{ width: `${widths[index]}%` }} />
            ))}
          </colgroup>
        ) : null}
        {!block.headerless ? (
          <thead>
            <tr>
              {block.columns.map((column, index) => (
                <th
                  key={index}
                  data-cell={`${block.id}:h:${index}`}
                  onFocusCapture={() => setActive({ row: offset, col: index })}
                  style={{ textAlign: block.align?.[index] ?? undefined }}
                >
                  <Editable
                    as="span"
                    value={column}
                    editing={editing}
                    placeholder="Column"
                    onChange={(next) => {
                      const columns = [...block.columns];
                      columns[index] = next;
                      patch({ columns });
                    }}
                  />
                  {editing && !slice && index < block.columns.length - 1 ? (
                    <span
                      data-print-hide
                      data-no-drag
                      aria-hidden
                      className="doc-table__grip"
                      onPointerDown={(event) => startResize(event, index)}
                    />
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rows.map((row, rowIndex) => {
            const absolute = offset + rowIndex;
            return (
              <tr
                key={absolute}
                data-total={block.totalRow && absolute === block.rows.length - 1 ? 'true' : 'false'}
              >
                {block.columns.map((_, cellIndex) => (
                  <td
                    key={cellIndex}
                    data-cell={`${block.id}:${absolute}:${cellIndex}`}
                    onFocusCapture={() => setActive({ row: absolute, col: cellIndex })}
                    style={{ textAlign: block.align?.[cellIndex] ?? undefined }}
                  >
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
