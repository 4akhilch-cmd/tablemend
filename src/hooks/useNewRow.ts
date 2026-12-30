/** @file Brings a newly added row to the person: focus in the grid, the edit sheet on a phone. */
import { useCallback, useState } from 'react';
import { focusNewRowDom } from './gridNavHelpers';

/** The latest added row, and how to show or forget it. */
export interface NewRowController {
  readonly newRowId: string | null;
  readonly showNewRow: (recordId: string) => void;
  readonly forgetNewRow: () => void;
}

/** Keeps a new row visible under any filter, then focuses it in the grid or opens it on a phone. */
export function useNewRow(
  pinRow: (recordId: string) => void,
  opensSheet: boolean,
): NewRowController {
  const [newRowId, setNewRowId] = useState<string | null>(null);
  const showNewRow = useCallback(
    (recordId: string) => {
      pinRow(recordId);
      if (opensSheet) setNewRowId(recordId);
      else focusNewRowDom(recordId);
    },
    [opensSheet, pinRow],
  );
  const forgetNewRow = useCallback(() => {
    setNewRowId(null);
  }, []);
  return { newRowId, showNewRow, forgetNewRow };
}
