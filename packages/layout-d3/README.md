# @ge/layout-d3

Radial cluster layout for graph-engine, backed by `d3-hierarchy`. Places all leaves at the same
radius (true dendrogram) and auto-sizes the radius so adjacent leaves never overlap.

## Install

```jsonc
{ "dependencies": { "@ge/layout-d3": "workspace:*" } }
```

## Exports

| Export | Kind | Signature | Description |
|---|---|---|---|
| `RadialClusterLayout` | class | `new RadialClusterLayout(opts?: number \| RadialLayoutOptions)` | Implements `LayoutEngine`; runs d3 cluster layout and returns Cartesian positions + edge index. |
| `RadialLayoutOptions` | interface | `{ outerRadius?, nodeSpacing?, minRadius? }` | Configuration bag for `RadialClusterLayout`. |
| `radialTransform` | function | `(angle: number, radius: number): [number, number]` | Converts d3 polar output (angle, depth) to Cartesian `[x, y]`. |

### `RadialLayoutOptions` fields

| Field | Type | Default | Description |
|---|---|---|---|
| `outerRadius` | `number` | auto | Explicit outer radius (world units); overrides auto-sizing. |
| `nodeSpacing` | `number` | `18` | Target arc distance between adjacent leaf centres; drives auto-radius. Set to `≥ 2×leafRadius + gap` for non-overlap. |
| `minRadius` | `number` | `120` | Floor for the auto-computed radius so small trees stay readable. |

### `LayoutResult` shape (from `@ge/contracts`)

`layout()` returns `{ positions: Float32Array, edgeIndex: Uint32Array, radius: number }`.  
`positions` is interleaved `x, y` per node (index order); `edgeIndex` is interleaved `parent, child`
per non-root node.

## Usage

```ts
import { RadialClusterLayout } from '@ge/layout-d3';
import type { HierarchyInput } from '@ge/contracts';

const input: HierarchyInput = {
  count: 5,
  parentIndex: new Int32Array([-1, 0, 0, 1, 1]), // node 0 is root
};

// Auto-sized radius
const layout = new RadialClusterLayout({ nodeSpacing: 24, minRadius: 150 });
const { positions, edgeIndex, radius } = layout.layout(input);
// positions[0], positions[1] => x, y of node 0 (root, centre)
// radius => outer radius used (for camera fit)

// Fixed radius (back-compat shorthand)
const fixed = new RadialClusterLayout(300);
```

## Dependencies

Workspace: `@ge/contracts: workspace:*` — npm: `d3-hierarchy: ^3.1.2`

DOM-free — pure math, no browser APIs required.
