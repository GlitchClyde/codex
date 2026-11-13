import './styles/theme.css';
import { openDirectory, openFromInput, supportsDirectoryPicker } from './core/fs/access';
import type { ArchiveSource } from './core/types';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app missing');

app.innerHTML = `
  <main class="landing">
    <section class="ledger-card">
      <h1>CODEX</h1>
      <p class="sub">An archival triage desk for the digitally overwhelmed.</p>
      <div class="row">
        <button class="btn primary" id="open">Open Local Archive</button>
        <button class="btn" id="demo">Load Demo Dataset</button>
      </div>
      <p class="note">Everything stays in your browser. Nothing is uploaded; nothing is deleted without your say. Press <kbd>?</kbd> for shortcuts.</p>
      <input type="file" id="fallback" webkitdirectory hidden />
    </section>
  </main>
  <div class="hud" id="hud"><div class="card"><h2>Shortcuts</h2><dl>
    <dt><kbd>J</kbd> <kbd>K</kbd></dt><dd>Next / previous</dd>
    <dt><kbd>X</kbd></dt><dd>Stage for removal</dd>
    <dt><kbd>S</kbd></dt><dd>Keep (safe-list)</dd>
    <dt><kbd>M</kbd></dt><dd>Move to _Archive</dd>
    <dt><kbd>Z</kbd></dt><dd>Undo</dd>
    <dt><kbd>?</kbd></dt><dd>Toggle this sheet</dd></dl></div></div>`;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};

/** Hand-off point for step 2 (worker pool) and step 3 (workbench UI). */
function onSource(source: ArchiveSource): void {
  console.info(`[CODEX] source ready: ${source.label} (writable: ${source.writable})`);
}

$('open').addEventListener('click', async () => {
  if (!supportsDirectoryPicker()) return $<HTMLInputElement>('fallback').click();
  try { onSource(await openDirectory()); }
  catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; }
});
$<HTMLInputElement>('fallback').addEventListener('change', e => {
  const files = (e.target as HTMLInputElement).files;
  if (files?.length) onSource(openFromInput(files));
});
$('demo').addEventListener('click', () => console.info('[CODEX] demo mode arrives in step 4'));

const hud = $('hud');
hud.addEventListener('click', () => hud.classList.remove('open'));
window.addEventListener('keydown', e => {
  if (e.key === '?') hud.classList.toggle('open');
  if (e.key === 'Escape') hud.classList.remove('open');
});
