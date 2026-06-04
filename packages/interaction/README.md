# @ge/interaction

Pointer hit-testing engine and pluggable interaction behaviors (Hover, Select, CollapseExpand, DragNode) for the graph-engine render pipeline.

## Install

```jsonc
{ "dependencies": { "@ge/interaction": "workspace:*" } }
```

## Exports

| Export | Signature | Description |
|---|---|---|
| `PointerInteractionEngine` | `class PointerInteractionEngine implements InteractionEngine` | Core engine: O(log n) hit-testing via `SpatialIndex.queryCircle`, routes pointer events to registered `Behavior` instances, builds overlay `DrawList` fragments. |
| `HoverBehavior` | `class HoverBehavior implements Behavior` | Tracks the currently hovered node index; fires `onEnter`/`onLeave` callbacks. |
| `SelectBehavior` | `class SelectBehavior implements Behavior` | Maintains a set of selected node indices; fires `onSelect`/`onDeselect` callbacks. |
| `CollapseExpandBehavior` | `class CollapseExpandBehavior implements Behavior` | Toggles a node's subtree collapsed state; supports `'dblclick'` (default) or `'click'` trigger. |
| `DragNodeBehavior` | `class DragNodeBehavior implements Behavior` | Single-node drag with a movement threshold; distinguishes a drag from a click. |

### `PointerInteractionEngine` public API

| Member | Type | Description |
|---|---|---|
| `constructor(spatial, scene?)` | `(SpatialIndex, SceneGraph?) => void` | Requires a spatial index; optional scene graph for dirty-marking. |
| `setBehaviors(behaviors)` | `(readonly Behavior[]) => void` | Replaces the active behavior list. |
| `hitTest(x, y)` | `(number, number) => number \| null` | Queries `SpatialIndex.queryCircle` and returns the nearest node index or `null`. |
| `handlePointer(event)` | `(PointerLikeEvent) => void` | Routes `move`/`down`/`up`/`wheel` events; updates hover + selection state. |
| `buildOverlayDrawList()` | `() => DrawList` | Returns a `DrawList` fragment with hover and selection highlight `ShapeBatch`es. |
| `hoverIdx` | `number \| null` (getter) | Currently hovered node index. |
| `selectedIndices` | `ReadonlySet<number>` (getter) | Currently selected node indices. |

### `HoverBehavior` public API

| Member | Type | Description |
|---|---|---|
| `name` | `'hover'` | Behavior identifier. |
| `hoveredIdx` | `number \| null` (getter) | Currently hovered node index. |
| `update(idx)` | `(number \| null) => void` | Called by the engine on `pointermove` with the hit result. |

### `SelectBehavior` public API

| Member | Type | Description |
|---|---|---|
| `name` | `'select'` | Behavior identifier. |
| `selectedIndices` | `ReadonlySet<number>` (getter) | All currently selected node indices. |
| `toggle(idx)` | `(number \| null) => void` | Adds or removes a node from the selection set. |
| `clear()` | `() => void` | Clears the full selection, firing `onDeselect` for each. |

### `CollapseExpandBehavior` public API

| Member | Type | Description |
|---|---|---|
| `name` | `'collapse-expand'` | Behavior identifier. |
| `trigger` | `'dblclick' \| 'click'` | Gesture that triggers a toggle (default `'dblclick'`). |
| `toggle(idx)` | `(number \| null) => void` | Invokes the `onToggle` callback for the given node index. |

### `DragNodeBehavior` public API

| Member | Type | Description |
|---|---|---|
| `name` | `'drag-node'` | Behavior identifier. |
| `begin(idx, wx, wy)` | `(number \| null, number, number) => void` | Starts tracking a potential drag at world position. |
| `move(wx, wy)` | `(number, number) => boolean` | Reports pointer movement; returns `true` once the threshold is crossed (host should skip pan). |
| `end()` | `() => { idx: number \| null; moved: boolean }` | Ends the drag; returns the dragged node and whether it actually moved. |
| `isDragging` | `boolean` (getter) | `true` while a drag is in progress past the threshold. |

## Usage

```ts
import {
  PointerInteractionEngine,
  HoverBehavior,
  SelectBehavior,
  DragNodeBehavior,
} from '@ge/interaction';

// spatialIndex: SpatialIndex from @ge/spatial-index
// sceneGraph:   SceneGraph  from @ge/core
const engine = new PointerInteractionEngine(spatialIndex, sceneGraph);

const hover  = new HoverBehavior({ onEnter: idx => console.log('hover', idx) });
const select = new SelectBehavior({ onSelect: idx => console.log('select', idx) });
const drag   = new DragNodeBehavior({ threshold: 5, onMove: (idx, wx, wy) => moveNode(idx, wx, wy) });

engine.setBehaviors([hover, select, drag]);

// Feed pointer events from the canvas
canvas.addEventListener('pointermove', e => engine.handlePointer({ type: 'move', x: e.offsetX, y: e.offsetY }));
canvas.addEventListener('pointerdown', e => {
  engine.handlePointer({ type: 'down', x: e.offsetX, y: e.offsetY });
  drag.begin(engine.hitTest(e.offsetX, e.offsetY), e.offsetX, e.offsetY);
});
canvas.addEventListener('pointerup', () => drag.end());

// In the render loop, read the overlay draw-list
const overlay = engine.buildOverlayDrawList();
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/core`, `@ge/renderer`, `@ge/spatial-index`, `@ge/viewport`. No DOM APIs used; DOM-free (canvas event wiring is the host's responsibility).
