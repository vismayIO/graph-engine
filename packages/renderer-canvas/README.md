# @ge/renderer-canvas

Canvas 2D backend for graph-engine. Sole owner of `CanvasRenderingContext2D` — renders shapes, edges, and constant-size crisp labels across five composited layers.

## Install

```jsonc
{ "dependencies": { "@ge/renderer-canvas": "workspace:*" } }
```

## Exports

| Export | Kind | Signature / Description |
|---|---|---|
| `CanvasRenderer` | `class` | `new CanvasRenderer(width, height, dpr?, factory?, fontSize?, fontFamily?)` — implements `Renderer`; orchestrates all five layers, glyph atlas, and edge cache. |
| `LayerCanvas` | `class` | `new LayerCanvas(layerId, width, height, factory?)` — wraps one `HTMLCanvasElement` + lazy `CanvasRenderingContext2D` for a single `LayerId`. |
| `CanvasFactory` | `type` | `(width: number, height: number) => HTMLCanvasElement` — optional factory passed to `CanvasRenderer`/`LayerCanvas` to construct canvases without `document`. |
| `GlyphAtlas` | `class` | `new GlyphAtlas(fontSize?, fontFamily?, dpr?)` — offscreen glyph atlas; packs codepoint bitmaps rasterised at `fontSize * dpr` device px for crisp, constant-size label rendering. |

### `CanvasRenderer` public API

| Member | Description |
|---|---|
| `render(layer, drawList, viewport)` | Paint one layer's `DrawList` with the given `Viewport` transform. |
| `clear(layer)` | Clear a layer's canvas (also invalidates the background bitmap cache). |
| `resize(width, height, dpr)` | Resize all layer canvases and invalidate the background cache. |
| `canvasFor(layer)` | Return the `HTMLCanvasElement` for a layer (for DOM insertion). |
| `glyphAtlas` (getter) | Expose the `GlyphAtlas` for pre-registering codepoints. |

### `LayerCanvas` public API

| Member | Description |
|---|---|
| `layerId` | The `LayerId` this canvas belongs to. |
| `canvas` | The underlying `HTMLCanvasElement`. |
| `ctx` (getter) | Lazily acquired `CanvasRenderingContext2D`; `null` outside a browser. |
| `resize(width, height, dpr)` | Resize the canvas and reset the cached context. |
| `clear()` | Clear the canvas to transparent. |

### `GlyphAtlas` public API

| Member | Description |
|---|---|
| `cssFontSize` (getter) | CSS px size labels render at (constant across all zoom levels). |
| `registerCodepoint(codepoint)` | Register a unicode codepoint; returns its glyph index. Idempotent. |
| `registerString(text)` | Register every codepoint in a string; returns a `Uint16Array` of glyph indices. |
| `advance(glyphIdx)` | Device-px x-advance for a glyph index. |
| `drawGlyph(ctx, glyphIdx, x, y)` | Blit one glyph from the atlas onto `ctx` at device-pixel position; returns x-advance. |
| `atlasTexture` (getter) | The raw atlas `HTMLCanvasElement` (for alternative renderers / debugging). |

## Usage

```ts
import { CanvasRenderer } from '@ge/renderer-canvas';
import type { DrawList, LayerId } from '@ge/renderer';
import type { Viewport } from '@ge/contracts';

const renderer = new CanvasRenderer(800, 600, window.devicePixelRatio);

// Mount each layer canvas into the DOM (back to front).
for (const layer of ['background', 'grid', 'data', 'label', 'interaction'] as LayerId[]) {
  const el = renderer.canvasFor(layer);
  if (el) {
    el.style.position = 'absolute';
    document.getElementById('graph-root')!.appendChild(el);
  }
}

// Pre-register glyphs for a string to avoid atlas misses during render.
renderer.glyphAtlas.registerString('Hello, world!');

// Each frame:
const viewport: Viewport = { scale: 1, tx: 0, ty: 0 };
const drawList: DrawList = /* ... produced by geometry-store ... */ {} as DrawList;
renderer.clear('data');
renderer.render('data', drawList, viewport);
```

## Dependencies

Workspace: `@ge/contracts`, `@ge/geometry-store`, `@ge/renderer`. npm dev: `tsup ^8.5.0`, `typescript 5.9.2`.

**DOM-bound**: `CanvasRenderer`, `LayerCanvas`, and `GlyphAtlas` all require a browser DOM at render time. Construction is safe in non-DOM environments (e.g. bun) via the `CanvasFactory` escape hatch and DOM-guards in every method.
