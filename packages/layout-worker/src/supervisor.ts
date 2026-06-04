/**
 * layout-worker/src/supervisor.ts
 *
 * LayoutSupervisor wraps a dedicated Worker via Comlink and provides a typed
 * async execute() method.  The Worker is created lazily on the first call so
 * importing this module in bun test or Node.js does not crash even though
 * the Worker constructor is not available there.
 */

import * as Comlink from 'comlink';
import type { HierarchyInput, LayoutResult } from '@ge/contracts';
import type { WorkerApi } from './worker.js';

/**
 * Minimal Worker interface — we don't use the DOM lib so we declare only what
 * Comlink.wrap() requires from the Endpoint interface (postMessage + addEventListener).
 * comlink's own Endpoint type covers the rest; we only need to construct the real
 * browser/Node Worker here.
 */
interface WorkerLike {
  postMessage(data: unknown, transfer?: Transferable[]): void;
  addEventListener(type: string, listener: (ev: MessageEvent) => void): void;
  removeEventListener(type: string, listener: (ev: MessageEvent) => void): void;
  terminate(): void;
}

/**
 * Minimal constructor shape so we can call `new WorkerConstructor(...)` without
 * the DOM lib.
 */
type WorkerConstructor = new (scriptURL: URL, options?: { type?: 'module' | 'classic' }) => WorkerLike;

/**
 * LayoutSupervisor spins up a layout worker and proxies calls to it over
 * Comlink.  All returned typed arrays are zero-copied from the worker
 * (R11 transport, AC-14).
 */
export class LayoutSupervisor {
  private _remote: Comlink.Remote<WorkerApi> | null = null;
  private _worker: WorkerLike | null = null;

  /** Start the worker (idempotent). */
  private ensureStarted(): Comlink.Remote<WorkerApi> {
    if (this._remote !== null) return this._remote;

    // Worker constructor is only available in browser / Node worker-threads env.
    // Cast through unknown so TS doesn't complain about the absent DOM type.
    const WorkerCtor = (globalThis as Record<string, unknown>)['Worker'] as WorkerConstructor | undefined;
    if (WorkerCtor === undefined) {
      throw new Error('LayoutSupervisor: Worker is not available in this environment');
    }

    const workerUrl = new URL('./worker.js', import.meta.url);
    this._worker = new WorkerCtor(workerUrl, { type: 'module' });
    this._remote = Comlink.wrap<WorkerApi>(this._worker as Parameters<typeof Comlink.wrap>[0]);
    return this._remote;
  }

  /**
   * Run a radial cluster layout on the given hierarchy.
   * Returns a LayoutResult whose typed arrays were transferred (zero-copy) from
   * the worker — the worker-side buffers are detached after this resolves.
   */
  async execute(input: HierarchyInput): Promise<LayoutResult> {
    const remote = this.ensureStarted();
    return remote.execute(input);
  }

  /** Terminate the underlying worker and release the Comlink proxy. */
  terminate(): void {
    if (this._remote !== null) {
      this._remote[Comlink.releaseProxy]();
      this._remote = null;
    }
    if (this._worker !== null) {
      this._worker.terminate();
      this._worker = null;
    }
  }
}
