import { classify } from './fs/access';
import type { ArchiveSource, FileRecord } from './types';

/** Seeded PRNG (mulberry32) so the demo archive is identical on every load. */
const rng = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function surface(w: number, h: number): { c: OffscreenCanvas; g: OffscreenCanvasRenderingContext2D } {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  if (!g) throw new Error('2D context unavailable');
  return { c, g };
}

/** A procedurally painted "photograph": gradient sky plus random shapes. Each seed is visually distinct. */
function scene(seed: number): OffscreenCanvas {
  const r = rng(seed), { c, g } = surface(640, 480), hue = r() * 360;
  const grad = g.createLinearGradient(0, 0, r() * 640, 480);
  grad.addColorStop(0, `hsl(${hue} 60% 55%)`); grad.addColorStop(1, `hsl(${(hue + 80 + r() * 100) % 360} 55% 25%)`);
  g.fillStyle = grad; g.fillRect(0, 0, 640, 480);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `hsl(${r() * 360} 65% ${25 + r() * 50}%)`;
    if (r() < 0.5) { g.beginPath(); g.arc(r() * 640, r() * 480, 30 + r() * 90, 0, 7); g.fill(); } else g.fillRect(r() * 540, r() * 380, 40 + r() * 160, 40 + r() * 120);
  }
  return c;
}

/** Splices a minimal EXIF APP1 segment (Make, Model) right after the JPEG SOI marker. */
function withExif(jpeg: Uint8Array, make: string, model: string): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), mk = enc.encode(make + '\0'), md = enc.encode(model + '\0');
  const tiff = new Uint8Array(38 + mk.length + md.length), dv = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]);
  dv.setUint16(8, 2, true);
  [[0x010f, mk.length, 38], [0x0110, md.length, 38 + mk.length]].forEach(([tag, n, off], i) => {
    const e = 10 + i * 12; dv.setUint16(e, tag!, true); dv.setUint16(e + 2, 2, true); dv.setUint32(e + 4, n!, true); dv.setUint32(e + 8, off!, true);
  });
  tiff.set(mk, 38); tiff.set(md, 38 + mk.length);
  const len = 2 + 6 + tiff.length, head = new Uint8Array([0xff, 0xe1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  const out = new Uint8Array(jpeg.length + head.length + tiff.length);
  out.set(jpeg.subarray(0, 2)); out.set(head, 2); out.set(tiff, 2 + head.length); out.set(jpeg.subarray(2), 2 + head.length + tiff.length);
  return out;
}

const jpeg = async (c: OffscreenCanvas, q: number): Promise<Blob> => c.convertToBlob({ type: 'image/jpeg', quality: q });
const scaled = (src: OffscreenCanvas, w: number, h: number, crop = 1): OffscreenCanvas => {
  const { c, g } = surface(w, h), cw = src.width * crop, ch = src.height * crop;
  g.drawImage(src, (src.width - cw) / 2, (src.height - ch) / 2, cw, ch, 0, 0, w, h);
  return c;
};

/**
 * Builds a ~45-file synthetic archive in memory with planted exact duplicates, re-saved and
 * cropped near-duplicates, blurry and pocket shots, WhatsApp forwards, screenshots, videos and
 * documents. It then flows through the real pipeline (workers, hashing, clustering), so every
 * feature is exercised without touching the visitor's disk.
 */
export async function createDemoSource(): Promise<ArchiveSource> {
  const files: Array<{ path: string; file: File }> = [];
  const add = (path: string, data: BlobPart, type: string, daysAgo: number): void => {
    files.push({ path, file: new File([data], path.split('/').pop()!, { type, lastModified: Date.now() - daysAgo * 864e5 }) });
  };
  const phones: Array<[string, string]> = [['Apple', 'iPhone 14 Pro'], ['SONY', 'ILCE-7M3']];

  for (let n = 1; n <= 8; n++) {
    const base = scene(n * 11), [mk, md] = phones[n % 2]!;
    const orig = new Uint8Array(await (await jpeg(base, 0.92)).arrayBuffer());
    const exif = new Blob([withExif(orig, mk, md)], { type: 'image/jpeg' });
    add(`Phone/Camera/IMG_${3000 + n}.jpg`, exif, 'image/jpeg', 200 - n);
    if (n <= 4) add(`Trips/Backup/IMG_${3000 + n} (copy).jpg`, exif, 'image/jpeg', 40 - n);
    if (n >= 3 && n <= 6) add(`Downloads/IMG_${3000 + n}-share.jpg`, await jpeg(scaled(base, 320, 240), 0.5), 'image/jpeg', 90);
    if (n >= 5 && n <= 7) add(`Trips/Bohol/IMG_${3000 + n}_crop.jpg`, await jpeg(scaled(base, 640, 480, 0.94), 0.85), 'image/jpeg', 150);
  }
  for (let n = 1; n <= 3; n++) {
    const soft = scaled(scaled(scene(400 + n), 14, 10), 640, 480);
    add(`Phone/Camera/IMG_blur_${n}.jpg`, new Blob([withExif(new Uint8Array(await (await jpeg(soft, 0.8)).arrayBuffer()), 'Apple', 'iPhone 14 Pro')]), 'image/jpeg', 30 + n);
  }
  for (let n = 1; n <= 2; n++) {
    const { c, g } = surface(640, 480);
    g.fillStyle = '#060606'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#0a0908'; g.beginPath(); g.arc(120 * n, 200, 60, 0, 7); g.fill();
    add(`Phone/Camera/IMG_dark_${n}.jpg`, await jpeg(c, 0.8), 'image/jpeg', 12 + n);
  }
  for (let n = 1; n <= 3; n++) add(`WhatsApp/Media/IMG-20260412-WA000${n}.jpg`, await jpeg(scaled(scene(900 + n), 240, 180), 0.4), 'image/jpeg', 20);
  for (let n = 1; n <= 3; n++) {
    const { c, g } = surface(1920, 1080), r = rng(70 + n);
    g.fillStyle = '#1b1f2a'; g.fillRect(0, 0, 1920, 1080); g.fillStyle = '#2d3550'; g.fillRect(0, 0, 1920, 64);
    for (let i = 0; i < 9; i++) { g.fillStyle = `hsl(${r() * 360} 40% 60%)`; g.fillRect(80 + r() * 1200, 120 + i * 100, 200 + r() * 500, 60); }
    add(`Screenshots/Screenshot_2026-03-0${n}-114${n}.png`, await c.convertToBlob({ type: 'image/png' }), 'image/png', 60 - n);
  }
  const box = (type: string, ...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
    const n = parts.reduce((t, x) => t + x.length, 0), out = new Uint8Array(8 + n);
    new DataView(out.buffer).setUint32(0, 8 + n); out.set(new TextEncoder().encode(type), 4);
    let o = 8; for (const x of parts) { out.set(x, o); o += x.length; }
    return out;
  };
  const u32 = (...v: number[]): Uint8Array<ArrayBuffer> => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return b; };
  /** Random payload wrapped in a minimal but parseable ftyp + moov (mvhd, stsd) so codec/duration show in the demo. */
  const clip = (seed: number, codec: string, secs: number): Uint8Array<ArrayBuffer> => {
    const r = rng(seed), noise = new Uint8Array(200_000);
    for (let i = 0; i < noise.length; i++) noise[i] = (r() * 256) | 0;
    const enc = new TextEncoder();
    const moov = box('moov', box('mvhd', u32(0, 0, 0, 1000, secs * 1000), new Uint8Array(80)), box('stsd', u32(0, 1, 16), enc.encode(codec), new Uint8Array(8)));
    return Uint8Array.from([...box('ftyp', enc.encode('isom'), u32(0)), ...moov, ...box('mdat', noise)]);
  };
  const a = clip(1, 'avc1', 12);
  add('Videos/clip_a.mp4', a, 'video/mp4', 80); add('Trips/Backup/clip_a.mp4', a, 'video/mp4', 10); add('Videos/clip_b.mp4', clip(2, 'hvc1', 31), 'video/mp4', 75);
  const budget = 'month,income,spend\njan,52000,31000\nfeb,52000,28400\n';
  add('Documents/budget.csv', budget, 'text/csv', 100); add('Trips/Backup/budget.csv', budget, 'text/csv', 20);
  add('Documents/notes.md', '# Reading list\n- Dark Academia, revisited\n', 'text/markdown', 70); add('Documents/report.txt', 'Quarterly summary. Draft 3.', 'text/plain', 55); add('Documents/report (1).txt', 'Quarterly summary. Draft 4.', 'text/plain', 30);

  const records = (f: { path: string; file: File }): FileRecord => ({ id: f.path, name: f.file.name, path: f.path, size: f.file.size, modified: f.file.lastModified, mime: f.file.type, folio: classify(f.file.name) });
  return { label: 'Demo Dataset', writable: true, async *scan() { for (const f of files) yield { record: records(f), file: f.file }; } };
}
