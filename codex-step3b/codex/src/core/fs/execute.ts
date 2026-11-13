import type { FileRecord } from '../types';

export type Action = 'trash' | 'archive' | 'purge';
export interface PlanItem { rec: FileRecord; action: Action }
export interface LogEntry { path: string; action: Action; size: number; sha256?: string; time: string; ok: boolean; error?: string }

async function dir(root: FileSystemDirectoryHandle, parts: string[], create: boolean): Promise<FileSystemDirectoryHandle> {
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return d;
}

/**
 * Applies a user-confirmed plan. Soft actions copy into a mirrored path under `_CODEX_TRASH`
 * or `_Archive`, verify the byte size, and only then remove the original, so a failure can
 * never lose data. Purge calls `removeEntry` directly. One failure never aborts the batch.
 */
export async function executePlan(root: FileSystemDirectoryHandle, items: PlanItem[], onProgress: (done: number) => void): Promise<LogEntry[]> {
  const log: LogEntry[] = [];
  for (const { rec, action } of items) {
    const entry: LogEntry = { path: rec.path, action, size: rec.size, sha256: rec.sha256, time: new Date().toISOString(), ok: false };
    try {
      const parts = rec.path.split('/'), name = parts.pop()!;
      const parent = await dir(root, parts, false);
      if (action !== 'purge') {
        const src = await (await parent.getFileHandle(name)).getFile();
        const top = await root.getDirectoryHandle(action === 'trash' ? '_CODEX_TRASH' : '_Archive', { create: true });
        const dest = await (await dir(top, parts, true)).getFileHandle(name, { create: true });
        await src.stream().pipeTo(await dest.createWritable());
        if ((await dest.getFile()).size !== src.size) throw new Error('size mismatch after copy; original kept');
      }
      await parent.removeEntry(name);
      entry.ok = true;
    } catch (e) { entry.error = e instanceof Error ? e.message : String(e); }
    log.push(entry); onProgress(log.length);
  }
  return log;
}

export function auditCsv(log: LogEntry[]): string {
  const q = (v: unknown): string => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return ['path,action,size,sha256,time,ok,error', ...log.map(l => [l.path, l.action, l.size, l.sha256, l.time, l.ok, l.error].map(q).join(','))].join('\n');
}

/** Cleanup script for browsers without write access. Run from the folder that CONTAINS the scanned folder. */
export function cleanupScript(items: PlanItem[], shell: 'ps1' | 'sh'): string {
  const head = shell === 'sh' ? '#!/bin/sh\n# CODEX cleanup. Run from the folder CONTAINING the scanned folder. Review before running.\n' : '# CODEX cleanup. Run from the folder CONTAINING the scanned folder. Review before running.\n';
  const sq = (s: string): string => shell === 'sh' ? `'${s.replace(/'/g, `'\\''`)}'` : `'${s.replace(/'/g, "''")}'`;
  const lines = items.map(({ rec, action }) => {
    const p = rec.path, dest = `${action === 'archive' ? '_Archive' : '_CODEX_TRASH'}/${p}`;
    if (action === 'purge') return shell === 'sh' ? `rm -- ${sq(p)}` : `Remove-Item -LiteralPath ${sq(p)}`;
    return shell === 'sh' ? `mkdir -p "$(dirname ${sq(dest)})" && mv -- ${sq(p)} ${sq(dest)}`
      : `New-Item -ItemType Directory -Force -Path (Split-Path ${sq(dest)}) | Out-Null; Move-Item -LiteralPath ${sq(p)} -Destination ${sq(dest)}`;
  });
  return head + lines.join('\n') + '\n';
}
