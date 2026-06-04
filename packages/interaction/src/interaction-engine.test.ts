import { describe, test, expect } from 'bun:test';
import { QuadtreeIndex } from '@ge/spatial-index';
import type { NodeArrays } from '@ge/contracts';
import { PointerInteractionEngine } from './interaction-engine.js';
import { HoverBehavior, SelectBehavior } from './behaviors.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeNodes(coords: Array<[number, number]>): NodeArrays {
  const count = coords.length;
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    x[i] = coords[i]![0];
    y[i] = coords[i]![1];
  }
  return {
    x,
    y,
    radius: new Float32Array(count).fill(8),
    id: new Uint32Array(count).map((_, i) => i),
    parentIdx: new Uint32Array(count),
    depth: new Uint8Array(count),
    lodLevel: new Uint8Array(count),
    flags: new Uint8Array(count),
    count,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PointerInteractionEngine', () => {
  test('hitTest returns the nearest node index for a point close to it', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[100, 200], [400, 400], [700, 50]]);
    index.build(nodes);

    const engine = new PointerInteractionEngine(index);

    // Query right on top of node 0 at (100, 200)
    const hit = engine.hitTest(100, 200);
    expect(hit).toBe(0);

    // Query right on top of node 1 at (400, 400)
    const hit2 = engine.hitTest(400, 400);
    expect(hit2).toBe(1);

    // Query right on top of node 2 at (700, 50)
    const hit3 = engine.hitTest(700, 50);
    expect(hit3).toBe(2);
  });

  test('hitTest returns null for empty space far from any node', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[100, 200], [400, 400]]);
    index.build(nodes);

    const engine = new PointerInteractionEngine(index);

    // (1000, 1000) is far from all nodes — queryCircle with radius 16 returns nothing
    const hit = engine.hitTest(1000, 1000);
    expect(hit).toBeNull();
  });

  test('hitTest routes through the spatial index (no full scan — lastVisitedCount < node count)', () => {
    const index = new QuadtreeIndex();
    // Build a large set of nodes spread out so the quadtree prunes aggressively
    const coords: Array<[number, number]> = [];
    for (let i = 0; i < 100; i++) {
      coords.push([i * 50, i * 50]);
    }
    const nodes = makeNodes(coords);
    index.build(nodes);

    const engine = new PointerInteractionEngine(index);

    // Hit the first node
    const hit = engine.hitTest(0, 0);
    expect(hit).toBe(0);

    // The quadtree must have visited fewer nodes than the full count (AC-12 — no linear scan)
    expect(index.lastVisitedCount).toBeLessThan(nodes.count);
  });

  test('handlePointer move updates hoverIdx', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[50, 50], [200, 200]]);
    index.build(nodes);

    const engine = new PointerInteractionEngine(index);

    engine.handlePointer({ type: 'move', x: 50, y: 50, buttons: 0 });
    expect(engine.hoverIdx).toBe(0);

    engine.handlePointer({ type: 'move', x: 200, y: 200, buttons: 0 });
    expect(engine.hoverIdx).toBe(1);

    // Move to empty space
    engine.handlePointer({ type: 'move', x: 9999, y: 9999, buttons: 0 });
    expect(engine.hoverIdx).toBeNull();
  });

  test('handlePointer down toggles selection', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[50, 50], [200, 200]]);
    index.build(nodes);

    const engine = new PointerInteractionEngine(index);

    // Select node 0
    engine.handlePointer({ type: 'down', x: 50, y: 50, buttons: 1 });
    expect(engine.selectedIndices.has(0)).toBe(true);

    // Deselect node 0
    engine.handlePointer({ type: 'down', x: 50, y: 50, buttons: 1 });
    expect(engine.selectedIndices.has(0)).toBe(false);
  });

  test('HoverBehavior callbacks fire on enter/leave', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[50, 50], [300, 300]]);
    index.build(nodes);

    const entered: number[] = [];
    const left: number[] = [];
    const hover = new HoverBehavior({
      onEnter: (idx) => entered.push(idx),
      onLeave: (idx) => left.push(idx),
    });

    const engine = new PointerInteractionEngine(index);
    engine.setBehaviors([hover]);

    engine.handlePointer({ type: 'move', x: 50, y: 50, buttons: 0 });
    expect(entered).toEqual([0]);
    expect(left).toEqual([]);

    engine.handlePointer({ type: 'move', x: 300, y: 300, buttons: 0 });
    expect(entered).toEqual([0, 1]);
    expect(left).toEqual([0]);
  });

  test('SelectBehavior callbacks fire on toggle', () => {
    const index = new QuadtreeIndex();
    const nodes = makeNodes([[50, 50]]);
    index.build(nodes);

    const selected: number[] = [];
    const deselected: number[] = [];
    const sel = new SelectBehavior({
      onSelect: (idx) => selected.push(idx),
      onDeselect: (idx) => deselected.push(idx),
    });

    const engine = new PointerInteractionEngine(index);
    engine.setBehaviors([sel]);

    engine.handlePointer({ type: 'down', x: 50, y: 50, buttons: 1 });
    expect(selected).toEqual([0]);

    engine.handlePointer({ type: 'down', x: 50, y: 50, buttons: 1 });
    expect(deselected).toEqual([0]);
  });
});
