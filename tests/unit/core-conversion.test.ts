import { describe, expect, it } from 'vitest';
import { applyCommand } from '../../src/core/commands';
import {
  canUseHours,
  conversionCommand,
  extractNumber,
  numberBounds,
  planNumberConversion,
} from '../../src/core/conversion';
import { sampleTable } from '../../src/core/sample';
import type { Table } from '../../src/core/types';

function makeTimeTable(values: readonly (string | number | null)[]): Table {
  return {
    name: 'Test',
    fields: [{ id: 'time', name: 'Time needed', type: 'text' }],
    records: values.map((value, index) => ({
      id: `r-${String(index + 1)}`,
      values: { time: value },
    })),
  };
}

describe('extractNumber', () => {
  it('extracts numbers from all spec and prompt examples', () => {
    expect(extractNumber('2 hours to install')).toBe(2);
    expect(extractNumber('1-2 hours')).toBe(1);
    expect(extractNumber('3')).toBe(3);
    expect(extractNumber('1,00,000')).toBe(100000);
    expect(extractNumber('1,2')).toBe(1);
    expect(extractNumber('1.5 hours')).toBe(1.5);
    expect(extractNumber('ask Ravi')).toBeNull();
    expect(extractNumber('45 min')).toBe(45);
    expect(extractNumber('about 4 hours')).toBe(4);
    expect(extractNumber('')).toBeNull();
    expect(extractNumber('   ')).toBeNull();
    expect(extractNumber('not sure yet')).toBeNull();
    expect(extractNumber('6 hours, two people')).toBe(6);
    expect(extractNumber('.5')).toBe(0.5);
    expect(extractNumber('₹1,250.50')).toBe(1250.5);
    expect(extractNumber('1,250.5')).toBe(1250.5);
    expect(extractNumber('-5')).toBe(-5);
    expect(extractNumber('  -5  ')).toBe(-5);
    expect(extractNumber('-.5')).toBe(-0.5);
    expect(extractNumber('-1,250.50')).toBe(-1250.5);
  });

  it('keeps minus only when it is the first non-space character', () => {
    expect(extractNumber('approx -5 hours')).toBe(5);
    expect(extractNumber('- about 5')).toBe(5);
    expect(extractNumber('1-2')).toBe(1);
    expect(extractNumber('-0')).toBe(0);
    expect(Object.is(extractNumber('-0'), 0)).toBe(true);
  });

  it('returns null for non-finite numbers and lone punctuation', () => {
    expect(extractNumber('9'.repeat(400))).toBeNull();
    expect(extractNumber('.')).toBeNull();
    expect(extractNumber('-')).toBeNull();
    expect(extractNumber('---')).toBeNull();
  });
});

describe('planNumberConversion', () => {
  it('classifies empty, clean, trimmed, and cleared cells and sums totals', () => {
    const table = makeTimeTable([
      '3',
      '  -4.5  ',
      '2 hours to install',
      '₹1,250.50',
      'ask Ravi',
      '',
      '   ',
      null,
    ]);
    const plan = planNumberConversion(table, 'time');

    expect(plan.fieldId).toBe('time');
    expect(plan.counts).toEqual({ clean: 2, trimmed: 2, cleared: 1, empty: 3 });
    expect(plan.total).toBeCloseTo(3 - 4.5 + 2 + 1250.5);
    expect(plan.rows.map((row) => [row.before, row.after, row.outcome])).toEqual([
      ['3', 3, 'clean'],
      ['  -4.5  ', -4.5, 'clean'],
      ['2 hours to install', 2, 'trimmed'],
      ['₹1,250.50', 1250.5, 'trimmed'],
      ['ask Ravi', null, 'cleared'],
      ['', null, 'empty'],
      ['   ', null, 'empty'],
      ['', null, 'empty'],
    ]);
  });

  it('detects mixed units across numbers and ranges only when 2+ units differ', () => {
    const singleUnit = makeTimeTable(['2 hours', '1-2 hrs', '3h', '1 hour', '4 hr']);
    expect(planNumberConversion(singleUnit, 'time').mixedUnits).toEqual([]);

    const hoursAndMinutes = makeTimeTable(['1-2 hours', '45 min', '30 mins', '1 minute']);
    expect(planNumberConversion(hoursAndMinutes, 'time').mixedUnits).toEqual(['hours', 'minutes']);

    const allThree = makeTimeTable(['1 to 2 days', '30 minutes', '2 hours']);
    expect(planNumberConversion(allThree, 'time').mixedUnits).toEqual(['hours', 'minutes', 'days']);

    const rangeNoSecondNumber = makeTimeTable(['2 - hours', '10 min']);
    expect(planNumberConversion(rangeNoSecondNumber, 'time').mixedUnits).toEqual([]);

    const punctuationAfterNumber = makeTimeTable(['2, 3', '4!']);
    expect(planNumberConversion(punctuationAfterNumber, 'time').mixedUnits).toEqual([]);
  });

  it('detects mixed units on the sample table', () => {
    const table = sampleTable();
    const plan = planNumberConversion(table, 'time');
    expect(plan.mixedUnits).toEqual(['hours', 'minutes']);
    expect(plan.counts.empty).toBe(1);
    expect(plan.counts.cleared).toBe(2);
    expect(plan.counts.clean).toBe(3);
    expect(plan.counts.trimmed).toBe(8);
  });
});

describe('conversionCommand', () => {
  it('builds a setFieldType command with field name label and exact undo', () => {
    const table = sampleTable();
    const plan = planNumberConversion(table, 'time');
    const command = conversionCommand(table, plan);

    expect(command.type).toBe('setFieldType');
    expect(command.label).toBe('Turn "Time needed" into numbers');

    const { table: converted, inverse } = applyCommand(table, command);
    expect(converted.fields.find((f) => f.id === 'time')?.type).toBe('number');
    expect(converted.records[0]?.values['time']).toBe(2);
    expect(converted.records[4]?.values['time']).toBeNull();

    const { table: restored } = applyCommand(converted, inverse);
    expect(restored).toEqual(table);
  });

  it('falls back to fieldId in label if field is missing', () => {
    const table = makeTimeTable(['1']);
    const plan = planNumberConversion(table, 'missing');
    const command = conversionCommand(table, plan);
    expect(command.label).toBe('Turn "missing" into numbers');
  });
});

describe('columns that mix hours and minutes', () => {
  const mixed = makeTimeTable(['2 hours', '45 min', '1', 'ask Ravi']);

  it('drops units by default, which makes the total wrong', () => {
    const plan = planNumberConversion(mixed, 'time');
    expect(canUseHours(plan)).toBe(true);
    expect(plan.total).toBe(48);
  });

  it('turns minutes into hours when asked, so the total is right', () => {
    const plan = planNumberConversion(mixed, 'time', { minutesAsHours: true });
    expect(plan.rows.map((row) => row.after)).toEqual([2, 0.75, 1, null]);
    expect(plan.total).toBe(3.75);
    expect(plan.minutesAsHours).toBe(true);
  });

  it('leaves minutes alone when the whole column is minutes, or days are mixed in', () => {
    const minutes = makeTimeTable(['45 min', '30 mins']);
    const days = makeTimeTable(['45 min', '2 hours', '1 day']);
    for (const table of [minutes, days]) {
      const plan = planNumberConversion(table, 'time', { minutesAsHours: true });
      expect(plan.minutesAsHours).toBe(false);
      expect(plan.rows[0]?.after).toBe(45);
    }
  });
});

describe('numberBounds', () => {
  it('marks exactly the text that is kept', () => {
    const kept = (text: string): string | null => {
      const bounds = numberBounds(text);
      return bounds === null ? null : text.slice(bounds.start, bounds.end);
    };
    expect(kept('1,2 hours')).toBe('1');
    expect(kept('about 1,250 min')).toBe('1,250');
    expect(kept('  -3 days')).toBe('-3');
    expect(kept('ask Ravi')).toBeNull();
  });
});
