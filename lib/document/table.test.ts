import { describe, expect, it } from 'vitest';
import { deleteColumn, deleteRow, insertColumn, insertRow, parseRows, spliceRows } from './table';

describe('table rows', () => {
  it('inserts a blank row at the requested position', () => {
    expect(insertRow([['a'], ['b']], 1, 2)).toEqual([['a'], ['', ''], ['b']]);
  });

  it('clamps an out-of-range insert to the end', () => {
    expect(insertRow([['a']], 99, 1)).toEqual([['a'], ['']]);
  });

  it('deletes the row at the index', () => {
    expect(deleteRow([['a'], ['b'], ['c']], 1)).toEqual([['a'], ['c']]);
  });

  it('never deletes the last row', () => {
    const rows = [['only']];
    expect(deleteRow(rows, 0)).toBe(rows);
  });

  it('splices pasted rows in and caps the table', () => {
    const rows = Array.from({ length: 59 }, (_, index) => [String(index)]);
    const next = spliceRows(rows, 1, [['x'], ['y']]);
    expect(next).toHaveLength(60);
    expect(next[1]).toEqual(['x']);
  });
});

describe('table columns', () => {
  it('inserts a labelled column on every row', () => {
    const next = insertColumn(['A', 'B'], [['1', '2']], 1, 'Cost');
    expect(next.columns).toEqual(['A', 'Cost', 'B']);
    expect(next.rows).toEqual([['1', '', '2']]);
  });

  it('deletes a column and its cells', () => {
    const next = deleteColumn(['A', 'B', 'C'], [['1', '2', '3']], 2);
    expect(next.columns).toEqual(['A', 'B']);
    expect(next.rows).toEqual([['1', '2']]);
  });

  it('keeps at least two columns', () => {
    const columns = ['A', 'B'];
    const next = deleteColumn(columns, [['1', '2']], 0);
    expect(next.columns).toBe(columns);
  });
});

describe('parseRows', () => {
  it('reads tab-separated rows and drops blank lines', () => {
    expect(parseRows('A\tB\n\nC\tD\n', 2)).toEqual([['A', 'B'], ['C', 'D']]);
  });

  it('clips extra cells to the table width', () => {
    expect(parseRows('A\tB\tC', 2)).toEqual([['A', 'B']]);
  });
});
