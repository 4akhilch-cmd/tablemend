/** @file Full-screen phone edit sheet with 16px labelled inputs, inline validation, and focus return. */
import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { formatCell, parseCell } from '../core/cells';
import type { CellChange, Command, Field, TableRecord } from '../core/types';
import { useModalFocus } from '../hooks/useModalFocus';
import { Icon } from './Icon';

/** Props for PhoneEditSheet. */
export interface PhoneEditSheetProps {
  readonly record: TableRecord;
  readonly fields: readonly Field[];
  readonly run: (command: Command) => void;
  readonly onDelete: (recordId: string) => void;
  readonly onClose: () => void;
}

function initialDrafts(fields: readonly Field[], record: TableRecord): Record<string, string> {
  const drafts: Record<string, string> = {};
  for (const field of fields) {
    const val = record.values[field.id] ?? null;
    if (val === null) drafts[field.id] = '';
    else if (field.type === 'date' || field.type === 'select') drafts[field.id] = String(val);
    else drafts[field.id] = formatCell(field, val);
  }
  return drafts;
}

function SheetSelect(props: {
  readonly field: Field;
  readonly inputId: string;
  readonly value: string;
  readonly onChange: (val: string) => void;
}): ReactElement {
  const opts = props.field.options ?? [];
  return (
    <select
      id={props.inputId}
      className="sheet-input"
      value={props.value}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    >
      <option value="">No status</option>
      {opts.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function SheetFieldControl(props: {
  readonly field: Field;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (val: string) => void;
}): ReactElement {
  const { field, value, error, onChange } = props;
  const inputId = `sheet-field-${field.id}`;
  const errId = error ? `sheet-err-${field.id}` : undefined;
  return (
    <div className="sheet-field">
      <label htmlFor={inputId}>{field.name}</label>
      {field.type === 'select' ? (
        <SheetSelect field={field} inputId={inputId} value={value} onChange={onChange} />
      ) : (
        <input
          id={inputId}
          type={field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          className="sheet-input"
          value={value}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errId}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        />
      )}
      {error && (
        <span id={errId} role="alert" className="sheet-error">
          {error}
        </span>
      )}
    </div>
  );
}

function collectSheetChanges(
  fields: readonly Field[],
  record: TableRecord,
  drafts: Readonly<Record<string, string>>,
): { readonly changes: CellChange[]; readonly errors: Record<string, string> } {
  const changes: CellChange[] = [];
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const raw = drafts[field.id] ?? '';
    if (field.type === 'select') {
      const nextVal = raw || null;
      if ((record.values[field.id] ?? null) !== nextVal)
        changes.push({ recordId: record.id, fieldId: field.id, value: nextVal });
      continue;
    }
    const parsed = parseCell(field, raw);
    if (!parsed.ok) errors[field.id] = parsed.message;
    else if ((record.values[field.id] ?? null) !== parsed.value) {
      changes.push({ recordId: record.id, fieldId: field.id, value: parsed.value });
    }
  }
  return { changes, errors };
}

function omitKey(record: Readonly<Record<string, string>>, key: string): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(record)) {
    if (k !== key) next[k] = v;
  }
  return next;
}

function SheetHeader(props: {
  readonly onClose: () => void;
  readonly onSave: () => void;
}): ReactElement {
  const backBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    backBtnRef.current?.focus();
  }, []);
  return (
    <div className="edit-sheet-header">
      <button ref={backBtnRef} type="button" className="btn" onClick={props.onClose}>
        <Icon name="chevron-left" />
        Back
      </button>
      <h2 id="edit-sheet-title" className="edit-sheet-title">
        Edit repair
      </h2>
      <button type="button" className="btn btn-primary" onClick={props.onSave}>
        Done
      </button>
    </div>
  );
}

function useSheetEscape(onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
}

function SheetBody(props: {
  readonly fields: readonly Field[];
  readonly drafts: Readonly<Record<string, string>>;
  readonly errors: Readonly<Record<string, string>>;
  readonly onUpdateField: (fieldId: string, val: string) => void;
}): ReactElement {
  return (
    <div className="edit-sheet-body">
      {props.fields.map((field) => (
        <SheetFieldControl
          key={field.id}
          field={field}
          value={props.drafts[field.id] ?? ''}
          error={props.errors[field.id]}
          onChange={(v) => {
            props.onUpdateField(field.id, v);
          }}
        />
      ))}
    </div>
  );
}

function SheetFooter({ onDelete }: { readonly onDelete: () => void }): ReactElement {
  return (
    <div className="edit-sheet-footer">
      <button type="button" className="btn btn-danger" onClick={onDelete}>
        <Icon name="trash" />
        Delete row
      </button>
    </div>
  );
}

/** Renders a full-screen mobile edit sheet for one record, validating all fields before saving. */
export function PhoneEditSheet(props: PhoneEditSheetProps): ReactElement {
  const { record, fields, run, onDelete, onClose } = props;
  const [drafts, setDrafts] = useState<Record<string, string>>(() => initialDrafts(fields, record));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const sheetRef = useRef<HTMLDivElement>(null);
  useSheetEscape(onClose);
  useModalFocus(sheetRef);

  const handleSave = (): void => {
    const { changes, errors: nextErrors } = collectSheetChanges(fields, record, drafts);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    if (changes.length > 0) run({ type: 'setCells', label: 'Edit repair', changes });
    onClose();
  };
  const updateField = (fieldId: string, val: string): void => {
    setDrafts((prev) => ({ ...prev, [fieldId]: val }));
    setErrors((prev) => omitKey(prev, fieldId));
  };

  return (
    <div
      ref={sheetRef}
      className="edit-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-sheet-title"
    >
      <SheetHeader onClose={onClose} onSave={handleSave} />
      <SheetBody fields={fields} drafts={drafts} errors={errors} onUpdateField={updateField} />
      <SheetFooter
        onDelete={() => {
          onDelete(record.id);
          onClose();
        }}
      />
    </div>
  );
}
