import { el } from './dom';

let current: HTMLElement | undefined;
let timer = 0;

/** Brief bottom-centre notice with an optional action (typically Undo). Replaces any open toast. */
export function toast(message: string, action?: string, onAction?: () => void): void {
  current?.remove(); window.clearTimeout(timer);
  const t = el('div', 'toast');
  t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite');
  t.appendChild(el('span', '', message));
  if (action) { const b = el('button', 'link', action); b.onclick = () => { onAction?.(); t.remove(); }; t.appendChild(b); }
  document.body.appendChild(t); current = t;
  timer = window.setTimeout(() => t.remove(), 4500);
}
