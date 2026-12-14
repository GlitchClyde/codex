/** Dependency-free MP4/MOV reader: codec fourcc, duration and average bitrate from the `moov` box. */
export interface Mp4Meta { codec?: string; audioCodec?: string; duration?: number; bitrate?: number }

const VIDEO: Record<string, string> = { avc1: 'H.264', avc3: 'H.264', hvc1: 'H.265', hev1: 'H.265', av01: 'AV1', vp09: 'VP9', mp4v: 'MPEG-4' };
const AUDIO: Record<string, string> = { mp4a: 'AAC', 'ac-3': 'AC-3', 'ec-3': 'E-AC-3', opus: 'Opus', flac: 'FLAC', alac: 'ALAC' };
const MAX_MOOV = 32 * 1024 * 1024;
/** Hard iteration caps so a hostile file can never spin the loop forever. */
const MAX_BOXES = 10_000;
const MAX_STSD = 64;

const tag = (b: Uint8Array, i: number): string => String.fromCharCode(b[i]!, b[i + 1]!, b[i + 2]!, b[i + 3]!);
const find = (b: Uint8Array, name: string, from = 0): number => {
  for (let i = from; i + 3 < b.length; i++) if (b[i] === name.charCodeAt(0) && tag(b, i) === name) return i;
  return -1;
};

/** Walks top-level boxes with 16-byte reads (no full-file load) and returns the `moov` payload. */
async function moov(file: Blob): Promise<Uint8Array | null> {
  for (let off = 0, n = 0; off + 8 <= file.size && n++ < MAX_BOXES;) {
    const h = new Uint8Array(await file.slice(off, off + 16).arrayBuffer()), dv = new DataView(h.buffer);
    let size = dv.getUint32(0), hdr = 8;
    if (size === 1 && h.length >= 16) { size = Number(dv.getBigUint64(8)); hdr = 16; } else if (size === 0) size = file.size - off;
    if (size < hdr) return null;
    if (tag(h, 4) === 'moov') return size > MAX_MOOV ? null : new Uint8Array(await file.slice(off + hdr, off + size).arrayBuffer());
    off += size;
  }
  return null;
}

/** Never throws; returns `{}` for anything it cannot parse. Bitrate is file size ÷ duration. */
export async function readMp4(file: Blob): Promise<Mp4Meta> {
  try {
    const m = await moov(file);
    if (!m) return {};
    const dv = new DataView(m.buffer, m.byteOffset, m.byteLength), out: Mp4Meta = {};
    const mv = find(m, 'mvhd');
    if (mv >= 0) {
      const v1 = m[mv + 4] === 1;
      const ts = dv.getUint32(mv + (v1 ? 24 : 16));
      const dur = v1 ? dv.getUint32(mv + 28) * 2 ** 32 + dv.getUint32(mv + 32) : dv.getUint32(mv + 20);
      if (ts > 0 && dur > 0) out.duration = dur / ts;
    }
    for (let i = find(m, 'stsd'), n = 0; i >= 0 && n++ < MAX_STSD; i = find(m, 'stsd', i + 4)) {
      const fourcc = tag(m, i + 16);
      if (VIDEO[fourcc]) out.codec ??= VIDEO[fourcc];
      else if (AUDIO[fourcc.toLowerCase()]) out.audioCodec ??= AUDIO[fourcc.toLowerCase()];
    }
    if (out.duration) out.bitrate = Math.round((file.size * 8) / out.duration);
    return out;
  } catch { return {}; }
}
