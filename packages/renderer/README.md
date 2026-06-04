# @ge/renderer

Defines the abstract `Renderer` interface and the declarative `DrawList` command protocol — the load-bearing boundary that decouples graph-engine core from any concrete rendering backend (Canvas 2D, WebGL, etc.). DOM-free: no DOM types are referenced.

## Install

```jsonc
{ "dependencies": { "@ge/renderer": "workspace:*" } }
```

## Exports

### Types

| Export | Signature | Description |
|--------|-----------|-------------|
| `ShapeKind` | `'circle' \| 'rect'` | Discriminant for the kind of shape in a `ShapeBatch`. |
| `BatchKind` | `'shape' \| 'edge' \| 'label'` | Discriminant for exhaustive dispatch over a `Batch`. |
| `ShapeBatch` | `interface ShapeBatch` | Typed-array batch of circle or rect shapes with per-shape positions, radii, and packed RGBA fill. |
| `EdgeBatch` | `interface EdgeBatch` | Typed-array batch of cubic-bezier edges; 8 floats/edge `[sx,sy,c1x,c1y,c2x,c2y,tx,ty]` with per-edge packed RGBA. |
| `LabelBatch` | `interface LabelBatch` | Typed-array batch of glyph-atlas labels with per-glyph positions, angles, indices, offsets, and advances. |
| `Batch` | `ShapeBatch \| EdgeBatch \| LabelBatch` | Discriminated union of all batch types for exhaustive dispatch. |
| `DrawList` | `interface DrawList` | Top-level declarative command list containing `shapes`, `edges`, and `labels` batch arrays. |
| `LayerId` | `'background' \| 'grid' \| 'data' \| 'label' \| 'interaction'` | Named render layer passed to each `Renderer` call. |
| `Renderer` | `interface Renderer` | Backend-agnostic renderer interface: `render`, `clear`, and `resize`. |

### Functions

| Export | Signature | Description |
|--------|-----------|-------------|
| `batchesOf` | `(list: DrawList) => Batch[]` | Flattens a `DrawList` into a single `Batch[]` for exhaustive dispatch; allocates, not for the per-frame hot path. |

## Usage

```ts
import type { Renderer, DrawList, LayerId } from '@ge/renderer';
import { batchesOf } from '@ge/renderer';

// Implement the abstract backend boundary
class NoopRenderer implements Renderer {
  render(layer: LayerId, drawList: DrawList): void {
    for (const batch of batchesOf(drawList)) {
      console.log(batch.kind, batch.count);
    }
  }
  clear(_layer: LayerId): void {}
  resize(_w: number, _h: number, _dpr: number): void {}
}
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store`. Dev: `tsup ^8.5.0`, `typescript 5.9.2`.
