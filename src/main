import '@fontsource-variable/inter/index.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import './styles/theme.css';
import { openDirectory, openFromInput, supportsDirectoryPicker } from './core/fs/access';
import type { ArchiveSource } from './core/types';
import { ingest } from './core/ingest';
import { WorkerPool } from './workers/pool';
import { store } from './core/store';
import { createDemoSource } from './core/demo';
import { idb } from './core/fs/idb';
import { purgeLocalData } from './core/privacy';
import { toast } from './ui/toast';
import { mountWorkbench } from './ui/workbench';
import { openGuide } from './ui/guide';
import { ICON_URL } from './ui/icons';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app missing');
const root: HTMLElement = app;

root.innerHTML = `
  <main class="landing">
    <section class="ledger-card">
      <p class="eyebrow">Catalogue Nº 001 · Archival Triage Desk</p>
      <h1>CODEX</h1>
      <p class="sub">An archival triage desk for the digitally overwhelmed.</p>
      <hr class="rule" />
      <div class="row">
        <button class="btn primary" id="open"><img class="ico" src="${ICON_URL.folder}" alt="" width="26" height="26" /> Open Local Archive</button>
        <button class="btn" id="demo"><img class="ico" src="${ICON_URL.desktop}" alt="" width="26" height="26" /> Load Demo Dataset</button>
      </div>
      <p class="note"><img class="ico" src="${ICON_URL.network}" alt="" width="20" height="20" /> Everything stays in your browser. Nothing is uploaded; nothing is deleted without your say. Press <kbd>?</kbd> for help.</p>
      <p class="note">Tip: choose a subfolder. Browsers refuse Downloads, Desktop and Documents themselves.</p>
      <p class="note mono status" id="status" role="status"></p>
      <p class="note"><label><input type="checkbox" id="eph" /> Memory-only session (writes no cache)</label> · <img class="ico" src="${ICON_URL['recycle-bin']}" alt="" width="16" height="16" /> <button class="linkbtn" id="purge">Purge local cache</button></p>
      <input type="file" id="fallback" webkitdirectory multiple hidden />
    </section>
  </main>
  <div class="hud" id="hud"><div class="card"><h2>Shortcuts</h2><dl>
    <dt><kbd>J</kbd> <kbd>K</kbd></dt><dd>Next / previous</dd>
    <dt><kbd>X</kbd></dt><dd>Mark for removal</dd>
    <dt><kbd>S</kbd></dt><dd>Keep</dd>
    <dt><kbd>M</kbd></dt><dd>Move to _Archive (quick review)</dd>
    <dt><kbd>Z</kbd></dt><dd>Undo</dd>
    <dt><kbd>D</kbd></dt><dd>Compare with best copy</dd>
    <dt><kbd>T</kbd></dt><dd>Quick review</dd>
    <dt><kbd>?</kbd></dt><dd>Help</dd></dl></div></div>`;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};
const status = $('status');
// The demo button holds an icon plus a text node; edit only the text so the icon survives.
const demoLabel = $<HTMLButtonElement>('demo').lastChild, DEMO_TEXT = ' Load Demo Dataset';
const setStatus = (m: string): void => { status.textContent = m; };
const setBusy = (b: boolean): void => { for (const id of ['open', 'demo']) $<HTMLButtonElement>(id).disabled = b; if (!b && demoLabel) demoLabel.textContent = DEMO_TEXT; };

if (!supportsDirectoryPicker()) {
  setStatus('This browser (Firefox, Zen or Safari) can scan a folder but cannot change it. You will get a cleanup script at the end. Chrome or Edge can clean up in one click.');
}

function fail(e: unknown): void {
  console.error('[CODEX]', e);
  setBusy(false);
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  setStatus(`Could not open that folder (${msg}). Try a subfolder instead of Downloads, Desktop or Documents itself.`);
}

/** Scans a source, then opens the workbench. All failures surface on the landing card. */
async function run(source: ArchiveSource): Promise<void> {
  setBusy(true); setStatus('Scanning…');
  try {
    store.writable = source.writable;
    const pool = new WorkerPool();
    let records;
    try {
      records = await ingest(source, pool, p => { if (p.done % 20 === 0) setStatus(`Cataloguing ${p.done.toLocaleString()} / ${p.scanned.toLocaleString()} (${p.cached.toLocaleString()} from cache)`); }, undefined, (id, f) => store.files.set(id, f));
    } finally { pool.terminate(); }
    if (!records.length) { setBusy(false); setStatus('No files were found in that folder. Pick one that contains photos, videos or documents.'); return; }
    store.set({ records });
    mountWorkbench(root);
    openGuide();
  } catch (e) { fail(e); }
}

$('open').addEventListener('click', async () => {
  if (!supportsDirectoryPicker()) { $<HTMLInputElement>('fallback').click(); return; }
  try {
    const src = await openDirectory();
    store.root = src.handle;
    await run(src);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return;
    fail(e);
  }
});
const fallback = $<HTMLInputElement>('fallback');
fallback.addEventListener('change', () => {
  const files = Array.from(fallback.files ?? []);
  fallback.value = '';
  if (!files.length) { setStatus('No files were selected. Choose a folder that contains files.'); return; }
  void run(openFromInput(files));
});
$('demo').addEventListener('click', async () => {
  if (demoLabel) demoLabel.textContent = ' Preparing specimens…';
  store.demo = true;
  try { await run(await createDemoSource()); } catch (e) { fail(e); }
});
$<HTMLInputElement>('eph').addEventListener('change', e => idb.setEphemeral((e.target as HTMLInputElement).checked));
$('purge').addEventListener('click', async () => { await purgeLocalData(); toast('Local cache purged'); });

const hud = $('hud');
hud.addEventListener('click', () => hud.classList.remove('open'));
window.addEventListener('keydown', e => {
  if (e.key === '?') { if (document.querySelector('.bench')) { if (!document.querySelector('.overlay')) openGuide(); } else hud.classList.toggle('open'); }
  if (e.key === 'Escape') hud.classList.remove('open');
});
