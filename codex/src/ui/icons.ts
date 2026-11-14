import desktop from '../assets/icons/desktop.png';
import documents from '../assets/icons/documents.png';
import folder from '../assets/icons/folder.png';
import localDisk from '../assets/icons/local-disk.png';
import network from '../assets/icons/network.png';
import recycleBin from '../assets/icons/recycle-bin.png';
import recycleBinFull from '../assets/icons/recycle-bin-full.png';
import { el } from './dom';

export type IconName = 'desktop' | 'documents' | 'folder' | 'local-disk' | 'network' | 'recycle-bin' | 'recycle-bin-full';
export const ICON_URL: Record<IconName, string> = {
  desktop, documents, folder, 'local-disk': localDisk, network, 'recycle-bin': recycleBin, 'recycle-bin-full': recycleBinFull,
};

/** Decorative icon (hidden from screen readers; the adjacent text carries the meaning). */
export function icon(name: IconName, size = 20): HTMLImageElement {
  const i = document.createElement('img');
  i.src = ICON_URL[name]; i.alt = ''; i.width = size; i.height = size; i.className = 'ico';
  i.setAttribute('aria-hidden', 'true');
  return i;
}

/** Icon followed by a text label, for buttons and list rows. */
export function iconLabel(name: IconName, text: string, size = 20): HTMLElement {
  const s = el('span', 'lab');
  s.append(icon(name, size), el('span', '', text));
  return s;
}
