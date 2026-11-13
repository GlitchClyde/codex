/** Minimal JPEG EXIF reader: Make, Model and DateTimeOriginal only. Zero dependencies. */
export interface ExifData { make?: string; model?: string; taken?: string }

/** Reads the first 128 KB of a JPEG and returns whatever tags exist; never throws. */
export async function readExif(file: Blob): Promise<ExifData> {
  try {
    const dv = new DataView(await file.slice(0, 131072).arrayBuffer());
    if (dv.getUint16(0) !== 0xffd8) return {};
    for (let off = 2; off + 4 < dv.byteLength;) {
      const marker = dv.getUint16(off);
      if (marker === 0xffe1 && dv.getUint32(off + 4) === 0x45786966) return parseTiff(dv, off + 10);
      if ((marker & 0xff00) !== 0xff00) break;
      off += 2 + dv.getUint16(off + 2);
    }
  } catch { /* truncated or malformed: treat as no EXIF */ }
  return {};
}

function parseTiff(dv: DataView, base: number): ExifData {
  const le = dv.getUint16(base) === 0x4949;
  const u16 = (o: number): number => dv.getUint16(base + o, le);
  const u32 = (o: number): number => dv.getUint32(base + o, le);
  const ascii = (e: number): string => {
    const n = u32(e + 4), o = n > 4 ? u32(e + 8) : e + 8;
    let s = '';
    for (let i = 0; i < n - 1; i++) s += String.fromCharCode(dv.getUint8(base + o + i));
    return s.trim();
  };
  const walk = (ifd: number, visit: (tag: number, e: number) => void): void => {
    const n = u16(ifd);
    for (let i = 0; i < n; i++) visit(u16(ifd + 2 + i * 12), ifd + 2 + i * 12);
  };
  const out: ExifData = {};
  let exifIfd = 0;
  walk(u32(4), (tag, e) => {
    if (tag === 0x010f) out.make = ascii(e);
    else if (tag === 0x0110) out.model = ascii(e);
    else if (tag === 0x8769) exifIfd = u32(e + 8);
  });
  if (exifIfd) walk(exifIfd, (tag, e) => { if (tag === 0x9003) out.taken = ascii(e); });
  return out;
}
