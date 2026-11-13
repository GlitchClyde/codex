import type { AnalyseRequest, AnalyseResult } from './protocol';

interface Job { req: AnalyseRequest; resolve: (r: AnalyseResult) => void }

/** Fixed-size worker pool (default: hardwareConcurrency − 1). One job per worker at a time. */
export class WorkerPool {
  private readonly idle: Worker[] = [];
  private readonly queue: Job[] = [];
  private readonly running = new Map<Worker, Job>();
  private readonly all: Worker[] = [];

  constructor(size = Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./analyse.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<AnalyseResult>) => this.finish(w, e.data);
      w.onerror = () => this.finish(w, { id: this.running.get(w)?.req.id ?? '', error: 'worker crashed' });
      this.all.push(w); this.idle.push(w);
    }
  }

  /** Queue a file for hashing/analysis. Never rejects; failures arrive as `result.error`. */
  analyse(req: AnalyseRequest): Promise<AnalyseResult> {
    return new Promise(resolve => { this.queue.push({ req, resolve }); this.pump(); });
  }

  get size(): number { return this.all.length; }

  terminate(): void { this.all.forEach(w => w.terminate()); }

  private pump(): void {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!, job = this.queue.shift()!;
      this.running.set(w, job);
      w.postMessage(job.req);
    }
  }

  private finish(w: Worker, result: AnalyseResult): void {
    this.running.get(w)?.resolve(result);
    this.running.delete(w); this.idle.push(w); this.pump();
  }
}
