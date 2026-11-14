import { anonymizeLog, auditCsv, cleanupScript, executePlan, type PlanItem } from '../core/fs/execute';
import { hasHidden } from '../core/fs/guards';
import { store } from '../core/store';
import { download, el, fmtBytes, overlay } from './dom';

/** The Quarantine: manifest, per-category breakdown, mode choice and final confirmation. */
export function openQuarantine(): void {
  const { records, staged, archived } = store.state;
  const byId = new Map(records.map(r => [r.id, r]));
  const staging = [...staged].map(id => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const moving = [...archived].map(id => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r);
  const { box, close } = overlay();
  box.appendChild(el('h2', '', 'The Quarantine'));
  if (!staging.length && !moving.length) { box.appendChild(el('p', 'dim', 'Nothing is staged. Mark files with X (stage) or M (archive).')); return; }

  const bytes = staging.reduce((s, r) => s + r.size, 0);
  box.appendChild(el('p', 'big mono', `${fmtBytes(bytes)} across ${staging.length.toLocaleString()} files to reclaim` + (moving.length ? ` · ${moving.length.toLocaleString()} to _Archive` : '')));
  const cat = new Map<string, { n: number; b: number }>();
  for (const r of staging) { const c = cat.get(r.folio) ?? { n: 0, b: 0 }; c.n++; c.b += r.size; cat.set(r.folio, c); }
  const dl = el('dl', 'breakdown');
  for (const [k, v] of cat) dl.append(el('dt', '', k), el('dd', 'mono', `${v.n.toLocaleString()} files · ${fmtBytes(v.b)}`));
  box.appendChild(dl);

  const list = el('div', 'manifest mono');
  for (const r of [...staging, ...moving]) list.appendChild(el('div', moving.includes(r) ? 'arch' : '', `${moving.includes(r) ? '→ _Archive  ' : ''}${hasHidden(r.path) ? '⚠ hidden characters  ' : ''}${r.path}`));
  box.appendChild(list);

  const writable = store.writable && (!!store.root || store.demo);
  const mode = el('select'); mode.append(new Option('Move to _CODEX_TRASH (soft delete, recommended)', 'trash'), ...(writable ? [new Option('Permanent purge (cannot be undone)', 'purge')] : []));
  const wantLog = el('input'); wantLog.type = 'checkbox'; wantLog.checked = true;
  const confirm = el('input'); confirm.placeholder = 'Type PURGE to confirm'; confirm.hidden = true;
  mode.onchange = () => { confirm.hidden = mode.value !== 'purge'; };
  const opts = el('div', 'opts');
  const lab = el('label', '', ' Export audit log'); lab.prepend(wantLog);
  const anon = el('input'); anon.type = 'checkbox';
  const lab2 = el('label', '', ' Anonymize paths in log'); lab2.prepend(anon);
  opts.append(mode, lab, lab2, confirm); box.appendChild(opts);

  const plan = (): PlanItem[] => [...staging.map((rec): PlanItem => ({ rec, action: mode.value === 'purge' ? 'purge' : 'trash' })), ...moving.map((rec): PlanItem => ({ rec, action: 'archive' }))];
  const status = el('p', 'dim mono'), row = el('div', 'actions');
  const cancel = el('button', 'btn', 'Cancel'); cancel.onclick = close;
  row.appendChild(cancel);

  if (!writable) {
    box.appendChild(el('p', 'dim', 'This browser gave read-only access. Download a script, review it, then run it yourself.'));
    for (const sh of ['ps1', 'sh'] as const) {
      const b = el('button', 'btn', `Download .${sh}`);
      b.onclick = () => download(`codex-cleanup.${sh}`, cleanupScript(plan(), sh), 'text/plain');
      row.appendChild(b);
    }
  } else {
    const go = el('button', 'btn danger', 'Execute');
    go.onclick = async () => {
      if (mode.value === 'purge' && confirm.value !== 'PURGE') { status.textContent = 'Type PURGE to enable permanent deletion.'; return; }
      go.disabled = cancel.disabled = true;
      const items = plan();
      const log = store.demo ? items.map(({ rec, action }) => ({ path: rec.path, action, size: rec.size, sha256: rec.sha256, time: new Date().toISOString(), ok: true })) : await executePlan(store.root!, items, n => { status.textContent = `Working… ${n.toLocaleString()} / ${items.length.toLocaleString()}`; });
      const done = new Set(log.filter(l => l.ok).map(l => l.path));
      const failed = log.length - done.size;
      if (wantLog.checked) { const out = anon.checked ? await anonymizeLog(log) : log; download('codex-audit.json', JSON.stringify(out, null, 2), 'application/json'); download('codex-audit.csv', auditCsv(out), 'text/csv'); }
      store.set({ records: store.state.records.filter(r => !done.has(r.path)), staged: new Set(), archived: new Set(), selected: undefined });
      status.textContent = `Done: ${done.size.toLocaleString()} processed${failed ? `, ${failed} failed (see audit log)` : ''}.`;
      cancel.disabled = false; cancel.textContent = 'Close';
    };
    row.appendChild(go);
  }
  if (store.demo) box.appendChild(el('p', 'dim', 'Demo mode: actions are simulated in memory; nothing on disk is touched.'));
  box.append(status, row);
}
