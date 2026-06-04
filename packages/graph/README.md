# @ge/graph

The **framework-agnostic public API** for the graph engine. Mount a high-performance,
canvas-rendered **radial dendrogram** into any DOM element and drive it with plain
imperative methods + events — no React/Vue/framework dependency.

Built on the engine packages (`@ge/layout-d3`, `@ge/renderer-canvas`, `@ge/animation`,
`@ge/interaction`, …). You only need this package for the common case.

What you get out of the box:

- Radial-dendrogram layout that **grows with node count** so nodes never overlap.
- **Per-node drag** — drag a node, it stays pinned where you drop it.
- **Expand / collapse** of a node's **whole subtree** (recursive), with automatic
  **re-layout** and **animation**.
- **Constant-size, always-crisp labels** at any zoom.
- Pan / zoom / hover / select.

---

## Install

Workspace package (monorepo): add to your app's `package.json`

```jsonc
{ "dependencies": { "@ge/graph": "workspace:*" } }
```

```ts
import { GraphController } from '@ge/graph';
```

---

## Quick start

```ts
import { GraphController } from '@ge/graph';

// A hierarchy as a flat parent-index array: parentIndex[i] = parent of node i, -1 = root.
const parentIndex = [-1, 0, 0, 0, 1, 1, 3];

const container = document.getElementById('app')!; // any sized HTMLElement
const graph = new GraphController(
  container,
  { parentIndex, names: ['root', 'a', 'b', 'c', 'a1', 'a2', 'c1'] },
  { nodeSpacing: 16 },
);

graph.on('collapse', ({ id }) => console.log('collapsed', id));
graph.on('nodedrag', ({ id, x, y }) => console.log('moved', id, x, y));

// imperative control
graph.collapse(0);   // collapse the root's subtree
graph.expand(0);
graph.moveNode(3, 120, -40);
graph.fit();

// when you unmount
graph.destroy();
```

**Default gestures** (all built in): double-click a node = collapse/expand its subtree ·
drag a node = move + pin it · click a node = select · drag the background = pan ·
mouse wheel = zoom.

> **Node id = the node's index** in the `parentIndex` array. `names` is purely for display.

---

## Constructor

```ts
new GraphController(container: HTMLElement, data: GraphData, opts?: GraphControllerOptions)
```

### `GraphData`

```ts
interface GraphData {
  parentIndex: ArrayLike<number>; // parentIndex[i] = parent index, or -1 for a root
  names?: readonly string[];      // optional labels; defaults to "root" / "n<i>"
}
```

Have a nested tree instead? Flatten it to `parentIndex` first:

```ts
function toParentIndex(root: { children?: any[] }) {
  const parentIndex: number[] = [];
  const names: string[] = [];
  (function walk(node: any, parent: number) {
    const id = parentIndex.length;
    parentIndex.push(parent);
    names.push(node.name ?? `n${id}`);
    for (const c of node.children ?? []) walk(c, id);
  })(root, -1);
  return { parentIndex, names };
}
```

### `GraphControllerOptions`

| option | type | default | meaning |
|--------|------|---------|---------|
| `nodeSpacing` | `number` | `16` | world-space gap between adjacent leaves. The layout radius is derived from this so leaves never overlap; bigger = more spread out. |
| `animateMs` | `number` | `320` | collapse/expand re-layout animation duration (ms). |
| `fontSize` | `number` | `12` | constant on-screen label size (CSS px). |
| `trigger` | `'dblclick' \| 'click'` | `'dblclick'` | gesture that toggles collapse/expand. |

---

## Methods

| method | description |
|--------|-------------|
| `collapse(id: number): void` | Collapse node `id`'s entire subtree (recursive). Animates + re-layouts. No-op on a leaf or already-collapsed node. |
| `expand(id: number): void` | Expand a collapsed node. Animates + re-layouts. |
| `toggle(id: number): void` | Collapse if expanded, expand if collapsed. |
| `isCollapsed(id: number): boolean` | Whether node `id` is currently collapsed. |
| `moveNode(id: number, x: number, y: number): void` | Move a node to a world position and **pin** it (re-layout won't move it). |
| `pin(id: number): void` / `unpin(id: number): void` | Pin/unpin at the node's current position. Unpinned nodes return to layout positions on the next re-layout. |
| `fit(): void` | Reset zoom/pan so the whole graph fits the container. |
| `on(event, fn): () => void` | Subscribe; returns an unsubscribe function. |
| `off(event, fn): void` | Unsubscribe. |
| `destroy(): void` | Stop the render loop, remove DOM listeners + canvases. Call on unmount. |

Concurrency: collapse/expand is guarded — calls while an animation is running are ignored.

---

## Events

Subscribe with `graph.on(name, handler)`. `on` returns an unsubscribe function; you can
also type the payload: `graph.on<{ id: number }>('collapse', …)`.

| event | payload | when |
|-------|---------|------|
| `ready` | `{ count: number }` | after first mount/layout |
| `collapse` | `{ id: number }` | a node's subtree collapsed (after animation) |
| `expand` | `{ id: number }` | a node's subtree expanded (after animation) |
| `nodedrag` | `{ id: number; x: number; y: number }` | a node finished a drag |
| `select` | `{ ids: number[] }` | selection changed (click) |
| `hover` | `{ id: number; name: string } \| null` | hovered node changed (`null` = nothing) |
| `change` | `undefined` | any state change (collapse/expand/move) settled |

```ts
const offHover = graph.on<{ id: number; name: string } | null>('hover', (p) => {
  tooltip.style.display = p ? 'block' : 'none';
  if (p) tooltip.textContent = p.name;
});
// later
offHover();
```

---

## Framework integration

The controller is plain TS — wrap it the same way everywhere.

### Vanilla

```ts
const graph = new GraphController(document.getElementById('app')!, { parentIndex });
window.addEventListener('beforeunload', () => graph.destroy());
```

### React

```tsx
import { useEffect, useRef } from 'react';
import { GraphController } from '@ge/graph';

function Graph({ parentIndex, names }: { parentIndex: number[]; names?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = new GraphController(ref.current!, { parentIndex, names });
    g.on('select', ({ ids }) => console.log(ids));
    return () => g.destroy(); // cleanup on unmount
  }, [parentIndex, names]);
  return <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%' }} />;
}
```

### Vue 3

```vue
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { GraphController } from '@ge/graph';
const el = ref<HTMLElement>();
let g: GraphController | undefined;
onMounted(() => { g = new GraphController(el.value!, { parentIndex: props.parentIndex }); });
onBeforeUnmount(() => g?.destroy());
</script>
<template><div ref="el" style="position:relative;width:100%;height:100%"></div></template>
```

> The container should be sized (give it width/height) and is made `position: relative`
> automatically so the layered canvases stack inside it.

---

## Advanced: headless model (`GraphModel`)

`GraphModel` is the DOM-free core (no rendering). Use it to compute the visible/pruned
hierarchy yourself, or to unit-test collapse logic.

```ts
import { GraphModel } from '@ge/graph';

const m = new GraphModel({ parentIndex: [-1, 0, 0, 1, 1] });
m.collapse(1);
m.visibleIndices();          // [0, 1, 2]  (node 1's children hidden; node 1 stays)
m.computeHidden();           // Uint8Array — 1 where a node is hidden by a collapsed ancestor
const { input, globalOf } = m.prunedHierarchy(); // re-indexed visible tree for a LayoutEngine
m.isCollapsed(1);            // true
```

| member | description |
|--------|-------------|
| `count`, `parentIndex`, `names` | the hierarchy |
| `collapsed: Set<number>` | currently collapsed node indices |
| `pinned: Map<number,[x,y]>` | pinned positions |
| `toggle/collapse/expand(i)` | mutate collapsed state (`toggle` returns `'collapse'\|'expand'\|'noop'`) |
| `computeHidden(out?)` | `Uint8Array`: `1` if any ancestor is collapsed |
| `visibleIndices()` | `number[]` of visible node indices |
| `prunedHierarchy()` | `{ input: HierarchyInput; globalOf: Uint32Array }` — visible tree re-indexed for the layout |
| `nearestVisibleAncestor(i, hidden)` | the on-screen ancestor a hidden node collapses toward |

## `EventEmitter`

A tiny standalone emitter (`on`/`off`/`emit`/`clear`) — exported for reuse if you build
your own controller on the lower-level packages.

---

## Composing the lower-level engine yourself

`GraphController` wires these packages; use them directly for custom renderers/domains.
See the root `README.md` for the package map. Key entry points:

```ts
import { RadialClusterLayout } from '@ge/layout-d3';     // hierarchy → positions (+ radius)
import { TypedGeometryStore } from '@ge/geometry-store';  // SoA typed-array node/edge store
import { CanvasRenderer } from '@ge/renderer-canvas';     // Canvas2D renderer (Renderer iface)
import { QuadtreeIndex } from '@ge/spatial-index';        // O(log n) hit-testing
import { Camera, InputController } from '@ge/viewport';   // pan/zoom
import { TweenAnimationEngine } from '@ge/animation';     // position tweens
import { buildEdgeBatch, buildLabelBatch } from '@ge/domain-radial';
```
