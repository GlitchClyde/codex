/** Archival folio a file is sorted into during ingestion. */
export type Folio = 'photo' | 'screenshot' | 'video' | 'document' | 'clutter' | 'other';

/** Lightweight, serialisable index entry. Hashes are filled in later by workers. */
export interface FileRecord {
  /** Stable key: relative path from the archive root. */
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly size: number;
  readonly modified: number;
  readonly mime: string;
  folio: Folio;
  sha256?: string;
  dHash?: string;
  pHash?: string;
  width?: number;
  height?: number;
  /** Laplacian variance at 256px width; lower = blurrier. */
  blur?: number;
  lumaMean?: number;
  lumaVariance?: number;
  /** Video only: seconds, plus dHash/pHash of the 10%, 50% and 90% keyframes. */
  duration?: number;
  frameDHashes?: string[];
  framePHashes?: string[];
  /** Folio before clutter rules ran, so thresholds can be re-applied live. */
  baseFolio?: Folio;
  /** Documents: first ~160 characters of plain text, or approximate PDF page count. */
  snippet?: string;
  pages?: number;
  /** Video container metadata read from the MP4/MOV `moov` box. */
  codec?: string;
  audioCodec?: string;
  /** Average bits per second (file size ÷ duration). */
  bitrate?: number;
  make?: string;
  model?: string;
  /** EXIF DateTimeOriginal, as written by the camera. */
  taken?: string;
  /** Set when the file was flagged as a clutter candidate. */
  clutterReason?: string;
}

/** Abstraction over a real directory handle or the in-memory demo dataset. */
export interface ArchiveSource {
  readonly label: string;
  /** True when files can be moved/removed in place (File System Access API). */
  readonly writable: boolean;
  scan(): AsyncGenerator<{ record: FileRecord; file: File }>;
}
