import { idb } from './fs/idb';
import { store } from './store';
import { revokeThumbs } from './thumb';

/** Deletes cached hashes/thumbnails, revokes blob URLs and drops in-memory File references. No directory handle is ever persisted. */
export async function purgeLocalData(): Promise<void> {
  revokeThumbs();
  await idb.purge();
  store.files.clear();
}
