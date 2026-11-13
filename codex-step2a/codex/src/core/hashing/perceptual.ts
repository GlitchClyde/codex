/**
 * Perceptual fingerprints computed from grayscale pixel buffers (values 0–255, row-major).
 * All hashes are 64 bits, returned as 16-char hex strings.
 */

/** Rec. 601 luma from RGBA bytes. */
export function toGray(rgba: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
  return out;
}

const bitsToHex = (bits: boolean[]): string => {
  let n = 0n;
  for (const b of bits) n = (n << 1n) | (b ? 1n : 0n);
  return n.toString(16).padStart(16, '0');
};

/**
 * Difference hash. Input: 9×8 grayscale. Each bit records whether a pixel is brighter than
 * its right neighbour, so the hash encodes gradient direction and survives brightness shifts
 * and recompression. Cheap and good at catching bursts and re-saves.
 */
export function dHash(gray9x8: Float32Array): string {
  const bits: boolean[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits.push(gray9x8[y * 9 + x]! > gray9x8[y * 9 + x + 1]!);
  return bitsToHex(bits);
}

const COS = Array.from({ length: 8 }, (_, u) => Float32Array.from({ length: 32 }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 64)));

/**
 * Perceptual hash. Input: 32×32 grayscale. A separable 2-D DCT-II keeps the lowest 8×8
 * frequencies (coarse structure); each bit is whether a coefficient exceeds the median of the
 * 63 AC terms (DC excluded). More robust than dHash against crops, blur and colour edits.
 */
export function pHash(gray32: Float32Array): string {
  const tmp = new Float32Array(32 * 8);
  for (let y = 0; y < 32; y++) for (let u = 0; u < 8; u++) {
    let s = 0;
    for (let x = 0; x < 32; x++) s += gray32[y * 32 + x]! * COS[u]![x]!;
    tmp[y * 8 + u] = s;
  }
  const coef: number[] = [];
  for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) {
    let s = 0;
    for (let y = 0; y < 32; y++) s += tmp[y * 8 + u]! * COS[v]![y]!;
    coef.push(s);
  }
  const sorted = coef.slice(1).sort((a, b) => a - b);
  const median = sorted[31]!;
  return bitsToHex(coef.map(c => c > median));
}

/** Variance of a 3×3 Laplacian response. Low values (≈ < 100 at 256px wide) indicate blur. */
export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  let sum = 0, sumSq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const l = gray[i - w]! + gray[i + w]! + gray[i - 1]! + gray[i + 1]! - 4 * gray[i]!;
    sum += l; sumSq += l * l; n++;
  }
  return n ? sumSq / n - (sum / n) ** 2 : 0;
}

/** Mean and variance of luminance; very low values flag accidental pocket shots. */
export function lumaStats(gray: Float32Array): { mean: number; variance: number } {
  let s = 0, sq = 0;
  for (const v of gray) { s += v; sq += v * v; }
  const mean = s / gray.length;
  return { mean, variance: sq / gray.length - mean * mean };
}
