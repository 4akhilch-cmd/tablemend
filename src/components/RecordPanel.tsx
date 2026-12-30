/** @file Non-modal desktop record detail panel with per-field save, Prev/Next, and Delete. */
import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { CellValue, Command, Field, TableRecord } from '../core/types';
import { readFormattedField } from './conversionText';
import { Icon } from './Icon';
import {
  formatFieldDraft,
  initialDrafts,
  omitKey,
  parseFieldDraft,
  RecordFieldControl,
} from './PhoneEditSheet';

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

interface DraftState {
  readonly recordId: string;
  readonly values: Readonly<Record<string, CellValue>>;
  readonly drafts: Readonly<Record<string, string>>;
  readonly errors: Readonly<Record<string, string>>;
}

function syncDraftState(
  prev: DraftState,
  fields: readonly Field[],
  record: TableRecord,
): DraftState {
  if (prev.recordId !== record.id) {
    return {
      recordId: record.id,
      values: record.values,
      drafts: initialDrafts(fields, record),
      errors: {},
    };
  }
  const drafts: Record<string, string> = { ...prev.drafts };
  let errors: Record<string, string> = { ...prev.errors };
  for (const field of fields) {
    const val = record.values[field.id] ?? null;
    if (val !== (prev.values[field.id] ?? null)) {
      drafts[field.id] = formatFieldDraft(field, val);
      errors = omitKey(errors, field.id);
    }
  }
  return { recordId: record.id, values: record.values, drafts, errors };
}

function applyParsedField(
  prev: DraftState,
  field: Field,
  record: TableRecord,
  raw: string,
): { readonly next: DraftState; readonly command: Command | null } {
  const parsed = parseFieldDraft(field, raw);
  if (!parsed.ok) {
    return {
      next: { ...prev, errors: { ...prev.errors, [field.id]: parsed.message } },
      command: null,
    };
  }
  const next: DraftState = {
    ...prev,
    drafts: { ...prev.drafts, [field.id]: formatFieldDraft(field, parsed.value) },
    errors: omitKey(prev.errors, field.id),
  };
  const command: Command | null =
    (record.values[field.id] ?? null) !== parsed.value
      ? {
          type: 'setCells',
          label: `Edit ${field.name}`,
          changes: [{ recordId: record.id, fieldId: field.id, value: parsed.value }],
        }
      : null;
  return { next, command };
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

function usePanelDrafts(
  fields: readonly Field[],
  record: TableRecord,
  run: (command: Command) => void,
) {
  const [state, setState] = useState<DraftState>(() => ({
    recordId: record.id,
    values: record.values,
    drafts: initialDrafts(fields, record),
    errors: {},
  }));
  if (state.recordId !== record.id || state.values !== record.values) {
    setState((prev) => syncDraftState(prev, fields, record));
  }
  const commitField = (field: Field, rawOverride?: string): void => {
    const { next, command } = applyParsedField(
      state,
      field,
      record,
      rawOverride ?? state.drafts[field.id] ?? '',
    );
    setState(next);
    if (command) run(command);
  };
  const updateField = (field: Field, val: string): void => {
    setState((prev) => ({
      ...prev,
      drafts: { ...prev.drafts, [field.id]: val },
      errors: omitKey(prev.errors, field.id),
    }));
    if (field.type === 'select') commitField(field, val);
  };
  return { drafts: state.drafts, errors: state.errors, commitField, updateField };
}

function PanelFields(props: {
  readonly fields: readonly Field[];
  readonly drafts: Readonly<Record<string, string>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly updateField: (field: Field, val: string) => void;
  readonly commitField: (field: Field) => void;
}): ReactElement {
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
  const handleDelete = (): void => {
    onDelete(record.id);
    onClose();
  };
  return (
    <aside className="record-panel" aria-labelledby="record-panel-title">
      <PanelHeader title={title} onClose={onClose} />
      <PanelNav records={records} recordId={record.id} onSelectRecord={props.onSelectRecord} />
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
