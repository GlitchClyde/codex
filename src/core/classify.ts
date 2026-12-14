import type { FileRecord } from './types';

const WHATSAPP = /^(IMG|VID|PTT|AUD)-\d{8}-WA\d+/i;
const MESSENGER = /^(received_\d+|FB_IMG_\d+|messenger_)/i;
const TEMP = /(^~\$|\.(tmp|temp|crdownload|part|bak)$|^thumbs\.db$|^\.ds_store$|^desktop\.ini$)/i;
const SCREEN_RES = new Set(['1920x1080', '2560x1440', '3840x2160', '1366x768', '1440x900', '1536x864', '2880x1800',
  '1080x1920', '1080x2340', '1080x2400', '1170x2532', '1179x2556', '1284x2778', '1290x2796', '750x1334', '828x1792']);

/** Thresholds are tuned for the 256px-wide Laplacian in the worker; expose them for the UI later. */
export const THRESHOLDS = { blurBelow: 60, pocketMeanBelow: 14, pocketVarianceBelow: 60 };

/**
 * Idempotent: always restarts from `baseFolio`, so changing THRESHOLDS and re-mapping records is safe.
 * Refines a first-pass folio using pixel statistics and filename patterns. Precedence:
 * temp artifacts → messaging forwards → pocket shots → blur. Screenshots are exempt from the
 * pixel checks (flat UI regions score as "blurry"). Camera-vs-download splitting needs EXIF
 * and lands with the metadata parser in step 3.
 */
export function refine(r: FileRecord): FileRecord {
  const base = r.baseFolio ?? r.folio;
  const next: FileRecord = { ...r, folio: base, baseFolio: base, clutterReason: undefined };
  const dims = r.width && r.height ? `${r.width}x${r.height}` : '';
  if (base === 'photo' && /\.png$/i.test(r.name) && SCREEN_RES.has(dims)) { next.folio = 'screenshot'; next.baseFolio = 'screenshot'; }

  if (TEMP.test(r.name)) { next.folio = 'clutter'; next.clutterReason = 'temporary / cache artifact'; }
  else if (WHATSAPP.test(r.name)) { next.folio = 'clutter'; next.clutterReason = 'WhatsApp compressed forward'; }
  else if (MESSENGER.test(r.name)) { next.folio = 'clutter'; next.clutterReason = 'Messenger / social forward'; }
  else if (next.folio === 'photo') {
    if (r.lumaMean !== undefined && r.lumaVariance !== undefined && r.lumaMean < THRESHOLDS.pocketMeanBelow && r.lumaVariance < THRESHOLDS.pocketVarianceBelow) {
      next.folio = 'clutter'; next.clutterReason = 'accidental pocket shot';
    } else if (r.blur !== undefined && r.blur < THRESHOLDS.blurBelow) {
      next.folio = 'clutter'; next.clutterReason = `blurry (Laplacian variance ${r.blur.toFixed(0)})`;
    }
  }
  return next;
}
