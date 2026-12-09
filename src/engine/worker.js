import { solveUnit } from './index.js';

let stopped = false;

self.onmessage = (e) => {
  const d = e.data;
  if (d && d.type === 'stop') {
    stopped = true;
    return;
  }
  stopped = false;
  try {
    const r = solveUnit(d.S, d.ui, {
      kind: d.kind,
      prev: d.prev || null,
      iters: d.iters,
      seed: d.seed,
      shouldStop: () => stopped,
      onProgress: (f) => self.postMessage({ type: 'progress', jobId: d.jobId, frac: f }),
    });
    self.postMessage({
      type: 'done',
      jobId: d.jobId,
      ui: d.ui,
      rows: r.rows,
      hard: r.hard,
      score: r.score,
    });
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: (err && err.message) || String(err),
    });
  }
};
