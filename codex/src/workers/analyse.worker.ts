import { hashFile } from '../core/hashing/sha256';
import { dHash, laplacianVariance, lumaStats, pHash, toGray } from '../core/hashing/perceptual';
import { MAX_PIXELS, sniffDimensions } from '../core/meta/dims';
import type { AnalyseRequest, AnalyseResult } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

function grayAt(bmp: ImageBitmap, w: number, h: number): Float32Array {
  const canvas = new OffscreenCanvas(w, h);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2D context unavailable');
  g.drawImage(bmp, 0, 0, w, h);
  return toGray(g.getImageData(0, 0, w, h).data);
}

ctx.onmessage = async (e: MessageEvent<AnalyseRequest>): Promise<void> => {
  const { id, file, decodeImage } = e.data;
  const out: AnalyseResult = { id };
  try {
    out.sha256 = await hashFile(file);
    if (decodeImage) {
      try {
        const dim = await sniffDimensions(file);
        if (dim && dim.w * dim.h > MAX_PIXELS) throw new Error('image exceeds pixel ceiling');
        const bmp = await createImageBitmap(file);
        out.width = bmp.width; out.height = bmp.height;
        out.dHash = dHash(grayAt(bmp, 9, 8));
        out.pHash = pHash(grayAt(bmp, 32, 32));
        const bw = 256, bh = Math.max(3, Math.round((bmp.height / bmp.width) * bw));
        const big = grayAt(bmp, bw, bh);
        out.blur = laplacianVariance(big, bw, bh);
        const { mean, variance } = lumaStats(big);
        out.lumaMean = mean; out.lumaVariance = variance;
        bmp.close();
      } catch { /* undecodable (HEIC/RAW on some browsers): keep SHA-256 only */ }
    }
  } catch (err) {
    out.error = err instanceof Error ? err.message : String(err);
  }
  ctx.postMessage(out);
};
