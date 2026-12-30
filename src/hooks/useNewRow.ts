/** @file Brings a newly added row to the person: focus in the grid, the edit sheet on a phone. */
import { useCallback } from 'react';
import { focusNewRowDom } from './gridNavHelpers';

/** How a newly added row is revealed in the active layout. */
export interface NewRowController {
  readonly showNewRow: (recordId: string) => void;
}

/** Keeps a new row visible under any filter, then focuses it in the grid or opens it on a phone. */
export function useNewRow(
  pinRow: (recordId: string) => void,
  opensSheet: boolean,
  onOpenRecord: (recordId: string) => void,
): NewRowController {
  const showNewRow = useCallback(
    (recordId: string) => {
      pinRow(recordId);
      if (opensSheet) onOpenRecord(recordId);
      else focusNewRowDom(recordId);
    },
    [onOpenRecord, opensSheet, pinRow],
  );
  return { showNewRow };
}
