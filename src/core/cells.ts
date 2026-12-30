/** @file Cell parsing, display formatting, and numeric column totals. */
import type { CellValue, Field, Table, TableRecord } from './types';

/** Result of parsing raw user input for a field. */
export type ParseResult =
  | { readonly ok: true; readonly value: CellValue }
  | { readonly ok: false; readonly message: string };

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SUM_PRECISION = 1e6;
const NUMBER_ERROR = 'Type a number, like 2 or 1.5.';
const DATE_ERROR = 'Use YYYY-MM-DD, like 2027-01-14.';
const SELECT_ERROR = 'Choose one of the listed options.';

function isAsciiDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

/** Commas are fine in "1,250" and "1,00,000", but "1,2" is not one number. */
function hasBadCommas(text: string): boolean {
  return text.includes(',') && !/^-?\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d*)?$/.test(text);
}

function parseStrictNumber(trimmed: string): ParseResult {
  if (hasBadCommas(trimmed)) {
    return { ok: false, message: NUMBER_ERROR };
  }
  const withoutCommas = trimmed.replaceAll(',', '');
  let index = withoutCommas.startsWith('-') ? 1 : 0;
  let hasDigits = false;
  let seenDot = false;

  while (index < withoutCommas.length) {
    const ch = withoutCommas[index];
    if (isAsciiDigit(ch)) {
      hasDigits = true;
    } else if (ch === '.' && !seenDot) {
      seenDot = true;
    } else {
      return { ok: false, message: NUMBER_ERROR };
    }
    index += 1;
  }

  if (!hasDigits) {
    return { ok: false, message: NUMBER_ERROR };
  }
  const value = Number(withoutCommas);
  if (!Number.isFinite(value)) {
    return { ok: false, message: NUMBER_ERROR };
  }
  return { ok: true, value: value === 0 ? 0 : value };
}

function allAsciiDigits(text: string): boolean {
  for (const ch of text) {
    if (!isAsciiDigit(ch)) {
      return false;
    }
  }
  return true;
}

function parseIsoDateParts(text: string): { year: number; month: number; day: number } | null {
  if (text.length !== 10 || text[4] !== '-' || text[7] !== '-') {
    return null;
  }
  const yearStr = text.slice(0, 4);
  const monthStr = text.slice(5, 7);
  const dayStr = text.slice(8, 10);
  if (!allAsciiDigits(yearStr) || !allAsciiDigits(monthStr) || !allAsciiDigits(dayStr)) {
    return null;
  }
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const valid =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;
  return valid ? { year, month, day } : null;
}

/** Turns "5 Jan 2027", the way dates are shown and copied, back into 2027-01-05. */
function shownDateToIso(text: string): string | null {
  const [day = '', monthName = '', year = '', ...rest] = text.split(' ');
  const month = MONTH_NAMES.findIndex((name) => name.toLowerCase() === monthName.toLowerCase()) + 1;
  return month === 0 || rest.length > 0
    ? null
    : `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function parseSelect(field: Field, trimmed: string): ParseResult {
  const needle = trimmed.toLowerCase();
  const match = field.options?.find((option) => option.label.toLowerCase() === needle);
  if (match === undefined) {
    return { ok: false, message: SELECT_ERROR };
  }
  return { ok: true, value: match.id };
}

/**
 * Validates and converts raw user text into a typed cell value for the given field.
 */
export function parseCell(field: Field, raw: string): ParseResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: true, value: null };
  }
  switch (field.type) {
    case 'text':
      return { ok: true, value: trimmed };
    case 'number':
      return parseStrictNumber(trimmed);
    case 'date': {
      const iso = shownDateToIso(trimmed) ?? trimmed;
      const isDate = parseIsoDateParts(iso) !== null;
      return isDate ? { ok: true, value: iso } : { ok: false, message: DATE_ERROR };
    }
    case 'select':
      return parseSelect(field, trimmed);
  }
}

function formatDateValue(raw: string): string {
  const parts = parseIsoDateParts(raw);
  if (parts === null) {
    return raw;
  }
  const monthName = MONTH_NAMES[parts.month - 1];
  return monthName === undefined ? raw : `${String(parts.day)} ${monthName} ${String(parts.year)}`;
}

/**
 * Formats a stored cell value for display without timezone-dependent date shifts.
 */
export function formatCell(field: Field, value: CellValue): string {
  if (value === null) {
    return '';
  }
  switch (field.type) {
    case 'text':
    case 'number':
      return String(value);
    case 'select': {
      const option = field.options?.find((item) => item.id === value);
      return option?.label ?? String(value);
    }
    case 'date':
      return formatDateValue(String(value));
  }
}

/** Removes floating-point noise, so 0.1 + 0.2 shows as 0.3. */
export function roundSum(value: number): number {
  return Math.round(value * SUM_PRECISION) / SUM_PRECISION;
}

/**
 * Sums finite numeric values in a number column across the given records.
 * Returns null when the column is missing or not of type `number`.
 */
export function columnTotal(
  table: Table,
  records: readonly TableRecord[],
  fieldId: string,
): number | null {
  const field = table.fields.find((item) => item.id === fieldId);
  if (field?.type !== 'number') {
    return null;
  }
  let sum = 0;
  for (const record of records) {
    const value = record.values[fieldId];
    if (typeof value === 'number' && Number.isFinite(value)) {
      sum += value;
    }
  }
  return roundSum(sum);
}
