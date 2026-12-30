import { describe, expect, it } from 'vitest';
import { columnTotal, formatCell, parseCell } from '../../src/core/cells';
import { sampleTable } from '../../src/core/sample';
import type { Field } from '../../src/core/types';
import { boardColumns, EMPTY_VIEW, visibleRecords } from '../../src/core/view';

const textField: Field = { id: 'job', name: 'Job', type: 'text' };
const numField: Field = { id: 'time', name: 'Time', type: 'number' };
const dateField: Field = { id: 'due', name: 'Due', type: 'date' };
const selectField: Field = {
  id: 'status',
  name: 'Status',
  type: 'select',
  options: [
    { id: 'todo', label: 'To do', tone: 'grey' },
    { id: 'done', label: 'Done', tone: 'green' },
  ],
};

describe('parseCell and formatCell', () => {
  it('parses text, number, date, select, and blanks', () => {
    expect(parseCell(textField, '  Fix lathe  ')).toEqual({ ok: true, value: 'Fix lathe' });
    expect(parseCell(textField, '   ')).toEqual({ ok: true, value: null });

    expect(parseCell(numField, '2.5')).toEqual({ ok: true, value: 2.5 });
    expect(parseCell(numField, '-1,250.5')).toEqual({ ok: true, value: -1250.5 });
    expect(parseCell(numField, '-0')).toEqual({ ok: true, value: 0 });
    expect(parseCell(numField, '')).toEqual({ ok: true, value: null });
    expect(parseCell(numField, '2 hours')).toEqual({
      ok: false,
      message: 'Type a number, like 2 or 1.5.',
    });
    expect(parseCell(numField, '.')).toEqual({
      ok: false,
      message: 'Type a number, like 2 or 1.5.',
    });
    expect(parseCell(numField, '9'.repeat(400))).toEqual({
      ok: false,
      message: 'Type a number, like 2 or 1.5.',
    });

    expect(parseCell(dateField, '2027-01-14')).toEqual({ ok: true, value: '2027-01-14' });
    expect(parseCell(dateField, '2027-02-29')).toEqual({
      ok: false,
      message: 'Use YYYY-MM-DD, like 2027-01-14.',
    });
    expect(parseCell(dateField, '14-01-2027')).toEqual({
      ok: false,
      message: 'Use YYYY-MM-DD, like 2027-01-14.',
    });
    expect(parseCell(dateField, '2027-ab-14')).toEqual({
      ok: false,
      message: 'Use YYYY-MM-DD, like 2027-01-14.',
    });

    expect(parseCell(selectField, 'to DO')).toEqual({ ok: true, value: 'todo' });
    expect(parseCell(selectField, 'unknown')).toEqual({
      ok: false,
      message: 'Choose one of the listed options.',
    });
  });

  it('formats cells including timezone-safe dates', () => {
    expect(formatCell(textField, null)).toBe('');
    expect(formatCell(textField, 'Hello')).toBe('Hello');
    expect(formatCell(numField, 12.5)).toBe('12.5');
    expect(formatCell(selectField, 'todo')).toBe('To do');
    expect(formatCell(selectField, 'legacy')).toBe('legacy');
    expect(formatCell(dateField, '2027-01-14')).toBe('14 Jan 2027');
    expect(formatCell(dateField, '2027-12-01')).toBe('1 Dec 2027');
    expect(formatCell(dateField, 'bad-date')).toBe('bad-date');
  });

  it('computes columnTotal only for number fields', () => {
    const table = sampleTable();
    expect(columnTotal(table, table.records, 'time')).toBeNull();
    expect(columnTotal(table, table.records, 'missing')).toBeNull();

    const numericTable = {
      name: 'Nums',
      fields: [numField],
      records: [
        { id: '1', values: { time: 2 } },
        { id: '2', values: { time: null } },
        { id: '3', values: { time: 1.5 } },
      ],
    };
    expect(columnTotal(numericTable, numericTable.records, 'time')).toBe(3.5);
  });
});

describe('view and boardColumns', () => {
  it('filters, searches formatted cells, keeps keepId, and sorts with blanks last', () => {
    const table = sampleTable();
    expect(visibleRecords(table, EMPTY_VIEW)).toHaveLength(14);

    // Search matches formatted date ("14 Jan 2027") and select label ("Waiting for parts")
    const dateHits = visibleRecords(table, { ...EMPTY_VIEW, search: '14 jan' });
    expect(dateHits.map((r) => r.id)).toEqual(['rec-6']);

    const filtered = visibleRecords(
      table,
      { search: '', filter: { fieldId: 'status', optionId: 'done' }, sort: null },
      'rec-1',
    );
    expect(filtered.some((r) => r.id === 'rec-1')).toBe(true);
    expect(filtered.every((r) => r.id === 'rec-1' || r.values['status'] === 'done')).toBe(true);

    // Sort asc and desc keep blanks last
    const asc = visibleRecords(table, {
      ...EMPTY_VIEW,
      sort: { fieldId: 'time', direction: 'asc' },
    });
    expect(asc.at(-1)?.id).toBe('rec-8');

    const desc = visibleRecords(table, {
      ...EMPTY_VIEW,
      sort: { fieldId: 'time', direction: 'desc' },
    });
    expect(desc.at(-1)?.id).toBe('rec-8');

    // Date sort and unknown sort field
    const byDate = visibleRecords(table, {
      ...EMPTY_VIEW,
      sort: { fieldId: 'due', direction: 'desc' },
    });
    expect(byDate[0]?.values['due']).toBe('2027-01-30');
    expect(
      visibleRecords(table, { ...EMPTY_VIEW, sort: { fieldId: 'nope', direction: 'asc' } }),
    ).toHaveLength(14);
  });

  it('sorts numeric columns numerically with blanks last and preserves stability', () => {
    const table = {
      name: 'N',
      fields: [numField],
      records: [
        { id: 'a', values: { time: null } },
        { id: 'b', values: { time: 10 } },
        { id: 'c', values: { time: 2 } },
        { id: 'd', values: { time: null } },
        { id: 'e', values: { time: 2 } },
      ],
    };
    const asc = visibleRecords(table, {
      ...EMPTY_VIEW,
      sort: { fieldId: 'time', direction: 'asc' },
    });
    expect(asc.map((r) => r.id)).toEqual(['c', 'e', 'b', 'a', 'd']);

    const desc = visibleRecords(table, {
      ...EMPTY_VIEW,
      sort: { fieldId: 'time', direction: 'desc' },
    });
    expect(desc.map((r) => r.id)).toEqual(['b', 'c', 'e', 'a', 'd']);
  });

  it('groups records into boardColumns and omits empty null column', () => {
    const table = sampleTable();
    const cols = boardColumns(table, table.records, 'status');
    expect(cols).toHaveLength(4);
    expect(cols.map((c) => c.option?.label)).toEqual([
      'To do',
      'Waiting for parts',
      'In progress',
      'Done',
    ]);

    const withUnassigned = [
      ...table.records,
      { id: 'rec-x', values: { job: 'Extra', status: null, owner: null, time: null, due: null } },
    ];
    const colsWithNull = boardColumns(table, withUnassigned, 'status');
    expect(colsWithNull).toHaveLength(5);
    expect(colsWithNull[4]?.option).toBeNull();
    expect(colsWithNull[4]?.records.map((r) => r.id)).toEqual(['rec-x']);
  });
});

describe('sampleTable', () => {
  it('has 14 workshop repair records with required time values and Jan 2027 dates', () => {
    const table = sampleTable();
    expect(table.name).toBe('Workshop repairs');
    expect(table.fields.map((f) => f.id)).toEqual(['job', 'status', 'owner', 'time', 'due']);
    expect(table.records).toHaveLength(14);

    const times = table.records.map((r) => r.values['time']);
    for (const required of [
      '2 hours to install',
      '1-2 hours',
      '3',
      '1.5 hours',
      'ask Ravi',
      '45 min',
      'about 4 hours',
      null,
      'not sure yet',
      '6 hours, two people',
    ]) {
      expect(times).toContain(required);
    }

    for (const record of table.records) {
      expect(String(record.values['due'])).toMatch(/^2027-01-\d{2}$/);
    }
  });
});

describe('numbers typed by hand', () => {
  const field: Field = { id: 'n', name: 'N', type: 'number' };

  it('accepts thousands commas and refuses a list', () => {
    expect(parseCell(field, '1,250.5')).toEqual({ ok: true, value: 1250.5 });
    expect(parseCell(field, '1,00,000')).toEqual({ ok: true, value: 100000 });
    expect(parseCell(field, '1,2').ok).toBe(false);
  });

  it('accepts a date the way it is shown, so copy and paste works', () => {
    const due: Field = { id: 'd', name: 'D', type: 'date' };
    expect(parseCell(due, '5 Jan 2027')).toEqual({ ok: true, value: '2027-01-05' });
    expect(parseCell(due, '31 Feb 2027').ok).toBe(false);
    expect(parseCell(due, '5 Foo 2027').ok).toBe(false);
    expect(parseCell(due, '5 Jan').ok).toBe(false);
  });

  it('adds decimals without floating-point noise', () => {
    const records = [0.1, 0.2].map((n, i) => ({ id: String(i), values: { n } }));
    expect(columnTotal({ name: 'T', fields: [field], records }, records, 'n')).toBe(0.3);
  });
});

describe('a long sample', () => {
  it('has the asked number of rows, each with its own id', () => {
    const { records } = sampleTable(1000);
    expect(new Set(records.map((record) => record.id)).size).toBe(1000);
    expect(records[14]?.values['job']).toBe(records[0]?.values['job']);
  });
});
