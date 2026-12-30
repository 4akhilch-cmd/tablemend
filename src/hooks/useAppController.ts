/** @file Composes table store, view records, preview controller, grid nav, and commands for App. */
import { useCallback, useMemo, useState } from 'react';
import type { ViewMode } from '../components/TopBar';
import type { CellValue, Field, TableRecord } from '../core/types';
import { EMPTY_VIEW, visibleRecords } from '../core/view';
import { useGridNav } from './useGridNav';
import { useNewRow } from './useNewRow';
import { usePreview } from './usePreview';
import { useTableStore } from './useTableStore';

/** Transient UI notice state shown above the workspace. */
export interface NoticeState {
  readonly text: string;
  readonly showUndo: boolean;
}

function createBlankRecord(fields: readonly Field[]): TableRecord {
  const values: Record<string, CellValue> = {};
  for (const field of fields) {
    values[field.id] = field.type === 'select' ? (field.options?.[0]?.id ?? null) : null;
  }
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `rec-${String(Date.now())}`;
  return { id, values };
}

function useNotices() {
  const [uiNotice, setUiNotice] = useState<NoticeState | null>(null);
  const onConverted = useCallback((text: string) => {
    setUiNotice({ text, showUndo: true });
  }, []);
  const onNotice = useCallback((text: string) => {
    setUiNotice({ text, showUndo: false });
  }, []);
  return { uiNotice, setUiNotice, onConverted, onNotice };
}

/** Manages all workspace state: store, view mode, shortcuts dialog, notices, preview, and grid nav. */
export function useAppState(isPhone: boolean): ReturnType<typeof useInternalAppState> {
  return useInternalAppState(isPhone);
}

function useInternalAppState(isPhone: boolean) {
  const store = useTableStore();
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { uiNotice, setUiNotice, onConverted, onNotice } = useNotices();
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const preview = usePreview({ table: store.table, isPhone, run: store.run, onConverted });
  const changeView = (mode: ViewMode): void => {
    preview.cancelPreview();
    setViewMode(mode);
  };
  const records = useMemo(
    () => visibleRecords(store.table, store.view, pinnedId ?? undefined),
    [pinnedId, store.table, store.view],
  );
  const nav = useGridNav({
    fields: store.table.fields,
    records,
    isPreviewing: Boolean(preview.plan),
    run: store.run,
    onNotice,
  });
  const newRow = useNewRow(nav.pinRow, isPhone && viewMode === 'table');
  if (nav.pinnedRecordId !== pinnedId) setPinnedId(nav.pinnedRecordId);
  return {
    store,
    viewMode,
    changeView,
    shortcutsOpen,
    setShortcutsOpen,
    uiNotice,
    setUiNotice,
    preview,
    records,
    nav,
    newRow,
  };
}

/** Returns memoized Undo, Redo, Add row, Delete row, and Clear filter command handlers. */
export function useAppCommands(
  store: ReturnType<typeof useTableStore>,
  setUiNotice: (n: NoticeState | null) => void,
  showNewRow: (recordId: string) => void,
): {
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onAdd: () => void;
  readonly onDelete: (recordId: string) => void;
  readonly onClearFilters: () => void;
} {
  const onUndo = useCallback(() => {
    setUiNotice(null);
    store.undo();
  }, [setUiNotice, store]);
  const onRedo = useCallback(() => {
    setUiNotice(null);
    store.redo();
  }, [setUiNotice, store]);
  const onAdd = useCallback(() => {
    const record = createBlankRecord(store.table.fields);
    const items = [{ index: store.table.records.length, record }];
    store.run({ type: 'insertRecords', label: 'Add row', items });
    setUiNotice({ text: 'Row added.', showUndo: true });
    showNewRow(record.id);
  }, [setUiNotice, showNewRow, store]);
  const onDelete = useCallback(
    (recordId: string) => {
      setUiNotice(null);
      store.run({ type: 'removeRecords', label: 'Delete row', recordIds: [recordId] });
    },
    [setUiNotice, store],
  );
  const onClearFilters = useCallback(() => {
    store.setView(EMPTY_VIEW);
  }, [store]);
  return { onUndo, onRedo, onAdd, onDelete, onClearFilters };
}
