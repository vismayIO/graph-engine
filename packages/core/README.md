# @ge/core

Engine loop, dependency-injection context, extension registry, scene-graph dirty tracking, and frame scheduler for the graph-engine runtime. DOM-free — no `requestAnimationFrame` or browser APIs are called here.

## Install

```jsonc
{ "dependencies": { "@ge/core": "workspace:*" } }
```

## Exports

| Export | Kind | Signature / shape | Description |
|---|---|---|---|
| `Engine` | class | `new Engine(context: EngineContext)` | Wire-only frame driver. Runs cull → LOD → queue → render for every dirty layer. |
| `Engine#context` | field | `readonly EngineContext` | The injected bag-of-services for this engine instance. |
| `Engine#sceneGraph` | field | `readonly SceneGraph` | Scene-graph owned by this engine; callers mark layers dirty here. |
| `Engine#frame()` | method | `frame(): void` | Drive a single frame; clears dirty flags after rendering. |
| `SceneGraph` | class | `new SceneGraph()` | Tracks per-layer dirty state across five fixed layers: `background`, `grid`, `data`, `label`, `interaction`. |
| `SceneGraph#markDirty` | method | `markDirty(layer: LayerId): void` | Mark a layer as needing re-render. |
| `SceneGraph#isDirty` | method | `isDirty(layer: LayerId): boolean` | Query whether a layer is currently dirty. |
| `SceneGraph#clearDirty` | method | `clearDirty(layer: LayerId): void` | Clear the dirty flag for a layer (called by `Engine#frame` automatically). |
| `SceneGraph#eachDirtyLayer` | method | `eachDirtyLayer(cb: (layer: LayerId) => void): void` | Iterate every currently-dirty layer. |
| `FrameScheduler` | class | `new FrameScheduler(now: () => number)` | DOM-free frame budget enforcement. Inject a `now` function for time measurement. |
| `FrameScheduler#runFrame` | method | `runFrame(nowMs: number, fn: () => void): number` | Run `fn` and return elapsed ms for the frame. |
| `FrameScheduler#chunk` | method | `chunk(items: number, perFrameBudgetMs: number, work: (start: number, end: number) => void): void` | Slice a large batch of work across frames to stay within a per-frame budget. |
| `FrameScheduler#lastFrameTime` | getter | `get lastFrameTime(): number` | Elapsed ms of the last completed frame (0 before the first frame). |
| `register` | function | `register(category: string, type: string, Ctor: new (...args: any[]) => unknown): void` | Register an extension constructor in the global registry under `category/type`. |
| `get` | function | `get(category: string, type: string): (new (...args: any[]) => unknown) \| undefined` | Resolve a previously-registered constructor by `category/type`. |
| `EngineContext` | interface (type) | See fields below | Single bag-of-services passed between engine subsystems; all members are contract interfaces. |
| `EngineContext#store` | field | `TypedGeometryStore` | SoA geometry store. |
| `EngineContext#viewport` | field | `Viewport` | Current viewport (position, scale). |
| `EngineContext#renderer` | field | `Renderer` | Layer renderer. |
| `EngineContext#spatialIndex` | field | `SpatialIndex` | Spatial query index. |
| `EngineContext#layout` | field | `LayoutEngine` | Layout computation engine. |
| `EngineContext#animation` | field | `AnimationEngine` | Animation tick engine. |
| `EngineContext#culler` | field | `Culler` | Viewport culler. |
| `EngineContext#interaction` | field | `InteractionEngine` | Interaction engine (AC-16b: always the interface, never a concrete class). |

## Usage

```ts
import { Engine, SceneGraph, FrameScheduler, register, get } from '@ge/core';
import type { EngineContext } from '@ge/core';

// 1. Register an extension before wiring up the engine.
register('renderer', 'canvas2d', CanvasRenderer);

// 2. Build the context from contract-interface implementations.
const ctx: EngineContext = {
  store, viewport, renderer, spatialIndex, layout, animation, culler, interaction,
};

// 3. Create the engine and schedule frames from the outside.
const engine = new Engine(ctx);
const scheduler = new FrameScheduler(() => performance.now());

function loop(nowMs: number) {
  engine.sceneGraph.markDirty('data');
  scheduler.runFrame(nowMs, () => engine.frame());
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store`, `@ge/renderer`. Dev: `tsup`, `typescript`.
