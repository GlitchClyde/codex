import { idb } from './fs/idb';
import { refine } from './classify';
import { readExif } from './meta/exif';
import { readDocMeta } from './meta/doc';
import { readMp4 } from './meta/mp4';
import { fingerprintVideo } from './media/video';
import type { ArchiveSource, FileRecord } from './types';
import type { WorkerPool } from '../workers/pool';

export interface Progress { scanned: number; done: number; cached: number }

/** Cache key: any change to path, size or mtime invalidates the entry. */
const cacheKey = (r: FileRecord): string => `v4|${r.path}|${r.size}|${r.modified}`;

async function process(rec: FileRecord, file: File, pool: WorkerPool): Promise<{ rec: FileRecord; hit: boolean }> {
  const cached = await idb.get<FileRecord>('files', cacheKey(rec));
  if (cached) return { rec: cached, hit: true };

  const isImage = rec.folio === 'photo' || rec.folio === 'screenshot';
  const a = await pool.analyse({ id: rec.id, file, decodeImage: isImage });
  let out: FileRecord = { ...rec, sha256: a.sha256, dHash: a.dHash, pHash: a.pHash, width: a.width, height: a.height, blur: a.blur, lumaMean: a.lumaMean, lumaVariance: a.lumaVariance };

  if (isImage && /\.jpe?g$/i.test(rec.name)) out = { ...out, ...(await readExif(file)) };
  if (rec.folio === 'video') {
    const v = await fingerprintVideo(file);
    if (/\.(mp4|mov|m4v)$/i.test(rec.name)) { const m = await readMp4(file); out = { ...out, codec: m.codec, audioCodec: m.audioCodec, bitrate: m.bitrate, duration: out.duration ?? m.duration }; }
    if (v) out = { ...out, width: v.width, height: v.height, duration: v.duration, frameDHashes: v.frameDHashes, framePHashes: v.framePHashes };
  }
  if (rec.folio === 'document') out = { ...out, ...(await readDocMeta(file)) };
  out = refine(out);
  await idb.put('files', cacheKey(rec), out);
  return { rec: out, hit: false };
}

/**
 * Streams a source through the worker pool with bounded concurrency, resuming from the
 * IndexedDB cache. Never touches the files themselves; read-only by design.
 */
export async function ingest(source: ArchiveSource, pool: WorkerPool, onProgress: (p: Progress) => void, signal?: AbortSignal, onFile?: (id: string, file: File) => void): Promise<FileRecord[]> {
  const records: FileRecord[] = [];
  const inflight = new Set<Promise<void>>();
  const limit = pool.size * 2;
  const p: Progress = { scanned: 0, done: 0, cached: 0 };

  for await (const { record, file } of source.scan()) {
    if (signal?.aborted) break;
    p.scanned++;
    onFile?.(record.id, file);
    const task: Promise<void> = process(record, file, pool)
      .then(({ rec, hit }) => { records.push(rec); p.done++; if (hit) p.cached++; onProgress({ ...p }); })
      .catch(() => { records.push(record); p.done++; onProgress({ ...p }); })
      .finally(() => { inflight.delete(task); });
    inflight.add(task);
    if (inflight.size >= limit) await Promise.race(inflight);
  }
  await Promise.all(inflight);
  return records;
}
