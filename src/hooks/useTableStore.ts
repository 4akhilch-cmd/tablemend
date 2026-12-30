/** @file React hook binding a `TableController` to component state and lifecycle. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createTableController } from '../lib/table-controller';
import type { StoreSnapshot, TableActions } from '../lib/table-controller';

/** Public state and actions exposed by `useTableStore`. */
export type TableStore = StoreSnapshot & TableActions;

/**
 * Manages the active table, undo/redo history, view state, debounced IndexedDB persistence,
 * pagehide flush, and cross-tab synchronization.
 */
export function useTableStore(): TableStore {
  const [controller] = useState(createTableController);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  useEffect(() => controller.start(), [controller]);

  return {
    ...snapshot,
    run: controller.run,
    undo: controller.undo,
    redo: controller.redo,
    setView: controller.setView,
    retrySave: controller.retrySave,
    reset: controller.reset,
    dismissNotice: controller.dismissNotice,
  };
}
