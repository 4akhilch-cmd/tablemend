/** @file Pure range selection math, TSV copy formatting, and numeric selection summaries. */
import { formatCell, roundSum } from './cells';
import type { Field, TableRecord } from './types';

/** A single cell coordinate (0-based row and column). */
export interface CellCoord {
  readonly row: number;
  readonly col: number;
}

/** A rectangular cell selection anchored at one corner and extended to focus. */
export interface CellRange {
  readonly anchor: CellCoord;
  readonly focus: CellCoord;
}

/** Inclusive top/bottom/left/right bounds of a cell range. */
export interface NormalizedRange {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Which outer edges of the selected range a cell touches. */
export interface RangeEdges {
  readonly top: boolean;
  readonly bottom: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

/** Footer summary when more than one cell of a number column is selected. */
export interface SelectionSummary {
  readonly count: number;
  readonly sum: number;
}

function clampBound(value: number, max: number): number {
  return max <= 0 ? 0 : Math.max(0, Math.min(value, max - 1));
}

/** Creates a single-cell range where anchor and focus are identical. */
export function singleCellRange(row: number, col: number): CellRange {
  const coord: CellCoord = { row, col };
  return { anchor: coord, focus: coord };
}

/** Normalizes a range so top <= bottom and left <= right. */
export function normalizeRange(range: CellRange): NormalizedRange {
  return {
    top: Math.min(range.anchor.row, range.focus.row),
    bottom: Math.max(range.anchor.row, range.focus.row),
    left: Math.min(range.anchor.col, range.focus.col),
    right: Math.max(range.anchor.col, range.focus.col),
  };
}

/** Clamps both anchor and focus into valid grid bounds. */
export function clampRange(range: CellRange, rowCount: number, colCount: number): CellRange {
  return {
    anchor: {
      row: clampBound(range.anchor.row, rowCount),
      col: clampBound(range.anchor.col, colCount),
    },
    focus: {
      row: clampBound(range.focus.row, rowCount),
      col: clampBound(range.focus.col, colCount),
    },
  };
}

/** Returns true when the range covers only one cell. */
export function isSingleCell(range: CellRange): boolean {
  return range.anchor.row === range.focus.row && range.anchor.col === range.focus.col;
}

/** Returns the total number of cells covered by the range. */
export function rangeCellCount(range: CellRange): number {
  const norm = normalizeRange(range);
  return (norm.bottom - norm.top + 1) * (norm.right - norm.left + 1);
}

/** Returns true when (row, col) lies within the normalized range. */
export function isCellInRange(range: CellRange, row: number, col: number): boolean {
  const norm = normalizeRange(range);
  return row >= norm.top && row <= norm.bottom && col >= norm.left && col <= norm.right;
}

/** Returns which outer edges of the range the cell at (row, col) lies on. */
export function rangeEdges(range: CellRange, row: number, col: number): RangeEdges {
  const norm = normalizeRange(range);
  return {
    top: row === norm.top,
    bottom: row === norm.bottom,
    left: col === norm.left,
    right: col === norm.right,
  };
}

/** Formats all cells inside the range as tab-separated rows for clipboard copy. */
export function formatRangeTsv(
  fields: readonly Field[],
  records: readonly TableRecord[],
  range: CellRange,
): string {
  const norm = normalizeRange(range);
  const lines: string[] = [];
  for (let r = norm.top; r <= norm.bottom; r += 1) {
    const rec = records[r];
    if (!rec) continue;
    const cols: string[] = [];
    for (let c = norm.left; c <= norm.right; c += 1) {
      const field = fields[c];
      cols.push(field ? formatCell(field, rec.values[field.id] ?? null) : '');
    }
    lines.push(cols.join('\t'));
  }
  return lines.join('\n');
}

function sumNumberCols(
  numberFields: readonly Field[],
  records: readonly TableRecord[],
  top: number,
  bottom: number,
): number {
  let sum = 0;
  for (let r = top; r <= bottom; r += 1) {
    const rec = records[r];
    if (!rec) continue;
    for (const field of numberFields) {
      const val = rec.values[field.id];
      if (typeof val === 'number' && Number.isFinite(val)) sum += val;
    }
  }
  return roundSum(sum);
}

/**
 * Returns selected cell count and sum when more than one cell of a number column
 * is selected; otherwise returns null.
 */
export function selectionSummary(
  fields: readonly Field[],
  records: readonly TableRecord[],
  range: CellRange,
): SelectionSummary | null {
  if (records.length === 0 || fields.length === 0) return null;
  const norm = normalizeRange(range);
  const rowSpan = norm.bottom - norm.top + 1;
  const numberFields: Field[] = [];
  for (let c = norm.left; c <= norm.right; c += 1) {
    const field = fields[c];
    if (field?.type === 'number') numberFields.push(field);
  }
  if (rowSpan * numberFields.length <= 1) return null;
  return {
    count: rangeCellCount(range),
    sum: sumNumberCols(numberFields, records, norm.top, norm.bottom),
  };
}
