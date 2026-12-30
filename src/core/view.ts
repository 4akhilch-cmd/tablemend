/** @file View filtering, searching, sorting, and board grouping without copying or mutating records. */
import { formatCell } from './cells';
import type { CellValue, Field, SelectOption, Table, TableRecord, ViewState } from './types';

/** Default view state with no search, filter, or sort applied. */
export const EMPTY_VIEW: ViewState = {
  search: '',
  filter: null,
  sort: null,
};

/** One column in the board view. A null option represents unassigned records. */
export interface BoardColumn {
  readonly option: SelectOption | null;
  readonly records: readonly TableRecord[];
}

function matchesFilter(record: TableRecord, view: ViewState): boolean {
  if (view.filter === null) {
    return true;
  }
  return record.values[view.filter.fieldId] === view.filter.optionId;
}

function matchesSearch(table: Table, record: TableRecord, query: string): boolean {
  if (query.length === 0) {
    return true;
  }
  return table.fields.some((field) => {
    const formatted = formatCell(field, record.values[field.id] ?? null);
    return formatted.toLowerCase().includes(query);
  });
}

function isBlank(value: CellValue | undefined): boolean {
  return value === null || value === undefined || value === '';
}

function compareNonBlank(field: Field, a: CellValue, b: CellValue): number {
  if (field.type === 'number' && typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (field.type === 'date') {
    return String(a).localeCompare(String(b));
  }
  return formatCell(field, a).localeCompare(formatCell(field, b), undefined, {
    sensitivity: 'base',
    numeric: true,
  });
}

function compareRecords(
  field: Field,
  direction: 'asc' | 'desc',
  a: TableRecord,
  b: TableRecord,
): number {
  const valA = a.values[field.id] ?? null;
  const valB = b.values[field.id] ?? null;
  const blankA = isBlank(valA);
  const blankB = isBlank(valB);
  if (blankA && blankB) {
    return 0;
  }
  if (blankA) {
    return 1;
  }
  if (blankB) {
    return -1;
  }
  const diff = compareNonBlank(field, valA, valB);
  return direction === 'asc' ? diff : -diff;
}

/**
 * Computes the visible records for the current view (search, filter, and stable sort with blanks last).
 * When `keepId` is provided, that record is always kept so an actively edited row never disappears.
 */
export function visibleRecords(
  table: Table,
  view: ViewState,
  keepId?: string,
): readonly TableRecord[] {
  const query = view.search.trim().toLowerCase();
  const filtered = table.records.filter(
    (record) =>
      record.id === keepId || (matchesFilter(record, view) && matchesSearch(table, record, query)),
  );
  if (view.sort === null) {
    return filtered;
  }
  const sortField = table.fields.find((field) => field.id === view.sort?.fieldId);
  if (sortField === undefined) {
    return filtered;
  }
  const { direction } = view.sort;
  return [...filtered].sort((a, b) => compareRecords(sortField, direction, a, b));
}

/**
 * Groups records into board columns for a select field.
 * Always includes every configured option; appends a null column only if unassigned records exist.
 */
export function boardColumns(
  table: Table,
  records: readonly TableRecord[],
  fieldId: string,
): readonly BoardColumn[] {
  const field = table.fields.find((item) => item.id === fieldId);
  const options = field?.options ?? [];
  const buckets = new Map<string, TableRecord[]>();
  for (const option of options) {
    buckets.set(option.id, []);
  }
  const unassigned: TableRecord[] = [];

  for (const record of records) {
    const value = record.values[fieldId];
    const bucket = typeof value === 'string' ? buckets.get(value) : undefined;
    if (bucket !== undefined) {
      bucket.push(record);
    } else {
      unassigned.push(record);
    }
  }

  const columns: BoardColumn[] = options.map((option) => ({
    option,
    records: buckets.get(option.id) ?? [],
  }));
  if (unassigned.length > 0) {
    columns.push({ option: null, records: unassigned });
  }
  return columns;
}
