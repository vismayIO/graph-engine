import type { HierarchyInput } from './shared-types';

/** The output produced by a `LayoutEngine.layout()` call. */
export interface LayoutResult {
  /**
   * Interleaved x, y world-space positions per node.
   * Node `i` is at `positions[2*i]` (x) and `positions[2*i+1]` (y).
   */
  positions: Float32Array;

  /** Interleaved source, target node indices per edge. */
  edgeIndex: Uint32Array;

  /**
   * Outer radius in world units that the layout occupied.
   * Consumers can use this to fit the initial camera.
   */
  radius?: number;
}

/**
 * Computes world-space node and edge positions from a `HierarchyInput` description.
 * Implementations must be pure with respect to the input — they must not mutate `HierarchyInput`.
 */
export interface LayoutEngine {
  /**
   * Runs the layout algorithm and returns positions for all nodes and edges.
   * @param data - DOM-free hierarchy description of nodes and their parent relationships.
   * @returns A `LayoutResult` containing interleaved positions and edge indices.
   */
  layout(data: HierarchyInput): LayoutResult;
}
