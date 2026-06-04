# @ge/domain-radial

Radial dendrogram domain helpers: builds GPU-ready edge and label batches from
struct-of-arrays node/edge data, and registers the polar spatial-index and
culler extensions into the core registry.

## Install

```jsonc
{ "dependencies": { "@ge/domain-radial": "workspace:*" } }
```

## Exports

| Export | Kind | Signature | Description |
|--------|------|-----------|-------------|
| `buildEdgeBatch` | function | `(nodes: NodeArrays, edges: EdgeArrays, strokeId?: number) => EdgeBatch` | Produces an `EdgeBatch` whose `controlPoints` encodes the 4-point cubic-radial bezier form (8 floats per edge). |
| `buildLabelBatch` | function | `(nodes: NodeArrays, opts: LabelBatchOpts) => LabelBatch` | Produces a `LabelBatch` with LOD-filtered label visibility and caller-supplied glyph index runs. |
| `LabelBatchOpts` | interface | `{ scale: number; glyphLookup: (nodeId: number) => Uint16Array }` | Options for `buildLabelBatch`: viewport scale and a glyph-index lookup function. |
| `registerPolarExtensions` | function | `() => void` | Idempotently registers the `PolarIndex` and `PolarCuller` stubs into the core extension registry. |

## Usage

```ts
import {
  buildEdgeBatch,
  buildLabelBatch,
  registerPolarExtensions,
  type LabelBatchOpts,
} from '@ge/domain-radial';
import type { NodeArrays, EdgeArrays } from '@ge/contracts';

// Once at app startup, before constructing the Engine
registerPolarExtensions();

// After a radial layout pass (nodes already in Cartesian space)
const nodes: NodeArrays = /* ... */;
const edges: EdgeArrays = /* ... */;

const edgeBatch = buildEdgeBatch(nodes, edges, /* strokeId */ 0);
// edgeBatch.controlPoints: Float32Array of length edges.count * 8

const opts: LabelBatchOpts = {
  scale: 1.5,
  glyphLookup: (nodeId) => myFont.glyphsForId(nodeId),
};
const labelBatch = buildLabelBatch(nodes, opts);
// labelBatch.count: number of LOD-visible labels
```

## Dependencies

Workspace: `@ge/animation`, `@ge/contracts`, `@ge/core`, `@ge/layout-d3`,
`@ge/renderer`, `@ge/spatial-index`, `@ge/viewport` — npm: `d3-shape ^3.2.0`.

**DOM-free** (`lib: ["ES2022"]` only — safe for worker and server contexts).
