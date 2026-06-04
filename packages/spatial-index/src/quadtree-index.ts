import { quadtree, type Quadtree, type QuadtreeLeaf } from 'd3-quadtree';
import type { NodeArrays, SpatialIndex } from '@ge/contracts';

/** Internal point record stored in the quadtree leaf. */
interface NodePoint {
  /** Index into the `NodeArrays` store. */
  idx: number;
  /** Canvas x-coordinate of the node. */
  x: number;
  /** Canvas y-coordinate of the node. */
  y: number;
}

/**
 * Quadtree-backed spatial index (AC-12).
 *
 * Wraps a d3-quadtree to answer axis-aligned rectangle and circle queries in
 * O(log n) average time by pruning subtrees whose bounding boxes do not
 * intersect the query region.
 *
 * Maintains a visited-node counter so tests can assert sub-linear query cost.
 */
export class QuadtreeIndex implements SpatialIndex {
  private qt: Quadtree<NodePoint> = quadtree<NodePoint>(
    [],
    (d) => d.x,
    (d) => d.y,
  );

  /** Number of quadtree nodes visited during the last query (for complexity assertions). */
  lastVisitedCount = 0;

  /**
   * Rebuilds the quadtree from a Struct-of-Arrays node store.
   *
   * Call once after the initial layout and again whenever the full node set
   * changes. For incremental deletions prefer {@link remove}.
   *
   * @param nodes - Live node store; only indices `0..nodes.count-1` are indexed.
   */
  build(nodes: NodeArrays): void {
    const pts: NodePoint[] = [];
    for (let i = 0; i < nodes.count; i++) {
      pts.push({ idx: i, x: nodes.x[i]!, y: nodes.y[i]! });
    }
    this.qt = quadtree<NodePoint>(pts, (d) => d.x, (d) => d.y);
  }

  /**
   * Returns the store indices of all nodes whose position falls inside the
   * axis-aligned rectangle `[x0, x1] × [y0, y1]`.
   *
   * Updates {@link lastVisitedCount} with the number of quadtree nodes
   * traversed so callers can assert O(log n) behaviour.
   *
   * @param x0 - Left edge of the query rectangle (inclusive).
   * @param y0 - Top edge of the query rectangle (inclusive).
   * @param x1 - Right edge of the query rectangle (inclusive).
   * @param y1 - Bottom edge of the query rectangle (inclusive).
   * @returns A `Uint32Array` of matching node indices (order is unspecified).
   */
  queryRect(x0: number, y0: number, x1: number, y1: number): Uint32Array {
    const results: number[] = [];
    let visited = 0;

    this.qt.visit((node, nx0, ny0, nx1, ny1) => {
      visited++;
      // Prune: if the quadtree node's bounding box does not overlap the query rect, skip
      if (nx0 > x1 || ny0 > y1 || nx1 < x0 || ny1 < y0) {
        return true; // prune this subtree
      }
      // Leaf node: check each datum
      if ((node as QuadtreeLeaf<NodePoint>).length === undefined) {
        let leaf: QuadtreeLeaf<NodePoint> | undefined = node as QuadtreeLeaf<NodePoint>;
        while (leaf !== undefined) {
          const { x, y, idx } = leaf.data;
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
            results.push(idx);
          }
          leaf = leaf.next;
        }
      }
      return false;
    });

    this.lastVisitedCount = visited;
    return new Uint32Array(results);
  }

  /**
   * Returns the store indices of all nodes within radius `r` of centre `(cx, cy)`.
   *
   * Uses the minimum-distance-to-AABB test to prune quadtree subtrees that
   * cannot contain any point inside the circle.
   * Updates {@link lastVisitedCount} with the traversal count.
   *
   * @param cx - X-coordinate of the circle centre.
   * @param cy - Y-coordinate of the circle centre.
   * @param r  - Query radius (in the same coordinate space as the node positions).
   * @returns A `Uint32Array` of matching node indices (order is unspecified).
   */
  queryCircle(cx: number, cy: number, r: number): Uint32Array {
    const results: number[] = [];
    const r2 = r * r;
    let visited = 0;

    this.qt.visit((node, nx0, ny0, nx1, ny1) => {
      visited++;
      // Prune: closest point on the bounding box to the circle center
      const dx = Math.max(nx0 - cx, 0, cx - nx1);
      const dy = Math.max(ny0 - cy, 0, cy - ny1);
      if (dx * dx + dy * dy > r2) {
        return true; // prune this subtree
      }
      // Leaf: check each datum
      if ((node as QuadtreeLeaf<NodePoint>).length === undefined) {
        let leaf: QuadtreeLeaf<NodePoint> | undefined = node as QuadtreeLeaf<NodePoint>;
        while (leaf !== undefined) {
          const { x, y, idx } = leaf.data;
          const ddx = x - cx;
          const ddy = y - cy;
          if (ddx * ddx + ddy * ddy <= r2) {
            results.push(idx);
          }
          leaf = leaf.next;
        }
      }
      return false;
    });

    this.lastVisitedCount = visited;
    return new Uint32Array(results);
  }

  /**
   * Removes the node at store index `idx` from the live quadtree.
   *
   * Performs a linear scan over all current data points to locate the datum
   * by index, then delegates to `d3-quadtree`'s O(1) remove. If `idx` is not
   * present (e.g. already removed), the call is a no-op.
   *
   * @param idx - Store index of the node to remove.
   */
  remove(idx: number): void {
    // Find the datum by idx and remove it
    const all = this.qt.data();
    const datum = all.find((d) => d.idx === idx);
    if (datum !== undefined) {
      this.qt.remove(datum);
    }
  }
}
