/** @file Toolbar with search, status filter, sort selector, and New row button (compact on phone). */
import type { ReactElement } from 'react';
import { useState } from 'react';
import type { Field, SaveState, Sort, ViewState } from '../core/types';
import { Icon } from './Icon';
import { SaveBadge } from './TopBar';

/** Props for Toolbar. */
export interface ToolbarProps {
  readonly fields: readonly Field[];
  readonly statusField: Field | undefined;
  readonly view: ViewState;
  readonly isPhone: boolean;
  readonly saveState: SaveState;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onChangeView: (view: ViewState) => void;
  readonly onAddRow: () => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onRetrySave: () => void;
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

function SearchField(props: {
  readonly view: ViewState;
  readonly onChangeView: (view: ViewState) => void;
}): ReactElement {
  return (
    <div className="field-control search-field">
      <label htmlFor="table-search" className="sr-only">
        Search
      </label>
      <span className="search-wrap">
        <span className="search-icon">
          <Icon name="search" />
        </span>
        <input
          id="table-search"
          type="search"
          className="text-input search-input"
          placeholder="Search jobs, owners..."
          value={props.view.search}
          onChange={(e) => {
            props.onChangeView({ ...props.view, search: e.target.value });
          }}
        />
      </span>
    </div>
  );
}

function PhoneActionStrip(props: ToolbarProps): ReactElement {
  return (
    <div className="phone-toolbar-actions">
      <div className="phone-icon-group">
        <button
          type="button"
          className="btn btn-icon"
          disabled={!props.canUndo}
          onClick={props.onUndo}
          aria-label="Undo"
        >
          <Icon name="undo" />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          disabled={!props.canRedo}
          onClick={props.onRedo}
          aria-label="Redo"
        >
          <Icon name="redo" />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={props.onAddRow}
          aria-label="New row"
        >
          <Icon name="plus" />
        </button>
      </div>
      <SaveBadge saveState={props.saveState} onRetrySave={props.onRetrySave} />
    </div>
  );
}

function PhoneToolbar(props: ToolbarProps): ReactElement {
  const [drawerOpen, setDrawerOpen] = useState(false);
  return (
    <div className="toolbar phone-toolbar" role="region" aria-label="Table controls">
      <div className="phone-toolbar-row">
        <SearchField view={props.view} onChangeView={props.onChangeView} />
        <button
          type="button"
          className="btn"
          aria-expanded={drawerOpen}
          onClick={() => {
            setDrawerOpen((p) => !p);
          }}
        >
          <Icon name="sliders" />
          Filter and sort
        </button>
      </div>
      {drawerOpen && (
        <div className="phone-filter-drawer">
          {props.statusField && (
            <StatusFilterSelect
              statusField={props.statusField}
              view={props.view}
              onChangeView={props.onChangeView}
            />
          )}
          <SortSelect fields={props.fields} view={props.view} onChangeView={props.onChangeView} />
        </div>
      )}
      <PhoneActionStrip {...props} />
    </div>
  );
}

/** Renders search, status filter, sort controls, and the New row action. */
export function Toolbar(props: ToolbarProps): ReactElement {
  if (props.isPhone) return <PhoneToolbar {...props} />;
  return (
    <div className="toolbar" role="region" aria-label="Table controls">
      <div className="toolbar-controls">
        <SearchField view={props.view} onChangeView={props.onChangeView} />
        {props.statusField && (
          <StatusFilterSelect
            statusField={props.statusField}
            view={props.view}
            onChangeView={props.onChangeView}
          />
        )}
        <SortSelect fields={props.fields} view={props.view} onChangeView={props.onChangeView} />
      </div>
      <button type="button" className="btn" onClick={props.onAddRow}>
        <Icon name="plus" />
        New row
      </button>
    </div>
  );
}
