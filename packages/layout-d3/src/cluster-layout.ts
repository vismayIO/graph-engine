import { cluster, hierarchy } from 'd3-hierarchy';
import type { LayoutEngine, LayoutResult, HierarchyInput } from '@ge/contracts';
import { radialTransform } from './radial-transform.js';

/**
 * Internal datum type used to build the d3 hierarchy from a flat parentIndex array.
 */
interface NodeDatum {
  idx: number;
  children: NodeDatum[];
}

/**
 * Options for {@link RadialClusterLayout}.
 *
 * All fields are optional. When `outerRadius` is omitted the radius is
 * computed automatically from `nodeSpacing` and the leaf count so that
 * adjacent leaves at the outer ring are separated by exactly `nodeSpacing`
 * world units.
 */
export interface RadialLayoutOptions {
  /** Explicit outer radius in world units. When provided, overrides auto-sizing. */
  outerRadius?: number;
  /**
   * Target arc distance (world units) between adjacent leaf centres. Drives the
   * auto-radius formula `R = nodeSpacing·leafCount / (2π)`.
   *
   * Set this to `≥ 2·(max leaf node radius) + desired gap` to guarantee
   * non-overlap at the outermost ring (which is always the densest).
   *
   * @defaultValue 18
   */
  nodeSpacing?: number;
  /**
   * Floor for the auto-computed radius so small trees remain readable.
   *
   * @defaultValue 120
   */
  minRadius?: number;
}

const DEFAULT_NODE_SPACING = 18;
const DEFAULT_MIN_RADIUS = 120;

/**
 * RadialClusterLayout implements LayoutEngine using d3.cluster (true dendrogram — all
 * leaves aligned at the same radius). x maps to angle in [0, 2π), y to depth in
 * [0, outerRadius], then converted to Cartesian via radialTransform.
 *
 * The outer radius GROWS with the leaf count so adjacent leaves never overlap: arc
 * spacing at the outer ring = 2π·R/leafCount, so choosing R = nodeSpacing·leafCount/(2π)
 * makes that spacing exactly `nodeSpacing`. Leaves are the densest ring, so a leaf-spacing
 * guarantee covers every inner ring too.
 *
 * Output contract:
 *   positions:  Float32Array length count*2, interleaved x,y per node (index order)
 *   edgeIndex:  Uint32Array length (edges)*2, interleaved parent,child per non-root node
 *   radius:     the outer radius used (for camera fitting)
 */
export class RadialClusterLayout implements LayoutEngine {
  private readonly opts: RadialLayoutOptions;

  /** Pass a number for an explicit radius (back-compat), or options for auto-sizing. */
  constructor(opts: number | RadialLayoutOptions = {}) {
    this.opts = typeof opts === 'number' ? { outerRadius: opts } : opts;
  }

  /**
   * Run the radial cluster layout on a flat hierarchy description.
   *
   * Steps:
   * 1. Builds a d3 `hierarchy` from the flat `parentIndex` array.
   * 2. Computes (or uses the provided) outer radius.
   * 3. Runs `d3.cluster` with `size([2π, outerRadius])`.
   * 4. Converts each node's polar `(angle, depth)` to Cartesian via {@link radialTransform}.
   *
   * @param data - Flat hierarchy input: `count` nodes, root at `parentIndex[i] === -1`.
   * @returns Positions (interleaved x,y), edge index (interleaved parent,child), and the
   *   outer radius used — suitable for camera fitting.
   * @throws {Error} If no root node is found (no entry with `parentIndex === -1`).
   */
  layout(data: HierarchyInput): LayoutResult {
    const { count, parentIndex } = data;

    // --- 1. Build a tree of NodeDatum from the flat parentIndex array ---
    const nodes: NodeDatum[] = Array.from({ length: count }, (_, i) => ({
      idx: i,
      children: [],
    }));

    let rootDatum: NodeDatum | undefined;

    for (let i = 0; i < count; i++) {
      const pi = parentIndex[i]!;
      if (pi === -1) {
        rootDatum = nodes[i]!;
      } else {
        nodes[pi]!.children.push(nodes[i]!);
      }
    }

    if (rootDatum === undefined) {
      throw new Error('RadialClusterLayout: no root node found (no node with parentIndex === -1)');
    }

    // --- 2. Build a d3 hierarchy and auto-size the outer radius from the leaf count ---
    const root = hierarchy<NodeDatum>(rootDatum, (d) => (d.children.length > 0 ? d.children : null));

    const leafCount = root.leaves().length;
    const nodeSpacing = this.opts.nodeSpacing ?? DEFAULT_NODE_SPACING;
    const minRadius = this.opts.minRadius ?? DEFAULT_MIN_RADIUS;
    const outerRadius =
      this.opts.outerRadius ?? Math.max(minRadius, (nodeSpacing * leafCount) / (2 * Math.PI));

    // size([2π, outerRadius]): x maps to angle in [0, 2π), y maps to depth in [0, outerRadius]
    const clusterLayout = cluster<NodeDatum>().size([2 * Math.PI, outerRadius]);
    const laid = clusterLayout(root);

    // --- 3. Map each d3 node back to its original index, collecting position + edges ---
    const positions = new Float32Array(count * 2);
    const edgeIndex = new Uint32Array((count - 1) * 2);
    let edgeCursor = 0;

    laid.each((node) => {
      const idx = node.data.idx;
      const [cx, cy] = radialTransform(node.x!, node.y!);
      positions[idx * 2]! = cx;
      positions[idx * 2 + 1]! = cy;

      if (node.parent !== null) {
        const parentIdx = node.parent.data.idx;
        edgeIndex[edgeCursor++] = parentIdx;
        edgeIndex[edgeCursor++] = idx;
      }
    });

    // Size edgeIndex to edges actually written: a disconnected / unreachable subtree
    // (or multi-root input) writes fewer than (count-1) edges; returning the full
    // array would leave a tail of zeros that decode as spurious (0,0) self-edges.
    return {
      positions,
      edgeIndex: edgeCursor === edgeIndex.length ? edgeIndex : edgeIndex.subarray(0, edgeCursor),
      radius: outerRadius,
    };
  }
}
