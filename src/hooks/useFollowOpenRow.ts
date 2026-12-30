/** @file Keeps the grid's selected row in step with the row open in the side panel. */
import { useEffect, useRef } from 'react';
import type { TableRecord } from '../core/types';
import type { GridNavController } from './useGridNav';
import { scrollCellIntoView } from './gridNavHelpers';

/** Selects and scrolls to the open row when it changes, so a link or Next shows where you are. */
export function useFollowOpenRow(
  openId: string | null,
  records: readonly TableRecord[],
  nav: GridNavController,
): void {
  const followedRef = useRef<string | null>(null);
  const { selected, selectCell } = nav;
  useEffect(() => {
    if (openId === followedRef.current) return;
    const row = records.findIndex((record) => record.id === openId);
    if (openId !== null && row < 0) return;
    followedRef.current = openId;
    if (row < 0 || row === selected.row) return;
    selectCell(row, selected.col);
    const scroller = document.querySelector<HTMLElement>('.grid-scroll');
    if (scroller) scrollCellIntoView(scroller, row, selected.col);
  }, [openId, records, selectCell, selected.col, selected.row]);
}
