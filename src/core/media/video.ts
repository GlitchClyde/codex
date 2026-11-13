import { dHash, pHash, toGray } from '../hashing/perceptual';

export interface VideoFingerprint {
  duration: number; width: number; height: number;
  frameDHashes: string[]; framePHashes: string[];
}

/** Keyframe positions as fractions of duration. */
export const KEYFRAMES = [0.1, 0.5, 0.9] as const;

function once(el: HTMLVideoElement, ok: string, ms = 10_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`video ${ok} timeout`)), ms);
    el.addEventListener(ok, () => { clearTimeout(t); resolve(); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(t); reject(new Error('video decode error')); }, { once: true });
  });
}

function grayAt(src: CanvasImageSource, w: number, h: number): Float32Array {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('2D context unavailable');
  g.drawImage(src, 0, 0, w, h);
  return toGray(g.getImageData(0, 0, w, h).data);
}

/**
 * Seeks a hidden <video> to 10/50/90% and hashes each frame. Runs on the main thread because
 * workers have no <video> element; the work per frame is a 9×8 and a 32×32 draw, so it is cheap.
 * Codec/bitrate are not exposed by the media element; they need an MP4 box parser (future work).
 * Resolves to null for containers the browser cannot decode (e.g. some MKV/MOV).
 */
export async function fingerprintVideo(file: Blob): Promise<VideoFingerprint | null> {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.muted = true; v.preload = 'metadata'; v.src = url;
  try {
    await once(v, 'loadedmetadata');
    if (!Number.isFinite(v.duration) || v.duration <= 0) return null;
    const out: VideoFingerprint = { duration: v.duration, width: v.videoWidth, height: v.videoHeight, frameDHashes: [], framePHashes: [] };
    for (const p of KEYFRAMES) {
      const seeked = once(v, 'seeked');
      v.currentTime = v.duration * p;
      await seeked;
      out.frameDHashes.push(dHash(grayAt(v, 9, 8)));
      out.framePHashes.push(pHash(grayAt(v, 32, 32)));
    }
    return out;
  } catch { return null; }
  finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
