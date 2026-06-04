/**
 * layout-worker/src/worker.ts
 *
 * Comlink-exposed worker endpoint.
 * Import this file as a Worker script — `Comlink.expose` is only called when
 * running inside a DedicatedWorkerGlobalScope so importing the module in
 * bun test (or any non-worker context) is safe.
 */

import * as Comlink from 'comlink';
import type { HierarchyInput, LayoutResult } from '@ge/contracts';
import { RadialClusterLayout } from '@ge/layout-d3';

/** The API surface exposed to the main thread via Comlink. */
export interface WorkerApi {
  /**
   * Compute a radial-cluster layout for the given hierarchy.
   * When called from the main thread via Comlink the result buffers are
   * transferred (zero-copy) so the worker-side typed arrays become detached.
   *
   * @param input - The hierarchy to lay out.
   * @returns A `LayoutResult` containing `positions` (Float64Array) and `edgeIndex` (Uint32Array).
   */
  execute(input: HierarchyInput): LayoutResult;
}

/**
 * Concrete implementation of {@link WorkerApi} that is exposed via
 * `Comlink.expose` when running inside a `DedicatedWorkerGlobalScope`.
 * Also re-exported so unit tests can call it directly without a Worker.
 */
const api: WorkerApi = {
  execute(input: HierarchyInput): LayoutResult {
    const r = new RadialClusterLayout().layout(input);
    // AC-14 zero-copy: transfer ownership of both typed-array buffers.
    return Comlink.transfer(r, [r.positions.buffer, r.edgeIndex.buffer]);
  },
};

// Guard: only expose when running inside a DedicatedWorkerGlobalScope.
// In Node.js / bun the global `self` is undefined or equals `globalThis`
// but does NOT have `DedicatedWorkerGlobalScope` as its constructor.
if (
  typeof DedicatedWorkerGlobalScope !== 'undefined' &&
  self instanceof DedicatedWorkerGlobalScope
) {
  Comlink.expose(api);
}

export { api };
