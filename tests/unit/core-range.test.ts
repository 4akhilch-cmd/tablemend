import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../src/core/commands';
import { commit, createHistory, redo, undo } from '../../src/core/history';
import {
  clampRange,
  formatRangeTsv,
  isCellInRange,
  isSingleCell,
  normalizeRange,
  rangeCellCount,
  rangeEdges,
  selectionSummary,
  singleCellRange,
} from '../../src/core/range';
import { sampleTable } from '../../src/core/sample';
import type { CellValue, Command, Field, Table, TableRecord } from '../../src/core/types';

function makePrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomInt(next: () => number, maxExclusive: number): number {
  return Math.floor(next() * maxExclusive);
}

function makeBlankRecord(fields: readonly Field[], id: string): TableRecord {
  const values: Record<string, CellValue> = {};
  for (const field of fields) {
    values[field.id] = field.type === 'select' ? (field.options?.[0]?.id ?? null) : null;
  }
  return { id, values };
}

function buildRandomBatch(next: () => number, table: Table, seq: number): Command {
  const subCommands: Command[] = [];
  if (table.records.length > 0) {
    const rec = table.records[randomInt(next, table.records.length)]!;
    subCommands.push({
      type: 'setCells',
      label: 'edit',
      changes: [{ recordId: rec.id, fieldId: 'job', value: `Batch-${String(seq)}` }],
    });
  }
  const inserted = makeBlankRecord(table.fields, `batch-rec-${String(seq)}`);
  subCommands.push({
    type: 'insertRecords',
    label: 'insert',
    items: [{ index: table.records.length, record: inserted }],
  });
  if (next() < 0.4 && table.records.length > 1) {
    const drop = table.records[randomInt(next, table.records.length)]!;
    subCommands.push({
      type: 'removeRecords',
      label: 'remove',
      recordIds: [drop.id],
    });
  }
  return { type: 'batch', label: `batch-${String(seq)}`, commands: subCommands };
}

describe('core/range', () => {
  it('normalizes reversed ranges, clamps bounds, and computes counts and edges', () => {
    const rev = { anchor: { row: 4, col: 3 }, focus: { row: 1, col: 1 } };
    expect(normalizeRange(rev)).toEqual({ top: 1, bottom: 4, left: 1, right: 3 });
    expect(isSingleCell(rev)).toBe(false);
    expect(isSingleCell(singleCellRange(2, 2))).toBe(true);
    expect(rangeCellCount(rev)).toBe(12);
    expect(isCellInRange(rev, 1, 1)).toBe(true);
    expect(isCellInRange(rev, 4, 3)).toBe(true);
    expect(isCellInRange(rev, 0, 1)).toBe(false);
    expect(isCellInRange(rev, 2, 4)).toBe(false);

    expect(rangeEdges(rev, 1, 1)).toEqual({ top: true, bottom: false, left: true, right: false });
    expect(rangeEdges(rev, 4, 3)).toEqual({ top: false, bottom: true, left: false, right: true });
    expect(rangeEdges(rev, 2, 2)).toEqual({ top: false, bottom: false, left: false, right: false });

    const clamped = clampRange({ anchor: { row: -2, col: 10 }, focus: { row: 99, col: -1 } }, 5, 4);
    expect(clamped).toEqual({ anchor: { row: 0, col: 3 }, focus: { row: 4, col: 0 } });
    expect(clampRange(rev, 0, 0)).toEqual({
      anchor: { row: 0, col: 0 },
      focus: { row: 0, col: 0 },
    });
  });

  it('formats a selected range as tab-separated text', () => {
    const table = sampleTable();
    const tsv = formatRangeTsv(table.fields, table.records, {
      anchor: { row: 0, col: 0 },
      focus: { row: 1, col: 1 },
    });
    const lines = tsv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('\t');
    expect(lines[0]?.split('\t')[0]).toBe(table.records[0]?.values['job']);
    expect(lines[1]?.split('\t')[0]).toBe(table.records[1]?.values['job']);
  });

  it('computes selectionSummary only when more than one cell of a number column is selected', () => {
    const fields: readonly Field[] = [
      { id: 'job', name: 'Job', type: 'text' },
      { id: 'hours', name: 'Hours', type: 'number' },
    ];
    const records: readonly TableRecord[] = [
      { id: 'r1', values: { job: 'A', hours: 1.5 } },
      { id: 'r2', values: { job: 'B', hours: 2.25 } },
      { id: 'r3', values: { job: 'C', hours: null } },
      { id: 'r4', values: { job: 'D', hours: 8.75 } },
    ];

    expect(selectionSummary(fields, records, singleCellRange(0, 1))).toBeNull();
    expect(
      selectionSummary(fields, records, { anchor: { row: 0, col: 0 }, focus: { row: 2, col: 0 } }),
    ).toBeNull();
    expect(
      selectionSummary(fields, records, { anchor: { row: 0, col: 0 }, focus: { row: 0, col: 1 } }),
    ).toBeNull();
    expect(
      selectionSummary(fields, records, { anchor: { row: 0, col: 1 }, focus: { row: 3, col: 1 } }),
    ).toEqual({ count: 4, sum: 12.5 });
    expect(
      selectionSummary(fields, records, { anchor: { row: 0, col: 0 }, focus: { row: 1, col: 1 } }),
    ).toEqual({ count: 4, sum: 3.75 });
  });
});

describe('ranges that reach past the table', () => {
  const { fields, records } = sampleTable();
  const wide = { anchor: { row: 13, col: 4 }, focus: { row: 15, col: 6 } };

  it('copies only what exists', () => {
    expect(formatRangeTsv(fields, records, wide)).toBe('30 Jan 2027\t\t');
  });

  it('has nothing to add up without rows, columns or numbers', () => {
    expect(selectionSummary(fields, [], wide)).toBeNull();
    expect(selectionSummary([], records, wide)).toBeNull();
    expect(selectionSummary(fields, records, wide)).toBeNull();
  });

  it('skips missing rows when adding up', () => {
    const hours: readonly Field[] = [{ id: 'h', name: 'Hours', type: 'number' }];
    const rows = [{ id: 'a', values: { h: 2 } }];
    const past = { anchor: { row: 0, col: 0 }, focus: { row: 2, col: 0 } };
    expect(selectionSummary(hours, rows, past)?.sum).toBe(2);
  });
});

describe('batch command', () => {
  it('applies edit + insert as one undo step and restores exact original table', () => {
    const start = sampleTable();
    let history = createHistory(start);
    const added = makeBlankRecord(start.fields, 'new-1');
    const batch: Command = {
      type: 'batch',
      label: 'Paste 2 cells',
      commands: [
        {
          type: 'setCells',
          label: 'Edit',
          changes: [{ recordId: start.records[0]!.id, fieldId: 'job', value: 'Edited job' }],
        },
        {
          type: 'insertRecords',
          label: 'Add',
          items: [{ index: start.records.length, record: added }],
        },
      ],
    };

    history = commit(history, batch);
    expect(history.table.records).toHaveLength(start.records.length + 1);
    expect(history.table.records[0]?.values['job']).toBe('Edited job');
    expect(history.past).toHaveLength(1);

    history = undo(history);
    expect(history.table).toEqual(start);

    history = redo(history);
    expect(history.table.records).toHaveLength(start.records.length + 1);
    expect(history.table.records[0]?.values['job']).toBe('Edited job');
  });

  it('property test: 80 random edits including batches undone all the way back match exact start', () => {
    const next = makePrng(424242);
    const start = sampleTable();
    let state = createHistory(start);

    for (let i = 0; i < 80; i += 1) {
      const cmd = buildRandomBatch(next, state.table, i);
      state = commit(state, cmd);
    }

    const end = state.table;
    expect(end).not.toEqual(start);
    while (state.past.length > 0) {
      state = undo(state);
    }
    expect(state.table).toEqual(start);

    while (state.future.length > 0) {
      state = redo(state);
    }
    expect(state.table).toEqual(end);
  });

  it('handles empty batch command as a no-op', () => {
    const start = sampleTable();
    const res = applyCommand(start, { type: 'batch', label: 'empty', commands: [] });
    expect(res.table).toEqual(start);
    expect(applyCommand(res.table, res.inverse).table).toEqual(start);
  });
});
