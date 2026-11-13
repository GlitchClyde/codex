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
}

/** Abstraction over a real directory handle or the in-memory demo dataset. */
export interface ArchiveSource {
  readonly label: string;
  /** True when files can be moved/removed in place (File System Access API). */
  readonly writable: boolean;
  scan(): AsyncGenerator<{ record: FileRecord; file: File }>;
}
