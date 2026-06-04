# @ge/contracts

Zero-dependency shared interfaces and flag constants that form the dependency-injection surface for every swappable module in graph-engine. All types are DOM-free.

## Install

```jsonc
{ "dependencies": { "@ge/contracts": "workspace:*" } }
```

## Exports

### Types from `shared-types`

| Export | Signature / Shape | Description |
|---|---|---|
| `Viewport` | `{ tx, ty, scale, width, height: number }` | Camera/viewport state — single source of truth shared by all layers. |
| `NodeArrays` | `{ x, y, radius: Float32Array; id, parentIdx: Uint32Array; depth, lodLevel, flags: Uint8Array; count: number }` | Struct-of-Arrays node store; `count` is the live node count. |
| `EdgeArrays` | `{ source, target: Uint32Array; stroke: Uint8Array; count: number }` | Struct-of-Arrays edge store. |
| `HierarchyInput` | `{ count: number; parentIndex: Int32Array; ids?: Uint32Array }` | DOM-free hierarchy description consumed by a `LayoutEngine`. |
| `TweenHandle` | `{ readonly id: number }` | Opaque handle to an in-flight tween. |
| `PointerKind` | `'down' \| 'move' \| 'up' \| 'wheel'` | Union of pointer event types. |
| `PointerLikeEvent` | `{ readonly type, x, y, buttons: …; readonly deltaY?: number }` | DOM-free pointer struct so no interface package depends on the DOM lib. |
| `Behavior` | `{ readonly name: string }` | Named interaction behavior marker. |

### Interface types

| Export | Key methods / fields | Description |
|---|---|---|
| `LayoutEngine` | `layout(data: HierarchyInput): LayoutResult` | Computes node/edge positions from a hierarchy description. |
| `LayoutResult` | `positions: Float32Array; edgeIndex: Uint32Array; radius?: number` | Output of a `LayoutEngine.layout()` call. |
| `SpatialIndex` | `build`, `queryRect`, `queryCircle`, `remove` | Accelerated spatial lookup over a `NodeArrays` store. |
| `AnimationEngine` | `tween`, `tick`, `cancel`, `isActive` | Drives Float32Array tweens; must be ticked each frame. |
| `Culler` | `cull(nodes, viewport, out): Uint8Array` | Writes per-node visibility (1/0) into a caller-supplied buffer. |
| `GeometryLOD` | `lodLevel: Uint8Array; simplify(level)` | Per-node detail tier; 0 = full detail. |
| `InteractionEngine` | `handlePointer`, `hitTest`, `setBehaviors` | Routes pointer events and performs SpatialIndex-backed hit tests. |

### Flag constants from `flags`

| Export | Value | Description |
|---|---|---|
| `FLAG_PRIORITY` | `0x01` | High-degree / priority label — used by label LOD. |
| `FLAG_PINNED` | `0x02` | Position fixed by a drag; layout must not move this node. |
| `FLAG_COLLAPSED` | `0x04` | Node's subtree is collapsed; node itself stays visible. |
| `FLAG_HIDDEN` | `0x08` | Hidden because an ancestor is collapsed; skip render and hit-test. |

## Usage

```ts
import type {
  NodeArrays,
  Viewport,
  LayoutEngine,
  HierarchyInput,
} from '@ge/contracts';
import { FLAG_COLLAPSED, FLAG_HIDDEN } from '@ge/contracts';

// Check whether a node should be skipped during rendering
function isVisible(nodes: NodeArrays, i: number): boolean {
  return (nodes.flags[i] & FLAG_HIDDEN) === 0;
}

// Implement a concrete layout engine against the interface
class MyLayout implements LayoutEngine {
  layout(data: HierarchyInput) {
    const positions = new Float32Array(data.count * 2);
    // ... position computation ...
    return { positions, edgeIndex: new Uint32Array(0) };
  }
}
```

## Dependencies

No runtime dependencies. Dev-only: `typescript@5.9.2`, `tsup@^8.5.0`. This package is DOM-free.
