/**
 * Returns a copy of a JPEG without EXIF/XMP (APP1), IPTC and other APP3–APP15 segments and comments
 * (GPS, serial numbers, timestamps, thumbnails). APP0 (JFIF), APP2 (ICC colour profile) and all image
 * data are kept, so pixels are untouched.
 */
export async function stripJpegMetadata(file: Blob): Promise<Blob> {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('not a JPEG');
  const parts: Uint8Array<ArrayBuffer>[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]!;
    if (m === 0xda) break; // start of scan: the rest is entropy-coded image data
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { parts.push(b.subarray(i, i + 2)); i += 2; continue; }
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (len < 2) break;
    if (!(m === 0xe1 || (m >= 0xe3 && m <= 0xef) || m === 0xfe)) parts.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  parts.push(b.subarray(i));
  return new Blob(parts, { type: 'image/jpeg' });
}
