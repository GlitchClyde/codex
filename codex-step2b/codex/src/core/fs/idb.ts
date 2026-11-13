/** Minimal typed IndexedDB wrapper for caching file indexes, hashes and thumbnails. */
const DB_NAME = 'codex';
const DB_VERSION = 1;
export type StoreName = 'files' | 'thumbs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      if (!db.objectStoreNames.contains('thumbs')) db.createObjectStore('thumbs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let dbPromise: Promise<IDBDatabase> | undefined;
/** One shared connection; reopening per operation is slow at 50k+ entries. */
const open = (): Promise<IDBDatabase> => (dbPromise ??= openDb());

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(db => new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(store, mode).objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export const idb = {
  get: <T>(store: StoreName, key: string): Promise<T | undefined> => tx<T | undefined>(store, 'readonly', s => s.get(key)),
  put: (store: StoreName, key: string, value: unknown): Promise<IDBValidKey> => tx(store, 'readwrite', s => s.put(value, key)),
  delete: (store: StoreName, key: string): Promise<undefined> => tx<undefined>(store, 'readwrite', s => s.delete(key)),
  clear: (store: StoreName): Promise<undefined> => tx<undefined>(store, 'readwrite', s => s.clear()),
};
