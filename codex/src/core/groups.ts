import { clusterByHash, hamming, type Cluster } from './hashing/cluster';
import type { FileRecord } from './types';

/** Byte-identical files (same SHA-256, non-empty), grouped across all folders. */
export function exactGroups(rs: readonly FileRecord[]): FileRecord[][] {
  const m = new Map<string, FileRecord[]>();
  for (const r of rs) if (r.sha256 && r.size > 0) (m.get(r.sha256) ?? m.set(r.sha256, []).get(r.sha256)!).push(r);
  return [...m.values()].filter(g => g.length > 1);
}

/** Visually similar images by pHash Hamming distance (see `clusterByHash` for threshold guide). */
export function similarImageGroups(rs: readonly FileRecord[], threshold: number): Cluster[] {
  const items = rs.filter(r => r.pHash).map(r => ({ id: r.id, hash: r.pHash! }));
  return clusterByHash(items, threshold);
}

/**
 * Near-duplicate videos: mean pHash distance across the three keyframes must be within
 * `threshold` and durations within `maxDelta` seconds. Single-linkage via union-find.
 */
export function similarVideoGroups(rs: readonly FileRecord[], threshold: number, maxDelta = 1.5): string[][] {
  const vs = rs.filter(r => r.framePHashes?.length === 3 && r.duration !== undefined);
  const parent = vs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const hv = vs.map(v => v.framePHashes!.map(h => BigInt('0x' + h)));
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
    if (Math.abs(vs[i]!.duration! - vs[j]!.duration!) > maxDelta) continue;
    const mean = hv[i]!.reduce((s, h, k) => s + hamming(h, hv[j]![k]!), 0) / 3;
    if (mean <= threshold) parent[find(i)] = find(j);
  }
  const g = new Map<number, string[]>();
  vs.forEach((v, i) => { const r = find(i); (g.get(r) ?? g.set(r, []).get(r)!).push(v.id); });
  return [...g.values()].filter(m => m.length > 1);
}

const exifTime = (r: FileRecord): number => {
  const m = r.taken?.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!) : r.modified;
};

/**
 * Recommends the Master Copy in this order: most pixels, largest file (bitrate proxy), richest
 * EXIF (make, model, capture date present), then earliest capture time (EXIF date, falling back
 * to modified time). Everything else is a removal *candidate*; nothing is staged or deleted here.
 */
export function recommendMaster(group: readonly FileRecord[]): FileRecord {
  const px = (r: FileRecord): number => (r.width ?? 0) * (r.height ?? 0);
  const rich = (r: FileRecord): number => (r.make ? 1 : 0) + (r.model ? 1 : 0) + (r.taken ? 1 : 0);
  return [...group].sort((a, b) => px(b) - px(a) || b.size - a.size || rich(b) - rich(a) || exifTime(a) - exifTime(b))[0]!;
}

const stem = (n: string): string => n.replace(/\.[^.]+$/, '').toLowerCase().replace(/\(\d+\)|[-_ ]?(copy|final|v\d+|draft\d*)\b/g, '').replace(/[\s_-]+/g, ' ').trim();

/**
 * Document near-duplicates by heuristic: same normalized filename stem (copy/final/vN/(1) stripped)
 * and sizes within 5% of their neighbour. Cheap, and deliberately conservative.
 */
export function similarDocumentGroups(rs: readonly FileRecord[]): FileRecord[][] {
  const byStem = new Map<string, FileRecord[]>();
  for (const r of rs) if (r.folio === 'document') (byStem.get(stem(r.name)) ?? byStem.set(stem(r.name), []).get(stem(r.name))!).push(r);
  const out: FileRecord[][] = [];
  for (const list of byStem.values()) {
    const sorted = [...list].sort((a, b) => a.size - b.size);
    let chain: FileRecord[] = [];
    for (const r of sorted) {
      const last = chain[chain.length - 1];
      if (last && r.size <= last.size * 1.05 + 1) chain.push(r);
      else { if (chain.length > 1) out.push(chain); chain = [r]; }
    }
    if (chain.length > 1) out.push(chain);
  }
  return out;
}
