/**
 * W3 EdgeBatch invariant test: controlPoints.length === count * 8 and fill.length === count.
 */
import { test, expect, describe } from 'bun:test';
import { buildEdgeBatch } from './edge-renderer';
import type { NodeArrays, EdgeArrays } from '@ge/contracts';

function makeNodes(count: number): NodeArrays {
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const radius = new Float32Array(count);
  const id = new Uint32Array(count);
  const parentIdx = new Uint32Array(count);
  const depth = new Uint8Array(count);
  const lodLevel = new Uint8Array(count);
  const flags = new Uint8Array(count);

  // Place nodes in a ring at radius=100
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 2 * Math.PI;
    x[i] = Math.sin(angle) * 100;
    y[i] = -Math.cos(angle) * 100;
    radius[i] = 10;
    id[i] = i;
    parentIdx[i] = 0;
    depth[i] = i === 0 ? 0 : 1;
  }

  return { x, y, radius, id, parentIdx, depth, lodLevel, flags, count };
}

function makeEdges(pairs: Array<[number, number]>): EdgeArrays {
  const count = pairs.length;
  const source = new Uint32Array(count);
  const target = new Uint32Array(count);
  const stroke = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    source[i] = pairs[i]![0]!;
    target[i] = pairs[i]![1]!;
  }

  return { source, target, stroke, count };
}

describe('buildEdgeBatch — W3 EdgeBatch invariants', () => {
  test('controlPoints.length === count * 8 and fill.length === count (3 edges)', () => {
    const nodes = makeNodes(5);
    const edges = makeEdges([[0, 1], [1, 2], [2, 3]]);
    const batch = buildEdgeBatch(nodes, edges);

    expect(batch.kind).toBe('edge');
    expect(batch.count).toBe(3);
    expect(batch.controlPoints).toBeInstanceOf(Float32Array);
    expect(batch.controlPoints.length).toBe(batch.count * 8);
    expect(batch.fill).toBeInstanceOf(Uint32Array);
    expect(batch.fill.length).toBe(batch.count);
  });

  test('controlPoints.length === count * 8 and fill.length === count (1 edge)', () => {
    const nodes = makeNodes(2);
    const edges = makeEdges([[0, 1]]);
    const batch = buildEdgeBatch(nodes, edges);

    expect(batch.count).toBe(1);
    expect(batch.controlPoints.length).toBe(8);
    expect(batch.fill.length).toBe(1);
  });

  test('zero edges produces empty arrays with count=0', () => {
    const nodes = makeNodes(3);
    const edges = makeEdges([]);
    const batch = buildEdgeBatch(nodes, edges);

    expect(batch.count).toBe(0);
    expect(batch.controlPoints.length).toBe(0);
    expect(batch.fill.length).toBe(0);
  });

  test('strokeId is forwarded', () => {
    const nodes = makeNodes(2);
    const edges = makeEdges([[0, 1]]);
    const batch = buildEdgeBatch(nodes, edges, 42);
    expect(batch.strokeId).toBe(42);
  });

  test('default strokeId is 0', () => {
    const nodes = makeNodes(2);
    const edges = makeEdges([[0, 1]]);
    const batch = buildEdgeBatch(nodes, edges);
    expect(batch.strokeId).toBe(0);
  });

  test('control points encode [sx,sy,c1x,c1y,c2x,c2y,tx,ty] — source/target at index 0-1 and 6-7', () => {
    const nodes = makeNodes(4);
    const edges = makeEdges([[0, 2]]);
    const batch = buildEdgeBatch(nodes, edges);

    const sx = nodes.x[0]!;
    const sy = nodes.y[0]!;
    const tx = nodes.x[2]!;
    const ty = nodes.y[2]!;

    expect(batch.controlPoints[0]).toBeCloseTo(sx, 4);
    expect(batch.controlPoints[1]).toBeCloseTo(sy, 4);
    expect(batch.controlPoints[6]).toBeCloseTo(tx, 4);
    expect(batch.controlPoints[7]).toBeCloseTo(ty, 4);
  });

  test('all control point values are finite (no NaN/Inf)', () => {
    const nodes = makeNodes(6);
    const edges = makeEdges([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]);
    const batch = buildEdgeBatch(nodes, edges);

    for (let i = 0; i < batch.controlPoints.length; i++) {
      expect(isFinite(batch.controlPoints[i]!)).toBe(true);
    }
  });
});
