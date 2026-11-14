/** Path and display guards shared by the walker, executor and UI. Untrusted input is assumed. */

const EXCLUDED = new Set(['_CODEX_TRASH', '_Archive', 'node_modules']);
// C0/C1 controls, line/paragraph separators, and bidi overrides/isolates (U+202E etc. disguise "gpj.exe" as "exe.jpg").
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** Directories never scanned, copied from or deleted in: our own output, VCS/deps, and any dot-directory. */
export const isExcludedDir = (name: string): boolean => name.startsWith('.') || EXCLUDED.has(name);

/** True if the path is a clean relative path: no empty/./.. segments and no excluded directory above the file. */
export function isSafeRelPath(path: string): boolean {
  const parts = path.split('/');
  if (!path || parts.some(p => p === '' || p === '.' || p === '..')) return false;
  return !parts.slice(0, -1).some(isExcludedDir);
}

/** Display-safe text: hidden/bidi characters removed. Real data is never modified, only what is rendered. */
export const clean = (s: string): string => s.replace(HIDDEN, '');
/** True if `clean` would change the string, i.e. the name contains hidden or direction-control characters. */
export const hasHidden = (s: string): boolean => { HIDDEN.lastIndex = 0; return HIDDEN.test(s); };
/** Characters that must never reach a generated script line (they could end the line or hide content). */
export const hasControl = (s: string): boolean => /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(s);
