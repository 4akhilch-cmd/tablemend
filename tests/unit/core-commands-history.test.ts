import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../src/core/commands';
import { commit, createHistory, redo, undo } from '../../src/core/history';
import { sampleTable } from '../../src/core/sample';
import type { CellValue, Command, FieldType, Table, TableRecord } from '../../src/core/types';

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

function randomCellValue(next: () => number, fieldType: FieldType): CellValue {
  const roll = next();
  if (roll < 0.2) {
    return null;
  }
  switch (fieldType) {
    case 'number':
      return Math.round(next() * 200 - 50) / 2;
    case 'date':
      return `2027-01-${String(1 + randomInt(next, 28)).padStart(2, '0')}`;
    case 'select': {
      const ids = ['todo', 'waiting', 'in_progress', 'done'];
      return ids[randomInt(next, ids.length)] ?? 'todo';
    }
    case 'text':
      return `val-${String(randomInt(next, 1000))}`;
  }
}

function buildRandomCommand(next: () => number, table: Table, seq: number): Command {
  const kind = randomInt(next, 4);
  if (kind === 0 && table.records.length > 0) {
    const count = 1 + randomInt(next, 3);
    const changes = [];
    for (let i = 0; i < count; i += 1) {
      const rec = table.records[randomInt(next, table.records.length)]!;
      const field = table.fields[randomInt(next, table.fields.length)]!;
      changes.push({
        recordId: rec.id,
        fieldId: field.id,
        value: randomCellValue(next, field.type),
      });
    }
    return { type: 'setCells', label: `edit-${String(seq)}`, changes };
  }
  if (kind === 1) {
    const count = 1 + randomInt(next, 2);
    const items = [];
    for (let i = 0; i < count; i += 1) {
      const values: Record<string, CellValue> = {};
      for (const field of table.fields) {
        values[field.id] = randomCellValue(next, field.type);
      }
      const record: TableRecord = { id: `gen-${String(seq)}-${String(i)}`, values };
      items.push({ index: randomInt(next, table.records.length + 2), record });
    }
    return { type: 'insertRecords', label: `insert-${String(seq)}`, items };
  }
  if (kind === 2 && table.records.length > 0) {
    const pickCount = 1 + randomInt(next, Math.min(3, table.records.length));
    const recordIds: string[] = [];
    for (let i = 0; i < pickCount; i += 1) {
      recordIds.push(table.records[randomInt(next, table.records.length)]!.id);
    }
    return { type: 'removeRecords', label: `remove-${String(seq)}`, recordIds };
  }
  const field = table.fields[randomInt(next, table.fields.length)]!;
  const types: readonly FieldType[] = ['text', 'number', 'date', 'select'];
  const nextType = types[randomInt(next, types.length)]!;
  const values: Record<string, CellValue> = {};
  for (const record of table.records) {
    values[record.id] = randomCellValue(next, nextType);
  }
  return {
    type: 'setFieldType',
    label: `type-${String(seq)}`,
    fieldId: field.id,
    fieldType: nextType,
    values,
  };
}

describe('applyCommand', () => {
  it('safely ignores unknown record and field ids and duplicate inserts', () => {
    const table = sampleTable();

    const setRes = applyCommand(table, {
      type: 'setCells',
      label: 'noop',
      changes: [
        { recordId: 'unknown-rec', fieldId: 'job', value: 'x' },
        { recordId: 'rec-1', fieldId: 'unknown-field', value: 'x' },
      ],
    });
    expect(setRes.table).toEqual(table);

    const removeRes = applyCommand(table, {
      type: 'removeRecords',
      label: 'noop',
      recordIds: ['unknown-rec'],
    });
    expect(removeRes.table).toEqual(table);

    const typeRes = applyCommand(table, {
      type: 'setFieldType',
      label: 'noop',
      fieldId: 'unknown-field',
      fieldType: 'number',
      values: {},
    });
    expect(typeRes.table).toEqual(table);

    const dupInsert = applyCommand(table, {
      type: 'insertRecords',
      label: 'dup',
      items: [{ index: 0, record: table.records[0]! }],
    });
    expect(dupInsert.table).toEqual(table);
  });

  it('handles partial values in setFieldType without overwriting omitted records', () => {
    const table = sampleTable();
    const { table: next, inverse } = applyCommand(table, {
      type: 'setFieldType',
      label: 'partial',
      fieldId: 'time',
      fieldType: 'number',
      values: { 'rec-1': 5 },
    });
    expect(next.records[0]?.values['time']).toBe(5);
    expect(next.records[1]?.values['time']).toBe(table.records[1]?.values['time']);
    expect(applyCommand(next, inverse).table).toEqual(table);
  });

  it('property test: 300 seeded random commands undo to start and redo to end', () => {
    const next = makePrng(20270114);
    const start = sampleTable();
    let current = start;
    const forwardLog: Command[] = [];
    const inverseLog: Command[] = [];

    for (let i = 0; i < 300; i += 1) {
      const command = buildRandomCommand(next, current, i);
      const result = applyCommand(current, command);
      forwardLog.push(command);
      inverseLog.push(result.inverse);
      current = result.table;
    }

    const end = current;
    for (let i = inverseLog.length - 1; i >= 0; i -= 1) {
      current = applyCommand(current, inverseLog[i]!).table;
    }
    expect(current).toEqual(start);

    for (const command of forwardLog) {
      current = applyCommand(current, command).table;
    }
    expect(current).toEqual(end);
  });
});

describe('history', () => {
  it('supports commit, undo, redo, clears future on commit, and caps at 100 steps', () => {
    const start = sampleTable();
    let state = createHistory(start);
    expect(undo(state)).toBe(state);
    expect(redo(state)).toBe(state);

    for (let i = 1; i <= 105; i += 1) {
      state = commit(state, {
        type: 'setCells',
        label: `step ${String(i)}`,
        changes: [{ recordId: 'rec-1', fieldId: 'job', value: `Job ${String(i)}` }],
      });
    }
    expect(state.past).toHaveLength(100);
    expect(state.past[0]?.label).toBe('step 6');
    expect(state.table.records[0]?.values['job']).toBe('Job 105');

    state = undo(state);
    expect(state.table.records[0]?.values['job']).toBe('Job 104');
    expect(state.future).toHaveLength(1);

    state = redo(state);
    expect(state.table.records[0]?.values['job']).toBe('Job 105');
    expect(state.future).toHaveLength(0);

    state = undo(state);
    state = commit(state, {
      type: 'setCells',
      label: 'branch',
      changes: [{ recordId: 'rec-1', fieldId: 'job', value: 'Branched' }],
    });
    expect(state.future).toHaveLength(0);
    expect(state.table.records[0]?.values['job']).toBe('Branched');
  });
});
