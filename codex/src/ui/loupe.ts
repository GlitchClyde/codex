import { hamming } from '../core/hashing/cluster';
import { store } from '../core/store';
import type { FileRecord } from '../core/types';
import { el, fmtBytes, overlay } from './dom';

/** Master vs candidate: synchronized wheel-zoom and drag-pan, plus a metadata diff table. */
export function openLoupe(master: FileRecord, cand: FileRecord): void {
  const urls: string[] = [];
  const { box, close } = overlay(() => urls.forEach(URL.revokeObjectURL));
  box.classList.add('loupe');
  box.appendChild(el('h2', '', 'Compare'));

  let scale = 1, tx = 0, ty = 0;
  const imgs: HTMLElement[] = [];
  const panes = el('div', 'panes');
  for (const [label, r] of [['Best copy', master], ['Other copy', cand]] as const) {
    const pane = el('div', 'pane'), inner = el('div', 'inner');
    const f = store.files.get(r.id);
    if (f && /^image\//.test(f.type)) { const u = URL.createObjectURL(f); urls.push(u); inner.style.backgroundImage = `url(${u})`; } else inner.textContent = 'No preview';
    pane.append(inner, el('span', 'tag', label)); imgs.push(inner); panes.appendChild(pane);
  }
  const apply = (): void => imgs.forEach(i => { i.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`; });
  panes.addEventListener('wheel', e => { e.preventDefault(); scale = Math.max(1, Math.min(16, scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); apply(); }, { passive: false });
  let drag: { x: number; y: number } | undefined;
  panes.addEventListener('pointerdown', e => { drag = { x: e.clientX - tx, y: e.clientY - ty }; panes.setPointerCapture(e.pointerId); });
  panes.addEventListener('pointermove', e => { if (drag) { tx = e.clientX - drag.x; ty = e.clientY - drag.y; apply(); } });
  panes.addEventListener('pointerup', () => { drag = undefined; });
  box.appendChild(panes);

  const cam = (r: FileRecord): string => `${r.make ?? ''} ${r.model ?? ''}`.trim() || '—';
  const dist = master.pHash && cand.pHash ? String(hamming(BigInt('0x' + master.pHash), BigInt('0x' + cand.pHash))) : '—';
  const rows: Array<[string, string, string]> = [
    ['Dimensions', master.width ? `${master.width} × ${master.height}` : '—', cand.width ? `${cand.width} × ${cand.height}` : '—'],
    ['File size', fmtBytes(master.size), fmtBytes(cand.size)],
    ['Modified', new Date(master.modified).toISOString().slice(0, 10), new Date(cand.modified).toISOString().slice(0, 10)],
    ['Camera', cam(master), cam(cand)], ['EXIF date', master.taken ?? '—', cand.taken ?? '—'],
    ['Folder', master.path.split('/').slice(0, -1).join('/') || '/', cand.path.split('/').slice(0, -1).join('/') || '/'],
    ['Hamming (pHash)', '0', dist],
  ];
  const table = el('table', 'diff mono');
  for (const [k, a, b] of rows) {
    const tr = el('tr', a !== b ? 'differs' : ''); tr.append(el('th', '', k), el('td', '', a), el('td', '', b)); table.appendChild(tr);
  }
  box.appendChild(table);

  const row = el('div', 'actions');
  const keep = el('button', 'btn', 'Keep this copy'), stage = el('button', 'btn danger', 'Remove this copy');
  keep.onclick = () => { store.decide(cand.id, 'kept'); close(); };
  stage.onclick = () => { store.decide(cand.id, 'staged'); close(); };
  row.append(keep, stage); box.appendChild(row);
}
