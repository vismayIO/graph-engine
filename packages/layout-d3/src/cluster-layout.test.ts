import { describe, test, expect } from 'bun:test';
import { RadialClusterLayout } from './cluster-layout.js';
import type { HierarchyInput } from '@ge/contracts';

/**
 * Balanced 7-node binary tree:
 *
 *         0
 *       /   \
 *      1     2
 *     / \   / \
 *    3   4 5   6
 *
 * parentIndex: [−1, 0, 0, 1, 1, 2, 2]
 * Leaves: 3, 4, 5, 6  (depth 2) — should all have equal radius.
 */
function makeBalancedTree(): HierarchyInput {
  const count = 7;
  const parentIndex = new Int32Array([-1, 0, 0, 1, 1, 2, 2]);
  return { count, parentIndex };
}

describe('RadialClusterLayout', () => {
  test('positions.length === count * 2', () => {
    const layout = new RadialClusterLayout();
    const result = layout.layout(makeBalancedTree());
    expect(result.positions.length).toBe(7 * 2);
  });

  test('edgeIndex.length === (count - 1) * 2', () => {
    const layout = new RadialClusterLayout();
    const result = layout.layout(makeBalancedTree());
    expect(result.edgeIndex.length).toBe(6 * 2);
  });

  test('root (node 0) maps near center (small radius)', () => {
    const layout = new RadialClusterLayout(500);
    const result = layout.layout(makeBalancedTree());
    const rx = result.positions[0]!;
    const ry = result.positions[1]!;
    const dist = Math.sqrt(rx * rx + ry * ry);
    // Root has depth 0 → y=0 in cluster → Cartesian (0, 0)
    expect(dist).toBeCloseTo(0, 3);
  });

  test('all leaves have equal radius (within epsilon)', () => {
    const layout = new RadialClusterLayout(500);
    const result = layout.layout(makeBalancedTree());

    // Leaf nodes are 3, 4, 5, 6
    const leafIndices = [3, 4, 5, 6];
    const radii = leafIndices.map((i) => {
      const lx = result.positions[i * 2]!;
      const ly = result.positions[i * 2 + 1]!;
      return Math.sqrt(lx * lx + ly * ly);
    });

    const first = radii[0]!;
    for (const r of radii) {
      expect(r).toBeCloseTo(first, 3);
    }
    // All leaves should be at outerRadius (500)
    expect(first).toBeCloseTo(500, 3);
  });

  test('edgeIndex contains valid node indices', () => {
    const layout = new RadialClusterLayout();
    const result = layout.layout(makeBalancedTree());
    for (let i = 0; i < result.edgeIndex.length; i++) {
      const idx = result.edgeIndex[i]!;
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(7);
    }
  });

  test('single-node tree (root only) produces empty edgeIndex', () => {
    const input: HierarchyInput = { count: 1, parentIndex: new Int32Array([-1]) };
    const layout = new RadialClusterLayout();
    const result = layout.layout(input);
    expect(result.positions.length).toBe(2);
    expect(result.edgeIndex.length).toBe(0);
  });

  test('linear chain produces correct edge count', () => {
    // 0 -> 1 -> 2 -> 3
    const input: HierarchyInput = {
      count: 4,
      parentIndex: new Int32Array([-1, 0, 1, 2]),
    };
    const layout = new RadialClusterLayout(300);
    const result = layout.layout(input);
    expect(result.positions.length).toBe(8);
    expect(result.edgeIndex.length).toBe(6); // 3 edges * 2
  });

  // --- auto-radius (grows with node count, guarantees no leaf overlap) ---

  function balanced(count: number, branching: number): HierarchyInput {
    const parentIndex = new Int32Array(count);
    parentIndex[0] = -1;
    for (let i = 1; i < count; i++) parentIndex[i] = Math.floor((i - 1) / branching);
    return { count, parentIndex };
  }

  test('explicit radius is honored and returned (back-compat)', () => {
    const res = new RadialClusterLayout(500).layout(makeBalancedTree());
    expect(res.radius).toBeCloseTo(500, 3);
  });

  test('auto-radius grows as the leaf count grows', () => {
    const small = new RadialClusterLayout({ nodeSpacing: 16 }).layout(balanced(20, 3));
    const big = new RadialClusterLayout({ nodeSpacing: 16 }).layout(balanced(2000, 4));
    expect(small.radius!).toBeGreaterThan(0);
    expect(big.radius!).toBeGreaterThan(small.radius! * 5); // far bigger circle for far more leaves
  });

  test('auto-radius = nodeSpacing * leafCount / 2π → outer leaf spacing == nodeSpacing (no overlap)', () => {
    const spacing = 20;
    const count = 500;
    const res = new RadialClusterLayout({ nodeSpacing: spacing }).layout(balanced(count, 4));
    const R = res.radius!;
    // d3.cluster aligns ALL leaves at the outer radius; count them
    let leaves = 0;
    for (let i = 0; i < count; i++) {
      const x = res.positions[i * 2]!;
      const y = res.positions[i * 2 + 1]!;
      if (Math.abs(Math.hypot(x, y) - R) < 1e-2) leaves++;
    }
    expect(leaves).toBeGreaterThan(0);
    // R chosen so arc spacing 2π·R/leaves equals nodeSpacing
    expect(R).toBeCloseTo((spacing * leaves) / (2 * Math.PI), 1);
    expect((2 * Math.PI * R) / leaves).toBeCloseTo(spacing, 1);
  });

  test('minRadius floors tiny trees', () => {
    const res = new RadialClusterLayout({ nodeSpacing: 16, minRadius: 120 }).layout({
      count: 1,
      parentIndex: new Int32Array([-1]),
    });
    expect(res.radius).toBe(120);
  });
});
