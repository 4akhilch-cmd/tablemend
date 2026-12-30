/** @file Pure text-to-number conversion rules, preview planning, and command creation. */
import { roundSum } from './cells';
import type {
  CellValue,
  Command,
  ConversionOutcome,
  ConversionPlan,
  ConversionRow,
  Table,
} from './types';

interface NumberSpan {
  readonly value: number;
  readonly start: number;
  readonly end: number;
  readonly negative: boolean;
}

const UNIT_MAP: Readonly<Record<string, string>> = {
  min: 'minutes',
  mins: 'minutes',
  minute: 'minutes',
  minutes: 'minutes',
  h: 'hours',
  hr: 'hours',
  hrs: 'hours',
  hour: 'hours',
  hours: 'hours',
  day: 'days',
  days: 'days',
};

const UNIT_ORDER = ['hours', 'minutes', 'days'] as const;
const MINUTES_PER_HOUR = 60;
const ROUNDING = 100;

/** Choices the preview offers before converting. */
export interface ConversionOptions {
  /** Turn "45 min" into 0.75 when the column mixes minutes with hours. */
  readonly minutesAsHours?: boolean;
}

interface ClassifiedCell {
  readonly after: number | null;
  readonly outcome: ConversionOutcome;
  readonly unit: string | null;
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function isLetter(ch: string | undefined): boolean {
  if (ch === undefined) {
    return false;
  }
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

/** True for "1,250" and "1,00,000", but not for a list such as "1,2". */
function isThousandsComma(text: string, commaIndex: number): boolean {
  const groups = /^(?:,\d{2,3})*,\d{3}(?!\d)/;
  return groups.test(text.slice(commaIndex, commaIndex + 30));
}

function readIntegerPart(text: string, startIndex: number): { digits: string; end: number } {
  let i = startIndex;
  let digits = '';
  while (i < text.length) {
    const ch = text[i];
    if (ch !== undefined && isDigit(ch)) {
      digits += ch;
      i += 1;
    } else if (ch === ',' && digits.length > 0 && isThousandsComma(text, i)) {
      i += 1;
    } else {
      break;
    }
  }
  return { digits, end: i };
}

function readNumberAt(text: string, startIndex: number): { digits: string; end: number } {
  const integer = readIntegerPart(text, startIndex);
  let { digits, end } = integer;
  if (text[end] === '.' && isDigit(text[end + 1])) {
    digits += '.';
    end += 1;
    while (isDigit(text[end])) {
      digits += text[end] ?? '';
      end += 1;
    }
  }
  return { digits, end };
}

function findNumberStart(text: string): number {
  for (let i = 0; i < text.length; i += 1) {
    if (isDigit(text[i]) || (text[i] === '.' && isDigit(text[i + 1]))) {
      return i;
    }
  }
  return -1;
}

function scanNumberSpan(trimmed: string): NumberSpan | null {
  const start = findNumberStart(trimmed);
  if (start === -1) {
    return null;
  }
  const negative = start === 1 && trimmed.startsWith('-');
  const { digits, end } = readNumberAt(trimmed, start);
  const raw = negative ? `-${digits}` : digits;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return { value: parsed === 0 ? 0 : parsed, start, end, negative };
}

/** Finds where the number that would be kept starts and ends in the original text. */
export function numberBounds(
  text: string,
): { readonly start: number; readonly end: number } | null {
  const offset = text.length - text.trimStart().length;
  const span = scanNumberSpan(text.trim());
  if (span === null) {
    return null;
  }
  return { start: offset + span.start - (span.negative ? 1 : 0), end: offset + span.end };
}

function skipSpaces(text: string, index: number): number {
  let i = index;
  while (i < text.length && text[i] === ' ') {
    i += 1;
  }
  return i;
}

function skipRangeSecondNumber(text: string, startIndex: number): number {
  let i = skipSpaces(text, startIndex);
  const ch = text[i];
  if (ch === '-' || ch === '\u2013' || ch === '\u2014') {
    i = skipSpaces(text, i + 1);
  } else if (text.slice(i, i + 2).toLowerCase() === 'to' && text[i + 2] === ' ') {
    i = skipSpaces(text, i + 2);
  } else {
    return startIndex;
  }
  if (isDigit(text[i]) || (text[i] === '.' && isDigit(text[i + 1]))) {
    return readNumberAt(text, i).end;
  }
  return startIndex;
}

function detectUnit(trimmed: string, numberEnd: number): string | null {
  const afterRange = skipRangeSecondNumber(trimmed, numberEnd);
  let i = skipSpaces(trimmed, afterRange);
  let word = '';
  while (isLetter(trimmed[i])) {
    word += trimmed[i] ?? '';
    i += 1;
  }
  if (word.length === 0) {
    return null;
  }
  return UNIT_MAP[word.toLowerCase()] ?? null;
}

function classifyCell(before: string): ClassifiedCell {
  const trimmed = before.trim();
  if (trimmed.length === 0) {
    return { after: null, outcome: 'empty', unit: null };
  }
  const span = scanNumberSpan(trimmed);
  if (span === null) {
    return { after: null, outcome: 'cleared', unit: null };
  }
  const isClean = (span.start === 0 || span.negative) && span.end === trimmed.length;
  const unit = isClean ? null : detectUnit(trimmed, span.end);
  return { after: span.value, outcome: isClean ? 'clean' : 'trimmed', unit };
}

/**
 * Extracts the first finite number from a text cell.
 * Keeps thousands commas and decimals; a leading minus sign is kept only when
 * it is the first non-space character in the text.
 */
export function extractNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return scanNumberSpan(trimmed)?.value ?? null;
}

function findMixedUnits(cells: readonly ClassifiedCell[]): readonly string[] {
  const found = new Set(cells.map((cell) => cell.unit));
  const units = UNIT_ORDER.filter((unit) => found.has(unit));
  return units.length >= 2 ? units : [];
}

function isHoursAndMinutes(units: readonly string[]): boolean {
  return units.join() === 'hours,minutes';
}

function toHours(cell: ClassifiedCell): number | null {
  if (cell.after === null || cell.unit !== 'minutes') {
    return cell.after;
  }
  return Math.round((cell.after / MINUTES_PER_HOUR) * ROUNDING) / ROUNDING;
}

function cellText(value: CellValue | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** True when the only units a column mixes are hours and minutes, which can share one unit. */
export function canUseHours(plan: ConversionPlan): boolean {
  return isHoursAndMinutes(plan.mixedUnits);
}

/**
 * Works out what every cell would become, without changing anything:
 * the new values, how many cells lose text, mixed units and the total.
 */
export function planNumberConversion(
  table: Table,
  fieldId: string,
  options: ConversionOptions = {},
): ConversionPlan {
  const cells = table.records.map((record) => {
    const before = cellText(record.values[fieldId]);
    return { recordId: record.id, before, ...classifyCell(before) };
  });
  const mixedUnits = findMixedUnits(cells);
  const minutesAsHours = options.minutesAsHours === true && isHoursAndMinutes(mixedUnits);
  const counts: Record<ConversionOutcome, number> = { clean: 0, trimmed: 0, cleared: 0, empty: 0 };
  let total = 0;
  const rows = cells.map((cell): ConversionRow => {
    const after = minutesAsHours ? toHours(cell) : cell.after;
    counts[cell.outcome] += 1;
    total += after ?? 0;
    return { recordId: cell.recordId, before: cell.before, after, outcome: cell.outcome };
  });
  return { fieldId, rows, counts, mixedUnits, minutesAsHours, total: roundSum(total) };
}

/**
 * Creates the undoable `setFieldType` command that applies a planned conversion.
 */
export function conversionCommand(table: Table, plan: ConversionPlan): Command {
  const field = table.fields.find((item) => item.id === plan.fieldId);
  const name = field?.name ?? plan.fieldId;
  const values: Record<string, CellValue> = {};
  for (const row of plan.rows) {
    values[row.recordId] = row.after;
  }
  return {
    type: 'setFieldType',
    label: `Turn "${name}" into numbers`,
    fieldId: plan.fieldId,
    fieldType: 'number',
    values,
  };
}
