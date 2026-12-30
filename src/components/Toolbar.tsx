/** @file Toolbar with search, status filter, sort selector, and New row button. */
import type { ReactElement, RefObject } from 'react';
import type { Field, Sort, ViewState } from '../core/types';
import { Icon } from './Icon';

/** Props for Toolbar. */
export interface ToolbarProps {
  readonly fields: readonly Field[];
  readonly statusField: Field | undefined;
  readonly view: ViewState;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly onChangeView: (view: ViewState) => void;
  readonly onAddRow: () => void;
}

function encodeSort(sort: Sort | null): string {
  return sort ? `${sort.fieldId}:${sort.direction}` : '';
}

function decodeSort(raw: string): Sort | null {
  if (!raw) return null;
  const [fieldId, dir] = raw.split(':');
  if (!fieldId || (dir !== 'asc' && dir !== 'desc')) return null;
  return { fieldId, direction: dir };
}

function StatusFilterSelect(props: {
  readonly statusField: Field;
  readonly view: ViewState;
  readonly onChangeView: (view: ViewState) => void;
}): ReactElement {
  const { statusField, view, onChangeView } = props;
  return (
    <div className="field-control">
      <label htmlFor="status-filter" className="field-label">
        Status
      </label>
      <select
        id="status-filter"
        className="select-input"
        value={view.filter?.optionId ?? ''}
        onChange={(e) => {
          const optionId = e.target.value;
          onChangeView({
            ...view,
            filter: optionId ? { fieldId: statusField.id, optionId } : null,
          });
        }}
      >
        <option value="">All statuses</option>
        {(statusField.options ?? []).map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SortSelect(props: {
  readonly fields: readonly Field[];
  readonly view: ViewState;
  readonly onChangeView: (view: ViewState) => void;
}): ReactElement {
  const { fields, view, onChangeView } = props;
  return (
    <div className="field-control">
      <label htmlFor="sort-select" className="field-label">
        Sort
      </label>
      <select
        id="sort-select"
        className="select-input"
        value={encodeSort(view.sort)}
        onChange={(e) => {
          onChangeView({ ...view, sort: decodeSort(e.target.value) });
        }}
      >
        <option value="">Default order</option>
        {fields.map((field) => (
          <optgroup key={field.id} label={field.name}>
            <option value={`${field.id}:asc`}>{field.name} (A to Z / low to high)</option>
            <option value={`${field.id}:desc`}>{field.name} (Z to A / high to low)</option>
          </optgroup>
        ))}
      </select>
    </div>
  );
}

/** Renders search, status filter, sort controls, and the New row action. */
export function Toolbar(props: ToolbarProps): ReactElement {
  const { fields, statusField, view, searchInputRef, onChangeView, onAddRow } = props;
  return (
    <div className="toolbar" role="region" aria-label="Table controls">
      <div className="toolbar-controls">
        <div className="field-control">
          <label htmlFor="table-search" className="sr-only">
            Search
          </label>
          <span className="search-wrap">
            <span className="search-icon">
              <Icon name="search" />
            </span>
            <input
              ref={searchInputRef}
              id="table-search"
              type="search"
              className="text-input search-input"
              placeholder="Search jobs, owners..."
              value={view.search}
              onChange={(e) => {
                onChangeView({ ...view, search: e.target.value });
              }}
            />
          </span>
        </div>
        {statusField && (
          <StatusFilterSelect statusField={statusField} view={view} onChangeView={onChangeView} />
        )}
        <SortSelect fields={fields} view={view} onChangeView={onChangeView} />
      </div>
      <button type="button" className="btn btn-primary" onClick={onAddRow}>
        <Icon name="plus" />
        New row
      </button>
    </div>
  );
}
