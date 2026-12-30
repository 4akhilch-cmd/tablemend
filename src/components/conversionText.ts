/** @file Pure UI formatting helpers for conversion preview text, diff splits, and clipboard paste. */
import { formatCell, parseCell } from '../core/cells';
import type { CellChange, ConversionPlan, Field, TableRecord } from '../core/types';

/** Reads and formats a single field value from a record by field id. */
export function readFormattedField(
  fields: readonly Field[],
  record: TableRecord,
  fieldId: string,
): string {
  const field = fields.find((f) => f.id === fieldId);
  return field ? formatCell(field, record.values[fieldId] ?? null) : '';
}

/** Parts of a trimmed cell's original text split around the kept number. */
export interface DiffSplit {
  readonly beforeLost: string;
  readonly kept: string;
  readonly afterLost: string;
  readonly simple: boolean;
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0] ?? ''} and ${items[1] ?? ''}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1] ?? ''}`;
}

/** Builds the plain-language summary bar text from a ConversionPlan. */
export function formatPreviewSummary(plan: ConversionPlan): string {
  const { clean, trimmed, cleared, empty } = plan.counts;
  const parts: string[] = [];
  if (clean > 0) parts.push(plural(clean, 'stays the same', 'stay the same'));
  if (trimmed > 0) parts.push(plural(trimmed, 'loses some text', 'lose some text'));
  if (cleared > 0) parts.push(plural(cleared, 'goes blank', 'go blank'));
  if (empty > 0) parts.push(plural(empty, 'is already blank', 'are already blank'));
  const base = parts.length > 0 ? `${parts.join(', ')}.` : 'No cells to convert.';
  if (plan.mixedUnits.length < 2 || plan.minutesAsHours) return base;
  return `${base} Mixes ${joinList(plan.mixedUnits)}: units are dropped, so the total will be off.`;
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function findFirstDigitIndex(text: string): number {
  for (let i = 0; i < text.length; i += 1) {
    if (isDigit(text[i]) || (text[i] === '.' && isDigit(text[i + 1]))) return i;
  }
  return -1;
}

function scanNumberEnd(text: string, numStart: number): number {
  let end = numStart;
  while (end < text.length && (isDigit(text[end]) || text[end] === ',')) end += 1;
  if (text[end] !== '.' || !isDigit(text[end + 1])) return end;
  end += 1;
  while (isDigit(text[end])) end += 1;
  return end;
}

function findNumberBounds(text: string): { readonly start: number; readonly end: number } | null {
  const numStart = findFirstDigitIndex(text);
  if (numStart === -1) return null;
  const hasLeadingMinus =
    numStart > 0 && text[numStart - 1] === '-' && text.slice(0, numStart - 1).trim() === '';
  return { start: hasLeadingMinus ? numStart - 1 : numStart, end: scanNumberEnd(text, numStart) };
}

/** Splits a trimmed cell's original text around its source number so only lost text is struck through. */
export function splitLostText(before: string, after: number | null): DiffSplit {
  if (after === null) {
    return { beforeLost: before, kept: '', afterLost: '', simple: false };
  }
  const bounds = findNumberBounds(before);
  if (!bounds) {
    return { beforeLost: before, kept: '', afterLost: '', simple: false };
  }
  return {
    beforeLost: before.slice(0, bounds.start),
    kept: before.slice(bounds.start, bounds.end),
    afterLost: before.slice(bounds.end),
    simple: true,
  };
}

/** Splits pasted TSV/multi-line clipboard text into a 2D array of cell strings. */
export function parsePasteGrid(raw: string): string[][] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.endsWith('\n')
    ? normalized.slice(0, -1).split('\n')
    : normalized.split('\n');
  return lines.map((line) => line.split('\t'));
}

/** Options for computing a single-command multi-cell paste. */
export interface PasteOptions {
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
  readonly startRow: number;
  readonly startCol: number;
  readonly matrix: readonly (readonly string[])[];
}

/** Computes valid cell changes and skipped cell count for a rectangular clipboard paste. */
export function computePasteChanges(options: PasteOptions): {
  readonly changes: readonly CellChange[];
  readonly skipped: number;
} {
  const changes: CellChange[] = [];
  let skipped = 0;
  for (let r = 0; r < options.matrix.length; r += 1) {
    const rowValues = options.matrix[r];
    const record = options.records[options.startRow + r];
    if (!rowValues) continue;
    for (let c = 0; c < rowValues.length; c += 1) {
      const field = options.fields[options.startCol + c];
      const cellText = rowValues[c] ?? '';
      if (!record || !field) {
        skipped += 1;
        continue;
      }
      const parsed = parseCell(field, cellText);
      if (parsed.ok) {
        changes.push({ recordId: record.id, fieldId: field.id, value: parsed.value });
      } else {
        skipped += 1;
      }
    }
  }
  return { changes, skipped };
}

/** Formats the status message shown when some pasted cells could not be applied. */
export function formatPasteSkipNotice(applied: number, skipped: number): string {
  const cellWord =
    skipped === 1 ? 'value did not fit and was skipped' : 'values did not fit and were skipped';
  if (applied === 0) return `${String(skipped)} ${cellWord}.`;
  return `Pasted ${String(applied)} ${applied === 1 ? 'cell' : 'cells'}. ${String(skipped)} ${cellWord}.`;
}
