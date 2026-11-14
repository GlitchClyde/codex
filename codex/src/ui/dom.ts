/** Tiny typed element factory; text goes through textContent so filenames can't inject HTML. */
import { clean } from '../core/fs/guards';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = clean(text);
  return e;
}

export function fmtBytes(n: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i ? 1 : 0)} ${u[i]}`;
}

/** Modal sheet over the workbench. Esc closes (captured so it beats other key handlers). */
export function overlay(onClose?: () => void): { box: HTMLElement; close: () => void } {
  const o = el('div', 'overlay'), box = el('div', 'sheet');
  o.appendChild(box); document.body.appendChild(o);
  const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const close = (): void => { o.remove(); window.removeEventListener('keydown', esc, true); onClose?.(); };
  window.addEventListener('keydown', esc, true);
  return { box, close };
}

export function download(name: string, data: BlobPart, mime: string): void {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
