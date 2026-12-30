/** @file IndexedDB persistence with damaged-data backup and cross-tab BroadcastChannel sync. */
import type { Table, ViewState } from '../core/types';
import { validateStoredDocument } from './validate';

const DB_NAME = 'tablemend';
const DB_VERSION = 1;
const STORE_NAME = 'documents';
const CURRENT_KEY = 'current';
const BACKUP_KEY = 'damaged-backup';
const CHANNEL_NAME = 'tablemend-sync';
/** Marks this tab's own messages, which the browser also delivers back to this tab. */
const TAB_ID = `${String(Date.now())}-${String(Math.random())}`;

/** Outcome of loading the saved table document from device storage. */
export type LoadResult =
  | { readonly status: 'ok'; readonly table: Table; readonly view: ViewState }
  | { readonly status: 'empty' }
  | { readonly status: 'damaged' };

function getIndexedDb(): IDBFactory | null {
  if (typeof globalThis.indexedDB === 'undefined') {
    return null;
  }
  return globalThis.indexedDB;
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
    };
  });
}

function runTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const request = operation(store);
    let result: T;
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed.'));
    };
    tx.oncomplete = () => {
      resolve(result);
    };
    tx.onerror = () => {
      reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
    };
  });
}

function notifyOtherTabs(): void {
  if (typeof globalThis.BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const channel = new globalThis.BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ from: TAB_ID });
    channel.close();
  } catch {
    // Ignore cross-tab notification errors in restricted contexts.
  }
}

/**
 * Loads the persisted version-1 document from IndexedDB.
 * When stored data is damaged, copies the raw value to a backup key before reporting `damaged`.
 */
export async function loadDocument(): Promise<LoadResult> {
  const factory = getIndexedDb();
  if (factory === null) {
    return { status: 'empty' };
  }
  const db = await openDatabase(factory);
  try {
    const raw: unknown = await runTransaction(db, 'readonly', (store) => store.get(CURRENT_KEY));
    if (raw === undefined) {
      return { status: 'empty' };
    }
    const valid = validateStoredDocument(raw);
    if (valid !== null) {
      return { status: 'ok', table: valid.table, view: valid.view };
    }
    await runTransaction(db, 'readwrite', (store) => store.put(raw, BACKUP_KEY));
    return { status: 'damaged' };
  } finally {
    db.close();
  }
}

/**
 * Persists the table and view state to IndexedDB as version 1 and notifies other open tabs.
 * Rejects when IndexedDB is unavailable or the write fails.
 */
export async function saveDocument(table: Table, view: ViewState): Promise<void> {
  const factory = getIndexedDb();
  if (factory === null) {
    throw new Error('IndexedDB is not available.');
  }
  const db = await openDatabase(factory);
  try {
    await runTransaction(db, 'readwrite', (store) =>
      store.put({ version: 1, table, view }, CURRENT_KEY),
    );
    notifyOtherTabs();
  } finally {
    db.close();
  }
}

/**
 * Subscribes to save notifications from other browser tabs.
 * Returns an unsubscribe callback; safely no-ops when BroadcastChannel is unavailable.
 */
export function subscribeToOtherTabs(onChange: () => void): () => void {
  if (typeof globalThis.BroadcastChannel === 'undefined') {
    return () => undefined;
  }
  const channel = new globalThis.BroadcastChannel(CHANNEL_NAME);
  const handleMessage = (event: MessageEvent<{ readonly from?: string } | null>): void => {
    if (event.data?.from !== TAB_ID) {
      onChange();
    }
  };
  channel.addEventListener('message', handleMessage);
  return () => {
    channel.removeEventListener('message', handleMessage);
    channel.close();
  };
}
