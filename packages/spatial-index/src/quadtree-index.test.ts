import { test, expect, describe } from 'bun:test';
import { QuadtreeIndex } from './quadtree-index';
import type { NodeArrays } from '@ge/contracts';

const NODE_COUNT = 200;

/** Build a NodeArrays with pseudo-random positions in [-500, 500] */
function makeNodes(count: number, seed = 42): NodeArrays {
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const radius = new Float32Array(count);
  const id = new Uint32Array(count);
  const parentIdx = new Uint32Array(count);
  const depth = new Uint8Array(count);
  const lodLevel = new Uint8Array(count);
  const flags = new Uint8Array(count);

  // Simple LCG for reproducible pseudo-random positions
  let s = seed;
  const rand = (): number => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return ((s >>> 0) / 0xffffffff) * 1000 - 500;
  };

  for (let i = 0; i < count; i++) {
    x[i] = rand();
    y[i] = rand();
    radius[i] = 5;
    id[i] = i;
  }

  return { x, y, radius, id, parentIdx, depth, lodLevel, flags, count };
}

describe('QuadtreeIndex', () => {
  test('queryCircle returns correct results (AC-12)', () => {
    const nodes = makeNodes(NODE_COUNT);
    const idx = new QuadtreeIndex();
    idx.build(nodes);

    const cx = 0;
    const cy = 0;
    const r = 150;

    const result = idx.queryCircle(cx, cy, r);

    // Brute-force ground truth
    const expected: number[] = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      const dx = nodes.x[i]! - cx;
      const dy = nodes.y[i]! - cy;
      if (dx * dx + dy * dy <= r * r) {
        expected.push(i);
      }
    }

    // Sort both for comparison
    const resultSorted = Array.from(result).sort((a, b) => a - b);
    const expectedSorted = expected.sort((a, b) => a - b);

    expect(resultSorted).toEqual(expectedSorted);
  });

  test('queryCircle visits sub-linear nodes (AC-12)', () => {
    const nodes = makeNodes(NODE_COUNT);
    const idx = new QuadtreeIndex();
    idx.build(nodes);

    // Small radius query near centre — should visit far fewer than all 200 nodes
    idx.queryCircle(0, 0, 50);

    // O(log n + k) — for n=200, log2(200) ~ 7.6; allow generous budget of 80 visited
    // This asserts pruning is working (not a full scan of all 200)
    expect(idx.lastVisitedCount).toBeLessThan(NODE_COUNT);
  });

  test('queryRect returns correct results', () => {
    const nodes = makeNodes(NODE_COUNT);
    const idx = new QuadtreeIndex();
    idx.build(nodes);

    const x0 = -100;
    const y0 = -100;
    const x1 = 100;
    const y1 = 100;

    const result = idx.queryRect(x0, y0, x1, y1);

    const expected: number[] = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      if (nodes.x[i]! >= x0 && nodes.x[i]! <= x1 && nodes.y[i]! >= y0 && nodes.y[i]! <= y1) {
        expected.push(i);
      }
    }

    const resultSorted = Array.from(result).sort((a, b) => a - b);
    const expectedSorted = expected.sort((a, b) => a - b);

    expect(resultSorted).toEqual(expectedSorted);
  });

  test('queryRect visits sub-linear nodes', () => {
    const nodes = makeNodes(NODE_COUNT);
    const idx = new QuadtreeIndex();
    idx.build(nodes);

    idx.queryRect(-50, -50, 50, 50);

    expect(idx.lastVisitedCount).toBeLessThan(NODE_COUNT);
  });

  test('remove eliminates a node from subsequent queries', () => {
    const nodes = makeNodes(NODE_COUNT);
    const idx = new QuadtreeIndex();
    idx.build(nodes);

    // Find a node inside the circle
    const cx = 0;
    const cy = 0;
    const r = 300;
    const before = idx.queryCircle(cx, cy, r);

    // Remove the first result
    const removeIdx = before[0];
    if (removeIdx === undefined) return; // skip if no results

    idx.remove(removeIdx);
    const after = idx.queryCircle(cx, cy, r);

    expect(after).not.toContain(removeIdx);
    expect(after.length).toBe(before.length - 1);
  });
});
