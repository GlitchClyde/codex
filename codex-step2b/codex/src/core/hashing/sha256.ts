/**
 * Incremental SHA-256 (FIPS 180-4). Web Crypto's `digest()` is one-shot and needs the whole
 * file in memory, so large videos are fed through this class in fixed-size slices instead.
 * Round constants are derived from the fractional parts of cube/square roots of the first primes.
 */
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173, 179, 181, 191, 193, 197, 199, 211, 223, 227, 229, 233, 239, 241, 251, 257, 263, 269, 271, 277, 281, 283, 293, 307, 311];
const frac32 = (x: number): number => Math.floor((x - Math.floor(x)) * 2 ** 32) >>> 0;
const K = Uint32Array.from(PRIMES, p => frac32(Math.cbrt(p)));
const H0 = Uint32Array.from(PRIMES.slice(0, 8), p => frac32(Math.sqrt(p)));
const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

export class Sha256 {
  private readonly h = Uint32Array.from(H0);
  private readonly buf = new Uint8Array(64);
  private readonly w = new Uint32Array(64);
  private len = 0;
  private total = 0;

  /** Feed more bytes. May be called any number of times before `digest()`. */
  update(data: Uint8Array): this {
    this.total += data.length;
    let i = 0;
    while (i < data.length) {
      const n = Math.min(64 - this.len, data.length - i);
      this.buf.set(data.subarray(i, i + n), this.len);
      this.len += n; i += n;
      if (this.len === 64) { this.block(); this.len = 0; }
    }
    return this;
  }

  /** Finalise and return the lowercase hex digest. The instance must not be reused. */
  digest(): string {
    this.buf[this.len++] = 0x80;
    if (this.len > 56) { this.buf.fill(0, this.len); this.block(); this.len = 0; }
    this.buf.fill(0, this.len, 56);
    const view = new DataView(this.buf.buffer);
    view.setUint32(56, Math.floor(this.total / 2 ** 29) >>> 0);
    view.setUint32(60, (this.total << 3) >>> 0);
    this.block();
    return Array.from(this.h, v => v.toString(16).padStart(8, '0')).join('');
  }

  private block(): void {
    const { w, h } = this;
    const view = new DataView(this.buf.buffer);
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(t * 4);
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15]!, b = w[t - 2]!;
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[] as [number, number, number, number, number, number, number, number];
    for (let t = 0; t < 64; t++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[t]! + w[t]!) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i]! + v) >>> 0; });
  }
}

const ONE_SHOT_LIMIT = 64 * 1024 * 1024;
const SLICE = 8 * 1024 * 1024;

/** SHA-256 of a File: native Web Crypto up to 64 MB, sliced incremental hashing beyond that. */
export async function hashFile(file: Blob): Promise<string> {
  if (file.size <= ONE_SHOT_LIMIT) {
    const d = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
  }
  const sha = new Sha256();
  for (let off = 0; off < file.size; off += SLICE) {
    sha.update(new Uint8Array(await file.slice(off, off + SLICE).arrayBuffer()));
  }
  return sha.digest();
}
