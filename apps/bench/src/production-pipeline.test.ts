import { describe, expect, test } from 'bun:test';
import type { Viewport } from '@ge/contracts';
import type { DrawList, ShapeBatch } from '@ge/renderer';
import { TypedGeometryStore } from '@ge/geometry-store';
import { RadialClusterLayout } from '@ge/layout-d3';
import { buildEdgeBatch, buildLabelBatch } from '@ge/domain-radial';
import { WebGLRenderer } from '@ge/renderer-webgl-stub';
import { MockRenderer } from './mock-renderer';
import { genBalancedTree } from './synthetic-tree';

const VP: Viewport = { tx: 400, ty: 300, scale: 1, width: 800, height: 600 };

/** Run the REAL pipeline: tree → layout → store → domain-radial batches → DrawList. */
function buildProductionDrawList(nodeCount: number): { dl: DrawList; store: TypedGeometryStore } {
  const tree = genBalancedTree(nodeCount, 4);
  const layout = new RadialClusterLayout().layout(tree);
  const store = new TypedGeometryStore();
  store.hydrate(layout);
  // radius * scale(1) >= 16 → all labels visible (exercise the full label path)
  store.nodes.radius.fill(20);

  const n = store.nodes.count;
  const shape: ShapeBatch = {
    kind: 'shape',
    shapeKind: 'circle',
    xs: store.nodes.x,
    ys: store.nodes.y,
    radii: store.nodes.radius,
    fill: new Uint32Array(n),
    count: n,
  };
  const edge = buildEdgeBatch(store.nodes, store.edges, 0);
  const label = buildLabelBatch(store.nodes, {
    scale: 1,
    glyphLookup: (id) => Uint16Array.of(65 + (id % 26)),
  });
  return { dl: { shapes: [shape], edges: [edge], labels: [label] }, store };
}

describe('Production pipeline → gate-passing DrawList (standing invariant vs PRODUCTION DrawList)', () => {
  for (const N of [500, 2000]) {
    test(`tree(${N}): real layout→store→domain-radial emits a DrawList the adversarial WebGL stub consumes`, () => {
      const { dl, store } = buildProductionDrawList(N);

      // AC-8: layout produced a position for every node
      expect(store.nodes.count).toBe(N);
      expect(store.edges.count).toBe(N - 1); // a tree

      // AC-9 / AC-1c invariant on the PRODUCTION edge batch (not the hand-built fixture)
      const e = dl.edges[0]!;
      expect(e.controlPoints.length).toBe(e.count * 8);
      expect(e.fill.length).toBe(e.count);

      // the production DrawList must pass the adversarial gate
      const gl = new WebGLRenderer();
      const mock = new MockRenderer();
      expect(() => gl.render('data', dl, VP)).not.toThrow();
      expect(() => mock.render('data', dl, VP)).not.toThrow();

      expect(mock.shapeInstances).toBe(N);
      expect(mock.edgeInstances).toBe(N - 1);
      expect(dl.labels[0]!.count).toBe(N); // all visible at radius 20 * scale 1

      const glEdge = gl.calls.find((c) => c.kind === 'edge')!;
      expect(glEdge.perInstanceColor).toBe(true);
    });
  }

  test('leaves of the radial cluster sit at (near) equal radius (AC-8 radial correctness)', () => {
    const { store } = buildProductionDrawList(85); // balanced, branching 4 → uniform leaf depth band
    let maxLeafR = 0;
    let minLeafR = Infinity;
    // leaves = nodes that are never a parent; cheap detection via a child-count pass
    const childCount = new Uint32Array(store.nodes.count);
    for (let i = 0; i < store.edges.count; i++) childCount[store.edges.source[i]!]++;
    for (let i = 0; i < store.nodes.count; i++) {
      if (childCount[i] === 0) {
        const r = Math.hypot(store.nodes.x[i]!, store.nodes.y[i]!);
        maxLeafR = Math.max(maxLeafR, r);
        minLeafR = Math.min(minLeafR, r);
      }
    }
    // cluster() aligns leaves at the same depth → same radius (allow small float slack)
    expect(maxLeafR - minLeafR).toBeLessThan(1e-3);
    expect(maxLeafR).toBeGreaterThan(0);
  });
});
