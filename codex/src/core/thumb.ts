import { idb } from './fs/idb';
import type { FileRecord } from './types';

const urls = new Map<string, string>();
let active = 0;
const waiting: Array<() => void> = [];
const MAX = 3;

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX) await new Promise<void>(r => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

async function make(file: File): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 200, resizeQuality: 'low' });
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    c.getContext('2d')?.drawImage(bmp, 0, 0);
    bmp.close();
    return await c.convertToBlob({ type: 'image/webp', quality: 0.7 });
  } catch { return null; }
}

/** Revokes every blob: URL handed out so far (call on purge/unmount). */
export function revokeThumbs(): void { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); }

/** 200px WebP thumbnail URL for an image, cached in IndexedDB. Null if undecodable. */
export async function thumbUrl(rec: FileRecord, file: File): Promise<string | null> {
  const key = `${rec.path}|${rec.size}|${rec.modified}`;
  const hit = urls.get(key);
  if (hit) return hit;
  const blob = await slot(async () => (await idb.get<Blob>('thumbs', key)) ?? (await make(file).then(async b => { if (b) await idb.put('thumbs', key, b); return b; })));
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}
