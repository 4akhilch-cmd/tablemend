/** @file Stateful table controller handling history, debounced saves, pagehide, and tab sync. */
import { commit, createHistory, redo as redoHistory, undo as undoHistory } from '../core/history';
import type { History } from '../core/history';
import { sampleTable } from '../core/sample';
import type { Command, SaveState, Table, ViewState } from '../core/types';
import { EMPTY_VIEW } from '../core/view';
import { loadDocument, saveDocument, subscribeToOtherTabs } from './storage';

const SAVE_DEBOUNCE_MS = 250;
const DAMAGED_NOTICE =
  'Saved data could not be read. A backup was kept and the sample table was loaded.';

/** Immutable snapshot exposed to React subscribers. */
export interface StoreSnapshot {
  readonly table: Table;
  readonly view: ViewState;
  readonly saveState: SaveState;
  readonly notice: string | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** Action methods shared between `TableController` and `TableStore`. */
export interface TableActions {
  readonly run: (command: Command) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly setView: (view: ViewState) => void;
  readonly retrySave: () => void;
  readonly reset: (rowCount?: number) => void;
  readonly dismissNotice: () => void;
}

/** Public controller API consumed by `useTableStore`. */
export interface TableController extends TableActions {
  readonly getSnapshot: () => StoreSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  readonly start: () => () => void;
}

function shouldForceStorageFailure(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return new URLSearchParams(window.location.search).get('storage') === 'fail';
}

function removalNotice(table: Table, command: Extract<Command, { type: 'removeRecords' }>): string {
  const toRemove = new Set(command.recordIds);
  const count = table.records.filter((record) => toRemove.has(record.id)).length;
  return `Deleted ${String(count)} ${count === 1 ? 'row' : 'rows'}.`;
}

function makeSnapshot(
  history: History,
  view: ViewState,
  saveState: SaveState,
  notice: string | null,
): StoreSnapshot {
  return {
    table: history.table,
    view,
    saveState,
    notice,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}

class TableStoreController implements TableController {
  private history: History = createHistory(sampleTable());
  private view: ViewState = EMPTY_VIEW;
  private saveState: SaveState = 'loading';
  private notice: string | null = null;
  private snapshot: StoreSnapshot = makeSnapshot(
    this.history,
    this.view,
    this.saveState,
    this.notice,
  );
  private readonly listeners = new Set<() => void>();
  private dirty = false;
  private pendingSave = false;
  private saveFailed = false;
  private loadFailed = false;
  private revision = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  getSnapshot = (): StoreSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.snapshot = makeSnapshot(this.history, this.view, this.saveState, this.notice);
    for (const listener of this.listeners) {
      listener();
    }
  }

  private scheduleSave(): void {
    this.dirty = true;
    this.pendingSave = true;
    this.revision += 1;
    this.saveState = 'saving';
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(this.flushSave, SAVE_DEBOUNCE_MS);
  }

  private readonly flushSave = (): void => {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const targetRevision = this.revision;
    this.saveState = 'saving';
    this.emit();

    const writePromise = shouldForceStorageFailure()
      ? Promise.reject(new Error('Storage failure simulated via ?storage=fail.'))
      : saveDocument(this.history.table, this.view);

    writePromise.then(
      () => {
        if (this.revision === targetRevision) {
          this.pendingSave = false;
          this.saveFailed = false;
          this.saveState = 'saved';
          this.emit();
        }
      },
      () => {
        if (this.revision === targetRevision) {
          this.saveFailed = true;
          this.saveState = 'failed';
          this.emit();
        }
      },
    );
  };

  private loadInitial(isActive: () => boolean): void {
    loadDocument().then(
      (result) => {
        if (!isActive() || this.dirty) {
          return;
        }
        if (result.status === 'ok') {
          this.history = createHistory(result.table);
          this.view = result.view;
        } else if (result.status === 'damaged') {
          this.notice = DAMAGED_NOTICE;
        }
        this.saveFailed = false;
        this.loadFailed = false;
        this.saveState = 'saved';
        this.emit();
      },
      () => {
        if (isActive() && !this.dirty) {
          this.saveFailed = true;
          this.loadFailed = true;
          this.saveState = 'failed';
          this.emit();
        }
      },
    );
  }

  private reloadFromOtherTab(isActive: () => boolean): void {
    if (this.pendingSave || this.saveFailed) return;
    loadDocument().then(
      (result) => {
        if (!isActive() || result.status !== 'ok' || this.pendingSave || this.saveFailed) {
          return;
        }
        // Searching in another tab saves too. Only a changed table may replace the undo list.
        if (JSON.stringify(result.table) === JSON.stringify(this.history.table)) {
          return;
        }
        this.history = createHistory(result.table);
        this.saveState = 'saved';
        this.notice = 'Another tab changed this table. Undo starts again from here.';
        this.emit();
      },
      () => undefined,
    );
  }

  start = (): (() => void) => {
    let active = true;
    const isActive = (): boolean => active;
    this.loadInitial(isActive);

    const handlePageHide = (): void => {
      if (this.pendingSave) {
        this.flushSave();
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    const unsubscribeTabs = subscribeToOtherTabs(() => {
      this.reloadFromOtherTab(isActive);
    });

    return () => {
      active = false;
      window.removeEventListener('pagehide', handlePageHide);
      unsubscribeTabs();
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  };

  run = (command: Command): void => {
    this.notice =
      command.type === 'removeRecords' ? removalNotice(this.history.table, command) : null;
    this.history = commit(this.history, command);
    this.scheduleSave();
    this.emit();
  };

  undo = (): void => {
    const entry = this.history.past.at(-1);
    if (entry === undefined) {
      return;
    }
    this.history = undoHistory(this.history);
    this.notice = `Undid: ${entry.label}`;
    this.scheduleSave();
    this.emit();
  };

  redo = (): void => {
    const entry = this.history.future.at(-1);
    if (entry === undefined) {
      return;
    }
    this.history = redoHistory(this.history);
    this.notice = `Redid: ${entry.label}`;
    this.scheduleSave();
    this.emit();
  };

  setView = (nextView: ViewState): void => {
    this.view = nextView;
    this.scheduleSave();
    this.emit();
  };

  retrySave = (): void => {
    // Nothing was read and nothing was edited: read again instead of saving the sample over it.
    if (this.loadFailed && !this.dirty) {
      this.loadInitial(() => true);
      return;
    }
    this.flushSave();
  };

  reset = (rowCount?: number): void => {
    this.history = createHistory(sampleTable(rowCount));
    this.view = EMPTY_VIEW;
    this.notice = null;
    this.scheduleSave();
    this.emit();
  };

  dismissNotice = (): void => {
    this.notice = null;
    this.emit();
  };
}

/** Creates an isolated table store controller instance. */
export function createTableController(): TableController {
  return new TableStoreController();
}
