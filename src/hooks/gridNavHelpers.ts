/** @file Pure helper functions for grid navigation, focus, and keyboard dispatch. */
import { formatCell } from '../core/cells';
import type { CellValue, Command, Field, TableRecord } from '../core/types';

/** Coordinates of the selected cell inside the visible grid. */
export interface GridPos {
  readonly row: number;
  readonly col: number;
}

/** Where the selection goes after an edit is saved. */
export type CommitMove = 'down' | 'right' | 'stay';

/** Active inline cell edit state. */
export interface EditingCell {
  readonly recordId: string;
  readonly fieldId: string;
  readonly raw: string;
  readonly error: string | null;
}

/** Options passed to useGridNav. */
export interface UseGridNavOptions {
  readonly fields: readonly Field[];
  readonly records: readonly TableRecord[];
  readonly isPreviewing: boolean;
  readonly run: (command: Command) => void;
  readonly onNotice: (message: string) => void;
}

/** Clamps an index into [0, max - 1], returning 0 when max <= 0. */
export function clampIndex(value: number, max: number): number {
  return max <= 0 ? 0 : Math.max(0, Math.min(value, max - 1));
}

/** Converts a stored CellValue to the initial raw string for an inline editor. */
export function rawValueForEdit(field: Field, value: CellValue): string {
  if (value === null) return '';
  if (field.type === 'date' || field.type === 'select') return String(value);
  return formatCell(field, value);
}

/** Moves DOM focus to the gridcell at (row, col) on the next animation frame. */
export function focusGridCellDom(row: number, col: number): void {
  window.requestAnimationFrame(() => {
    document
      .querySelector<HTMLElement>(`[data-grid-cell="${String(row)}-${String(col)}"]`)
      ?.focus();
  });
}

/** After a click on another cell, goes back to the input whose value was not accepted. */
export function returnToInvalidInput(): void {
  window.requestAnimationFrame(() => {
    if (document.activeElement?.closest('.data-grid')) {
      document.querySelector<HTMLElement>('.cell-input')?.focus();
    }
  });
}

/** Focuses and selects the first cell of a row that was just added, once it is on screen. */
export function focusNewRowDom(recordId: string): void {
  window.requestAnimationFrame(() => {
    const cell = document.querySelector<HTMLElement>(
      `[data-record-id="${CSS.escape(recordId)}"][data-grid-cell$="-0"]`,
    );
    cell?.click();
    cell?.focus();
  });
}

function stepAxis(current: number, delta: number, max: number, jump: boolean): number {
  if (jump) return delta < 0 ? 0 : clampIndex(max - 1, max);
  return clampIndex(current + delta, max);
}

function computeArrowTarget(
  event: React.KeyboardEvent,
  pos: GridPos,
  rowCount: number,
  colCount: number,
): GridPos | null {
  const jump = event.ctrlKey || event.metaKey;
  const moves: Readonly<Record<string, GridPos>> = {
    ArrowUp: { row: stepAxis(pos.row, -1, rowCount, jump), col: pos.col },
    ArrowDown: { row: stepAxis(pos.row, 1, rowCount, jump), col: pos.col },
    ArrowLeft: { row: pos.row, col: stepAxis(pos.col, -1, colCount, jump) },
    ArrowRight: { row: pos.row, col: stepAxis(pos.col, 1, colCount, jump) },
    Home: { row: pos.row, col: 0 },
    End: { row: pos.row, col: clampIndex(colCount - 1, colCount) },
  };
  return moves[event.key] ?? null;
}

function isPrintableKey(event: React.KeyboardEvent): boolean {
  return (
    !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1 && event.key !== ' '
  );
}

/** Arguments for dispatching a keydown event on a focused gridcell. */
export interface KeyDispatchArgs {
  readonly event: React.KeyboardEvent;
  readonly pos: GridPos;
  readonly options: UseGridNavOptions;
  readonly selectCell: (row: number, col: number, moveFocus?: boolean) => void;
  readonly startEdit: (row: number, col: number, initialRaw?: string) => void;
  readonly clearCell: (recordId: string, field: Field) => void;
}

function dispatchEditKey(args: KeyDispatchArgs, record: TableRecord, field: Field): void {
  const { event, pos, startEdit, clearCell } = args;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    clearCell(record.id, field);
    return;
  }
  const canType = field.type === 'text' || field.type === 'number';
  if (canType && isPrintableKey(event)) {
    event.preventDefault();
    startEdit(pos.row, pos.col, event.key);
  }
}

/** Handles arrow navigation, Enter/F2 editing, Delete clearing, and type-to-edit on gridcells. */
export function dispatchGridKey(args: KeyDispatchArgs): void {
  const { event, pos, options, selectCell, startEdit } = args;
  const arrow = computeArrowTarget(event, pos, options.records.length, options.fields.length);
  if (arrow) {
    event.preventDefault();
    selectCell(arrow.row, arrow.col, true);
    return;
  }
  if (options.isPreviewing) return;
  if (event.key === 'Enter' || event.key === 'F2') {
    event.preventDefault();
    startEdit(pos.row, pos.col);
    return;
  }
  const record = options.records[pos.row];
  const field = options.fields[pos.col];
  if (record && field) dispatchEditKey(args, record, field);
}
