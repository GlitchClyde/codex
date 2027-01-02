# CODEX
**A local-first archival triage desk.** Audit, deduplicate and categorize large photo, video and document collections entirely in the browser. Nothing is uploaded, and nothing is deleted without explicit human confirmation.

> Dark Academia interface · strict TypeScript · Vite · **zero runtime dependencies**

**Live demo:** [run it from GitHub Pages and press *Load Demo Dataset*. A synthetic archive is generated in memory and flows through the real pipeline, so no disk access is needed.](https://glitchclyde.github.io/codex/)

## What it does
- **Exact duplicates:** SHA-256 via Web Crypto, with an incremental implementation for files over 64 MB.
- **Near-duplicates:** dHash and DCT pHash on downscaled grayscale, single-linkage clustering with an adjustable Hamming threshold. Videos compare three keyframes plus duration.
- **Documents:** plain-text excerpts, approximate PDF page counts, and near-duplicate detection by normalized filename stem plus size.
- **Clutter detection:** live blur-sensitivity slider; Laplacian-variance blur, pocket-shot luminance, WhatsApp/Messenger forwards, temp artifacts.
- **Master Copy recommendation:** highest resolution, then largest file, then richest EXIF, then earliest capture time. One click stages the rest of a cluster, and every mark is undoable.
- **Human-in-the-loop:** side-by-side loupe with synced zoom/pan and a metadata diff, a keyboard-driven review deck, and a Quarantine with a full manifest and confirmation.
- **Safe execution:** soft delete mirrors paths into `_CODEX_TRASH`, verifies byte size, and only then removes the original. Permanent purge needs a typed confirmation. JSON/CSV audit logs are exportable. Browsers without write access get reviewable `.ps1`/`.sh` scripts.

## Architecture
```
src/
  core/fs/        File System Access walker, IndexedDB wrapper, plan executor
  core/hashing/   sha256, dHash/pHash/blur, Hamming clustering
  core/meta/      dependency-free JPEG EXIF reader
  core/media/     video keyframe fingerprinting
  workers/        analysis worker + pool (hardwareConcurrency - 1)
  ui/             workbench, virtual grid, loupe, triage deck, quarantine
```
Heavy work runs in a Web Worker pool. Hashes and thumbnails are cached in IndexedDB keyed by path, size and mtime, so reopening a folder resumes instantly. The grid is virtualized.

## Keyboard
`J`/`K` or arrows move · `X` stage · `S` keep · `M` archive (deck) · `Z` undo · `D` compare · `T` review deck · `?` cheat-sheet

## Run
```
npm install
npm run dev      # development
npm run build    # type-check + production build
```
Direct deletion needs a Chromium-based browser (File System Access API). Others use the read-only fallback.

## Limitations
Video codec, duration and bitrate come from a small built-in MP4/MOV `moov` parser; MKV/WebM report only what the browser exposes. HEIC/RAW decode depends on the browser. Clustering is O(n²), which is fine to roughly 20k images per view.

## Security & privacy model
CODEX assumes every filename, EXIF string and document excerpt is hostile.

- **No network:** the production build ships a CSP with `connect-src 'none'`, `script-src 'self'`, no inline script, `object-src 'none'` and `form-action 'none'`, so file data cannot leave the page even if code were compromised. Fonts (Inter, JetBrains Mono) are bundled at build time, so no third-party request is ever made.
- **XSS:** all untrusted text is rendered with `textContent`, never `innerHTML`, and display text has bidi overrides and control characters removed (names that contained them are flagged ⚠ in the Quarantine manifest).
- **Generated scripts:** paths are single-quoted literals (`'\''` for POSIX, doubled quotes including Unicode smart quotes for PowerShell). The PowerShell script uses .NET file APIs, so `[ ]`, `-` and wildcards are inert, and is written with a BOM for Windows PowerShell 5.1. Names with control characters are skipped and listed as comments. Tested by executing the generated `sh` against names like `$(touch PWNED).jpg`.
- **Safe deletion:** unsafe paths (`..`, empty segments), `_CODEX_TRASH`, `_Archive`, `.git`, `node_modules` and dot-directories are refused; files changed since the scan are skipped; copies are SHA-256-verified against the source and the source re-checked before removal; existing trash entries are never overwritten.
- **Local data:** a *Memory-only session* toggle writes no cache; *Purge local cache* deletes the IndexedDB database and revokes blob URLs. Directory handles are never persisted. EXIF GPS and serial numbers are never read or stored (only make, model and capture date), and *Export without EXIF* downloads a metadata-free JPEG copy. Audit logs can be path-anonymized, and CSV cells are protected against spreadsheet formula injection.
- **Parsers:** MP4 box walking and `stsd` scanning have hard iteration caps; images are sniffed and refused above 150 megapixels before decoding.
- **Supply chain:** `package-lock.json` is committed and CI uses `npm ci --ignore-scripts`.

Not possible from a static page: HTTP headers (e.g. `Permissions-Policy`, `frame-ancestors`) can't be set via `<meta>` on GitHub Pages, so they are omitted rather than faked. The File System Access API does not expose symlinks, so they cannot be detected.

## Using CODEX in four steps
1. **Open a folder:** nothing is uploaded.
2. **Look at the groups:** exact duplicates, similar clusters, low-relevance review. The gold BEST badge is the suggested keeper.
3. **Mark files:** `X` marks a file for removal, `S` keeps it, `Z` undoes. Marking deletes nothing.
4. **Clean up:** marked files move into `_CODEX_TRASH` inside your archive (restorable). "Delete forever" is the only permanent option and requires typing DELETE.

Firefox, Zen and Safari lack the folder-editing API, so there CODEX scans read-only and Clean up produces a script. Use Chrome or Edge for one-click cleanup.

## Recycle Bin
Browsers cannot send files to the OS Recycle Bin. "Send to the Recycle Bin" in Clean Up therefore downloads a short script: a `.ps1` for Windows (uses `Microsoft.VisualBasic.FileIO` with `SendToRecycleBin`) and a `.sh` for macOS/Linux (Finder, `gio trash` or `trash-put`). In Chrome/Edge the direct "Delete forever" option bypasses the Recycle Bin by design.
