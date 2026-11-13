import { buildCells, store, type Cell, type View } from '../core/store';
import { thumbUrl } from '../core/thumb';
import type { FileRecord } from '../core/types';
import { el, fmtBytes } from './dom';
import { VirtualGrid } from './components/virtualGrid';
import { openLoupe } from './loupe';
import { openTriage } from './triage';
import { openQuarantine } from './quarantine';

const FOLIOS: Array<[View, string]> = [['all', 'All Files'], ['exact', 'Exact Duplicates'], ['similar', 'Similar Clusters'], ['clutter', 'Low-Relevance Review'], ['video', 'Videos'], ['document', 'Documents']];

function hashGrid(hex?: string): HTMLElement {
  const g = el('div', 'hashgrid');
  if (!hex) return g;
  const bits = BigInt('0x' + hex).toString(2).padStart(64, '0');
  for (const b of bits) g.appendChild(el('i', b === '1' ? 'on' : ''));
  return g;
}

/** Mounts the three-pane workbench: Index (left), Specimen Table (centre), Ledger (right). */
export function mountWorkbench(root: HTMLElement): void {
  root.replaceChildren();
  const shell = el('div', 'bench');
  const rail = el('aside', 'rail'), stage = el('main', 'stage'), ledger = el('aside', 'ledger');
  shell.append(rail, stage, ledger); root.appendChild(shell);

  let cells: Cell[] = [];
  const grid = new VirtualGrid<Cell>(stage, 168, 196, 12, (c, i) => {
    const s = store.state, r = c.rec;
    const e = el('button', 'cell');
    if (r.id === s.selected) e.classList.add('sel');
    if (s.staged.has(r.id)) e.classList.add('staged');
    if (s.kept.has(r.id)) e.classList.add('kept');
    if (c.group !== undefined && cells[i - 1]?.group !== c.group) e.classList.add('bracket');
    const th = el('div', 'thumb', r.folio === 'video' ? '▶' : r.folio === 'document' ? '❡' : '');
    if (r.folio === 'photo' || r.folio === 'screenshot' || r.folio === 'clutter') {
      const f = store.files.get(r.id);
      if (f && /^image\//.test(f.type)) void thumbUrl(r, f).then(u => { if (u) { th.textContent = ''; th.style.backgroundImage = `url(${u})`; } });
    }
    e.append(th, el('div', 'cname mono', r.name), el('div', 'csize mono', fmtBytes(r.size)));
    if (c.badge) e.appendChild(el('span', `pill ${c.badge.kind}`, c.badge.kind === 'master' ? 'MASTER' : `${c.badge.pct ?? 100}%`));
    e.addEventListener('click', () => store.set({ selected: r.id }));
    return e;
  });

  const kv = (k: string, v?: string | number): HTMLElement[] => v === undefined || v === '' ? [] : [el('dt', '', k), el('dd', 'mono', String(v))];

  function renderLedger(): void {
    ledger.replaceChildren(el('h2', '', 'The Ledger'));
    const r: FileRecord | undefined = store.state.records.find(x => x.id === store.state.selected);
    if (!r) { ledger.appendChild(el('p', 'dim', 'Select a specimen to inspect.')); return; }
    ledger.appendChild(el('p', 'crumb mono', r.path.split('/').join(' › ')));
    const dl = el('dl');
    dl.append(...kv('Size', fmtBytes(r.size)), ...kv('Dimensions', r.width ? `${r.width} × ${r.height}` : undefined),
      ...kv('Duration', r.duration ? `${r.duration.toFixed(1)} s` : undefined), ...kv('Modified', new Date(r.modified).toISOString().slice(0, 19).replace('T', ' ')),
      ...kv('Camera', r.make || r.model ? `${r.make ?? ''} ${r.model ?? ''}`.trim() : r.folio === 'photo' ? 'none (web / edited)' : undefined),
      ...kv('Taken', r.taken), ...kv('Folio', r.clutterReason ? `${r.folio} — ${r.clutterReason}` : r.folio), ...kv('SHA-256', r.sha256?.slice(0, 24) + '…'));
    ledger.appendChild(dl);
    if (r.pHash) ledger.append(el('h3', '', 'pHash'), hashGrid(r.pHash));
    const row = el('div', 'actions');
    const keep = el('button', 'btn', 'Keep (S)'), stage = el('button', 'btn danger', 'Stage (X)');
    keep.onclick = () => toggle('kept'); stage.onclick = () => toggle('staged');
    row.append(keep, stage);
    const cell = cells.find(c => c.rec.id === r.id);
    if (cell?.group !== undefined && cell.badge?.kind !== 'master') {
      const master = cells.find(c => c.group === cell.group && c.badge?.kind === 'master');
      if (master) { const cmp = el('button', 'btn', 'Compare (D)'); cmp.onclick = () => openLoupe(master.rec, r); row.appendChild(cmp); }
    }
    ledger.appendChild(row);
  }

  function toggle(which: 'staged' | 'kept'): void {
    const id = store.state.selected; if (!id) return;
    store.decide(id, store.state[which].has(id) ? null : which);
  }

  function renderRail(): void {
    const { records, view, staged } = store.state;
    rail.replaceChildren(el('h1', '', 'CODEX'), el('p', 'dim', 'The Index'));
    for (const [v, label] of FOLIOS) {
      const b = el('button', `folio${v === view ? ' active' : ''}`);
      b.append(el('span', '', label), el('span', 'mono dim', String(buildCells(records, v).length)));
      b.onclick = () => store.set({ view: v, selected: undefined });
      rail.appendChild(b);
    }
    const total = records.reduce((s, r) => s + r.size, 0), stagedBytes = records.filter(r => staged.has(r.id)).reduce((s, r) => s + r.size, 0);
    const gauge = el('div', 'gauge'), fill = el('div', 'fill');
    fill.style.width = `${total ? (stagedBytes / total) * 100 : 0}%`; gauge.appendChild(fill);
    rail.append(el('h3', '', 'Disk Space Reclaim'), gauge, el('p', 'mono dim', `${fmtBytes(stagedBytes)} across ${staged.size.toLocaleString()} files staged`));
    const deck = el('button', 'btn', 'Review Deck (T)'), vault = el('button', 'btn danger', `Quarantine (${staged.size + store.state.archived.size})`);
    deck.onclick = openTriage; vault.onclick = openQuarantine;
    rail.append(el('div', 'actions col'), deck, vault);
  }

  let lastView: View | undefined, lastRecords: FileRecord[] | undefined;
  const update = (): void => {
    const { records, view } = store.state;
    cells = buildCells(records, view);
    if (view !== lastView || records !== lastRecords) { grid.setItems(cells); lastView = view; lastRecords = records; } else grid.refresh();
    renderRail(); renderLedger();
  };
  store.subscribe(update); update();

  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || document.querySelector('.overlay')) return;
    const i = cells.findIndex(c => c.rec.id === store.state.selected);
    const go = (n: number): void => { const c = cells[Math.max(0, Math.min(cells.length - 1, n))]; if (c) { store.set({ selected: c.rec.id }); grid.scrollToIndex(cells.indexOf(c)); } };
    switch (e.key.toLowerCase()) {
      case 'j': case 'arrowright': go(i + 1); break;
      case 'k': case 'arrowleft': go(i - 1); break;
      case 'arrowdown': go(i + grid.cols); break;
      case 'arrowup': go(i - grid.cols); break;
      case 'x': toggle('staged'); break;
      case 's': toggle('kept'); break;
      case 'z': store.undo(); break;
      case 't': openTriage(); break;
      case 'd': { const c = cells[i]; const m = c && cells.find(x => x.group === c.group && x.badge?.kind === 'master'); if (c && m && c !== m) openLoupe(m.rec, c.rec); break; }
    }
  });
}
