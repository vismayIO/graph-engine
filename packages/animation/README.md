# @ge/animation

DOM-free tween engine that drives `Float32Array` position buffers using d3-interpolate number interpolation and a cubic ease-in-out default. It implements the `AnimationEngine` contract from `@ge/contracts`.

## Install

```jsonc
{ "dependencies": { "@ge/animation": "workspace:*" } }
```

## Exports

| Export | Signature | Description |
|--------|-----------|-------------|
| `TweenAnimationEngine` | `class TweenAnimationEngine implements AnimationEngine` | Allocation-free per-frame tween engine that mutates `Float32Array` targets in place. |

### `TweenAnimationEngine` public API

| Member | Signature | Description |
|--------|-----------|-------------|
| `tween` | `(target: Float32Array, to: Float32Array, durationMs: number, ease?: (t: number) => number): TweenHandle` | Registers a tween; copies start values from `target` immediately. Returns an opaque `TweenHandle`. |
| `tick` | `(nowMs: number): void` | Advances all active tweens to `nowMs`; removes completed tweens. Call once per animation frame. |
| `cancel` | `(h: TweenHandle): void` | Cancels an in-flight tween by handle, leaving `target` at its current interpolated position. |
| `isActive` | `(): boolean` | Returns `true` when at least one tween is still in progress. |

`TweenHandle` (from `@ge/contracts`): `{ readonly id: number }` — opaque handle returned by `tween()`.

## Usage

```ts
import { TweenAnimationEngine } from '@ge/animation';

const engine = new TweenAnimationEngine();

// Float32Array holding [x, y] of a node
const position = new Float32Array([0, 0]);
const target   = new Float32Array([100, 200]);

const handle = engine.tween(position, target, 300 /* ms */);

function frame(nowMs: number) {
  engine.tick(nowMs);
  // position[0] and position[1] are now updated in place
  if (engine.isActive()) {
    requestAnimationFrame(frame);
  }
}
requestAnimationFrame(frame);

// Cancel early if needed
engine.cancel(handle);
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store` — npm: `d3-interpolate ^3.0.1`, `d3-scale ^4.0.2`.

> DOM-free: no DOM API is used; `requestAnimationFrame` in the example above is caller-supplied. Safe in Node/Worker environments.
