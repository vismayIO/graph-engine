import type { EdgeArrays, LayoutResult, NodeArrays } from '@ge/contracts';

/**
 * Struct-of-Arrays geometry store (Rules 6 & 8). Render-critical data lives in typed
 * arrays allocated ONCE; the layout result is hydrated in a single O(n) pass with no
 * per-frame allocation. ~24 KB/1k nodes vs ~200 KB for an array of JS objects.
 */
export class TypedGeometryStore {
  /** Live Struct-of-Arrays node data; arrays are reallocated by `allocate`/`hydrate`. */
  nodes: NodeArrays;
  /** Live Struct-of-Arrays edge data; arrays are reallocated by `allocate`/`hydrate`. */
  edges: EdgeArrays;

  constructor() {
    this.nodes = TypedGeometryStore.emptyNodes();
    this.edges = TypedGeometryStore.emptyEdges();
  }

  private static emptyNodes(): NodeArrays {
    return {
      x: new Float32Array(0),
      y: new Float32Array(0),
      radius: new Float32Array(0),
      id: new Uint32Array(0),
      parentIdx: new Uint32Array(0),
      depth: new Uint8Array(0),
      lodLevel: new Uint8Array(0),
      flags: new Uint8Array(0),
      count: 0,
    };
  }

  private static emptyEdges(): EdgeArrays {
    return {
      source: new Uint32Array(0),
      target: new Uint32Array(0),
      stroke: new Uint8Array(0),
      count: 0,
    };
  }

  /** allocate backing arrays for the given counts (single allocation point) */
  allocate(nodeCount: number, edgeCount: number): void {
    this.nodes = {
      x: new Float32Array(nodeCount),
      y: new Float32Array(nodeCount),
      radius: new Float32Array(nodeCount),
      id: new Uint32Array(nodeCount),
      parentIdx: new Uint32Array(nodeCount),
      depth: new Uint8Array(nodeCount),
      lodLevel: new Uint8Array(nodeCount),
      flags: new Uint8Array(nodeCount),
      count: nodeCount,
    };
    this.edges = {
      source: new Uint32Array(edgeCount),
      target: new Uint32Array(edgeCount),
      stroke: new Uint8Array(edgeCount),
      count: edgeCount,
    };
  }

  /**
   * Hydrate node positions + edge endpoints from a worker LayoutResult.
   * `positions` is interleaved x,y per node; `edgeIndex` is interleaved source,target.
   * Zero-copy friendly: the buffers may be transferables.
   */
  hydrate(result: LayoutResult): void {
    const nodeCount = result.positions.length >>> 1;
    const edgeCount = result.edgeIndex.length >>> 1;
    if (this.nodes.count !== nodeCount || this.edges.count !== edgeCount) {
      this.allocate(nodeCount, edgeCount);
    }
    const { x, y, id } = this.nodes;
    for (let i = 0; i < nodeCount; i++) {
      x[i] = result.positions[2 * i]!;
      y[i] = result.positions[2 * i + 1]!;
      id[i] = i;
    }
    const { source, target } = this.edges;
    const { parentIdx, depth } = this.nodes;
    for (let i = 0; i < nodeCount; i++) {
      parentIdx[i] = i; // root (and any unparented node) points to itself
      depth[i] = 0;
    }
    for (let e = 0; e < edgeCount; e++) {
      const p = result.edgeIndex[2 * e]!;
      const c = result.edgeIndex[2 * e + 1]!;
      source[e] = p;
      target[e] = c;
      parentIdx[c] = p;
    }
    // depth via a forward pass — exact when edges are in BFS order (parent before
    // child), which RadialClusterLayout guarantees; degrades safely otherwise.
    for (let e = 0; e < edgeCount; e++) {
      const p = result.edgeIndex[2 * e]!;
      const c = result.edgeIndex[2 * e + 1]!;
      depth[c] = Math.min(255, depth[p]! + 1);
    }
  }
  // NOTE: radius/flags remain caller-populated (LayoutResult carries no size/priority);
  // call sites set nodes.radius after hydrate. parentIdx + depth ARE derived here so
  // radial label-LOD depth gating is correct.
}
