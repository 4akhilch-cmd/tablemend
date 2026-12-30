/** @file Hand-written runtime shape validation for persisted table documents. */
import type {
  CellValue,
  Field,
  FieldType,
  SelectOption,
  Sort,
  StatusFilter,
  Table,
  TableRecord,
  Tone,
  ViewState,
} from '../core/types';

/** Validated version-1 persisted document payload. */
export interface StoredDocument {
  readonly version: 1;
  readonly table: Table;
  readonly view: ViewState;
}

const VALID_FIELD_TYPES = new Set<FieldType>(['text', 'number', 'select', 'date']);
const VALID_TONES = new Set<Tone>(['grey', 'amber', 'blue', 'green']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSelectOption(value: unknown): value is SelectOption {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['label'] === 'string' &&
    typeof value['tone'] === 'string' &&
    VALID_TONES.has(value['tone'] as Tone)
  );
}

function isField(value: unknown): value is Field {
  if (!isPlainObject(value)) {
    return false;
  }
  if (
    typeof value['id'] !== 'string' ||
    typeof value['name'] !== 'string' ||
    typeof value['type'] !== 'string' ||
    !VALID_FIELD_TYPES.has(value['type'] as FieldType)
  ) {
    return false;
  }
  const options = value['options'];
  if (options === undefined) {
    return true;
  }
  return Array.isArray(options) && options.every(isSelectOption);
}

function isCellValue(value: unknown): value is CellValue {
  if (value === null || typeof value === 'string') {
    return true;
  }
  return typeof value === 'number' && Number.isFinite(value);
}

function isTableRecord(value: unknown): value is TableRecord {
  if (!isPlainObject(value) || typeof value['id'] !== 'string') {
    return false;
  }
  const values = value['values'];
  if (!isPlainObject(values)) {
    return false;
  }
  return Object.values(values).every(isCellValue);
}

function isTable(value: unknown): value is Table {
  if (!isPlainObject(value) || typeof value['name'] !== 'string') {
    return false;
  }
  return (
    Array.isArray(value['fields']) &&
    value['fields'].every(isField) &&
    Array.isArray(value['records']) &&
    value['records'].every(isTableRecord)
  );
}

function isStatusFilter(value: unknown): value is StatusFilter {
  if (!isPlainObject(value)) {
    return false;
  }
  return typeof value['fieldId'] === 'string' && typeof value['optionId'] === 'string';
}

function isSort(value: unknown): value is Sort {
  if (!isPlainObject(value)) {
    return false;
  }
  return (
    typeof value['fieldId'] === 'string' &&
    (value['direction'] === 'asc' || value['direction'] === 'desc')
  );
}

function isViewState(value: unknown): value is ViewState {
  if (!isPlainObject(value) || typeof value['search'] !== 'string') {
    return false;
  }
  const filter = value['filter'];
  const sort = value['sort'];
  const filterOk = filter === null || isStatusFilter(filter);
  const sortOk = sort === null || isSort(sort);
  return filterOk && sortOk;
}

/**
 * Validates an unknown IndexedDB payload against the version 1 document schema.
 * Returns the typed document if valid, or null when damaged or unrecognized.
 */
export function validateStoredDocument(raw: unknown): StoredDocument | null {
  if (!isPlainObject(raw) || raw['version'] !== 1) {
    return null;
  }
  const table = raw['table'];
  const view = raw['view'];
  if (!isTable(table) || !isViewState(view)) {
    return null;
  }
  return { version: 1, table, view };
}
