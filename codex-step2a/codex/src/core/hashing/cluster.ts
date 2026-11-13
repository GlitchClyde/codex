/** Groups items whose 64-bit hashes lie within a Hamming-distance threshold. */
export interface HashItem { readonly id: string; readonly hash: string }
export interface Cluster { readonly members: readonly string[]; readonly maxDistance: number }

/** Number of differing bits between two 16-char hex hashes. */
export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b, c = 0;
  while (x) { x &= x - 1n; c++; }
  return c;
}

/**
 * Single-linkage clustering with union-find: any pair within `threshold` joins a cluster.
 * 0 = identical, 1–5 = burst/re-save/slight crop, 6–10 = similar scene.
 * O(n²) comparisons on 64-bit BigInts; fine to ~20k images per call. Larger sets should be
 * pre-bucketed by SHA-256 group or by hash prefix.
 * @returns clusters of two or more members, with the widest linking distance seen in each.
 */
export function clusterByHash(items: readonly HashItem[], threshold: number): Cluster[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]!]!; i = parent[i]!; } return i; };
  const vals = items.map(it => BigInt('0x' + it.hash));
  const edge = new Map<number, number>();
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const d = hamming(vals[i]!, vals[j]!);
    if (d > threshold) continue;
    const ri = find(i), rj = find(j);
    if (ri !== rj) parent[ri] = rj;
    const root = find(i);
    edge.set(root, Math.max(edge.get(root) ?? 0, d, edge.get(ri) ?? 0, edge.get(rj) ?? 0));
  }
  const groups = new Map<number, string[]>();
  items.forEach((it, i) => { const r = find(i); (groups.get(r) ?? groups.set(r, []).get(r)!).push(it.id); });
  return [...groups].filter(([, m]) => m.length > 1).map(([r, members]) => ({ members, maxDistance: edge.get(r) ?? 0 }));
}
