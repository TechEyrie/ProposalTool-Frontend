/**
 * Table edits as pure functions, so row and column changes can be reasoned
 * about (and tested) without the DOM. Rows are normalised to the column count.
 */
export function insertRow(rows: string[][], at: number, columns: number): string[][] {
  const index = Math.max(0, Math.min(rows.length, at));
  const next = rows.map((row) => [...row]);
  next.splice(index, 0, Array.from({ length: Math.max(1, columns) }, () => ''));
  return next;
}

export function deleteRow(rows: string[][], at: number): string[][] {
  if (rows.length <= 1) return rows;
  const index = Math.max(0, Math.min(rows.length - 1, at));
  return rows.filter((_, rowIndex) => rowIndex !== index);
}

export function insertColumn(
  columns: string[],
  rows: string[][],
  at: number,
  label = 'New column',
): { columns: string[]; rows: string[][] } {
  const index = Math.max(0, Math.min(columns.length, at));
  const nextColumns = [...columns];
  nextColumns.splice(index, 0, label);
  const nextRows = rows.map((row) => {
    const copy = [...row];
    copy.splice(index, 0, '');
    return copy;
  });
  return { columns: nextColumns, rows: nextRows };
}

export function deleteColumn(
  columns: string[],
  rows: string[][],
  at: number,
): { columns: string[]; rows: string[][] } {
  if (columns.length <= 2) return { columns, rows };
  const index = Math.max(0, Math.min(columns.length - 1, at));
  return {
    columns: columns.filter((_, columnIndex) => columnIndex !== index),
    rows: rows.map((row) => row.filter((_, columnIndex) => columnIndex !== index)),
  };
}

/** Pasting TSV/CSV-ish rows: tab-separated, clipped to the column count. */
export function parseRows(text: string, columns: number, maxRows = 60): string[][] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .slice(0, maxRows)
    .map((line) => line.split('\t').slice(0, Math.max(1, columns)));
}

export function spliceRows(rows: string[][], at: number, incoming: string[][]): string[][] {
  const index = Math.max(0, Math.min(rows.length, at));
  return [...rows.slice(0, index), ...incoming, ...rows.slice(index)].slice(0, 60);
}
