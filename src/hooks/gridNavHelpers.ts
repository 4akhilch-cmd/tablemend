/** @file Pure helper functions for grid navigation, scrolling, focus, and keyboard dispatch. */
import { formatCell } from '../core/cells';
import { isSingleCell } from '../core/range';
import type { CellRange } from '../core/range';
import type { CellValue, Command, Field, TableRecord } from '../core/types';
import type { RangeActions } from './useGridRange';
import { ROW_HEIGHT } from './useRowWindow';

const HEADER_FALLBACK = 40;
const FOOTER_FALLBACK = 36;
const MAX_FOCUS_FRAMES = 5;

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
  /** True when a search or filter may hide rows. */
  readonly isFiltered: boolean;
  readonly run: (command: Command) => void;
  readonly onNotice: (message: string) => void;
}

let recordLookup: ((recordId: string) => number) | null = null;

/** Registers a lookup from record id to current visible row index for new-row scrolling. */
export function registerRecordLookup(fn: ((recordId: string) => number) | null): void {
  recordLookup = fn;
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

function scrollHorizontal(scroller: HTMLElement, col: number): void {
  if (col <= 0) return;
  const headers = scroller.querySelectorAll<HTMLElement>('thead th');
  const target = headers[col + 1];
  const stickyLeft = (headers[0]?.offsetWidth ?? 56) + (headers[1]?.offsetWidth ?? 0);
  if (!target) return;
  const cellLeft = target.offsetLeft;
  const cellRight = cellLeft + target.offsetWidth;
  if (cellLeft - scroller.scrollLeft < stickyLeft) {
    scroller.scrollLeft = Math.max(0, cellLeft - stickyLeft);
  } else if (cellRight - scroller.scrollLeft > scroller.clientWidth) {
    scroller.scrollLeft = Math.max(0, cellRight - scroller.clientWidth);
  }
}

/** Scrolls the grid container so (row, col) is visible clear of sticky header, footer, and columns. */
export function scrollCellIntoView(scroller: HTMLElement, row: number, col: number): void {
  const headerH =
    scroller.querySelector('thead')?.getBoundingClientRect().height ?? HEADER_FALLBACK;
  const footerH =
    scroller.querySelector('tfoot')?.getBoundingClientRect().height ?? FOOTER_FALLBACK;
  const visibleH = Math.max(ROW_HEIGHT, scroller.clientHeight - headerH - footerH);
  const rowTop = row * ROW_HEIGHT;
  const rowBottom = rowTop + ROW_HEIGHT;
  if (rowTop < scroller.scrollTop) {
    scroller.scrollTop = rowTop;
  } else if (rowBottom > scroller.scrollTop + visibleH) {
    scroller.scrollTop = Math.max(0, rowBottom - visibleH);
  }
  scrollHorizontal(scroller, col);
}

/** Scrolls to (row, col) and moves DOM focus to its gridcell once rendered. */
export function focusGridCellDom(row: number, col: number): void {
  const scroller = document.querySelector<HTMLElement>('.grid-scroll');
  if (scroller) scrollCellIntoView(scroller, row, col);
  const selector = `[data-grid-cell="${String(row)}-${String(col)}"]`;
  const focusNow = (): boolean => {
    if (document.activeElement?.closest('.cell-editor-wrap')) return false;
    const cell = document.querySelector<HTMLElement>(selector);
    cell?.focus({ preventScroll: true });
    return cell !== null;
  };
  // At once, so the next key press starts from this cell even when keys come fast.
  if (focusNow()) return;
  const attempt = (left: number): void => {
    window.requestAnimationFrame(() => {
      if (!focusNow() && left > 1) attempt(left - 1);
    });
  };
  attempt(MAX_FOCUS_FRAMES);
}

/** After a click on another cell, goes back to the input whose value was not accepted. */
export function returnToInvalidInput(): void {
  window.requestAnimationFrame(() => {
    if (document.activeElement?.closest('.data-grid')) {
      document.querySelector<HTMLElement>('.cell-input')?.focus();
    }
  });
}

/** Scrolls to, selects, and focuses the first cell of a newly added row once rendered. */
export function focusNewRowDom(recordId: string): void {
  const selector = `[data-record-id="${CSS.escape(recordId)}"][data-grid-cell$="-0"]`;
  const attempt = (left: number): void => {
    window.requestAnimationFrame(() => {
      const scroller = document.querySelector<HTMLElement>('.grid-scroll');
      const idx = recordLookup ? recordLookup(recordId) : -1;
      if (scroller && idx >= 0) scrollCellIntoView(scroller, idx, 0);
      const cell = document.querySelector<HTMLElement>(selector);
      if (cell) {
        cell.click();
        cell.focus({ preventScroll: true });
      } else if (left > 1) {
        attempt(left - 1);
      }
    });
  };
  attempt(MAX_FOCUS_FRAMES);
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
  const lastRow = clampIndex(rowCount - 1, rowCount);
  const lastCol = clampIndex(colCount - 1, colCount);
  const moves: Readonly<Record<string, GridPos>> = {
    ArrowUp: { row: stepAxis(pos.row, -1, rowCount, jump), col: pos.col },
    ArrowDown: { row: stepAxis(pos.row, 1, rowCount, jump), col: pos.col },
    ArrowLeft: { row: pos.row, col: stepAxis(pos.col, -1, colCount, jump) },
    ArrowRight: { row: pos.row, col: stepAxis(pos.col, 1, colCount, jump) },
    Home: { row: jump ? 0 : pos.row, col: 0 },
    End: { row: jump ? lastRow : pos.row, col: lastCol },
  };
  return moves[event.key] ?? null;
}

function isPrintableKey(event: React.KeyboardEvent): boolean {
  return (
    !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1 && event.key !== ' '
  );
}

/** Arguments for dispatching a keydown event on a focused gridcell. */
export interface KeyDispatchArgs extends RangeActions {
  readonly event: React.KeyboardEvent;
  readonly pos: GridPos;
  readonly range: CellRange;
  readonly options: UseGridNavOptions;
  readonly startEdit: (row: number, col: number, initialRaw?: string) => void;
  readonly clearRange: () => void;
}

function dispatchNavigationKey(args: KeyDispatchArgs): boolean {
  const { event, pos, range, options } = args;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault();
    args.selectAll();
    return true;
  }
  if (event.key === 'Escape' && !isSingleCell(range)) {
    event.preventDefault();
    args.collapseRange();
    return true;
  }
  const arrow = computeArrowTarget(event, pos, options.records.length, options.fields.length);
  if (!arrow) return false;
  event.preventDefault();
  if (event.shiftKey) args.extendSelection(arrow.row, arrow.col, true);
  else args.selectCell(arrow.row, arrow.col, true);
  return true;
}

function canTypeToEdit(field: Field | undefined, event: React.KeyboardEvent): boolean {
  if (!field || (field.type !== 'text' && field.type !== 'number')) return false;
  return isPrintableKey(event);
}

/** Handles range navigation, Ctrl+A, Esc, Enter/F2 editing, Delete clearing, and type-to-edit. */
export function dispatchGridKey(args: KeyDispatchArgs): void {
  if (dispatchNavigationKey(args) || args.options.isPreviewing) return;
  const { event, pos, options, startEdit, clearRange } = args;
  if (event.key === 'Enter' || event.key === 'F2') {
    event.preventDefault();
    startEdit(pos.row, pos.col);
    return;
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    clearRange();
    return;
  }
  if (canTypeToEdit(options.fields[pos.col], event)) {
    event.preventDefault();
    startEdit(pos.row, pos.col, event.key);
  }
}
