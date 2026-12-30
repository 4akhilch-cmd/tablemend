/** @file Composes table store, route state, view records, preview controller, grid nav, and commands. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ViewMode } from '../components/TopBar';
import type { CellValue, Field, TableRecord } from '../core/types';
import { EMPTY_VIEW, visibleRecords } from '../core/view';
import { newRecordId } from '../lib/record-id';
import { useFollowOpenRow } from './useFollowOpenRow';
import { useGridNav } from './useGridNav';
import { useNewRow } from './useNewRow';
import { usePreview } from './usePreview';
import { useRoute } from './useRoute';
import { useTableStore } from './useTableStore';

/** Transient UI notice state shown above the workspace. */
export interface NoticeState {
  readonly text: string;
  readonly showUndo: boolean;
}

/** Command callbacks exposed to the application header, workspace, and footer. */
export interface AppCommands {
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onAdd: () => void;
  readonly onDelete: (recordId: string) => void;
  readonly onClearFilters: () => void;
  readonly onReset: (rowCount?: number) => void;
}

function createBlankRecord(fields: readonly Field[]): TableRecord {
  const entries = fields.map((field): [string, CellValue] => [
    field.id,
    field.type === 'select' ? (field.options?.[0]?.id ?? null) : null,
  ]);
  return { id: newRecordId(), values: Object.fromEntries(entries) };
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

function findOpenerTarget(
  opener: HTMLElement | null,
  lastRecordId: string | null,
): HTMLElement | null {
  const openerId = opener?.dataset['recordId'] ?? lastRecordId;
  if (opener?.isConnected && openerId === lastRecordId) return opener;
  if (!lastRecordId) return null;
  return document.querySelector<HTMLElement>(`[data-record-id="${CSS.escape(lastRecordId)}"]`);
}

interface RecordSelectionOptions {
  readonly isPhone: boolean;
  readonly routeRecordId: string | null;
  readonly saveState: string;
  readonly tableRecords: readonly TableRecord[];
  readonly navigate: ReturnType<typeof useRoute>['navigate'];
  readonly setUiNotice: (n: NoticeState | null) => void;
}

function useMissingRecordNotice(options: RecordSelectionOptions): void {
  const { routeRecordId, saveState, tableRecords, navigate, setUiNotice } = options;
  useEffect(() => {
    if (saveState === 'loading' || !routeRecordId) return;
    if (!tableRecords.some((r) => r.id === routeRecordId)) {
      navigate({ recordId: null }, { replace: true });
      setUiNotice({ text: 'That row no longer exists.', showUndo: false });
    }
  }, [navigate, routeRecordId, saveState, setUiNotice, tableRecords]);
}

function useOpenerReturn(
  activeRecord: TableRecord | null,
  isPhone: boolean,
  openerRef: React.RefObject<HTMLElement | null>,
): void {
  const lastIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeRecord) {
      lastIdRef.current = activeRecord.id;
      return;
    }
    const lastId = lastIdRef.current;
    lastIdRef.current = null;
    if (isPhone || !lastId) return;
    const target = findOpenerTarget(openerRef.current, lastId);
    openerRef.current = null;
    window.requestAnimationFrame(() => {
      target?.focus();
    });
  }, [activeRecord, isPhone, openerRef]);
}

function useRecordSelection(options: RecordSelectionOptions) {
  const { isPhone, routeRecordId, tableRecords, navigate } = options;
  const openerRef = useRef<HTMLElement | null>(null);
  const activeRecord = routeRecordId
    ? (tableRecords.find((r) => r.id === routeRecordId) ?? null)
    : null;
  useMissingRecordNotice(options);
  useOpenerReturn(activeRecord, isPhone, openerRef);

  const openRecord = useCallback(
    (recordId: string) => {
      if (!routeRecordId && document.activeElement instanceof HTMLElement) {
        openerRef.current = document.activeElement;
      }
      navigate({ recordId });
    },
    [navigate, routeRecordId],
  );
  const closeRecord = useCallback(() => {
    navigate({ recordId: null });
  }, [navigate]);
  const clearOpenRecord = useCallback(
    (recordId?: string) => {
      if (activeRecord && (!recordId || activeRecord.id === recordId)) {
        navigate({ recordId: null }, { replace: true });
      }
    },
    [activeRecord, navigate],
  );
  return { activeRecord, openRecord, closeRecord, clearOpenRecord };
}

function useGridAndNewRow(options: {
  readonly store: ReturnType<typeof useTableStore>;
  readonly isPreviewing: boolean;
  readonly opensSheet: boolean;
  readonly onOpenRecord: (id: string) => void;
  readonly onNotice: (text: string) => void;
}) {
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const records = useMemo(
    () => visibleRecords(options.store.table, options.store.view, pinnedId ?? undefined),
    [options.store.table, options.store.view, pinnedId],
  );
  const nav = useGridNav({
    fields: options.store.table.fields,
    records,
    isPreviewing: options.isPreviewing,
    isFiltered: options.store.view.search !== '' || options.store.view.filter !== null,
    run: options.store.run,
    onNotice: options.onNotice,
  });
  const newRow = useNewRow(nav.pinRow, options.opensSheet, options.onOpenRecord);
  // The row being edited stays visible, so a value that was not accepted can still be fixed.
  const keepId = nav.editing?.recordId ?? nav.pinnedRecordId;
  if (keepId !== pinnedId) setPinnedId(keepId);
  return { records, nav, newRow };
}

function useViewAndPreview(
  store: ReturnType<typeof useTableStore>,
  isPhone: boolean,
  onConverted: (text: string) => void,
) {
  const { route, navigate } = useRoute();
  const preview = usePreview({ table: store.table, isPhone, run: store.run, onConverted });
  const changeView = useCallback(
    (mode: ViewMode) => {
      preview.cancelPreview();
      navigate({ view: mode });
    },
    [navigate, preview],
  );
  return { route, navigate, preview, viewMode: route.view, changeView };
}

/** Manages all workspace state: store, route, record panel, shortcuts dialog, notices, preview, and grid nav. */
export function useAppState(isPhone: boolean): ReturnType<typeof useInternalAppState> {
  return useInternalAppState(isPhone);
}

function useInternalAppState(isPhone: boolean) {
  const store = useTableStore();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { uiNotice, setUiNotice, onConverted, onNotice } = useNotices();
  const vp = useViewAndPreview(store, isPhone, onConverted);
  const sel = useRecordSelection({
    isPhone,
    routeRecordId: vp.route.recordId,
    saveState: store.saveState,
    tableRecords: store.table.records,
    navigate: vp.navigate,
    setUiNotice,
  });
  const grid = useGridAndNewRow({
    store,
    isPreviewing: Boolean(vp.preview.plan),
    opensSheet: isPhone && vp.viewMode === 'table',
    onOpenRecord: sel.openRecord,
    onNotice,
  });
  useFollowOpenRow(sel.activeRecord?.id ?? null, grid.records, grid.nav);
  return {
    store,
    viewMode: vp.viewMode,
    changeView: vp.changeView,
    preview: vp.preview,
    ...sel,
    shortcutsOpen,
    setShortcutsOpen,
    uiNotice,
    setUiNotice,
    ...grid,
  };
}

function useRowMutations(
  store: ReturnType<typeof useTableStore>,
  setUiNotice: (n: NoticeState | null) => void,
  showNewRow: (recordId: string) => void,
  onClearOpenRecord: (recordId?: string) => void,
) {
  const onAdd = useCallback(() => {
    const record = createBlankRecord(store.table.fields);
    store.run({
      type: 'insertRecords',
      label: 'Add row',
      items: [{ index: store.table.records.length, record }],
    });
    setUiNotice({ text: 'Row added.', showUndo: true });
    showNewRow(record.id);
  }, [setUiNotice, showNewRow, store]);
  const onDelete = useCallback(
    (recordId: string) => {
      setUiNotice(null);
      onClearOpenRecord(recordId);
      store.run({ type: 'removeRecords', label: 'Delete row', recordIds: [recordId] });
    },
    [onClearOpenRecord, setUiNotice, store],
  );
  return { onAdd, onDelete };
}

/** Returns memoized Undo, Redo, Add row, Delete row, Clear filter, and Reset command handlers. */
export function useAppCommands(
  store: ReturnType<typeof useTableStore>,
  setUiNotice: (n: NoticeState | null) => void,
  showNewRow: (recordId: string) => void,
  onClearOpenRecord: (recordId?: string) => void,
): AppCommands {
  const { onAdd, onDelete } = useRowMutations(store, setUiNotice, showNewRow, onClearOpenRecord);
  const onUndo = useCallback(() => {
    setUiNotice(null);
    store.undo();
  }, [setUiNotice, store]);
  const onRedo = useCallback(() => {
    setUiNotice(null);
    store.redo();
  }, [setUiNotice, store]);
  const onClearFilters = useCallback(() => {
    store.setView(EMPTY_VIEW);
  }, [store]);
  const onReset = useCallback(
    (rowCount?: number) => {
      setUiNotice(null);
      onClearOpenRecord();
      store.reset(rowCount);
    },
    [onClearOpenRecord, setUiNotice, store],
  );
  return { onUndo, onRedo, onAdd, onDelete, onClearFilters, onReset };
}
