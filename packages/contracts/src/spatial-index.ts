import type { NodeArrays } from './shared-types';

/**
 * Accelerated spatial lookup structure over a `NodeArrays` store.
 * Implementations may use a quadtree, R-tree, or polar grid — the interface
 * is deliberately shape-adequate to avoid revision when switching strategies (AC-15b).
 */
export interface SpatialIndex {
  /**
   * (Re)builds the index from the current state of `nodes`.
   * Must be called after bulk position changes before any query.
   * @param nodes - The live node store to index.
   */
  build(nodes: NodeArrays): void;

  /**
   * Returns the indices of all nodes whose positions fall within the axis-aligned rectangle
   * defined by `(x0, y0)` (top-left) to `(x1, y1)` (bottom-right).
   * @param x0 - Left edge in world space.
   * @param y0 - Top edge in world space.
   * @param x1 - Right edge in world space.
   * @param y1 - Bottom edge in world space.
   */
  queryRect(x0: number, y0: number, x1: number, y1: number): Uint32Array;

  /**
   * Returns the indices of all nodes within radius `r` of centre `(cx, cy)`.
   * Shape-adequate for a polar implementation without interface revision (AC-15b).
   * @param cx - Centre x in world space.
   * @param cy - Centre y in world space.
   * @param r - Query radius in world units.
   */
  queryCircle(cx: number, cy: number, r: number): Uint32Array;

  /**
   * Removes the node at `idx` from the index without requiring a full rebuild.
   * @param idx - Index into `NodeArrays` of the node to remove.
   */
  remove(idx: number): void;
}
