/** @file Roving focus, keyboard navigation, inline editing, and copy/paste for the desktop grid. */
import { useCallback, useState } from 'react';
import {
  computePasteChanges,
  formatPasteSkipNotice,
  parsePasteGrid,
} from '../components/conversionText';
import { parseCell } from '../core/cells';
import type { CellValue, Field } from '../core/types';
import type { CommitMove, EditingCell, GridPos, UseGridNavOptions } from './gridNavHelpers';
import {
  clampIndex,
  dispatchGridKey,
  focusGridCellDom,
  rawValueForEdit,
  returnToInvalidInput,
} from './gridNavHelpers';

export type { EditingCell, GridPos, UseGridNavOptions } from './gridNavHelpers';

/** Return API of useGridNav. */
export interface GridNavController {
  readonly selected: GridPos;
  readonly editing: EditingCell | null;
  readonly pinnedRecordId: string | null;
  readonly selectCell: (row: number, col: number, moveFocus?: boolean) => void;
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

function useGridPaste(
  options: UseGridNavOptions,
  safeSelected: GridPos,
  isEditing: boolean,
): (text: string) => void {
  const { fields, records, isPreviewing, run, onNotice } = options;
  return useCallback(
    (text: string) => {
      if (isPreviewing || isEditing || records.length === 0) return;
      const { changes, skipped } = computePasteChanges({
        fields,
        records,
        startRow: safeSelected.row,
        startCol: safeSelected.col,
        matrix: parsePasteGrid(text),
      });
      if (changes.length > 0) {
        run({ type: 'setCells', label: `Paste ${String(changes.length)} cells`, changes });
      }
      if (skipped > 0) onNotice(formatPasteSkipNotice(changes.length, skipped));
    },
    [fields, isEditing, isPreviewing, onNotice, records, run, safeSelected.col, safeSelected.row],
  );
}

function useGridSelection(options: UseGridNavOptions) {
  const [selected, setSelected] = useState<GridPos>({ row: 0, col: 0 });
  const [pinnedRecordId, setPinnedRecordId] = useState<string | null>(null);
  const safeSelected: GridPos = {
    row: clampIndex(selected.row, options.records.length),
    col: clampIndex(selected.col, options.fields.length),
  };
  const selectCell = useCallback(
    (row: number, col: number, moveFocus = false) => {
      const next = {
        row: clampIndex(row, options.records.length),
        col: clampIndex(col, options.fields.length),
      };
      setSelected(next);
      const nextRec = options.records[next.row];
      if (pinnedRecordId && nextRec && nextRec.id !== pinnedRecordId) setPinnedRecordId(null);
      if (moveFocus) focusGridCellDom(next.row, next.col);
    },
    [options.fields.length, options.records, pinnedRecordId],
  );
  return { safeSelected, pinnedRecordId, setPinnedRecordId, selectCell };
}

/** Manages grid selection, roving tabIndex, inline editing, keyboard navigation, and clipboard paste. */
export function useGridNav(options: UseGridNavOptions): GridNavController {
  const sel = useGridSelection(options);
  const editApi = useGridEditing(options, sel.safeSelected, sel.selectCell, sel.setPinnedRecordId);
  const hasError = Boolean(editApi.editing?.error);
  const selectBase = sel.selectCell;
  const selectCell = useCallback(
    (row: number, col: number, moveFocus?: boolean) => {
      if (!hasError) selectBase(row, col, moveFocus);
    },
    [hasError, selectBase],
  );
  const handlePasteText = useGridPaste(options, sel.safeSelected, Boolean(editApi.editing));
  const handleCellKeyDown = useCallback(
    (event: React.KeyboardEvent, row: number, col: number) => {
      dispatchGridKey({
        event,
        pos: { row, col },
        options,
        selectCell: sel.selectCell,
        startEdit: editApi.startEdit,
        clearCell: (recordId, field) => {
          editApi.commitDirectValue(recordId, field, null);
        },
      });
    },
    [editApi, options, sel.selectCell],
  );
  return {
    selected: sel.safeSelected,
    pinnedRecordId: sel.pinnedRecordId,
    selectCell,
    pinRow: sel.setPinnedRecordId,
    handleCellKeyDown,
    handlePasteText,
    ...editApi,
  };
}
