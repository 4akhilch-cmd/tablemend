/** @file Pure UI formatting helpers for conversion preview text, diff splits, and clipboard paste. */
import { numberBounds } from '../core/conversion';
import { formatCell, parseCell } from '../core/cells';
import { isSingleCell, normalizeRange } from '../core/range';
import type { CellRange } from '../core/range';
import type {
  CellChange,
  CellValue,
  ConversionPlan,
  Field,
  PlacedRecord,
  TableRecord,
} from '../core/types';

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

/** Splits a trimmed cell's original text around its source number so only lost text is struck through. */
export function splitLostText(before: string, after: number | null): DiffSplit {
  if (after === null) {
    return { beforeLost: before, kept: '', afterLost: '', simple: false };
  }
  const bounds = numberBounds(before);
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

/** Options for computing a single-command paste into a range or past the last row. */
export interface RangePasteOptions {
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
  readonly range: CellRange;
  readonly matrix: readonly (readonly string[])[];
  readonly createId: () => string;
}

/** Planned cell edits, new rows, and skipped count for a clipboard paste. */
export interface PastePlan {
  readonly changes: readonly CellChange[];
  readonly newRecords: readonly PlacedRecord[];
  readonly applied: number;
  readonly skipped: number;
}

function parseRowCells(
  fields: readonly Field[],
  startCol: number,
  rowValues: readonly string[],
): { readonly entries: readonly (readonly [string, CellValue])[]; readonly skipped: number } {
  const entries: (readonly [string, CellValue])[] = [];
  let skipped = 0;
  for (let c = 0; c < rowValues.length; c += 1) {
    const field = fields[startCol + c];
    if (!field) {
      skipped += 1;
      continue;
    }
    const parsed = parseCell(field, rowValues[c] ?? '');
    if (parsed.ok) entries.push([field.id, parsed.value]);
    else skipped += 1;
  }
  return { entries, skipped };
}

function buildNewRecordFromRow(
  fields: readonly Field[],
  startCol: number,
  rowValues: readonly string[],
  id: string,
): { readonly record: TableRecord; readonly applied: number; readonly skipped: number } {
  const values: Record<string, CellValue> = Object.fromEntries(
    fields.map((f) => [f.id, f.type === 'select' ? (f.options?.[0]?.id ?? null) : null]),
  );
  const { entries, skipped } = parseRowCells(fields, startCol, rowValues);
  for (const [fieldId, val] of entries) values[fieldId] = val;
  return { record: { id, values }, applied: entries.length, skipped };
}

function computeFillPaste(options: RangePasteOptions, singleValue: string): PastePlan {
  const norm = normalizeRange(options.range);
  const changes: CellChange[] = [];
  let skipped = 0;
  for (let r = norm.top; r <= norm.bottom; r += 1) {
    const record = options.records[r];
    if (!record) continue;
    for (let c = norm.left; c <= norm.right; c += 1) {
      const field = options.fields[c];
      if (!field) continue;
      const parsed = parseCell(field, singleValue);
      if (parsed.ok) changes.push({ recordId: record.id, fieldId: field.id, value: parsed.value });
      else skipped += 1;
    }
  }
  return { changes, newRecords: [], applied: changes.length, skipped };
}

/** Computes edits and appended rows for a clipboard paste into a cell or range. */
export function computeRangePaste(options: RangePasteOptions): PastePlan {
  const firstRow = options.matrix[0];
  if (options.matrix.length === 1 && firstRow?.length === 1 && !isSingleCell(options.range)) {
    return computeFillPaste(options, firstRow[0] ?? '');
  }
  const norm = normalizeRange(options.range);
  const changes: CellChange[] = [];
  const newRecords: PlacedRecord[] = [];
  let applied = 0;
  let skipped = 0;
  for (let r = 0; r < options.matrix.length; r += 1) {
    const rowValues = options.matrix[r];
    if (!rowValues) continue;
    const record = options.records[norm.top + r];
    if (record) {
      const rowRes = applyPasteToExisting(options.fields, record, norm.left, rowValues);
      changes.push(...rowRes.changes);
      applied += rowRes.changes.length;
      skipped += rowRes.skipped;
    } else {
      const added = buildNewRecordFromRow(options.fields, norm.left, rowValues, options.createId());
      newRecords.push({ index: Number.MAX_SAFE_INTEGER, record: added.record });
      applied += added.applied;
      skipped += added.skipped;
    }
  }
  return { changes, newRecords, applied, skipped };
}

function applyPasteToExisting(
  fields: readonly Field[],
  record: TableRecord,
  startCol: number,
  rowValues: readonly string[],
): { readonly changes: readonly CellChange[]; readonly skipped: number } {
  const { entries, skipped } = parseRowCells(fields, startCol, rowValues);
  const changes: CellChange[] = entries.map(([fieldId, value]) => ({
    recordId: record.id,
    fieldId,
    value,
  }));
  return { changes, skipped };
}

/** Formats the status message shown when some pasted cells could not be applied. */
export function formatPasteSkipNotice(applied: number, skipped: number): string {
  const cellWord =
    skipped === 1 ? 'value did not fit and was skipped' : 'values did not fit and were skipped';
  if (applied === 0) return `${String(skipped)} ${cellWord}.`;
  return `Pasted ${String(applied)} ${applied === 1 ? 'cell' : 'cells'}. ${String(skipped)} ${cellWord}.`;
}
