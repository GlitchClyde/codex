import { hashFile } from '../hashing/sha256';
import type { FileRecord } from '../types';
import { hasControl, isSafeRelPath } from './guards';

/** `recycle` (OS Recycle Bin / Trash) is script-only: browsers cannot reach it. */
export type Action = 'trash' | 'archive' | 'purge' | 'recycle';
export interface PlanItem { rec: FileRecord; action: Action }
export interface LogEntry { path: string; action: Action; size: number; sha256?: string; time: string; ok: boolean; error?: string }

async function dir(root: FileSystemDirectoryHandle, parts: string[], create: boolean): Promise<FileSystemDirectoryHandle> {
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return d;
}

/**
 * Applies a user-confirmed plan, defensively:
 * 1. refuses unsafe paths (`..`, empty segments, excluded directories);
 * 2. refuses files whose size/mtime changed since the scan;
 * 3. soft actions copy into a mirrored path (never overwriting an existing entry), then compare
 *    SHA-256 of source and copy, and re-check the source is unchanged, before removing it;
 * 4. directories are never removed (`getFileHandle` throws on a non-file).
 * One failure never aborts the batch. Symlinks/junctions are not exposed by the browser API.
 */
export async function executePlan(root: FileSystemDirectoryHandle, items: PlanItem[], onProgress: (done: number) => void): Promise<LogEntry[]> {
  const log: LogEntry[] = [];
  for (const { rec, action } of items) {
    const entry: LogEntry = { path: rec.path, action, size: rec.size, sha256: rec.sha256, time: new Date().toISOString(), ok: false };
    try {
      if (!isSafeRelPath(rec.path)) throw new Error('unsafe path refused');
      if (action === 'recycle') throw new Error('the Recycle Bin needs the downloadable script; browsers cannot access it');
      const parts = rec.path.split('/'), name = parts.pop()!;
      const parent = await dir(root, parts, false);
      const handle = await parent.getFileHandle(name);
      const src = await handle.getFile();
      if (src.size !== rec.size || src.lastModified !== rec.modified) throw new Error('changed since scan; skipped');
      if (action !== 'purge') {
        const top = await root.getDirectoryHandle(action === 'trash' ? '_CODEX_TRASH' : '_Archive', { create: true });
        const destDir = await dir(top, parts, true);
        let dn = name;
        try { await destDir.getFileHandle(dn); dn = `${name}.${Date.now()}`; } catch { /* free name */ }
        const dest = await destDir.getFileHandle(dn, { create: true });
        await src.stream().pipeTo(await dest.createWritable());
        const copied = await dest.getFile();
        const [a, b] = await Promise.all([hashFile(src), hashFile(copied)]);
        if (copied.size !== src.size || a !== b) { await destDir.removeEntry(dn).catch(() => undefined); throw new Error('copy verification failed; original kept'); }
        const now = await handle.getFile();
        if (now.size !== src.size || now.lastModified !== src.lastModified) throw new Error('file changed during copy; original kept');
      }
      await parent.removeEntry(name);
      entry.ok = true;
    } catch (e) { entry.error = e instanceof Error ? e.message : String(e); }
    log.push(entry); onProgress(log.length);
  }
  return log;
}

export function auditCsv(log: LogEntry[]): string {
  // Leading = + - @ can make spreadsheets evaluate a cell as a formula; prefix a quote to neutralize.
  const q = (v: unknown): string => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  return ['path,action,size,sha256,time,ok,error', ...log.map(l => [l.path, l.action, l.size, l.sha256, l.time, l.ok, l.error].map(q).join(','))].join('\n');
}

/** Replaces each path with a 16-hex SHA-256 prefix (extension kept) and redacts error text, for sharing logs. */
export async function anonymizeLog(log: LogEntry[]): Promise<LogEntry[]> {
  return Promise.all(log.map(async l => ({ ...l, path: `${(await hashFile(new Blob([l.path]))).slice(0, 16)}${l.path.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] ?? ''}`, error: l.error ? 'error (details redacted)' : undefined })));
}

/** POSIX single-quote literal: nothing is expanded; embedded quotes become '\''. */
export const shQuote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;
/** PowerShell single-quote literal. PowerShell also treats U+2018/2019/201A/201B as quotes, so double those too. */
export const psQuote = (s: string): string => `'${s.replace(/['\u2018\u2019\u201a\u201b]/g, m => m + m)}'`;

/**
 * Cleanup script for the Recycle Bin option and for browsers without write access. Run it from the
 * folder that CONTAINS the scanned folder. Paths are single-quoted literals. PowerShell uses .NET file
 * APIs (no wildcard parsing, so `[ ]` and a leading `-` are inert); `B` sends to the Recycle Bin through
 * Microsoft.VisualBasic, and the file carries a BOM so Windows PowerShell 5.1 reads UTF-8. The POSIX
 * script's `T` uses Finder (macOS), `gio trash` or `trash-put`. Names with control or direction-override
 * characters are skipped and listed as comments.
 */
export function cleanupScript(items: PlanItem[], shell: 'ps1' | 'sh'): string {
  const note = '# CODEX cleanup. Run from the folder CONTAINING the scanned folder. Review every line before running.';
  const head = shell === 'sh'
    ? `#!/bin/sh\n${note}\nset -u\nT() { if [ "$(uname)" = Darwin ]; then osascript -e 'on run argv' -e 'tell application "Finder" to delete (POSIX file (item 1 of argv) as alias)' -e 'end run' "$PWD/$1"; elif command -v gio >/dev/null 2>&1; then gio trash -- "$1"; elif command -v trash-put >/dev/null 2>&1; then trash-put -- "$1"; else echo "No Trash tool found; skipped: $1" >&2; fi; }\n`
    : `\uFEFF${note}\nAdd-Type -AssemblyName Microsoft.VisualBasic\n$root = (Get-Location).ProviderPath\nfunction B($s) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile([IO.Path]::GetFullPath([IO.Path]::Combine($root, $s)), 'OnlyErrorDialogs', 'SendToRecycleBin') }\nfunction M($s, $d) { $S = [IO.Path]::Combine($root, $s); $D = [IO.Path]::Combine($root, $d); if ([IO.File]::Exists($D)) { Write-Warning "exists: $d"; return }; [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($D)) | Out-Null; [IO.File]::Move($S, $D) }\nfunction R($s) { [IO.File]::Delete([IO.Path]::Combine($root, $s)) }\n`;
  const lines = items.map(({ rec, action }) => {
    const p = rec.path;
    if (hasControl(p) || !isSafeRelPath(p)) return `# SKIPPED (unsafe or hidden characters in name): ${p.replace(/[^\x20-\x7e]/g, '?')}`;
    const dest = `${action === 'archive' ? '_Archive' : '_CODEX_TRASH'}/${p}`;
    if (shell === 'sh') {
      if (action === 'recycle') return `T ${shQuote(p)}`;
      return action === 'purge' ? `rm -- ${shQuote(p)}` : `mkdir -p -- "$(dirname -- ${shQuote(dest)})" && mv -n -- ${shQuote(p)} ${shQuote(dest)}`;
    }
    if (action === 'recycle') return `B ${psQuote(p)}`;
    return action === 'purge' ? `R ${psQuote(p)}` : `M ${psQuote(p)} ${psQuote(dest)}`;
  });
  return head + lines.join('\n') + '\n';
}
