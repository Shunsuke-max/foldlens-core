import type { AF3Result } from '../types/af3';
import type { AlignmentAnchor } from '../types/ensemble';
import type { EnsembleAnalysis } from './ensembleAnalysis';

export type EnsembleWorkerRequest = { result: AF3Result; referenceId: string; anchor: AlignmentAnchor; interfaceChains?: [string, string] };
export type EnsembleWorkerValue = { analysis: EnsembleAnalysis; computeMs: number };
export type EnsembleWorkerMessage = { requestId: string } & ({ type: 'result'; value: EnsembleWorkerValue } | { type: 'error'; message: string });

/** Ensemble geometry needs coordinates and chain identities, not quadratic PAE matrices. */
export function ensembleWorkerInput(result: AF3Result): AF3Result {
  return { jobName: result.jobName, sourceName: result.sourceName, chains: result.chains, notices: [],
    predictions: result.predictions.map(({ id, label, path, cif }) => ({ id, label, path, cif, summary: {} })) };
}

/** Reuse an idle worker and its parsed input; terminate superseded work immediately. */
export function createEnsembleWorkerClient() {
  let worker: Worker | undefined;
  let loaded: AF3Result | undefined;
  let cancel: (() => void) | undefined;
  const destroy = () => { worker?.terminate(); worker = undefined; loaded = undefined; };
  const dispose = () => { cancel?.(); destroy(); };
  const compute = (input: EnsembleWorkerRequest, signal?: AbortSignal): Promise<EnsembleWorkerValue> => new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason ?? new DOMException('Cancelled', 'AbortError')); return; }
    cancel?.();
    if (loaded && loaded !== input.result) destroy();
    try { worker ??= new Worker(new URL('../workers/ensembleWorker.ts', import.meta.url), { type: 'module' }); }
    catch { reject(new Error('Ensemble worker could not start. Retry or reopen this analysis.')); return; }
    const active = worker;
    const requestId = crypto.randomUUID();
    let settled = false;
    const stop = (error?: unknown, value?: EnsembleWorkerValue) => {
      if (settled) return;
      settled = true; clearTimeout(timeout); signal?.removeEventListener('abort', abort); cancel = undefined;
      active.onmessage = null; active.onerror = null; active.onmessageerror = null;
      if (error) { destroy(); reject(error); } else resolve(value!);
    };
    const abort = () => stop(signal?.reason ?? new DOMException('Cancelled', 'AbortError'));
    cancel = abort;
    const timeout = setTimeout(() => stop(new Error('Ensemble calculation timed out. Retry with fewer models.')), 120_000);
    signal?.addEventListener('abort', abort, { once: true });
    active.onmessage = (event: MessageEvent<EnsembleWorkerMessage>) => {
      if (event.data.requestId !== requestId) return;
      if (event.data.type === 'result') stop(undefined, event.data.value);
      else stop(new Error(event.data.message));
    };
    active.onerror = () => stop(new Error('Ensemble worker stopped unexpectedly. Retry the calculation.'));
    active.onmessageerror = () => stop(new Error('Ensemble result could not be read. Retry the calculation.'));
    try {
      active.postMessage({ ...input, result: loaded === input.result ? undefined : ensembleWorkerInput(input.result), requestId });
      loaded = input.result;
    } catch (error) { stop(error); }
  });
  return { compute, dispose };
}

/** One-shot entry for callers without a workspace lifecycle. */
export async function buildEnsembleInWorker(input: EnsembleWorkerRequest, signal?: AbortSignal) {
  const client = createEnsembleWorkerClient();
  try { return await client.compute(input, signal); } finally { client.dispose(); }
}
