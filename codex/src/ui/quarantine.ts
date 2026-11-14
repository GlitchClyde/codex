import { anonymizeLog, auditCsv, cleanupScript, executePlan, type Action, type PlanItem } from '../core/fs/execute';
import { hasHidden } from '../core/fs/guards';
import { store } from '../core/store';
import type { FileRecord } from '../core/types';
import { download, el, fmtBytes, overlay } from './dom';
import { icon } from './icons';

/** Clean Up: review what is marked, choose what happens to it, then do it (or download a script that does). */
export function openQuarantine(): void {
  const { records, staged, archived } = store.state;
  const byId = new Map(records.map(r => [r.id, r]));
  const pick = (ids: Set<string>): FileRecord[] => [...ids].map(id => byId.get(id)).filter((r): r is FileRecord => !!r);
  const removing = pick(staged), moving = pick(archived);
  const { box, close } = overlay();
  const title = el('h2', 'withicon');
  title.append(icon(removing.length + moving.length ? 'recycle-bin-full' : 'recycle-bin', 38), 'Clean Up');
  box.appendChild(title);
  if (!removing.length && !moving.length) { box.appendChild(el('p', 'dim', 'Nothing is marked yet. Mark files with X (remove) or M (move to _Archive), then come back.')); return; }
  box.appendChild(el('p', 'dim', 'Nothing has been deleted yet. Choose what should happen to the marked files.'));

  const bytes = removing.reduce((s, r) => s + r.size, 0);
  box.appendChild(el('p', 'big mono', `${removing.length.toLocaleString()} files marked for removal · frees ${fmtBytes(bytes)}` + (moving.length ? ` · ${moving.length.toLocaleString()} to move to _Archive` : '')));
  const cat = new Map<string, { n: number; b: number }>();
  for (const r of removing) { const c = cat.get(r.folio) ?? { n: 0, b: 0 }; c.n++; c.b += r.size; cat.set(r.folio, c); }
  const dl = el('dl', 'breakdown');
  for (const [k, v] of cat) dl.append(el('dt', '', k), el('dd', 'mono', `${v.n.toLocaleString()} files · ${fmtBytes(v.b)}`));
  box.appendChild(dl);
  const list = el('div', 'manifest mono');
  for (const r of [...removing, ...moving]) list.appendChild(el('div', moving.includes(r) ? 'arch' : '', `${moving.includes(r) ? '→ _Archive  ' : ''}${hasHidden(r.path) ? '⚠ hidden characters  ' : ''}${r.path}`));
  box.appendChild(list);

  const direct = store.writable && (!!store.root || store.demo);
  const mode = el('select');
  mode.append(new Option('Send to the Recycle Bin (a script does it; restore from there)', 'recycle'));
  mode.append(new Option(direct ? 'Move to a trash folder inside my archive (safe, can be restored)' : 'Move to a _CODEX_TRASH folder (script)', 'trash'));
  if (direct) mode.append(new Option('Delete forever (skips the Recycle Bin, cannot be undone)', 'purge'));
  mode.value = direct ? 'trash' : 'recycle';

  const HINTS: Record<string, string> = {
    recycle: 'Web pages are not allowed to touch the Recycle Bin, so CODEX writes a small script that does. Windows: a .ps1 that sends each file to the Recycle Bin. Mac/Linux: a .sh that uses the system Trash. Open the Recycle Bin afterwards to check, and restore anything from there.',
    trash: direct ? 'Files move into _CODEX_TRASH inside your archive. Drag them back to restore.' : 'A script moves the files into a _CODEX_TRASH folder. Drag them back to restore.',
    purge: 'Files are deleted permanently and will NOT appear in the Recycle Bin.',
  };
  const hint = el('p', 'dim');
  const wantLog = el('input'); wantLog.type = 'checkbox'; wantLog.checked = true;
  const anon = el('input'); anon.type = 'checkbox';
  const lab = el('label', '', ' Save a record of what was done'); lab.prepend(wantLog);
  const lab2 = el('label', '', ' Hide folder names in that record'); lab2.prepend(anon);
  const confirm = el('input'); confirm.placeholder = 'Type DELETE to confirm';
  const opts = el('div', 'opts'); opts.append(mode, lab, lab2, confirm);
  box.append(opts, hint);

  const plan = (): PlanItem[] => [...removing.map((rec): PlanItem => ({ rec, action: mode.value as Action })), ...moving.map((rec): PlanItem => ({ rec, action: 'archive' }))];
  const status = el('p', 'dim mono'), row = el('div', 'actions');
  const cancel = el('button', 'btn', 'Cancel'); cancel.onclick = close;
  const go = el('button', 'btn danger', 'Clean up now');
  const scriptBtns = (['ps1', 'sh'] as const).map(kind => {
    const b = el('button', 'btn', kind === 'ps1' ? 'Download Windows script (.ps1)' : 'Download Mac/Linux script (.sh)');
    b.onclick = () => {
      const f = `codex-${mode.value === 'recycle' ? 'recycle' : 'cleanup'}.${kind}`;
      download(f, cleanupScript(plan(), kind), 'text/plain');
      status.textContent = kind === 'ps1'
        ? `Downloaded. Open PowerShell in the folder that CONTAINS your scanned folder and run: powershell -ExecutionPolicy Bypass -File "$HOME\\Downloads\\${f}"`
        : `Downloaded. In a terminal, from the folder that CONTAINS your scanned folder, run: sh ~/Downloads/${f}`;
    };
    return b;
  });
  const sync = (): void => {
    const isDirect = direct && mode.value !== 'recycle';
    go.hidden = !isDirect; scriptBtns.forEach(b => { b.hidden = isDirect; });
    confirm.hidden = mode.value !== 'purge'; lab.hidden = lab2.hidden = !isDirect;
    hint.textContent = HINTS[mode.value] ?? '';
  };
  mode.onchange = sync; sync();

  go.onclick = async () => {
    if (mode.value === 'purge' && confirm.value !== 'DELETE') { status.textContent = 'Type DELETE to allow permanent deletion.'; return; }
    go.disabled = cancel.disabled = true;
    const items = plan();
    const log = store.demo
      ? items.map(({ rec, action }) => ({ path: rec.path, action, size: rec.size, sha256: rec.sha256, time: new Date().toISOString(), ok: true }))
      : await executePlan(store.root!, items, n => { status.textContent = `Working… ${n.toLocaleString()} / ${items.length.toLocaleString()}`; });
    const done = new Set(log.filter(l => l.ok).map(l => l.path));
    const failed = log.length - done.size;
    if (wantLog.checked) { const out = anon.checked ? await anonymizeLog(log) : log; download('codex-audit.json', JSON.stringify(out, null, 2), 'application/json'); download('codex-audit.csv', auditCsv(out), 'text/csv'); }
    store.set({ records: store.state.records.filter(r => !done.has(r.path)), staged: new Set(), archived: new Set(), selected: undefined });
    status.textContent = `Done: ${done.size.toLocaleString()} processed${failed ? `, ${failed} failed (see the record)` : ''}.`;
    cancel.disabled = false; cancel.textContent = 'Close';
  };
  row.append(cancel, go, ...scriptBtns);
  if (store.demo) box.appendChild(el('p', 'dim', 'Demo mode: actions are simulated in memory; nothing on disk is touched.'));
  box.append(status, row);
}
