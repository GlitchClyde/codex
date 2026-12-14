/** Cheap PNG/JPEG dimension sniff from the header, used to refuse decoding decompression bombs. */
export const MAX_PIXELS = 150_000_000;

export async function sniffDimensions(file: Blob): Promise<{ w: number; h: number } | null> {
  try {
    const b = new Uint8Array(await file.slice(0, 262144).arrayBuffer()), dv = new DataView(b.buffer);
    if (b[0] === 0x89 && b[1] === 0x50) return { w: dv.getUint32(16), h: dv.getUint32(20) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2, n = 0; i + 9 < b.length && n++ < 500;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1]!;
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: dv.getUint16(i + 5), w: dv.getUint16(i + 7) };
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        i += 2 + dv.getUint16(i + 2);
      }
    }
  } catch { /* unreadable header: let the decoder decide */ }
  return null;
}
