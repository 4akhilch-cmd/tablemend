/** @file Full-screen phone edit sheet and shared record form helpers used by RecordPanel. */
import type { KeyboardEvent, ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { formatCell, parseCell } from '../core/cells';
import type { ParseResult } from '../core/cells';
import type { CellChange, CellValue, Command, Field, TableRecord } from '../core/types';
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

/** Props for a single labelled field input or select shared by PhoneEditSheet and RecordPanel. */
export interface RecordFieldControlProps {
  readonly field: Field;
  readonly idPrefix: string;
  readonly inputClassName: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (val: string) => void;
  readonly onBlur?: () => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

/** Formats one field value into its editable string draft. */
export function formatFieldDraft(field: Field, value: CellValue): string {
  if (value === null) return '';
  if (field.type === 'date' || field.type === 'select') return String(value);
  return formatCell(field, value);
}

/** Builds initial string drafts for all fields of a record. */
export function initialDrafts(
  fields: readonly Field[],
  record: TableRecord,
): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => [field.id, formatFieldDraft(field, record.values[field.id] ?? null)]),
  );
}

/** Parses one field's raw draft string into a typed CellValue or validation error. */
export function parseFieldDraft(field: Field, raw: string): ParseResult {
  return field.type === 'select' ? { ok: true, value: raw || null } : parseCell(field, raw);
}

/** Returns a shallow copy of a string map without the given key. */
export function omitKey(
  record: Readonly<Record<string, string>>,
  key: string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

function FieldSelect(props: {
  readonly field: Field;
  readonly inputId: string;
  readonly className: string;
  readonly value: string;
  readonly onChange: (val: string) => void;
  readonly onBlur?: () => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLSelectElement>) => void;
}): ReactElement {
  return (
    <select
      id={props.inputId}
      className={props.className}
      value={props.value}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
      onBlur={props.onBlur}
      onKeyDown={props.onKeyDown}
    >
      <option value="">No status</option>
      {(props.field.options ?? []).map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function FieldInput(props: {
  readonly field: Field;
  readonly inputId: string;
  readonly className: string;
  readonly value: string;
  readonly errId: string | undefined;
  readonly onChange: (val: string) => void;
  readonly onBlur?: () => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}): ReactElement {
  return (
    <input
      id={props.inputId}
      type={props.field.type === 'date' ? 'date' : 'text'}
      inputMode={props.field.type === 'number' ? 'decimal' : undefined}
      className={props.className}
      value={props.value}
      aria-invalid={props.errId ? 'true' : undefined}
      aria-describedby={props.errId}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
      onBlur={props.onBlur}
      onKeyDown={props.onKeyDown}
    />
  );
}

/** Renders one labelled field control (select or input) with inline error alert. */
export function RecordFieldControl(props: RecordFieldControlProps): ReactElement {
  const { field, idPrefix, inputClassName, value, error, onChange, onBlur, onKeyDown } = props;
  const inputId = `${idPrefix}-field-${field.id}`;
  const errId = error ? `${idPrefix}-err-${field.id}` : undefined;
  const shared = { field, inputId, className: inputClassName, value, onChange, onBlur, onKeyDown };
  return (
    <div className="sheet-field">
      <label htmlFor={inputId}>{field.name}</label>
      {field.type === 'select' ? (
        <FieldSelect {...shared} />
      ) : (
        <FieldInput {...shared} errId={errId} />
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
    const parsed = parseFieldDraft(field, drafts[field.id] ?? '');
    if (!parsed.ok) errors[field.id] = parsed.message;
    else if ((record.values[field.id] ?? null) !== parsed.value) {
      changes.push({ recordId: record.id, fieldId: field.id, value: parsed.value });
    }
  }
  return { changes, errors };
}

function SheetHeader({
  onClose,
  onSave,
}: {
  readonly onClose: () => void;
  readonly onSave: () => void;
}): ReactElement {
  const backBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    backBtnRef.current?.focus();
  }, []);
  return (
    <div className="edit-sheet-header">
      <button ref={backBtnRef} type="button" className="btn" onClick={onClose}>
        <Icon name="chevron-left" />
        Back
      </button>
      <h2 id="edit-sheet-title" className="edit-sheet-title">
        Edit repair
      </h2>
      <button type="button" className="btn btn-primary" onClick={onSave}>
        Done
      </button>
    </div>
  );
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
        <RecordFieldControl
          key={field.id}
          field={field}
          idPrefix="sheet"
          inputClassName="sheet-input"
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

function useSheetEscape(onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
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
