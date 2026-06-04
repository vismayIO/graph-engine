import type { NodeArrays, Viewport } from './shared-types';

/**
 * Determines which nodes are visible within the current viewport.
 * Implementations are expected to be fast enough to run every frame.
 */
export interface Culler {
  /**
   * Writes per-node visibility into `out` (1 = visible, 0 = culled) and returns it.
   * `out` must have length >= `nodes.count`.
   * @param nodes - The live node store to test.
   * @param viewport - Current camera/viewport state.
   * @param out - Caller-supplied buffer that receives the visibility results.
   * @returns The same `out` buffer for convenience.
   */
  cull(nodes: NodeArrays, viewport: Viewport, out: Uint8Array): Uint8Array;
}
