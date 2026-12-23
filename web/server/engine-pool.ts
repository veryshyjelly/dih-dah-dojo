import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { ServiceError, unavailable } from './errors';
export type Job = {
  state: Uint8Array;
  packet?: Uint8Array;
  recent?: Uint8Array[];
  apply?: boolean;
  action?: string;
  values?: Record<string, unknown>;
};
export type Evaluation = {
  state: Uint8Array;
  record?: Uint8Array;
  summary?: Record<string, unknown>;
};
export class EnginePool {
  private worker: Worker | null = null;
  private sequence = 0;
  private jobs = new Map<
    number,
    {
      resolve: (value: Evaluation) => void;
      reject: (reason: Error) => void;
      timer: ReturnType<typeof setTimeout>;
      started: number;
    }
  >();
  private closed = false;
  get pending() {
    return this.jobs.size;
  }
  constructor(
    private filename = fileURLToPath(new URL('./engine-worker.mjs', import.meta.url)),
    private start = (filename: string) => new Worker(filename),
    private timeout = 15000,
  ) {}
  async run(job: Job): Promise<Evaluation> {
    if (this.closed) throw unavailable('stopping');
    if (this.jobs.size >= 16) throw unavailable('queue_full');
    if (!this.worker) {
      let worker: Worker;
      try {
        worker = this.start(this.filename);
      } catch {
        throw unavailable('worker_start');
      }
      this.worker = worker;
      worker.on('message', ({ id, result, error }) => {
        if (this.worker !== worker) return;
        const pending = this.jobs.get(id);
        if (!pending) return;
        const elapsed = performance.now() - pending.started;
        if (elapsed >= 500)
          console.warn(
            JSON.stringify({
              event: 'slow_evaluation',
              ms: Math.round(elapsed),
              pending: this.pending,
            }),
          );
        clearTimeout(pending.timer);
        this.jobs.delete(id);
        if (error)
          pending.reject(
            new ServiceError(400, 'invalid_evidence', 'Invalid training data or content version.'),
          );
        else pending.resolve(result);
      });
      worker.on('error', () => this.retire(worker, 'worker_error'));
      worker.on('exit', () => this.retire(worker, 'worker_exit'));
    }
    const worker = this.worker;
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.retire(worker, 'worker_timeout');
        void worker.terminate();
      }, this.timeout);
      timer.unref();
      this.jobs.set(id, { resolve, reject, timer, started: performance.now() });
      try {
        worker.postMessage({ id, job });
      } catch {
        this.retire(worker, 'worker_send');
        void worker.terminate();
      }
    });
  }
  private retire(worker: Worker, code: string) {
    if (this.worker !== worker) return;
    this.worker = null;
    const error = unavailable(code);
    for (const job of this.jobs.values()) {
      clearTimeout(job.timer);
      job.reject(error);
    }
    this.jobs.clear();
  }
  async close() {
    this.closed = true;
    const worker = this.worker;
    if (worker) {
      this.retire(worker, 'stopping');
      await worker.terminate();
    }
  }
}
