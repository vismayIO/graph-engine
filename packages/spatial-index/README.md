# @ge/spatial-index

O(log n) spatial hit-testing for graph nodes. Provides a production-ready `QuadtreeIndex` backed by d3-quadtree and a registered-interface stub `PolarIndex` that proves the shared `SpatialIndex` contract is shape-adequate for polar implementations.

## Install

```jsonc
{ "dependencies": { "@ge/spatial-index": "workspace:*" } }
```

## Exports

All exports come from `src/index.ts`.

| Export | Kind | Description |
|---|---|---|
| `QuadtreeIndex` | `class implements SpatialIndex` | d3-quadtree-backed index; supports rect and circle queries with O(log n) pruning. |
| `PolarIndex` | `class implements SpatialIndex` | Interface-completeness stub; all methods throw `NotImplemented`. |

### `QuadtreeIndex` public surface

| Member | Signature | Description |
|---|---|---|
| `lastVisitedCount` | `number` | Count of quadtree nodes visited during the last query; used to assert sub-linear query cost. |
| `build` | `(nodes: NodeArrays): void` | Rebuilds the quadtree from a Struct-of-Arrays node store. |
| `queryRect` | `(x0, y0, x1, y1: number): Uint32Array` | Returns indices of all nodes whose (x, y) falls inside the axis-aligned rectangle. |
| `queryCircle` | `(cx, cy, r: number): Uint32Array` | Returns indices of all nodes within radius `r` of centre (cx, cy). |
| `remove` | `(idx: number): void` | Removes the node at the given store index from the live index. |

### `PolarIndex` public surface

Implements `SpatialIndex` with the same method signatures as `QuadtreeIndex`; every method throws `Error('NotImplemented: PolarIndex')` except `build`, which is a no-op.

## Usage

```ts
import { QuadtreeIndex } from '@ge/spatial-index';
import type { NodeArrays } from '@ge/contracts';

const index = new QuadtreeIndex();

// Build once after layout
index.build(nodes as NodeArrays);

// Hit-test a rectangle (canvas coordinates)
const hits = index.queryRect(100, 100, 400, 300); // Uint32Array of node indices

// Hit-test a circle (e.g. hover radius)
const nearby = index.queryCircle(250, 200, 50);

// Incremental removal after a node is deleted
index.remove(7);

// Inspect traversal cost (useful in tests)
console.log(index.lastVisitedCount);
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store`. npm: `d3-quadtree ^3.0.1`.

DOM-free — no browser globals are referenced; safe in Node, workers, and tests.
