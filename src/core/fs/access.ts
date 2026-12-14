import { isExcludedDir } from './guards';
import type { ArchiveSource, FileRecord, Folio } from '../types';

const EXT: Record<string, Folio> = {
  jpg: 'photo', jpeg: 'photo', png: 'photo', heic: 'photo', webp: 'photo', raw: 'photo', dng: 'photo',
  mp4: 'video', mov: 'video', mkv: 'video', webm: 'video',
  pdf: 'document', docx: 'document', xlsx: 'document', txt: 'document', md: 'document', csv: 'document',
};
const SCREENSHOT = /^(screenshot|screen[ _]?recording)/i;

/** First-pass classification from filename/extension only; workers refine it with EXIF and pixels. */
export function classify(name: string): Folio {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (SCREENSHOT.test(name)) return 'screenshot';
  return EXT[ext] ?? 'other';
}

export const supportsDirectoryPicker = (): boolean => 'showDirectoryPicker' in window;

async function* walk(dir: FileSystemDirectoryHandle, prefix: string): AsyncGenerator<{ record: FileRecord; file: File }> {
  for await (const entry of dir.values()) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      if (isExcludedDir(entry.name)) continue;
      yield* walk(entry as FileSystemDirectoryHandle, path);
    } else {
      const file = await (entry as FileSystemFileHandle).getFile();
      yield { file, record: { id: path, name: file.name, path, size: file.size, modified: file.lastModified, mime: file.type, folio: classify(file.name) } };
    }
  }
}

/** Opens the native picker with readwrite access. Throws AbortError if the user cancels. */
export async function openDirectory(): Promise<ArchiveSource & { handle: FileSystemDirectoryHandle }> {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
  return { handle, label: handle.name, writable: true, scan: () => walk(handle, '') };
}

/** Read-only fallback using <input webkitdirectory>; deletion is exported as a script instead. */
export function openFromInput(files: ArrayLike<File>): ArchiveSource {
  return {
    label: 'Selected folder', writable: false,
    async *scan() {
      for (const file of Array.from(files)) {
        const path = file.webkitRelativePath || file.name;
        yield { file, record: { id: path, name: file.name, path, size: file.size, modified: file.lastModified, mime: file.type, folio: classify(file.name) } };
      }
    },
  };
}
