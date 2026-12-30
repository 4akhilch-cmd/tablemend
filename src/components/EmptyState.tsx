/** @file Shared empty-state display and action prop interfaces for Grid and Phone views. */
import type { ReactElement } from 'react';

/** Callbacks for starting, confirming, and cancelling number conversion preview. */
export interface PreviewActions {
  readonly onStart: (fieldId: string) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Callbacks for row creation, deletion, and clearing active filters. */
export interface RowActions {
  readonly onDelete: (recordId: string) => void;
  readonly onAdd: () => void;
  /** Opens the record panel (Space in the grid). */
  readonly onOpen: (recordId: string) => void;
  readonly onClearFilters: () => void;
}

/** Props for EmptyState. */
export interface EmptyStateProps {
  readonly totalRecords: number;
  readonly onAddRow: () => void;
  readonly onClearFilters: () => void;
}

/** Renders the empty-table or no-matching-records message with a recovery action button. */
export function EmptyState(props: EmptyStateProps): ReactElement {
  const noRows = props.totalRecords === 0;
  return (
    <div className="empty-state">
      <p>{noRows ? 'No repairs yet' : 'Nothing matches'}</p>
      <button
        type="button"
        className={noRows ? 'btn btn-primary' : 'btn'}
        onClick={noRows ? props.onAddRow : props.onClearFilters}
      >
        {noRows ? 'New row' : 'Clear search and filter'}
      </button>
    </div>
  );
}
