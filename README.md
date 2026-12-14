<div align="center">

# CODEX

**Audit, deduplicate and triage your digital archive. Privately, on your own device.**

[Live Demo](https://glitchclyde.github.io/[repo-name]/) · [Report a Bug](../../issues) · [Roadmap](../../projects)

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-build-646CFF?logo=vite&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-C59B5F)

</div>

![CODEX workbench](docs/screenshot-workbench.png)

## Why CODEX?

Years of photos, videos and documents pile up with copies, near-copies and
clutter. Most cleanup tools upload your files to a server. CODEX does not:
it runs entirely in your browser, so your files never leave your machine.

## Features

- **Exact duplicate detection** using SHA-256 hashing
- **Near-duplicate detection** for resized or re-saved images using perceptual hashes (dHash/pHash) with adjustable similarity thresholds
- **Blur and clutter detection** to surface low-quality shots
- **Best-copy suggestion** that recommends which duplicate to keep
- **Side-by-side comparison** view for close calls
- **Keyboard-driven review deck** for fast decisions
- **Safe by default**: nothing is permanently deleted; removed files go to a `_CODEX_TRASH` folder, and you can export a log of every decision
- **Handles large libraries**: virtualized grid built for 50,000+ files

## How it works

1. **Pick a folder.** CODEX scans it locally (File System Access API, with a fallback for browsers without it).
2. **Analyze.** A pool of Web Workers hashes files in parallel, and results are cached in IndexedDB so re-scans are fast.
3. **Review.** Go through duplicate groups and keep, remove or skip each one.
4. **Apply.** Confirm your choices; flagged files move to the safety folder.

## Tech stack

| Area | Choice |
|---|---|
| Language | TypeScript (strict mode, no `any`) |
| Build | Vite |
| UI | Vanilla TS and CSS, no framework |
| Concurrency | Web Worker pool |
| Storage | IndexedDB |
| File access | File System Access API with `webkitdirectory` fallback |

## Design decisions

- **Why no framework?** To keep the bundle small and to show the underlying browser APIs directly.
- **Why local-first?** Personal archives are private. Zero uploads means zero trust required.
- **Why soft delete?** Deleting the wrong family photo is not undoable, so removal is always reversible.

## Run it locally

```bash
git clone https://github.com/GlitchClyde/[repo-name].git
cd [repo-name]
npm install
npm run dev
```

Open the local URL Vite prints. Chromium-based browsers give the best experience.

## Demo Mode

The live demo uses built-in sample data, so you can try the full workflow without
selecting any of your own files.

## Roadmap

See the [project board](../../projects) for what's planned and in progress.

## What I learned

- [Add 2-3 real lessons, e.g. hashing large files in chunks inside workers, or virtualizing a 50k-item grid.]

## License

MIT © Clyde Justine Nate
