# @ge/viewport

Camera state (`tx`, `ty`, `scale`), frustum culling, and a DOM-free pointer/wheel input controller for the graph-engine render pipeline.

## Install

```jsonc
{ "dependencies": { "@ge/viewport": "workspace:*" } }
```

## Exports

| Export | Signature | Description |
|---|---|---|
| `Camera` | `class Camera` | Mutable camera holding `tx`, `ty`, `scale`, `width`, `height`. Provides pan/zoom helpers and coordinate conversion. |
| `Camera#pan` | `pan(dx: number, dy: number): void` | Translates the camera by `(dx, dy)` screen pixels. |
| `Camera#zoom` | `zoom(factor: number, cx: number, cy: number): void` | Scales about screen point `(cx, cy)`, keeping the world point under the cursor fixed. |
| `Camera#toViewport` | `toViewport(): Viewport` | Returns a `Viewport` snapshot of current state. |
| `Camera#worldToScreen` | `worldToScreen(x: number, y: number): [number, number]` | Converts world coordinates to screen coordinates. |
| `Camera#screenToWorld` | `screenToWorld(sx: number, sy: number): [number, number]` | Converts screen coordinates to world coordinates. |
| `CartesianCuller` | `class CartesianCuller implements Culler` | Writes `1`/`0` visibility flags for each node based on viewport bounds + 64 px margin. |
| `CartesianCuller#cull` | `cull(nodes: NodeArrays, viewport: Viewport, out: Uint8Array): Uint8Array` | Fills `out` in-place and returns it; expects `out.length >= nodes.count`. |
| `PolarCuller` | `class PolarCuller implements Culler` | Interface stub for polar layouts — all methods throw `NotImplemented` until wired. |
| `InputController` | `class InputController` | DOM-free drag/wheel state machine; maps `PointerLikeEvent` values onto `Camera` mutations. |
| `InputController#apply` | `apply(event: PointerLikeEvent, camera: Camera): void` | Applies one pointer event (`down`/`move`/`up`/`wheel`) to the given camera. |

All types (`Viewport`, `NodeArrays`, `PointerLikeEvent`, `Culler`) come from `@ge/contracts`.

## Usage

```ts
import { Camera, CartesianCuller, InputController } from '@ge/viewport';
import type { PointerLikeEvent } from '@ge/contracts';

const camera = new Camera(800, 600);
const culler = new CartesianCuller();
const input = new InputController();

// Bridge a native PointerEvent to the input controller:
canvas.addEventListener('pointermove', (e) => {
  const ev: PointerLikeEvent = {
    type: 'move',
    x: e.clientX,
    y: e.clientY,
    buttons: e.buttons,
  };
  input.apply(ev, camera);
});

canvas.addEventListener('wheel', (e) => {
  const ev: PointerLikeEvent = {
    type: 'wheel',
    x: e.clientX,
    y: e.clientY,
    buttons: 0,
    deltaY: e.deltaY,
  };
  input.apply(ev, camera);
});

// Each frame — cull nodes against the current viewport:
const viewport = camera.toViewport();
const visibility = new Uint8Array(nodes.count);
culler.cull(nodes, viewport, visibility);
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store`. Dev: `tsup`, `typescript`.

> DOM-free: `Camera`, `CartesianCuller`, and `InputController` contain no DOM calls. The application layer is responsible for bridging native events to `InputController#apply`.
