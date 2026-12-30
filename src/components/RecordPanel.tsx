/** @file Non-modal desktop record detail panel with per-field save, Prev/Next, and Delete. */
import type { ReactElement } from 'react';
import { useEffect, useRef } from 'react';
import { usePanelDrafts } from '../hooks/usePanelDrafts';
import type { PanelDrafts } from '../hooks/usePanelDrafts';
import type { Command, Field, TableRecord } from '../core/types';
import { readFormattedField } from './conversionText';
import { Icon } from './Icon';
import { RecordFieldControl } from './PhoneEditSheet';

/** Props for RecordPanel. */
export interface RecordPanelProps {
  readonly record: TableRecord;
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
  readonly isGridEditing: boolean;
  readonly isBlockedByOverlay: boolean;
  readonly run: (command: Command) => void;
  readonly onSelectRecord: (recordId: string) => void;
  readonly onDelete: (recordId: string) => void;
  readonly onClose: () => void;
}

function usePanelEscape(disabled: boolean, onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || disabled || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [disabled, onClose]);
}

function PanelHeader({
  title,
  onClose,
}: {
  readonly title: string;
  readonly onClose: () => void;
}): ReactElement {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  return (
    <div className="record-panel-header">
      <h2 id="record-panel-title" className="record-panel-title">
        {title}
      </h2>
      <button
        ref={closeRef}
        type="button"
        className="btn btn-icon"
        aria-label="Close"
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

function PanelNav(props: {
  readonly records: readonly TableRecord[];
  readonly recordId: string;
  readonly onSelectRecord: (recordId: string) => void;
}): ReactElement {
  const index = props.records.findIndex((r) => r.id === props.recordId);
  const prevId = index > 0 ? props.records[index - 1]?.id : undefined;
  const nextId =
    index >= 0 && index < props.records.length - 1 ? props.records[index + 1]?.id : undefined;
  const onPrev = (): void => {
    if (prevId) props.onSelectRecord(prevId);
  };
  const onNext = (): void => {
    if (nextId) props.onSelectRecord(nextId);
  };
  return (
    <div className="record-panel-nav">
      <div className="record-panel-nav-btns">
        <button type="button" className="btn" disabled={!prevId} onClick={onPrev}>
          Previous
        </button>
        <button type="button" className="btn" disabled={!nextId} onClick={onNext}>
          Next
        </button>
      </div>
      {index >= 0 && (
        <span className="record-panel-pos">
          {index + 1} of {props.records.length}
        </span>
      )}
    </div>
  );
}

function PanelFields(props: PanelDrafts & { readonly fields: readonly Field[] }): ReactElement {
  return (
    <div className="record-panel-body">
      {props.fields.map((field) => (
        <RecordFieldControl
          key={field.id}
          field={field}
          idPrefix="panel"
          inputClassName="panel-input"
          value={props.drafts[field.id] ?? ''}
          error={props.errors[field.id]}
          onChange={(val) => {
            props.updateField(field, val);
          }}
          onBlur={() => {
            props.commitField(field);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && props.revertField(field)) e.stopPropagation();
            if (e.key === 'Enter' && field.type !== 'select') {
              e.preventDefault();
              props.commitField(field);
            }
          }}
        />
      ))}
    </div>
  );
}

/** Renders a non-modal 400px right-hand record panel with per-field saving and Prev/Next nav. */
export function RecordPanel(props: RecordPanelProps): ReactElement {
  const { record, fields, records, isGridEditing, isBlockedByOverlay, run, onDelete, onClose } =
    props;
  const form = usePanelDrafts(fields, record, run);
  usePanelEscape(isGridEditing || isBlockedByOverlay, onClose);
  const title = readFormattedField(fields, record, 'job') || 'Untitled job';
  const hasErrors = Object.keys(form.errors).length > 0;
  const handleSelect = (recordId: string): void => {
    if (!hasErrors) props.onSelectRecord(recordId);
  };
  const handleDelete = (): void => {
    onDelete(record.id);
    onClose();
  };
  return (
    <aside className="record-panel" aria-labelledby="record-panel-title">
      <PanelHeader title={title} onClose={onClose} />
      <PanelNav records={records} recordId={record.id} onSelectRecord={handleSelect} />
      <PanelFields fields={fields} {...form} />
      <div className="record-panel-footer">
        <button type="button" className="btn btn-danger" onClick={handleDelete}>
          <Icon name="trash" />
          Delete
        </button>
      </div>
    </aside>
  );
}
