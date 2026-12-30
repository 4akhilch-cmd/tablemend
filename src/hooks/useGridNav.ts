/** @file Roving focus, range selection, keyboard navigation, inline editing, and copy/paste. */
import { useCallback, useState } from 'react';
import { parseCell } from '../core/cells';
import type { CellRange } from '../core/range';
import type { CellValue, Field } from '../core/types';
import type { CommitMove, EditingCell, GridPos, UseGridNavOptions } from './gridNavHelpers';
import {
  clampIndex,
  dispatchGridKey,
  focusGridCellDom,
  rawValueForEdit,
  returnToInvalidInput,
} from './gridNavHelpers';
import { useGridClipboard } from './useGridClipboard';
import type { GridRangeController, RangeActions, RangeDragActions } from './useGridRange';
import { useGridRange } from './useGridRange';

export type { EditingCell, GridPos, UseGridNavOptions } from './gridNavHelpers';

/** Return API of useGridNav. */
export interface GridNavController extends RangeActions, RangeDragActions {
  readonly selected: GridPos;
  readonly range: CellRange;
  readonly editing: EditingCell | null;
  readonly pinnedRecordId: string | null;
  readonly startEdit: (row: number, col: number, initialRaw?: string) => void;
  readonly updateRaw: (raw: string) => void;
  readonly commitEdit: (move?: CommitMove) => void;
  readonly commitDirectValue: (
    recordId: string,
    field: Field,
    value: CellValue,
    move?: CommitMove,
  ) => void;
  readonly cancelEdit: () => void;
  /** Keeps one row visible even if the filter would hide it; null lets go. */
  readonly pinRow: (recordId: string | null) => void;
  readonly handleCellKeyDown: (event: React.KeyboardEvent, row: number, col: number) => void;
  readonly handlePasteText: (text: string) => void;
  readonly clearRange: () => void;
}

function useGridCommit(
  options: UseGridNavOptions,
  safeSelected: GridPos,
  selectCell: (row: number, col: number, moveFocus?: boolean) => void,
  setEditing: React.Dispatch<React.SetStateAction<EditingCell | null>>,
) {
  const { fields, records, run } = options;
  return useCallback(
    (recordId: string, field: Field, value: CellValue, move?: CommitMove) => {
      const record = records.find((r) => r.id === recordId);
      setEditing(null);
      if ((record?.values[field.id] ?? null) !== value) {
        run({
          type: 'setCells',
          label: `Edit ${field.name}`,
          changes: [{ recordId, fieldId: field.id, value }],
        });
      }
      if (move === 'stay') return;
      const nextRow =
        move === 'down' ? clampIndex(safeSelected.row + 1, records.length) : safeSelected.row;
      const nextCol =
        move === 'right' ? clampIndex(safeSelected.col + 1, fields.length) : safeSelected.col;
      selectCell(nextRow, nextCol, true);
    },
    [fields.length, records, run, safeSelected.col, safeSelected.row, selectCell, setEditing],
  );
}

function useStartEdit(
  options: UseGridNavOptions,
  selectCell: (row: number, col: number, moveFocus?: boolean) => void,
  setPinnedRecordId: (id: string | null) => void,
  setEditing: React.Dispatch<React.SetStateAction<EditingCell | null>>,
) {
  const { fields, records, isPreviewing } = options;
  return useCallback(
    (row: number, col: number, initialRaw?: string) => {
      const record = records[row];
      const field = fields[col];
      if (isPreviewing || !record || !field) return;
      const raw = initialRaw ?? rawValueForEdit(field, record.values[field.id] ?? null);
      selectCell(row, col, false);
      setPinnedRecordId(record.id);
      setEditing({ recordId: record.id, fieldId: field.id, raw, error: null });
    },
    [fields, isPreviewing, records, selectCell, setEditing, setPinnedRecordId],
  );
}

function useGridEditing(
  options: UseGridNavOptions,
  safeSelected: GridPos,
  selectCell: (row: number, col: number, moveFocus?: boolean) => void,
  setPinnedRecordId: (id: string | null) => void,
) {
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const commitDirectValue = useGridCommit(options, safeSelected, selectCell, setEditing);
  const startEdit = useStartEdit(options, selectCell, setPinnedRecordId, setEditing);

  const commitEdit = useCallback(
    (move?: CommitMove) => {
      const field = editing ? options.fields.find((f) => f.id === editing.fieldId) : undefined;
      if (!editing || !field) {
        setEditing(null);
        return;
      }
      const parsed = parseCell(field, editing.raw);
      if (!parsed.ok) {
        setEditing({ ...editing, error: parsed.message });
        returnToInvalidInput();
      } else commitDirectValue(editing.recordId, field, parsed.value, move);
    },
    [commitDirectValue, editing, options.fields],
  );

  const updateRaw = useCallback((raw: string) => {
    setEditing((prev) => (prev ? { ...prev, raw, error: null } : null));
  }, []);
  const cancelEdit = useCallback(() => {
    setEditing(null);
    focusGridCellDom(safeSelected.row, safeSelected.col);
  }, [safeSelected.col, safeSelected.row]);
  return { editing, startEdit, updateRaw, commitEdit, commitDirectValue, cancelEdit };
}

function useCellKeyHandler(
  options: UseGridNavOptions,
  rangeApi: GridRangeController,
  startEdit: (row: number, col: number, initialRaw?: string) => void,
  clearRange: () => void,
) {
  return useCallback(
    (event: React.KeyboardEvent, row: number, col: number) => {
      dispatchGridKey({
        event,
        pos: { row, col },
        range: rangeApi.range,
        options,
        selectCell: rangeApi.selectCell,
        extendSelection: rangeApi.extendSelection,
        selectAll: rangeApi.selectAll,
        collapseRange: rangeApi.collapseRange,
        startEdit,
        clearRange,
      });
    },
    [clearRange, options, rangeApi, startEdit],
  );
}

function useGuardedSelection(rangeApi: GridRangeController, hasError: boolean) {
  const selectCell = useCallback(
    (row: number, col: number, moveFocus?: boolean) => {
      if (!hasError) rangeApi.selectCell(row, col, moveFocus);
    },
    [hasError, rangeApi],
  );
  const startDrag = useCallback(
    (row: number, col: number, shiftKey: boolean) => {
      if (!hasError) rangeApi.startDrag(row, col, shiftKey);
    },
    [hasError, rangeApi],
  );
  return { selectCell, startDrag };
}

/** Manages grid range selection, roving tabIndex, inline editing, navigation, and clipboard. */
export function useGridNav(options: UseGridNavOptions): GridNavController {
  const rangeApi = useGridRange({
    rowCount: options.records.length,
    colCount: options.fields.length,
    records: options.records,
  });
  const selected = rangeApi.range.focus;
  const editApi = useGridEditing(
    options,
    selected,
    rangeApi.selectCell,
    rangeApi.setPinnedRecordId,
  );
  const guarded = useGuardedSelection(rangeApi, Boolean(editApi.editing?.error));
  const clipApi = useGridClipboard({
    fields: options.fields,
    records: options.records,
    range: rangeApi.range,
    isPreviewing: options.isPreviewing,
    isEditing: Boolean(editApi.editing),
    run: options.run,
    onNotice: options.onNotice,
  });
  const handleCellKeyDown = useCellKeyHandler(
    options,
    rangeApi,
    editApi.startEdit,
    clipApi.clearRange,
  );
  return {
    ...rangeApi,
    ...editApi,
    ...clipApi,
    selected,
    selectCell: guarded.selectCell,
    startDrag: guarded.startDrag,
    pinRow: rangeApi.setPinnedRecordId,
    handleCellKeyDown,
  };
}
