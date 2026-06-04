# @ge/renderer-webgl-stub

Adversarial WebGL POC backend that consumes the same `DrawList` as the Canvas2D renderer and proves every day-1 primitive is retained-mode and GPU-instanceable — without requiring a real GL context.

## Install

```jsonc
{ "dependencies": { "@ge/renderer-webgl-stub": "workspace:*" } }
```

## Exports

| Export | Kind | Signature | Description |
|--------|------|-----------|-------------|
| `WebGLRenderer` | class | `implements Renderer` | POC backend; records mock instanced draw calls and throws on non-instanceable input. |
| `WebGLRenderer#calls` | field | `readonly calls: DrawCallDescriptor[]` | Ordered log of mock draw calls emitted during the last `render()`. |
| `WebGLRenderer#glyphQuadCounts` | field | `readonly glyphQuadCounts: number[]` | Per-label-batch glyph quad count, in consumption order. |
| `WebGLRenderer#render` | method | `render(layer: LayerId, drawList: DrawList, viewport: Viewport): void` | Consume a `DrawList`; throws if any batch violates GPU-instanceability. |
| `WebGLRenderer#clear` | method | `clear(layer: LayerId): void` | Reset all recorded calls and quad counts. |
| `WebGLRenderer#resize` | method | `resize(w: number, h: number, dpr: number): void` | No-op stub for viewport resize. |
| `EDGE_STRIDE` | const | `const EDGE_STRIDE = 8` | Uniform floats-per-edge required by GPU instancing (4-point cubic). |
| `DrawCallDescriptor` | interface | `{ kind, instances, perInstanceColor }` | Shape of a single recorded mock draw call. |
| `GlyphAtlasStub` | class | — | Stub atlas: returns deterministic UV quads for a glyph index with no rasterization. |
| `GlyphAtlasStub#quad` | method | `quad(glyphIndex: number): GlyphQuad` | Return a mock `GlyphQuad` derived from the low byte of `glyphIndex`. |
| `GlyphQuad` | interface | `{ u0, v0, u1, v1, advance }` | Normalised UV rectangle + horizontal advance for one atlas glyph. |

## Usage

```ts
import { WebGLRenderer, EDGE_STRIDE } from '@ge/renderer-webgl-stub';
import type { DrawList } from '@ge/renderer';

const renderer = new WebGLRenderer();

// build a minimal draw list with one edge batch
const drawList: DrawList = {
  shapes: [],
  edges: [
    {
      kind: 'edge',
      count: 2,
      // 2 edges × 8 floats each (EDGE_STRIDE)
      controlPoints: new Float32Array(2 * EDGE_STRIDE),
      fill: new Uint32Array([0xff0000ff, 0x00ff00ff]),
    },
  ],
  labels: [],
};

renderer.render('main', drawList, { x: 0, y: 0, width: 800, height: 600, zoom: 1 });

console.log(renderer.calls);
// [{ kind: 'edge', instances: 2, perInstanceColor: true }]
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/renderer`. Dev: `tsup ^8.5.0`, `typescript 5.9.2`. No DOM APIs — fully DOM-free.
