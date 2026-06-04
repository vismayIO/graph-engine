# @ge/geometry-store

Struct-of-Arrays typed-array store for graph nodes and edges, with a free-list object pool and a
geometry LOD helper — designed for zero per-frame allocation in the render loop.

## Install

```jsonc
{ "dependencies": { "@ge/geometry-store": "workspace:*" } }
```

## Exports

| Export | Signature | Description |
|---|---|---|
| `TypedGeometryStore` | `class TypedGeometryStore` | SoA store that holds all node/edge geometry in typed arrays; allocates once and hydrates in O(n). |
| `TypedGeometryStore#nodes` | `nodes: NodeArrays` | Live node arrays: `x`, `y`, `radius`, `id`, `parentIdx`, `depth`, `lodLevel`, `flags`, `count`. |
| `TypedGeometryStore#edges` | `edges: EdgeArrays` | Live edge arrays: `source`, `target`, `stroke`, `count`. |
| `TypedGeometryStore#allocate` | `allocate(nodeCount: number, edgeCount: number): void` | (Re-)allocates all backing typed arrays for the given capacities. |
| `TypedGeometryStore#hydrate` | `hydrate(result: LayoutResult): void` | Fills node positions, edge endpoints, `parentIdx`, and `depth` from a worker `LayoutResult`; calls `allocate` if counts changed. |
| `ObjectPool` | `class ObjectPool<T>` | Generic free-list pool; `acquire` reuses a released instance or creates one via `factory`. |
| `ObjectPool#acquire` | `acquire(): T` | Returns a pooled instance, or a fresh one if the free list is empty. |
| `ObjectPool#release` | `release(t: T): void` | Resets `t` and returns it to the free list. |
| `ObjectPool#available` | `get available(): number` | Number of instances currently in the free list. |
| `GeometryLODImpl` | `class GeometryLODImpl implements GeometryLOD` | Per-node LOD tier store; `simplify` writes a uniform level into `lodLevel`. |
| `GeometryLODImpl#lodLevel` | `lodLevel: Uint8Array` | Per-node detail tier (`0` = full detail). |
| `GeometryLODImpl#resize` | `resize(nodeCount: number): void` | Reallocates `lodLevel` if the count changed. |
| `GeometryLODImpl#simplify` | `simplify(level: number): void` | Fills all entries with `level & 0xff`; clustering pass deferred per spec. |

## Usage

```ts
import { TypedGeometryStore, ObjectPool, GeometryLODImpl } from '@ge/geometry-store';
import type { LayoutResult } from '@ge/contracts';

// --- SoA geometry store ---
const store = new TypedGeometryStore();

// After receiving a LayoutResult from a layout worker:
const result: LayoutResult = { positions: new Float32Array([0, 0, 1, 1]), edgeIndex: new Uint32Array([0, 1]) };
store.hydrate(result);
// store.nodes.x[0], store.nodes.y[0], store.edges.source[0] are now populated.

// Caller sets radii after hydrate (LayoutResult carries no size data):
store.nodes.radius.fill(8);

// --- LOD ---
const lod = new GeometryLODImpl(store.nodes.count);
lod.simplify(1); // set all nodes to LOD tier 1

// --- Object pool (keep the render loop allocation-free) ---
const pool = new ObjectPool(() => ({ x: 0, y: 0 }), (pt) => { pt.x = 0; pt.y = 0; });
const pt = pool.acquire();
pt.x = 42;
pool.release(pt);
```

## Dependencies

`@ge/contracts` (workspace). No npm runtime deps. DOM-free — uses only `ES2022` built-ins (`Float32Array`, `Uint32Array`, `Uint8Array`).
