# CODEX
**A local-first archival triage desk.** Audit, deduplicate and categorize large photo, video and document collections entirely in the browser. Nothing is uploaded, and nothing is deleted without explicit human confirmation.

> Dark Academia interface · strict TypeScript · Vite · **zero runtime dependencies**

**Live demo:** run it from GitHub Pages and press *Load Demo Dataset*. A synthetic archive is generated in memory and flows through the real pipeline, so no disk access is needed.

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
