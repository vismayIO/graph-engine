# Architecture

`graph-engine` is a canvas-first, high-performance visualization engine built as a set of
small, independently replaceable packages. This document explains the design — the
boundaries, the data flow, and how the headline behaviors work — so you can extend it
confidently. For *using* the public API, see [`packages/graph/README.md`](../packages/graph/README.md).

## Design principles

1. **Replaceable renderer behind a declarative boundary.** Core/domain/interaction code
   emits a `DrawList` (typed-array command batches) — never raw canvas calls. The Canvas2D
   backend is the *only* code that touches `CanvasRenderingContext2D`. A WebGL backend can
   drop in without touching anything upstream. (Rule 1)
2. **Layered scene graph.** Five independent canvas layers: Background, Grid, Data, Label,
   Interaction. (Rule 2)
3. **Cull, LOD, and frame budget.** Off-screen elements aren't drawn; labels use level-of-
   detail; work targets the 16.6 ms frame budget. (Rules 3, 5, 9, 10)
4. **Spatial index, never a linear scan.** Hover/click/drag go through an O(log n) index.
   (Rule 4)
5. **Zero per-frame allocation.** Struct-of-Arrays typed arrays + object pools on the hot
   path. (Rules 6, 8)
6. **Heavy work off the main thread.** Layout/preprocessing can run in a worker with
   zero-copy transfer. (Rule 11)
7. **Dependency inversion.** Every swappable module is an interface in `@ge/contracts`;
   concrete impls register through a registry. No module imports a sibling's concrete code.

## Package dependency graph

```
contracts ─┬─► geometry-store ─┬─► renderer ─┬─► renderer-canvas ───┐
 (interfaces│                  │  (DrawList)  └─► renderer-webgl-stub ┤
  + flags)  │                  │                                     ├─► graph (public API)
            ├─► layout-d3 ──────► layout-worker                       │
            ├─► viewport ──► spatial-index                            │
            ├─► animation                                            │
            ├─► core ──► interaction                                 │
            └─► domain-radial ──────────────────────────────────────┘
```

- `@ge/contracts` is zero-dep and holds **all** swappable interfaces (`LayoutEngine`,
  `SpatialIndex`, `AnimationEngine`, `Culler`, `GeometryLOD`, `InteractionEngine`,
  `Renderer`-adjacent shared types) + flag bits. Nothing else owns an abstraction.
- `@ge/renderer` owns **only** `Renderer` + `DrawList`. It is the boundary, not a hub.
- `@ge/graph` is the only package that depends on everything — it composes the public API.

## The DrawList boundary (the load-bearing decision)

`DrawList` is a declarative, discriminated union of typed-array batches:

```ts
type Batch = ShapeBatch | EdgeBatch | LabelBatch;       // discriminated by `kind`
interface DrawList { shapes: ShapeBatch[]; edges: EdgeBatch[]; labels: LabelBatch[] }
interface Renderer { render(layer, drawList, viewport): void; clear(layer): void; resize(...) }
```

Why it matters:

- **No immediate-mode leak.** No method exposes `beginPath`/`arc`/`moveTo`. The renderer
  receives *data*, not draw commands, so a retained-mode/batched WebGL backend consumes the
  identical `DrawList`.
- **Instance-friendly edges.** `EdgeBatch.controlPoints` is a uniform **8 floats/edge**
  (a 4-point cubic) — never a variable-length polyline — so edges map to GPU instancing.
- **Atlas-friendly labels.** `LabelBatch` carries glyph indices + offsets, **no `text`
  string** — so labels are GPU-uploadable.
- **Exhaustiveness.** Batch kinds are a discriminated union; the WebGL stub dispatches with a
  `never`-checked switch, so adding a batch kind without a backend mirror is a *compile error*.

This is gate-tested in `apps/bench` (the dual-backend POC): the same 500-node `DrawList`
renders through `CanvasRenderer` and a stub `WebGLRenderer`; `CanvasRenderingContext2D`
appears in zero files outside `@ge/renderer-canvas`.

## Data flow (one frame / one update)

```
hierarchy ──► @ge/layout-d3 RadialClusterLayout  ──► positions + radius (auto-sized: no overlap)
          ──► @ge/geometry-store TypedGeometryStore (SoA: Float32 x/y/radius, Uint32 ids, Uint8 flags)
          ──► @ge/spatial-index QuadtreeIndex.build           (hit-testing)
   per frame:
          ──► @ge/viewport Camera → Culler writes visible[]    (Rule 3)
          ──► LOD picks label set; @ge/domain-radial builds EdgeBatch/LabelBatch
          ──► @ge/renderer DrawList ──► @ge/renderer-canvas CanvasRenderer (per layer)
   interaction:
          pointer ──► QuadtreeIndex.queryCircle (O(log n)) ──► behaviors ──► dirty layer only
```

- **Auto-radius layout:** `outerRadius = nodeSpacing · leafCount / 2π`, so the circle grows
  with node count and adjacent leaves never overlap (leaves are the densest ring).
- **Constant-size crisp labels:** the Canvas renderer draws labels in *device-identity*
  space at the glyph atlas's native (`fontSize·dpr`) size, positioned via the world→screen
  transform — text never scales/blurs with zoom.

## Collapse / expand / drag / animation

Lives in `@ge/graph` (`GraphModel` + `GraphController`) on top of `@ge/interaction` behaviors:

- **GraphModel** (DOM-free) owns `parentIndex`, the `collapsed` set, and `pinned` positions.
  `computeHidden()` marks a node hidden if any ancestor is collapsed; `prunedHierarchy()`
  produces a re-indexed visible tree for the layout.
- **Collapse/expand**: toggle → re-layout the *pruned visible tree* (at the fixed initial
  radius) → `@ge/animation` tweens every visible node old→new and hidden descendants toward
  their visible ancestor → after the tween, hidden nodes get `FLAG_HIDDEN` (radius 0, skipped).
- **Drag**: `DragNodeBehavior` distinguishes drag from click by a 5px threshold; a dragged
  node is moved and `FLAG_PINNED` is set + its position stored in `pinned`, so the next
  re-layout restores it (the layout itself stays pure — the controller re-applies pins).
- **Gestures** (controller DOM layer): dblclick=toggle, drag node=move+pin, click=select,
  drag background=pan, wheel=zoom.

## Extension points

- **Renderer:** implement `Renderer` (consume `DrawList`); confine any backend-specific
  context to that one package.
- **Layout:** implement `LayoutEngine` from `@ge/contracts`.
- **Spatial index:** implement `SpatialIndex` (Quadtree default; Polar stub shows the seam).
- **Behavior:** implement `Behavior`; register via `@ge/core` `register(category, type, Ctor)`.
- **Domain:** build `EdgeBatch`/`LabelBatch` for a new chart type (see `@ge/domain-radial`).

## Performance model

- SoA typed arrays ≈ 24 KB / 1k nodes (≈10× smaller than arrays of objects), cache-friendly.
- Edges are the throughput bottleneck (bezier + state changes), so they're batched by stroke
  and shapes by fill color (one `fillStyle` per color run).
- Measured under 4× CPU throttle (low-end profile, `apps/bench`): per-frame **work** time
  p95 ≈ 4 ms @ 2k, ≈ 16 ms @ 10k; heap growth < 8% over 30 s. rAF cadence is vsync-bound and
  reported separately.

See design records in [`../.omc/specs/`](../.omc/specs) and [`../BUILD-STATUS.md`](../BUILD-STATUS.md).
