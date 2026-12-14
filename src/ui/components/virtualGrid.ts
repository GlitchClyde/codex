/**
 * Windowed grid: only rows intersecting the viewport (± 1 row) exist in the DOM, so 50k+ items
 * cost the same as 50. Cells are absolutely positioned inside a spacer of the full height.
 */
export class VirtualGrid<T extends { key: string }> {
  private items: T[] = [];
  private byKey = new Map<string, T>();
  private live = new Map<string, HTMLElement>();
  private readonly spacer = document.createElement('div');
  private raf = 0;
  cols = 1;

  constructor(private readonly host: HTMLElement, private readonly cw: number, private readonly ch: number,
    private readonly gap: number, private readonly render: (item: T, index: number) => HTMLElement) {
    this.spacer.style.position = 'relative';
    host.appendChild(this.spacer);
    host.addEventListener('scroll', () => this.schedule(), { passive: true });
    new ResizeObserver(() => this.schedule()).observe(host);
  }

  setItems(items: T[]): void { this.items = items; this.byKey = new Map(items.map(i => [i.key, i] as const)); this.refresh(); }

  /** Update visible cells in place (no DOM rebuild, no flicker) when only selection or marks changed. */
  patch(fn: (item: T, e: HTMLElement) => void): void {
    this.live.forEach((e, k) => { const it = this.byKey.get(k); if (it) fn(it, e); });
  }

  /** Re-render visible cells (selection/stage state changed). */
  refresh(): void { this.live.forEach(e => e.remove()); this.live.clear(); this.schedule(); }

  scrollToIndex(i: number): void {
    const rowH = this.ch + this.gap, top = Math.floor(i / this.cols) * rowH;
    if (top < this.host.scrollTop) this.host.scrollTop = top;
    else if (top + rowH > this.host.scrollTop + this.host.clientHeight) this.host.scrollTop = top + rowH - this.host.clientHeight;
  }

  private schedule(): void { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.paint()); }

  private paint(): void {
    const w = this.host.clientWidth - 24, rowH = this.ch + this.gap;
    this.cols = Math.max(1, Math.floor((w + this.gap) / (this.cw + this.gap)));
    this.spacer.style.height = `${Math.ceil(this.items.length / this.cols) * rowH}px`;
    const first = Math.max(0, Math.floor(this.host.scrollTop / rowH) - 1);
    const last = Math.ceil((this.host.scrollTop + this.host.clientHeight) / rowH) + 1;
    const lo = first * this.cols, hi = Math.min(this.items.length, (last + 1) * this.cols);
    const want = new Set<string>();
    for (let i = lo; i < hi; i++) {
      const item = this.items[i]!;
      want.add(item.key);
      if (this.live.has(item.key)) continue;
      const e = this.render(item, i);
      e.style.cssText += `;position:absolute;width:${this.cw}px;height:${this.ch}px;transform:translate(${(i % this.cols) * (this.cw + this.gap)}px,${Math.floor(i / this.cols) * rowH}px)`;
      this.spacer.appendChild(e); this.live.set(item.key, e);
    }
    for (const [k, e] of this.live) if (!want.has(k)) { e.remove(); this.live.delete(k); }
  }
}
