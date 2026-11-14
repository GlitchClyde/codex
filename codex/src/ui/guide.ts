import { el, overlay } from './dom';
import { icon, type IconName } from './icons';

const STEPS: Array<[IconName, string, string]> = [
  ['folder', 'Open a folder', 'Pick the folder with your photos, videos and documents. Nothing is uploaded; your files never leave this computer.'],
  ['network', 'Look at the groups', 'The list on the left sorts everything. "Exact Duplicates" are identical copies. "Similar Clusters" are near-matches such as burst shots. "Low-Relevance Review" holds blurry shots, screenshots and forwarded memes. The gold BEST badge is the copy CODEX suggests keeping.'],
  ['documents', 'Mark what you want gone', 'Click a file, then press X (or the Remove button) to mark it for removal, or S to keep it. Marking deletes nothing, and Z undoes your last mark. "Quick Review" (T) steps through clutter one file at a time.'],
  ['recycle-bin-full', 'Clean up', 'Press "Clean up" and choose: send the files to your Recycle Bin (you can restore them there), move them to a _CODEX_TRASH folder, or delete forever. Deleting forever skips the Recycle Bin and asks you to type DELETE first.'],
];

/** Plain-language walkthrough, opened after a scan and whenever `?` is pressed in the workbench. */
export function openGuide(): void {
  const { box, close } = overlay();
  box.appendChild(el('h2', '', 'How CODEX works'));
  const ol = el('ol', 'steps');
  STEPS.forEach(([ic, t, d], i) => {
    const li = el('li'), txt = el('div');
    txt.append(el('strong', '', `${i + 1}. ${t}`), el('p', 'dim', d));
    li.append(icon(ic, 44), txt); ol.appendChild(li);
  });
  box.appendChild(ol);
  box.appendChild(el('p', 'dim', 'Keys: J/K move · X remove · S keep · Z undo · D compare with best copy · T quick review · ? this guide'));
  const row = el('div', 'actions'), ok = el('button', 'btn primary', 'Got it');
  ok.onclick = close; row.appendChild(ok); box.appendChild(row);
}
