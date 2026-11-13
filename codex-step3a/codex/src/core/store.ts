import { recommendMaster, exactGroups, similarImageGroups } from './groups';
import { hamming } from './hashing/cluster';
import type { FileRecord } from './types';

export type View = 'all' | 'exact' | 'similar' | 'clutter' | 'video' | 'document';

export interface Cell {
  readonly key: string;
  readonly rec: FileRecord;
  readonly group?: number;
  readonly badge?: { kind: 'master' | 'similar' | 'exact'; pct?: number };
}

interface State { records: FileRecord[]; view: View; selected?: string; staged: Set<string>; kept: Set<string> }

/** Tiny observable store; every mutation replaces state and notifies subscribers. */
class Store {
  state: State = { records: [], view: 'all', staged: new Set(), kept: new Set() };
  readonly files = new Map<string, File>();
  private subs = new Set<() => void>();
  subscribe(fn: () => void): () => void { this.subs.add(fn); return () => this.subs.delete(fn); }
  set(patch: Partial<State>): void { this.state = { ...this.state, ...patch }; this.subs.forEach(f => f()); }
}
export const store = new Store();

let memo: { records: FileRecord[]; view: View; cells: Cell[] } | undefined;

function groupCells(groups: FileRecord[][], kind: 'exact' | 'similar'): Cell[] {
  return groups.flatMap((g, gi) => {
    const master = recommendMaster(g);
    return g.map((rec): Cell => {
      if (rec.id === master.id) return { key: rec.id, rec, group: gi, badge: { kind: 'master' } };
      const pct = kind === 'similar' && rec.pHash && master.pHash ? Math.round(100 - (hamming(BigInt('0x' + rec.pHash), BigInt('0x' + master.pHash)) / 64) * 100) : 100;
      return { key: rec.id, rec, group: gi, badge: { kind, pct } };
    });
  });
}

/** Cells for the centre grid. Clusters are laid out contiguously, Master Copy first. */
export function buildCells(records: FileRecord[], view: View): Cell[] {
  if (memo && memo.records === records && memo.view === view) return memo.cells;
  let cells: Cell[];
  if (view === 'exact') cells = groupCells(exactGroups(records), 'exact');
  else if (view === 'similar') {
    const byId = new Map(records.map(r => [r.id, r]));
    cells = groupCells(similarImageGroups(records, 8).map(c => c.members.map(id => byId.get(id)!)), 'similar');
  } else {
    const pick: Record<string, (r: FileRecord) => boolean> = { all: () => true, clutter: r => r.folio === 'clutter', video: r => r.folio === 'video', document: r => r.folio === 'document' };
    cells = records.filter(pick[view]!).map(rec => ({ key: rec.id, rec }));
  }
  memo = { records, view, cells };
  return cells;
}
