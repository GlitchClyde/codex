import { store } from '../core/store';
import { el, fmtBytes, overlay } from './dom';

/** Keyboard-driven review of clutter candidates and screenshots: J/K, X remove, S keep, M archive, Z undo. */
export function openTriage(): void {
  const queue = store.state.records.filter(r => r.folio === 'clutter' || r.folio === 'screenshot');
  let i = 0, url: string | undefined;
  const trail: number[] = [];
  const { box, close } = overlay(() => { if (url) URL.revokeObjectURL(url); window.removeEventListener('keydown', onKey, true); });
  box.classList.add('deck');

  const render = (): void => {
    if (url) URL.revokeObjectURL(url);
    box.replaceChildren(el('h2', '', 'Quick Review'));
    const r = queue[i];
    if (!r) { box.appendChild(el('p', 'dim', queue.length ? 'All done. Press Esc, then use Clean up to finish.' : 'No clutter candidates found.')); return; }
    const f = store.files.get(r.id), s = store.state;
    const stage = el('div', 'deckimg', f && /^image\//.test(f.type) ? '' : 'No preview');
    if (f && /^image\//.test(f.type)) { url = URL.createObjectURL(f); stage.style.backgroundImage = `url(${url})`; }
    const mark = s.staged.has(r.id) ? 'staged' : s.kept.has(r.id) ? 'kept' : s.archived.has(r.id) ? 'archived' : '';
    box.append(stage, el('p', 'mono', r.path), el('p', 'dim', `${r.clutterReason ?? r.folio} · ${fmtBytes(r.size)}${mark ? ` · ${({ staged: 'MARKED FOR REMOVAL', kept: 'KEEP', archived: 'MOVE TO _ARCHIVE' } as Record<string, string>)[mark]}` : ''}`),
      el('p', 'dim mono', `${(i + 1).toLocaleString()} / ${queue.length.toLocaleString()}   J/K move · X remove · S keep · M ${store.writable ? 'archive' : '(needs folder access)'} · Z undo · Esc close`));
  };

  const act = (kind: 'staged' | 'kept' | 'archived'): void => {
    const r = queue[i]; if (!r) return;
    store.decide(r.id, kind); trail.push(i); i = Math.min(queue.length, i + 1); render();
  };
  function onKey(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey || (e.repeat && 'xsmz'.includes(k))) return;
    if (!['j', 'k', 'x', 's', 'm', 'z', 'arrowleft', 'arrowright'].includes(k)) return;
    e.stopPropagation();
    if (k === 'j' || k === 'arrowright') { i = Math.min(queue.length, i + 1); render(); }
    else if (k === 'k' || k === 'arrowleft') { i = Math.max(0, i - 1); render(); }
    else if (k === 'x') act('staged');
    else if (k === 's') act('kept');
    else if (k === 'm' && store.writable) act('archived');
    else if (k === 'z' && store.undo()) { i = trail.pop() ?? i; render(); }
  }
  window.addEventListener('keydown', onKey, true);
  void close; render();
}
