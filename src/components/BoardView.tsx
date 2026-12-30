/** @file Status board view with drag-and-drop columns, 50-card pagination, and phone switcher. */
import type { ReactElement } from 'react';
import { useState } from 'react';
import type { Command, Field, SelectOption, Table, TableRecord } from '../core/types';
import { boardColumns } from '../core/view';
import { BoardCard } from './BoardCard';

const BOARD_PAGE_SIZE = 50;

/** Props for BoardView. */
export interface BoardViewProps {
  readonly table: Table;
  readonly records: readonly TableRecord[];
  readonly statusField: Field;
  readonly isPhone: boolean;
  readonly run: (command: Command) => void;
  readonly onOpenRecord: (recordId: string) => void;
}

interface ColumnSpec {
  readonly option: SelectOption | null;
  readonly records: readonly TableRecord[];
}

function columnKey(option: SelectOption | null): string {
  return option ? option.id : '__none__';
}

function PhoneStatusSwitcher(props: {
  readonly columns: readonly ColumnSpec[];
  readonly activeKey: string;
  readonly onSelect: (key: string) => void;
}): ReactElement {
  return (
    <div className="board-switcher" role="group" aria-label="Status columns">
      {props.columns.map((col) => {
        const k = columnKey(col.option);
        const label = col.option ? col.option.label : 'No status';
        return (
          <button
            key={k}
            type="button"
            className="board-switch-btn"
            aria-pressed={k === props.activeKey}
            onClick={() => {
              props.onSelect(k);
            }}
          >
            {label} ({col.records.length})
          </button>
        );
      })}
    </div>
  );
}

interface BoardColumnProps {
  readonly column: ColumnSpec;
  readonly fields: readonly Field[];
  readonly statusOptions: readonly SelectOption[];
  readonly draggingId: string | null;
  readonly isOver: boolean;
  readonly onDragStart: (id: string) => void;
  readonly onDragEnd: () => void;
  readonly onDragOverCol: (key: string | null) => void;
  readonly onDropRecord: (recordId: string, optionId: string | null) => void;
  readonly onMoveTo: (recordId: string, optionId: string) => void;
  readonly onOpenRecord: (recordId: string) => void;
}

function BoardColumnCards(props: BoardColumnProps): ReactElement {
  const { column, fields, statusOptions, draggingId } = props;
  const [limit, setLimit] = useState(BOARD_PAGE_SIZE);
  if (column.records.length === 0) return <p className="board-empty">Nothing here</p>;
  const shown = column.records.slice(0, limit);
  const hasMore = column.records.length > limit;
  return (
    <>
      <ul className="board-list">
        {shown.map((record) => (
          <BoardCard
            key={record.id}
            record={record}
            fields={fields}
            statusOptions={statusOptions}
            currentStatusId={column.option ? column.option.id : null}
            isDragging={draggingId === record.id}
            onDragStart={props.onDragStart}
            onDragEnd={props.onDragEnd}
            onMoveTo={props.onMoveTo}
            onOpen={props.onOpenRecord}
          />
        ))}
      </ul>
      {hasMore && (
        <button
          type="button"
          className="btn board-show-more"
          onClick={() => {
            setLimit((prev) => prev + BOARD_PAGE_SIZE);
          }}
        >
          Show 50 more
        </button>
      )}
    </>
  );
}

function BoardColumn(props: BoardColumnProps): ReactElement {
  const { column, draggingId, isOver } = props;
  const key = columnKey(column.option);
  const title = column.option ? column.option.label : 'No status';
  const toneClass = column.option
    ? `status-tag tone-${column.option.tone}`
    : 'status-tag tone-grey';

  return (
    <section
      className={isOver ? 'board-col board-col-over' : 'board-col'}
      aria-label={title}
      onDragOver={(e) => {
        e.preventDefault();
        props.onDragOverCol(key);
      }}
      onDragLeave={() => {
        props.onDragOverCol(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        props.onDragOverCol(null);
        const id = e.dataTransfer.getData('text/plain') || draggingId;
        if (id) props.onDropRecord(id, column.option ? column.option.id : null);
      }}
    >
      <div className="board-col-header">
        <span className={toneClass}>{title}</span>
        <span className="board-count">{column.records.length}</span>
      </div>
      <BoardColumnCards {...props} />
    </section>
  );
}

function createMoveHandler(
  table: Table,
  statusField: Field,
  run: (command: Command) => void,
): (recordId: string, optionId: string | null) => void {
  const statusOptions = statusField.options ?? [];
  return (recordId, optionId) => {
    const rec = table.records.find((r) => r.id === recordId);
    if (!rec || (rec.values[statusField.id] ?? null) === optionId) return;
    const targetLabel = statusOptions.find((o) => o.id === optionId)?.label ?? 'No status';
    run({
      type: 'setCells',
      label: `Move to ${targetLabel}`,
      changes: [{ recordId, fieldId: statusField.id, value: optionId }],
    });
  };
}

/** Which card is being dragged and which column it is over. */
function useCardDrag() {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);
  const endDrag = (): void => {
    setDraggingId(null);
    setOverCol(null);
  };
  return { draggingId, setDraggingId, overCol, setOverCol, endDrag };
}

/** Renders the status board grouped by select options, with a status switcher on phone viewports. */
export function BoardView(props: BoardViewProps): ReactElement {
  const { table, records, statusField, isPhone, run, onOpenRecord } = props;
  const columns = boardColumns(table, records, statusField.id);
  const { draggingId, setDraggingId, overCol, setOverCol, endDrag } = useCardDrag();
  const [activeKey, setActiveKey] = useState<string>(() => columnKey(columns[0]?.option ?? null));
  const moveRecord = createMoveHandler(table, statusField, run);
  const visibleCols = isPhone ? columns.filter((c) => columnKey(c.option) === activeKey) : columns;
  const colsToShow = visibleCols.length > 0 ? visibleCols : columns.slice(0, 1);
  const shownKey = colsToShow[0] ? columnKey(colsToShow[0].option) : '';

  return (
    <div className="board-wrap">
      {isPhone && (
        <PhoneStatusSwitcher columns={columns} activeKey={shownKey} onSelect={setActiveKey} />
      )}
      <div className="board-columns">
        {colsToShow.map((column) => (
          <BoardColumn
            key={columnKey(column.option)}
            column={column}
            fields={table.fields}
            statusOptions={statusField.options ?? []}
            draggingId={draggingId}
            isOver={overCol === columnKey(column.option)}
            onDragStart={setDraggingId}
            onDragEnd={endDrag}
            onDragOverCol={setOverCol}
            onDropRecord={(recordId, optionId) => {
              endDrag();
              moveRecord(recordId, optionId);
            }}
            onMoveTo={moveRecord}
            onOpenRecord={onOpenRecord}
          />
        ))}
      </div>
    </div>
  );
}
