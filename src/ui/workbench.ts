import { buildCells, store, type Cell, type View } from '../core/store';
import { thumbUrl } from '../core/thumb';
import type { FileRecord } from '../core/types';
import { el, fmtBytes } from './dom';
import { VirtualGrid } from './components/virtualGrid';
import { THRESHOLDS, refine } from '../core/classify';
import { toast } from './toast';
import { icon, iconLabel, type IconName } from './icons';
import { purgeLocalData } from '../core/privacy';
import { stripJpegMetadata } from '../core/meta/strip';
import { download } from './dom';
import { openLoupe } from './loupe';
import { openTriage } from './triage';
import { openQuarantine } from './quarantine';

const FOLIOS: Array<[View, string]> = [['all', 'All Files'], ['exact', 'Exact Duplicates'], ['similar', 'Similar Clusters'], ['clutter', 'Low-Relevance Review'], ['video', 'Videos'], ['document', 'Documents']];

const FOLIO_ICON: Record<View, IconName> = { all: 'local-disk', exact: 'folder', similar: 'network', clutter: 'recycle-bin', video: 'desktop', document: 'documents' };
const VIEW_INFO: Record<View, { title: string; blurb: string; empty: string }> = {
  all: { title: 'The Collection', blurb: 'Every specimen, as catalogued.', empty: 'The shelves are bare.' },
  exact: { title: 'Exact Duplicates', blurb: 'Byte-identical copies, bound together. The best copy is marked in brass.', empty: 'No identical twins found.' },
  similar: { title: 'Similar Clusters', blurb: 'Visually related frames, grouped by Hamming distance.', empty: 'Nothing resembles anything else at this threshold.' },
  clutter: { title: 'Low-Relevance Review', blurb: 'Forwards, blurs and pocket shots awaiting your verdict.', empty: 'No clutter candidates. A tidy archive.' },
  video: { title: 'Motion Media', blurb: 'Fingerprinted by keyframe and duration.', empty: 'No films in this collection.' },
  document: { title: 'Papers & Ephemera', blurb: 'Documents, sheets and plain text.', empty: 'No papers on file.' },
};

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
  const rail = el('aside', 'rail'), center = el('main', 'center'), head = el('header', 'head'), stage = el('div', 'stage'), ledger = el('aside', 'ledger');
  const empty = el('div', 'empty'), hints = el('footer', 'hints');
  for (const [k, t] of [['J K', 'navigate'], ['X', 'remove'], ['S', 'keep'], ['D', 'compare'], ['T', 'quick review'], ['Z', 'undo'], ['?', 'help']] as const) { const h = el('span'); h.append(el('kbd', '', k), ` ${t}`); hints.appendChild(h); }
  center.append(head, stage, empty, hints);
  shell.append(rail, center, ledger); root.appendChild(shell);

  let cells: Cell[] = [];
  /** Applies selection and mark state to one cell: classes for sight, aria-label for screen readers. */
  const markCell = (c: Cell, e: HTMLElement): void => {
    const s = store.state, r = c.rec, sel = r.id === s.selected;
    e.classList.toggle('sel', sel); e.classList.toggle('staged', s.staged.has(r.id)); e.classList.toggle('kept', s.kept.has(r.id));
    if (sel) e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current');
    e.setAttribute('aria-label', `${r.name}, ${fmtBytes(r.size)}${s.staged.has(r.id) ? ', marked for removal' : s.kept.has(r.id) ? ', marked to keep' : ''}`);
  };
  const grid = new VirtualGrid<Cell>(stage, 168, 196, 12, (c, i) => {
    const r = c.rec;
    const e = el('button', 'cell');
    markCell(c, e);
    if (c.group !== undefined && cells[i - 1]?.group !== c.group) e.classList.add('bracket');
    const th = el('div', 'thumb', r.folio === 'video' ? '▶' : r.folio === 'document' ? '❡' : '');
    if (r.folio === 'photo' || r.folio === 'screenshot' || r.folio === 'clutter') {
      const f = store.files.get(r.id);
      if (f && /^image\//.test(f.type)) void thumbUrl(r, f).then(u => { if (u) { th.textContent = ''; th.style.backgroundImage = `url(${u})`; } });
    }
    e.append(th, el('div', 'cname mono', r.name), el('div', 'csize mono', fmtBytes(r.size)));
    if (c.badge) e.appendChild(el('span', `pill ${c.badge.kind}`, c.badge.kind === 'master' ? 'BEST' : `${c.badge.pct ?? 100}%`));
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
      ...kv('Duration', r.duration ? `${r.duration.toFixed(1)} s` : undefined), ...kv('Codec', r.codec ? `${r.codec}${r.audioCodec ? ' + ' + r.audioCodec : ''}` : undefined), ...kv('Bitrate', r.bitrate ? `${(r.bitrate / 1e6).toFixed(2)} Mb/s` : undefined), ...kv('Modified', new Date(r.modified).toISOString().slice(0, 19).replace('T', ' ')),
      ...kv('Camera', r.make || r.model ? `${r.make ?? ''} ${r.model ?? ''}`.trim() : r.folio === 'photo' ? 'none (web / edited)' : undefined),
      ...kv('Taken', r.taken), ...kv('Pages', r.pages ? `≈ ${r.pages}` : undefined), ...kv('Excerpt', r.snippet), ...kv('Folio', r.clutterReason ? `${r.folio} — ${r.clutterReason}` : r.folio), ...kv('SHA-256', r.sha256?.slice(0, 24) + '…'));
    ledger.appendChild(dl);
    if (r.pHash) ledger.append(el('h3', '', 'pHash'), hashGrid(r.pHash));
    const row = el('div', 'actions');
    const keep = el('button', 'btn', 'Keep (S)'), stage = el('button', 'btn danger', 'Remove (X)');
    keep.onclick = () => toggle('kept'); stage.onclick = () => toggle('staged');
    row.append(keep, stage);
    const cell = cells.find(c => c.rec.id === r.id);
    if (cell?.group !== undefined && cell.badge?.kind !== 'master') {
      const master = cells.find(c => c.group === cell.group && c.badge?.kind === 'master');
      if (master) { const cmp = el('button', 'btn', 'Compare (D)'); cmp.onclick = () => openLoupe(master.rec, r); row.appendChild(cmp); }
    }
    if (cell?.group !== undefined) { const gb = el('button', 'btn', 'Remove extra copies'); gb.onclick = () => stageRedundant(cell.group); row.appendChild(gb); }
    const file = store.files.get(r.id);
    if (file && /\.jpe?g$/i.test(r.name)) {
      const clean = el('button', 'btn', 'Export without EXIF');
      clean.onclick = async () => { download(`${r.name.replace(/\.[^.]+$/, '')}.clean.jpg`, await stripJpegMetadata(file), 'image/jpeg'); toast('Metadata-free copy downloaded'); };
      row.appendChild(clean);
    }
    ledger.appendChild(row);
  }

  function toggle(which: 'staged' | 'kept'): void {
    const id = store.state.selected; if (!id) return;
    const was = store.state[which].has(id);
    store.decide(id, was ? null : which);
    toast(was ? 'Mark cleared' : which === 'staged' ? 'Marked for removal' : 'Marked to keep', 'Undo', () => store.undo());
  }

  /** Stages every non-master in one cluster (or all clusters in the view) and keeps the masters. Undoable. */
  function stageRedundant(group?: number): void {
    const pick = cells.filter(c => c.badge && (group === undefined || c.group === group));
    const masters = pick.filter(c => c.badge?.kind === 'master').map(c => c.rec.id);
    const redundant = new Set(pick.filter(c => c.badge?.kind !== 'master').map(c => c.rec.id));
    const s = store.state;
    if (!redundant.size) { toast('No extra copies here'); return; }
    toast(`${redundant.size.toLocaleString()} extra cop${redundant.size === 1 ? 'y' : 'ies'} marked for removal · best copy kept`, 'Undo', () => store.undo());
    store.commit({ staged: new Set([...s.staged, ...redundant]), kept: new Set([...[...s.kept].filter(id => !redundant.has(id)), ...masters]), archived: new Set([...s.archived].filter(id => !redundant.has(id))) });
  }

  function renderRail(): void {
    const { records, view, staged } = store.state;
    rail.replaceChildren(el('h1', '', 'CODEX'), el('p', 'eyebrow', 'The Index'));
    for (const [v, label] of FOLIOS) {
      const b = el('button', `folio${v === view ? ' active' : ''}`);
      b.append(iconLabel(FOLIO_ICON[v], label), el('span', 'mono dim', String(buildCells(records, v).length)));
      b.onclick = () => store.set({ view: v, selected: undefined });
      rail.appendChild(b);
    }
    if (view === 'exact' || view === 'similar') { const bulk = el('button', 'btn', 'Mark all extra copies for removal'); bulk.onclick = () => stageRedundant(); rail.appendChild(bulk); }
    if (view === 'similar') {
      const lab = el('label', 'dim mono', `Hamming ≤ ${store.state.threshold}`), sl = el('input');
      sl.type = 'range'; sl.min = '0'; sl.max = '12'; sl.value = String(store.state.threshold);
      sl.oninput = () => { lab.textContent = `Hamming ≤ ${sl.value}`; };
      sl.onchange = () => store.set({ threshold: Number(sl.value) });
      rail.append(lab, sl);
    }
    if (view === 'clutter') {
      const slider = (name: string, min: number, max: number, step: number, key: 'blurBelow' | 'pocketMeanBelow'): void => {
        const lab = el('label', 'dim mono', `${name} ${THRESHOLDS[key]}`), sl = el('input');
        sl.type = 'range'; sl.min = String(min); sl.max = String(max); sl.step = String(step); sl.value = String(THRESHOLDS[key]);
        sl.oninput = () => { lab.textContent = `${name} ${sl.value}`; };
        sl.onchange = () => { THRESHOLDS[key] = Number(sl.value); store.set({ records: store.state.records.map(refine) }); };
        rail.append(lab, sl);
      };
      slider('Blur below', 10, 200, 5, 'blurBelow');
      slider('Too dark below', 2, 40, 1, 'pocketMeanBelow');
    }
    const total = records.reduce((s, r) => s + r.size, 0), stagedBytes = records.filter(r => staged.has(r.id)).reduce((s, r) => s + r.size, 0);
    const gauge = el('div', 'gauge'), fill = el('div', 'fill');
    fill.style.width = `${total ? (stagedBytes / total) * 100 : 0}%`; gauge.appendChild(fill);
    rail.append((() => { const h = el('h3', 'withicon'); h.append(icon('local-disk', 24), 'Space you can free'); return h; })(), gauge, el('p', 'mono dim', `${fmtBytes(stagedBytes)} across ${staged.size.toLocaleString()} files marked for removal`));
    const marked = staged.size + store.state.archived.size, deck = el('button', 'btn'), vault = el('button', 'btn danger');
    deck.append(iconLabel('desktop', 'Quick Review (T)'));
    vault.append(iconLabel(marked ? 'recycle-bin-full' : 'recycle-bin', `Clean up (${marked})`, 24));
    deck.onclick = openTriage; vault.onclick = openQuarantine;
    const purge = el('button', 'btn');
    purge.append(iconLabel('recycle-bin', 'Purge local cache', 18));
    purge.onclick = async () => { await purgeLocalData(); toast('Cache purged. Thumbnails regenerate on demand.'); };
    rail.append(el('div', 'actions col'), deck, vault, purge);
  }

  let lastRecords: unknown, lastView: View | undefined, lastThreshold = -1;
  const update = (): void => {
    const { records, view } = store.state;
    cells = buildCells(records, view);
    const info = VIEW_INFO[view], left = el('div');
    left.append(el('h2', '', info.title), el('p', 'dim', info.blurb));
    head.replaceChildren(left, el('div', 'count mono', `${cells.length.toLocaleString()} specimens`));
    empty.textContent = cells.length ? '' : info.empty;
    // Rebuild the grid only when its contents change; selection and marks patch the visible cells in place.
    const fresh = records !== lastRecords || view !== lastView || store.state.threshold !== lastThreshold;
    lastRecords = records; lastView = view; lastThreshold = store.state.threshold;
    if (fresh) grid.setItems(cells); else grid.patch(markCell);
    renderRail(); renderLedger();
  };
  store.subscribe(update); update();

  window.addEventListener('keydown', e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName) || document.querySelector('.overlay')) return;
    // Leave browser shortcuts alone (Ctrl+S, Ctrl+Z, Ctrl+T...) and don't let a held key flip a mark back and forth.
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && 'xszdt'.includes(k))) return;
    if (k.startsWith('arrow')) e.preventDefault();
    const i = cells.findIndex(c => c.rec.id === store.state.selected);
    const go = (n: number): void => { const c = cells[Math.max(0, Math.min(cells.length - 1, n))]; if (c) { store.set({ selected: c.rec.id }); grid.scrollToIndex(cells.indexOf(c)); } };
    switch (k) {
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
