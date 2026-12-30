/** @file Board card showing clickable job title, owner, time, date, drag handle, and Move to menu. */
import type { ReactElement } from 'react';
import { useCallback, useRef, useState } from 'react';
import type { Field, SelectOption, TableRecord } from '../core/types';
import { useDismissableMenu } from '../hooks/useDismissableMenu';
import { readFormattedField } from './conversionText';

/** Props for BoardCard. */
export interface BoardCardProps {
  readonly record: TableRecord;
  readonly fields: readonly Field[];
  readonly statusOptions: readonly SelectOption[];
  readonly currentStatusId: string | null;
  readonly isDragging: boolean;
  readonly onDragStart: (recordId: string) => void;
  readonly onDragEnd: () => void;
  readonly onMoveTo: (recordId: string, optionId: string) => void;
  readonly onOpen: (recordId: string) => void;
}

function MoveOptionList(props: {
  readonly statusOptions: readonly SelectOption[];
  readonly currentStatusId: string | null;
  readonly onPick: (optionId: string) => void;
}): ReactElement {
  return (
    <div role="menu" className="popover-menu">
      {props.statusOptions
        .filter((opt) => opt.id !== props.currentStatusId)
        .map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="menuitem"
            className="popover-item"
            onClick={() => {
              props.onPick(opt.id);
            }}
          >
            <span className={`status-tag tone-${opt.tone}`}>{opt.label}</span>
          </button>
        ))}
    </div>
  );
}

function MoveMenu(props: {
  readonly job: string;
  readonly statusOptions: readonly SelectOption[];
  readonly currentStatusId: string | null;
  readonly onSelect: (optionId: string) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  useDismissableMenu(open, menuRef, close);

  return (
    <div ref={menuRef} className="board-card-actions">
      <button
        type="button"
        className="btn move-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Move to another status for ${props.job}`}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        Move to
      </button>
      {open && (
        <MoveOptionList
          statusOptions={props.statusOptions}
          currentStatusId={props.currentStatusId}
          onPick={(optionId) => {
            close();
            props.onSelect(optionId);
          }}
        />
      )}
    </div>
  );
}

const CARD_META_FIELDS = ['owner', 'time', 'due'] as const;

function BoardCardMeta(props: {
  readonly fields: readonly Field[];
  readonly record: TableRecord;
}): ReactElement {
  return (
    <div className="board-card-meta">
      {CARD_META_FIELDS.map((id) => {
        const text = readFormattedField(props.fields, props.record, id);
        return text ? <span key={id}>{text}</span> : null;
      })}
    </div>
  );
}

/** Renders a single draggable board card with a clickable title button and Move to menu. */
export function BoardCard(props: BoardCardProps): ReactElement {
  const { record, fields, statusOptions, currentStatusId, isDragging } = props;
  const job = readFormattedField(fields, record, 'job') || 'Untitled job';

  return (
    <li
      className={isDragging ? 'board-card board-card-dragging' : 'board-card'}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', record.id);
        e.dataTransfer.effectAllowed = 'move';
        props.onDragStart(record.id);
      }}
      onDragEnd={props.onDragEnd}
    >
      <button
        type="button"
        className="board-card-title"
        onClick={() => {
          props.onOpen(record.id);
        }}
      >
        {job}
      </button>
      <div className="board-card-footer">
        <BoardCardMeta fields={fields} record={record} />
        <MoveMenu
          job={job}
          statusOptions={statusOptions}
          currentStatusId={currentStatusId}
          onSelect={(optionId) => {
            props.onMoveTo(record.id, optionId);
          }}
        />
      </div>
    </li>
  );
}
