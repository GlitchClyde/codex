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

let dialogSeq = 0;

/** Modal sheet over the workbench: role=dialog, focus moves in and is trapped, Esc or a backdrop click closes, focus returns on close. */
export function overlay(onClose?: () => void): { box: HTMLElement; close: () => void } {
  const o = el('div', 'overlay'), box = el('div', 'sheet');
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.tabIndex = -1;
  o.appendChild(box); document.body.appendChild(o);
  // Callers fill the sheet synchronously, so label it from its first heading once they have.
  queueMicrotask(() => {
    const h = box.querySelector('h2');
    if (h) { h.id = `dialog-title-${++dialogSeq}`; box.setAttribute('aria-labelledby', h.id); }
    box.focus({ preventScroll: true });
  });
  const keys = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const items = [...box.querySelectorAll<HTMLElement>('button, select, input, a[href]')].filter(n => !n.hasAttribute('disabled'));
    const first = items[0], last = items[items.length - 1], active = document.activeElement;
    if (!first || !last) { e.preventDefault(); box.focus(); return; }
    if (e.shiftKey && (active === first || active === box)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  let down: EventTarget | null = null;
  o.addEventListener('mousedown', e => { down = e.target; });
  o.addEventListener('click', e => { if (e.target === o && down === o) close(); });
  const close = (): void => {
    o.remove(); window.removeEventListener('keydown', keys, true); onClose?.();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  };
  window.addEventListener('keydown', keys, true);
  return { box, close };
}

export function download(name: string, data: BlobPart, mime: string): void {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
