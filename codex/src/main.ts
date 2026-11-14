import './styles/theme.css';
import { openDirectory, openFromInput, supportsDirectoryPicker } from './core/fs/access';
import type { ArchiveSource } from './core/types';
import { ingest } from './core/ingest';
import { exactGroups, similarImageGroups } from './core/groups';
import { WorkerPool } from './workers/pool';
import { store } from './core/store';
import { idb } from './core/fs/idb';
import { purgeLocalData } from './core/privacy';
import { toast } from './ui/toast';
import { createDemoSource } from './core/demo';
import { mountWorkbench } from './ui/workbench';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app missing');
const root: HTMLElement = app;

app.innerHTML = `
  <main class="landing">
    <section class="ledger-card">
      <p class="eyebrow">Catalogue Nº 001 · Archival Triage Desk</p>
      <h1>CODEX</h1>
      <p class="sub">An archival triage desk for the digitally overwhelmed.</p>
      <hr class="rule" />
      <div class="row">
        <button class="btn primary" id="open">Open Local Archive</button>
        <button class="btn" id="demo">Load Demo Dataset</button>
      </div>
      <p class="note">Everything stays in your browser. Nothing is uploaded; nothing is deleted without your say. Press <kbd>?</kbd> for shortcuts.</p>
      <p class="note"><label><input type="checkbox" id="eph" /> Memory-only session (writes no cache)</label> · <button class="linkbtn" id="purge">Purge local cache</button></p>
      <input type="file" id="fallback" webkitdirectory hidden />
    </section>
  </main>
  <div class="hud" id="hud"><div class="card"><h2>Shortcuts</h2><dl>
    <dt><kbd>J</kbd> <kbd>K</kbd></dt><dd>Next / previous</dd>
    <dt><kbd>X</kbd></dt><dd>Stage for removal</dd>
    <dt><kbd>S</kbd></dt><dd>Keep (safe-list)</dd>
    <dt><kbd>M</kbd></dt><dd>Move to _Archive</dd>
    <dt><kbd>Z</kbd></dt><dd>Undo</dd>
    <dt><kbd>D</kbd></dt><dd>Compare with Master</dd>
    <dt><kbd>T</kbd></dt><dd>Open review deck</dd>
    <dt><kbd>?</kbd></dt><dd>Toggle this sheet</dd></dl></div></div>`;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};

/** Hand-off point for step 3 (workbench UI): runs the pipeline and logs a summary. */
async function onSource(source: ArchiveSource): Promise<void> {
  store.writable = source.writable;
  const bar = document.createElement('p');
  bar.className = 'note mono'; bar.textContent = 'Scanning…';
  document.querySelector('.ledger-card')?.appendChild(bar);
  const pool = new WorkerPool();
  const t0 = performance.now();
  const records = await ingest(source, pool, p => { if (p.done % 20 === 0) bar.textContent = `Cataloguing ${p.done.toLocaleString()} / ${p.scanned.toLocaleString()} (${p.cached.toLocaleString()} from cache)`; }, undefined, (id, f) => store.files.set(id, f));
  pool.terminate();
  const clutter = records.filter(r => r.folio === 'clutter').length;
  store.set({ records });
  mountWorkbench(root);
  console.info(`[CODEX] ${records.length} files in ${((performance.now() - t0) / 1000).toFixed(1)}s; ${exactGroups(records).length} exact groups, ${similarImageGroups(records, 5).length} similar clusters, ${clutter} clutter candidates`);
}

$('open').addEventListener('click', async () => {
  if (!supportsDirectoryPicker()) return $<HTMLInputElement>('fallback').click();
  try { const src = await openDirectory(); store.root = src.handle; await onSource(src); }
  catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; }
});
$<HTMLInputElement>('fallback').addEventListener('change', e => {
  const files = (e.target as HTMLInputElement).files;
  if (files?.length) void onSource(openFromInput(files));
});
$('demo').addEventListener('click', async () => {
  const b = $<HTMLButtonElement>('demo');
  b.disabled = true; b.textContent = 'Preparing specimens…';
  store.demo = true;
  await onSource(await createDemoSource());
});

$<HTMLInputElement>('eph').addEventListener('change', e => idb.setEphemeral((e.target as HTMLInputElement).checked));
$('purge').addEventListener('click', async () => { await purgeLocalData(); toast('Local cache purged'); });

const hud = $('hud');
hud.addEventListener('click', () => hud.classList.remove('open'));
window.addEventListener('keydown', e => {
  if (e.key === '?') hud.classList.toggle('open');
  if (e.key === 'Escape') hud.classList.remove('open');
});
