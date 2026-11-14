/** Typed IndexedDB wrapper for caching indexes and thumbnails, with a memory-only mode and a full purge. */
const DB_NAME = 'codex';
const DB_VERSION = 1;
export type StoreName = 'files' | 'thumbs';

let ephemeral = false;
const mem: Record<StoreName, Map<string, unknown>> = { files: new Map(), thumbs: new Map() };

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
  /** Memory-only mode: nothing is written to disk and everything vanishes with the tab. */
  setEphemeral(on: boolean): void { ephemeral = on; },
  get ephemeral(): boolean { return ephemeral; },
  get: <T>(store: StoreName, key: string): Promise<T | undefined> => ephemeral ? Promise.resolve(mem[store].get(key) as T | undefined) : tx<T | undefined>(store, 'readonly', s => s.get(key)),
  put: (store: StoreName, key: string, value: unknown): Promise<IDBValidKey> => ephemeral ? (mem[store].set(key, value), Promise.resolve(key)) : tx(store, 'readwrite', s => s.put(value, key)),
  delete: (store: StoreName, key: string): Promise<undefined> => ephemeral ? (mem[store].delete(key), Promise.resolve(undefined)) : tx<undefined>(store, 'readwrite', s => s.delete(key)),
  clear: (store: StoreName): Promise<undefined> => ephemeral ? (mem[store].clear(), Promise.resolve(undefined)) : tx<undefined>(store, 'readwrite', s => s.clear()),
  /** Deletes the whole database and empties the memory stores. */
  async purge(): Promise<void> {
    mem.files.clear(); mem.thumbs.clear();
    if (dbPromise) { try { (await dbPromise).close(); } catch { /* already closed */ } dbPromise = undefined; }
    await new Promise<void>(res => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  },
};
