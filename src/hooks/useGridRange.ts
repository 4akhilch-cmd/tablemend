/** @file Range selection state and mouse-drag tracking for the desktop grid. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { clampRange, singleCellRange } from '../core/range';
import type { CellRange } from '../core/range';
import type { TableRecord } from '../core/types';
import { clampIndex, focusGridCellDom } from './gridNavHelpers';

/** Options for useGridRange. */
export interface UseGridRangeOptions {
  readonly rowCount: number;
  readonly colCount: number;
  readonly records: readonly TableRecord[];
}

/** Shared range selection actions exposed by useGridRange and useGridNav. */
export interface RangeActions {
  readonly selectCell: (row: number, col: number, moveFocus?: boolean) => void;
  readonly extendSelection: (row: number, col: number, moveFocus?: boolean) => void;
  readonly selectAll: () => void;
  readonly collapseRange: () => void;
}

/** Pointer drag handlers for range selection. */
export interface RangeDragActions {
  readonly startDrag: (row: number, col: number, shiftKey: boolean) => void;
  readonly dragEnter: (row: number, col: number) => void;
}

/** Controller returned by useGridRange. */
export interface GridRangeController extends RangeActions, RangeDragActions {
  readonly range: CellRange;
  readonly pinnedRecordId: string | null;
  readonly setPinnedRecordId: (id: string | null) => void;
}

function usePointerDrag(
  selectCell: RangeActions['selectCell'],
  extendSelection: RangeActions['extendSelection'],
): RangeDragActions {
  const draggingRef = useRef(false);
  useEffect(() => {
    const endDrag = (): void => {
      draggingRef.current = false;
    };
    window.addEventListener('mouseup', endDrag);
    return () => {
      window.removeEventListener('mouseup', endDrag);
    };
  }, []);

  const startDrag = useCallback(
    (row: number, col: number, shiftKey: boolean) => {
      if (shiftKey) {
        extendSelection(row, col, true);
        return;
      }
      draggingRef.current = true;
      selectCell(row, col, false);
    },
    [extendSelection, selectCell],
  );
  const dragEnter = useCallback(
    (row: number, col: number) => {
      if (draggingRef.current) extendSelection(row, col, true);
    },
    [extendSelection],
  );
  return { startDrag, dragEnter };
}

function useRangeResetActions(
  rowCount: number,
  colCount: number,
  setRange: React.Dispatch<React.SetStateAction<CellRange>>,
) {
  const selectAll = useCallback(() => {
    if (rowCount > 0 && colCount > 0) {
      setRange({ anchor: { row: 0, col: 0 }, focus: { row: rowCount - 1, col: colCount - 1 } });
    }
  }, [colCount, rowCount, setRange]);
  const collapseRange = useCallback(() => {
    setRange((prev) => {
      const c = clampRange(prev, rowCount, colCount);
      return singleCellRange(c.focus.row, c.focus.col);
    });
  }, [colCount, rowCount, setRange]);
  return { selectAll, collapseRange };
}

function useRangeSelectionActions(
  options: UseGridRangeOptions,
  setRange: React.Dispatch<React.SetStateAction<CellRange>>,
  unpinIfMoved: (nextRow: number) => void,
): RangeActions {
  const { rowCount, colCount } = options;
  const selectCell = useCallback(
    (row: number, col: number, moveFocus = false) => {
      const r = clampIndex(row, rowCount);
      const c = clampIndex(col, colCount);
      setRange(singleCellRange(r, c));
      unpinIfMoved(r);
      if (moveFocus) focusGridCellDom(r, c);
    },
    [colCount, rowCount, setRange, unpinIfMoved],
  );
  const extendSelection = useCallback(
    (row: number, col: number, moveFocus = false) => {
      const r = clampIndex(row, rowCount);
      const c = clampIndex(col, colCount);
      setRange((prev) => ({
        anchor: clampRange(prev, rowCount, colCount).anchor,
        focus: { row: r, col: c },
      }));
      unpinIfMoved(r);
      if (moveFocus) focusGridCellDom(r, c);
    },
    [colCount, rowCount, setRange, unpinIfMoved],
  );
  const reset = useRangeResetActions(rowCount, colCount, setRange);
  return { selectCell, extendSelection, ...reset };
}

/** Manages anchor/focus cell range, pinned row, and pointer drag-selection. */
export function useGridRange(options: UseGridRangeOptions): GridRangeController {
  const [range, setRange] = useState<CellRange>(() => singleCellRange(0, 0));
  const [pinnedRecordId, setPinnedRecordId] = useState<string | null>(null);
  const safeRange = clampRange(range, options.rowCount, options.colCount);

  const unpinIfMoved = useCallback(
    (nextRow: number) => {
      const nextRec = options.records[nextRow];
      if (pinnedRecordId && nextRec && nextRec.id !== pinnedRecordId) setPinnedRecordId(null);
    },
    [options.records, pinnedRecordId],
  );
  const actions = useRangeSelectionActions(options, setRange, unpinIfMoved);
  const drag = usePointerDrag(actions.selectCell, actions.extendSelection);
  return { range: safeRange, pinnedRecordId, setPinnedRecordId, ...actions, ...drag };
}
