import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleTable } from '../../src/core/sample';
import { EMPTY_VIEW } from '../../src/core/view';
import { loadDocument, saveDocument, subscribeToOtherTabs } from '../../src/lib/storage';
import { validateStoredDocument } from '../../src/lib/validate';

function clearDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase('tablemend');
    req.onsuccess = () => {
      resolve();
    };
    req.onerror = () => {
      reject(req.error ?? new Error('deleteDatabase failed'));
    };
  });
}

function writeRawKey(key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('tablemend', 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains('documents')) {
        open.result.createObjectStore('documents');
      }
    };
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('documents', 'readwrite');
      tx.objectStore('documents').put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('tx failed'));
      };
    };
    open.onerror = () => {
      reject(open.error ?? new Error('open failed'));
    };
  });
}

function readRawKey(key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('tablemend', 1);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('documents', 'readonly');
      const req = tx.objectStore('documents').get(key);
      let result: unknown;
      req.onsuccess = () => {
        result = req.result;
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('tx failed'));
      };
    };
    open.onerror = () => {
      reject(open.error ?? new Error('open failed'));
    };
  });
}

describe('storage', () => {
  beforeEach(async () => {
    await clearDb();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns empty on a fresh database and round-trips saved documents', async () => {
    expect(await loadDocument()).toEqual({ status: 'empty' });

    const table = sampleTable();
    const view = {
      search: 'lathe',
      filter: { fieldId: 'status', optionId: 'waiting' },
      sort: { fieldId: 'due', direction: 'asc' as const },
    };
    await saveDocument(table, view);

    const loaded = await loadDocument();
    expect(loaded).toEqual({ status: 'ok', table, view });
  });

  it('backs up damaged data before reporting damaged', async () => {
    const corrupt = { version: 1, table: { name: 42 }, view: {} };
    await writeRawKey('current', corrupt);

    expect(await loadDocument()).toEqual({ status: 'damaged' });
    expect(await readRawKey('damaged-backup')).toEqual(corrupt);
  });

  it('handles missing IndexedDB safely on load and rejects on save', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await loadDocument()).toEqual({ status: 'empty' });
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).rejects.toThrow(/IndexedDB/);
  });

  it('rejects when IndexedDB open fails', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const req = { error: new Error('disk full') } as unknown as IDBOpenDBRequest;
        queueMicrotask(() => {
          req.onerror?.(new Event('error'));
        });
        return req;
      },
    });
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).rejects.toThrow('disk full');
  });

  it('hears saves from other tabs but not its own, so undo survives a save', async () => {
    const listeners = new Set<(event: { data: unknown }) => void>();
    class FakeChannel {
      addEventListener(_event: string, fn: (event: { data: unknown }) => void): void {
        listeners.add(fn);
      }
      removeEventListener(_event: string, fn: (event: { data: unknown }) => void): void {
        listeners.delete(fn);
      }
      postMessage(data: unknown): void {
        for (const fn of listeners) {
          fn({ data });
        }
      }
      close(): void {
        // noop
      }
    }
    vi.stubGlobal('BroadcastChannel', FakeChannel);

    const onChange = vi.fn();
    const unsubscribe = subscribeToOtherTabs(onChange);
    await saveDocument(sampleTable(), EMPTY_VIEW);
    expect(onChange).not.toHaveBeenCalled();

    const otherTab = new FakeChannel();
    otherTab.postMessage({ from: 'another tab' });
    expect(onChange).toHaveBeenCalledTimes(1);

    unsubscribe();
    otherTab.postMessage({ from: 'another tab' });
    expect(onChange).toHaveBeenCalledTimes(1);

    vi.stubGlobal('BroadcastChannel', undefined);
    const noopUnsub = subscribeToOtherTabs(onChange);
    expect(() => {
      noopUnsub();
    }).not.toThrow();

    vi.stubGlobal(
      'BroadcastChannel',
      vi.fn(() => {
        throw new Error('blocked');
      }),
    );
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).resolves.toBeUndefined();
  });

  it('rejects when an IndexedDB transaction fails or aborts', async () => {
    const makeFailingDb = (eventName: 'onerror' | 'onabort'): IDBFactory =>
      ({
        open: () => {
          const req = {} as unknown as IDBOpenDBRequest;
          queueMicrotask(() => {
            const tx = {
              error: new Error(eventName),
              objectStore: () => ({ put: () => ({}) }) as unknown as IDBObjectStore,
            } as unknown as IDBTransaction;
            const db = { transaction: () => tx, close: () => undefined };
            Object.defineProperty(req, 'result', { value: db });
            req.onsuccess?.(new Event('success'));
            queueMicrotask(() => {
              tx[eventName]?.(new Event(eventName));
            });
          });
          return req;
        },
      }) as unknown as IDBFactory;

    vi.stubGlobal('indexedDB', makeFailingDb('onerror'));
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).rejects.toThrow('onerror');

    vi.stubGlobal('indexedDB', makeFailingDb('onabort'));
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).rejects.toThrow('onabort');

    vi.stubGlobal('indexedDB', {
      open: () => {
        const req = {} as unknown as IDBOpenDBRequest;
        queueMicrotask(() => {
          const putReq = {} as unknown as IDBRequest;
          const tx = {
            objectStore: () => ({ put: () => putReq }) as unknown as IDBObjectStore,
          } as unknown as IDBTransaction;
          const db = { transaction: () => tx, close: () => undefined };
          Object.defineProperty(req, 'result', { value: db });
          req.onsuccess?.(new Event('success'));
          queueMicrotask(() => {
            putReq.onerror?.(new Event('error'));
          });
        });
        return req;
      },
    });
    await expect(saveDocument(sampleTable(), EMPTY_VIEW)).rejects.toThrow(/request failed/);
  });
});

describe('validateStoredDocument', () => {
  it('rejects malformed shapes across every nested field', () => {
    const table = sampleTable();
    expect(validateStoredDocument(null)).toBeNull();
    expect(validateStoredDocument({ version: 2, table, view: EMPTY_VIEW })).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, fields: [{ id: 'a', name: 'A', type: 'bogus' }] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: {
          ...table,
          fields: [
            { id: 's', name: 'S', type: 'select', options: [{ id: '1', label: 'X', tone: 'red' }] },
          ],
        },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, fields: [{ id: 's', name: 'S', type: 'select', options: [null] }] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, records: [{ id: 'r', values: { x: Number.POSITIVE_INFINITY } }] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, records: [{ id: 'r', values: 'not-object' }] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table,
        view: { search: '', filter: { fieldId: 1, optionId: 'a' }, sort: null },
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table,
        view: { search: '', filter: null, sort: { fieldId: 'job', direction: 'sideways' } },
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, fields: [null] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table: { ...table, records: [null] },
        view: EMPTY_VIEW,
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table,
        view: { search: '', filter: 'bad', sort: null },
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table,
        view: { search: '', filter: null, sort: 'bad' },
      }),
    ).toBeNull();
    expect(
      validateStoredDocument({
        version: 1,
        table,
        view: null,
      }),
    ).toBeNull();
  });
});
