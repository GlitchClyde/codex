import { recommendMaster, exactGroups, similarImageGroups, similarDocumentGroups } from './groups';
import { hamming } from './hashing/cluster';
import type { FileRecord } from './types';

export type View = 'all' | 'exact' | 'similar' | 'clutter' | 'video' | 'document';

export interface Cell {
  readonly key: string;
  readonly rec: FileRecord;
  readonly group?: number;
  readonly badge?: { kind: 'master' | 'similar' | 'exact'; pct?: number };
}

interface State { records: FileRecord[]; view: View; selected?: string; staged: Set<string>; kept: Set<string>; archived: Set<string>; threshold: number }
type Marks = Pick<State, 'staged' | 'kept' | 'archived'>;

/** Tiny observable store; every mutation replaces state and notifies subscribers. */
class Store {
  state: State = { records: [], view: 'all', staged: new Set(), kept: new Set(), archived: new Set(), threshold: 8 };
  /** Directory handle when the archive is writable (File System Access API). */
  root?: FileSystemDirectoryHandle;
  writable = false;
  /** True for the in-memory demo: actions are simulated, no disk access. */
  demo = false;
  private history: Marks[] = [];
  readonly files = new Map<string, File>();
  private subs = new Set<() => void>();
  subscribe(fn: () => void): () => void { this.subs.add(fn); return () => this.subs.delete(fn); }
  /** Like `set` for marks, but pushes the previous marks onto the undo stack. */
  commit(patch: Partial<Marks>): void { const { staged, kept, archived } = this.state; this.history.push({ staged, kept, archived }); this.set(patch); }
  /** Moves one file into exactly one mark (or none), undoable. */
  decide(id: string, kind: keyof Marks | null): void {
    const next: Marks = { staged: new Set(this.state.staged), kept: new Set(this.state.kept), archived: new Set(this.state.archived) };
    next.staged.delete(id); next.kept.delete(id); next.archived.delete(id);
    if (kind) next[kind].add(id);
    this.commit(next);
  }
  undo(): boolean { const h = this.history.pop(); if (!h) return false; this.set(h); return true; }
  set(patch: Partial<State>): void { this.state = { ...this.state, ...patch }; this.subs.forEach(f => f()); }
}
export const store = new Store();

function groupCells(groups: FileRecord[][], kind: 'exact' | 'similar'): Cell[] {
  return groups.flatMap((g, gi) => {
    const master = recommendMaster(g);
    return g.map((rec): Cell => {
      if (rec.id === master.id) return { key: rec.id, rec, group: gi, badge: { kind: 'master' } };
      const pct = kind !== 'similar' ? 100 : rec.pHash && master.pHash ? Math.round(100 - (hamming(BigInt('0x' + rec.pHash), BigInt('0x' + master.pHash)) / 64) * 100) : Math.round((Math.min(rec.size, master.size) / Math.max(rec.size, master.size, 1)) * 100);
      return { key: rec.id, rec, group: gi, badge: { kind, pct } };
    });
  });
}

const memos = new Map<View, { records: FileRecord[]; threshold: number; cells: Cell[] }>();

/** Cells for the centre grid, memoized per view. Clusters are contiguous, Master Copy first. */
export function buildCells(records: FileRecord[], view: View, threshold = store.state.threshold): Cell[] {
  const hit = memos.get(view);
  if (hit && hit.records === records && hit.threshold === threshold) return hit.cells;
  let cells: Cell[];
  if (view === 'exact') cells = groupCells(exactGroups(records), 'exact');
  else if (view === 'similar') {
    const byId = new Map(records.map(r => [r.id, r]));
    cells = groupCells([...similarImageGroups(records, threshold).map(c => c.members.map(id => byId.get(id)!)), ...similarDocumentGroups(records)], 'similar');
  } else {
    const pick: Record<string, (r: FileRecord) => boolean> = { all: () => true, clutter: r => r.folio === 'clutter', video: r => r.folio === 'video', document: r => r.folio === 'document' };
    cells = records.filter(pick[view]!).map(rec => ({ key: rec.id, rec }));
  }
  memos.set(view, { records, threshold, cells });
  return cells;
}
