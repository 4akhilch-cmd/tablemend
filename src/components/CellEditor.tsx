/** @file Inline cell editors for text, number, date, and select fields inside the desktop grid. */
import type { CommitMove } from '../hooks/gridNavHelpers';
import type { KeyboardEvent, ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { CellValue, Field, SelectOption } from '../core/types';

/** Props for CellEditor. */
export interface CellEditorProps {
  readonly field: Field;
  readonly recordId: string;
  readonly raw: string;
  readonly error: string | null;
  readonly onChangeRaw: (raw: string) => void;
  readonly onCommit: (move?: CommitMove) => void;
  readonly onCommitDirect: (value: CellValue, move?: CommitMove) => void;
  readonly onCancel: () => void;
}

function handleListboxKey(
  e: KeyboardEvent<HTMLUListElement>,
  args: {
    readonly options: readonly SelectOption[];
    readonly activeIdx: number;
    readonly setActiveIdx: (fn: (i: number) => number) => void;
    readonly onCommitDirect: (value: CellValue, move?: CommitMove) => void;
    readonly onCancel: () => void;
  },
): void {
  if (e.key === 'Escape') {
    e.preventDefault();
    args.onCancel();
    return;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    args.setActiveIdx((i) => Math.min(i + 1, args.options.length - 1));
    return;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    args.setActiveIdx((i) => Math.max(i - 1, 0));
    return;
  }
  if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    const chosen = args.options[args.activeIdx];
    args.onCommitDirect(chosen ? chosen.id : null, e.key === 'Tab' ? 'right' : 'down');
  }
}

function SelectOptionRow(props: {
  readonly opt: SelectOption;
  readonly selected: boolean;
  readonly onPick: (id: string) => void;
}): ReactElement {
  return (
    <li
      role="option"
      aria-selected={props.selected}
      className="select-option"
      onMouseDown={(e) => {
        e.preventDefault();
        props.onPick(props.opt.id);
      }}
    >
      <span className={`status-tag tone-${props.opt.tone}`}>{props.opt.label}</span>
    </li>
  );
}

function SelectListbox(props: {
  readonly field: Field;
  readonly raw: string;
  readonly onCommitDirect: (value: CellValue, move?: CommitMove) => void;
  readonly onCancel: () => void;
}): ReactElement {
  const { field, raw, onCommitDirect, onCancel } = props;
  const options: readonly SelectOption[] = field.options ?? [];
  const initIdx = Math.max(
    0,
    options.findIndex((o) => o.id === raw),
  );
  const [activeIdx, setActiveIdx] = useState(initIdx);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.focus();
  }, []);

  return (
    <ul
      ref={listRef}
      role="listbox"
      aria-label={field.name}
      tabIndex={0}
      className="select-listbox"
      onKeyDown={(e) => {
        handleListboxKey(e, { options, activeIdx, setActiveIdx, onCommitDirect, onCancel });
      }}
      onBlur={onCancel}
    >
      {options.map((opt, idx) => (
        <SelectOptionRow
          key={opt.id}
          opt={opt}
          selected={idx === activeIdx}
          onPick={onCommitDirect}
        />
      ))}
    </ul>
  );
}

function handleInputKey(
  e: KeyboardEvent<HTMLInputElement>,
  onCommit: (move?: CommitMove) => void,
  onCancel: () => void,
): void {
  if (e.key === 'Enter') {
    e.preventDefault();
    onCommit('down');
    return;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    onCommit('right');
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    onCancel();
  }
}

function TextCellEditor(props: CellEditorProps): ReactElement {
  const { field, raw, error, onChangeRaw, onCommit, onCancel } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = error ? `err-${props.recordId}-${field.id}` : undefined;
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="cell-editor-wrap">
      <input
        ref={inputRef}
        type={field.type === 'date' ? 'date' : 'text'}
        inputMode={field.type === 'number' ? 'decimal' : undefined}
        className="cell-input"
        aria-label={field.name}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={errorId}
        value={raw}
        onChange={(e) => {
          onChangeRaw(e.target.value);
        }}
        onKeyDown={(e) => {
          handleInputKey(e, onCommit, onCancel);
        }}
        onBlur={() => {
          onCommit('stay');
        }}
      />
      {error && (
        <div id={errorId} role="alert" className="cell-error">
          {error}
        </div>
      )}
    </div>
  );
}

/** Renders the appropriate inline input or listbox for the cell currently being edited. */
export function CellEditor(props: CellEditorProps): ReactElement {
  if (props.field.type === 'select') {
    return (
      <div className="cell-editor-wrap">
        <SelectListbox
          field={props.field}
          raw={props.raw}
          onCommitDirect={props.onCommitDirect}
          onCancel={props.onCancel}
        />
      </div>
    );
  }
  return <TextCellEditor {...props} />;
}
