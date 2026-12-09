import type { AnyObj } from './schedule';

export interface UnitResult {
  ui: number;
  rows: Record<string, Record<string, string>>;
  hard: number;
  score: number;
}

export class SolverPool {
  private workers: Worker[] = [];
  private stopNowCb: (() => boolean) | null = null;
  public stopReq = false;

  private createWorker(): Worker {
    return new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' });
  }

  public canUseWorkers(): boolean {
    return typeof Worker !== 'undefined';
  }

  public kill() {
    this.workers.forEach((w) => {
      try {
        w.terminate();
      } catch {
        // ignore
      }
    });
    this.workers = [];
    this.stopNowCb = null;
  }

  public requestStop() {
    if (this.stopReq) return;
    this.stopReq = true;
    if (this.stopNowCb && this.stopNowCb()) return;
    this.workers.forEach((w) => {
      try {
        w.postMessage({ type: 'stop' });
      } catch {
        // ignore
      }
    });
  }

  public runUnitJobs(
    jobs: Array<{
      kind: 'adjust' | 'fresh';
      S: AnyObj;
      prev?: AnyObj;
      ui: number;
      iters: number;
      seed: number;
    }>,
    maxWorkers: number,
    isStale: () => boolean,
    onProgress: (frac: number) => void,
  ): Promise<Map<number, UnitResult>> | null {
    if (!this.canUseWorkers() || !jobs.length) return null;
    const nW = Math.min(maxWorkers, jobs.length);
    const workers: Worker[] = [];
    const prog = new Float64Array(jobs.length);
    try {
      for (let k = 0; k < nW; k++) workers.push(this.createWorker());
    } catch {
      workers.forEach((w) => {
        try {
          w.terminate();
        } catch {
          // ignore
        }
      });
      return null;
    }
    this.workers = workers;
    const bestByUnit = new Map<number, UnitResult>();
    let nextIdx = 0;
    let done = 0;
    let failed = false;

    const updateProg = () => {
      let s = 0;
      for (let j = 0; j < jobs.length; j++) s += prog[j];
      onProgress(s / jobs.length);
    };

    return new Promise((res, rej) => {
      const dispatch = (w: Worker) => {
        if (failed || isStale() || nextIdx >= jobs.length) return;
        const jobId = nextIdx++;
        w.postMessage({ jobId, ...jobs[jobId] });
      };
      workers.forEach((w) => {
        w.onmessage = (ev) => {
          const m = ev.data;
          if (isStale() || failed) return;
          if (m.type === 'progress') {
            prog[m.jobId] = m.frac;
            updateProg();
          } else if (m.type === 'done') {
            prog[m.jobId] = 1;
            updateProg();
            const prev = bestByUnit.get(m.ui);
            if (!prev || m.hard < prev.hard || (m.hard === prev.hard && m.score < prev.score)) {
              bestByUnit.set(m.ui, m);
            }
            if (++done === jobs.length) {
              this.kill();
              res(bestByUnit);
            } else {
              dispatch(w);
            }
          } else if (m.type === 'error') {
            failed = true;
            this.kill();
            rej(new Error(m.message));
          }
        };
        w.onerror = (ev) => {
          if (failed) return;
          failed = true;
          this.kill();
          rej(new Error(ev.message || 'Worker-fel'));
        };
        dispatch(w);
      });
    });
  }

  public runUnitBudget(
    unitIdxs: number[],
    opts: {
      S: AnyObj;
      iters: number;
      baseSeed: number;
      maxWorkers: number;
      budgetMs: number;
      maxTracksPerUnit: number;
      isStale: () => boolean;
      onProgress: (frac: number) => void;
      onDoneCount: (doneCount: number, nW: number) => void;
    },
  ): Promise<Map<number, UnitResult>> | null {
    if (!this.canUseWorkers() || !unitIdxs.length) return null;
    const { S, iters, baseSeed, maxWorkers, budgetMs, maxTracksPerUnit, isStale, onProgress, onDoneCount } =
      opts;
    const maxTotal = unitIdxs.length * maxTracksPerUnit;
    const nW = Math.min(maxWorkers, maxTotal);
    const workers: Worker[] = [];
    try {
      for (let k = 0; k < nW; k++) workers.push(this.createWorker());
    } catch {
      workers.forEach((w) => {
        try {
          w.terminate();
        } catch {
          // ignore
        }
      });
      return null;
    }
    this.workers = workers;
    const bestByUnit = new Map<number, UnitResult>();
    const startedPerU = new Map<number, number>();
    const activeFrac = new Map<number, number>();
    unitIdxs.forEach((ui) => startedPerU.set(ui, 0));
    const t0 = Date.now();
    let rr = 0;
    let nextJobId = 0;
    let inFlight = 0;
    let doneCount = 0;
    let settled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const updateProg = () => {
      if (settled || isStale()) return;
      let fracSum = 0;
      activeFrac.forEach((f) => (fracSum += f));
      const doneFrac = (doneCount + fracSum) / maxTotal;
      const timeFrac = budgetMs > 0 ? Math.min(0.99, (Date.now() - t0) / budgetMs) : 0;
      const allHaveOne = bestByUnit.size === unitIdxs.length;
      onProgress(
        allHaveOne
          ? Math.max(doneFrac, timeFrac)
          : Math.min(0.95, Math.max(doneFrac, timeFrac * 0.85)),
      );
    };

    return new Promise((res, rej) => {
      const finish = () => {
        if (settled) return;
        settled = true;
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        this.kill();
        onProgress(1);
        res(bestByUnit);
      };
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        this.kill();
        rej(err);
      };
      this.stopNowCb = () => {
        if (bestByUnit.size === unitIdxs.length) {
          finish();
          return true;
        }
        return false;
      };
      const nextUnit = () => {
        for (let tries = 0; tries < unitIdxs.length; tries++) {
          const ui = unitIdxs[rr++ % unitIdxs.length];
          if (startedPerU.get(ui) === 0) return ui;
        }
        if (this.stopReq || Date.now() - t0 >= budgetMs) return -1;
        for (let tries = 0; tries < unitIdxs.length; tries++) {
          const ui = unitIdxs[rr++ % unitIdxs.length];
          if ((startedPerU.get(ui) || 0) < maxTracksPerUnit) return ui;
        }
        return -1;
      };
      const dispatch = (w: Worker) => {
        if (settled || isStale()) return;
        const ui = nextUnit();
        if (ui < 0) {
          if (inFlight === 0) finish();
          return;
        }
        const k = startedPerU.get(ui) || 0;
        startedPerU.set(ui, k + 1);
        const jobId = nextJobId++;
        inFlight++;
        activeFrac.set(jobId, 0);
        w.postMessage({
          jobId,
          kind: 'fresh',
          S,
          ui,
          iters,
          seed: (baseSeed + ui * 131 + k * 7919) >>> 0,
        });
      };
      timer = setInterval(() => {
        if (settled || isStale()) {
          if (timer) clearInterval(timer);
          timer = null;
          return;
        }
        updateProg();
        if (Date.now() - t0 >= budgetMs && bestByUnit.size === unitIdxs.length) finish();
      }, 150);
      workers.forEach((w) => {
        w.onmessage = (ev) => {
          const m = ev.data;
          if (settled || isStale()) return;
          if (m.type === 'progress') {
            activeFrac.set(m.jobId, m.frac);
            updateProg();
          } else if (m.type === 'done') {
            inFlight--;
            doneCount++;
            activeFrac.delete(m.jobId);
            const prev = bestByUnit.get(m.ui);
            if (!prev || m.hard < prev.hard || (m.hard === prev.hard && m.score < prev.score)) {
              bestByUnit.set(m.ui, m);
            }
            onDoneCount(doneCount, nW);
            updateProg();
            if ((this.stopReq || Date.now() - t0 >= budgetMs) && bestByUnit.size === unitIdxs.length) {
              finish();
              return;
            }
            dispatch(w);
          } else if (m.type === 'error') {
            fail(new Error(m.message));
          }
        };
        w.onerror = (ev) => fail(new Error(ev.message || 'Worker-fel'));
        dispatch(w);
      });
    });
  }
}
