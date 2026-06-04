import type { Viewport } from '@ge/contracts';
import type { DrawList, LayerId, Renderer } from '@ge/renderer';
import { LayerCanvas } from './layer-canvas';
import type { CanvasFactory } from './layer-canvas';
import { GlyphAtlas } from './glyph-atlas';
import { IconAtlas } from './icon-atlas';
import { EdgePolylineCache } from './edge-polyline-cache';

const LAYER_IDS: LayerId[] = ['background', 'grid', 'data', 'label', 'interaction'];

/**
 * Canvas2D implementation of Renderer.
 *
 * Owns one LayerCanvas per LayerId (5 total).
 * render() applies the viewport transform then dispatches each batch kind:
 *   - ShapeBatch  → ctx.arc (circles) or ctx.rect (rects), filled per-shape.
 *   - EdgeBatch   → EdgePolylineCache (bezierCurveTo, batched by strokeId/color).
 *   - LabelBatch  → GlyphAtlas.renderLabel().
 *
 * Background layer is additionally cached to an ImageBitmap so static
 * background content is not redrawn every frame.
 *
 * DOM-guard: all layer canvases use the optional CanvasFactory so this class
 * can be constructed in bun without a global document.
 */
export class CanvasRenderer implements Renderer {
  private readonly layers = new Map<LayerId, LayerCanvas>();
  private readonly atlas: GlyphAtlas;
  private readonly iconAtlasInst: IconAtlas;
  private readonly edgeCache = new EdgePolylineCache();

  /** Cached background bitmap (invalidated on resize or clear('background')). */
  private backgroundBitmap: ImageBitmap | null = null;
  private backgroundDirty = true;

  private currentWidth = 0;
  private currentHeight = 0;
  private currentDpr = 1;

  /**
   * @param width      - Logical viewport width in CSS pixels.
   * @param height     - Logical viewport height in CSS pixels.
   * @param dpr        - Device pixel ratio; defaults to `1`. Pass `window.devicePixelRatio` for HiDPI displays.
   * @param factory    - Optional canvas factory for non-browser environments (see `CanvasFactory`).
   * @param fontSize   - Label font size in CSS px; defaults to `12`.
   * @param fontFamily - Label font family; defaults to `'sans-serif'`.
   */
  constructor(
    width: number,
    height: number,
    dpr = 1,
    factory?: CanvasFactory,
    fontSize?: number,
    fontFamily?: string,
  ) {
    this.currentWidth = width;
    this.currentHeight = height;
    this.currentDpr = dpr;

    for (const id of LAYER_IDS) {
      this.layers.set(id, new LayerCanvas(id, Math.round(width * dpr), Math.round(height * dpr), factory));
    }

    this.atlas = new GlyphAtlas(fontSize, fontFamily, dpr);
    this.iconAtlasInst = new IconAtlas(64, dpr);
  }

  /** The icon atlas — register node icons (emoji/images) here before they appear in a DrawList. */
  get iconAtlas(): IconAtlas {
    return this.iconAtlasInst;
  }

  // -------------------------------------------------------------------------
  // Renderer interface
  // -------------------------------------------------------------------------

  /**
   * Paint one layer's `DrawList` onto its canvas using the given `Viewport`.
   *
   * The background layer is cached as an `ImageBitmap` after its first paint; subsequent
   * calls return immediately by blitting the bitmap unless the cache has been invalidated
   * by `clear('background')` or `resize()`.
   *
   * @param layer    - Target layer to draw onto.
   * @param drawList - Batched draw commands produced by the geometry store.
   * @param viewport - Current camera transform (scale + translation in world units).
   */
  render(layer: LayerId, drawList: DrawList, viewport: Viewport): void {
    const lc = this.layers.get(layer);
    if (lc === undefined) return;
    const ctx = lc.ctx;
    if (ctx === null) return;

    // For the background layer, attempt to use the cached bitmap first.
    if (layer === 'background' && !this.backgroundDirty && this.backgroundBitmap !== null) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, lc.canvas.width, lc.canvas.height);
      ctx.drawImage(this.backgroundBitmap, 0, 0);
      return;
    }

    // Apply viewport transform: world → canvas pixels.
    // scale accounts for device pixel ratio baked into canvas dimensions.
    const physScale = viewport.scale * this.currentDpr;
    ctx.setTransform(physScale, 0, 0, physScale, viewport.tx * this.currentDpr, viewport.ty * this.currentDpr);

    // Draw each batch kind.
    this.drawShapes(ctx, drawList);
    this.drawEdges(ctx, drawList);
    this.drawIcons(ctx, drawList, viewport);
    this.drawLabels(ctx, drawList, viewport);

    // Cache background as bitmap after first paint.
    if (layer === 'background') {
      this.backgroundDirty = false;
      if (typeof createImageBitmap !== 'undefined') {
        // Fire-and-forget; the bitmap is ready for the next frame.
        void createImageBitmap(lc.canvas).then((bmp) => {
          if (this.backgroundBitmap !== null) this.backgroundBitmap.close();
          this.backgroundBitmap = bmp;
        });
      }
    }
  }

  /**
   * Clear the canvas for `layer` to fully transparent.
   * Clearing `'background'` also invalidates and releases the cached `ImageBitmap`.
   *
   * @param layer - The layer to clear.
   */
  clear(layer: LayerId): void {
    const lc = this.layers.get(layer);
    if (lc !== undefined) lc.clear();
    if (layer === 'background') {
      this.backgroundDirty = true;
      if (this.backgroundBitmap !== null) {
        this.backgroundBitmap.close();
        this.backgroundBitmap = null;
      }
    }
  }

  /**
   * Resize all layer canvases to the new logical dimensions and invalidate the
   * background bitmap cache.
   *
   * @param width  - New logical width in CSS pixels.
   * @param height - New logical height in CSS pixels.
   * @param dpr    - New device pixel ratio.
   */
  resize(width: number, height: number, dpr: number): void {
    this.currentWidth = width;
    this.currentHeight = height;
    this.currentDpr = dpr;
    for (const lc of this.layers.values()) {
      lc.resize(width, height, dpr);
    }
    // Invalidate background cache.
    this.backgroundDirty = true;
    if (this.backgroundBitmap !== null) {
      this.backgroundBitmap.close();
      this.backgroundBitmap = null;
    }
  }

  // -------------------------------------------------------------------------
  // Batch drawing helpers
  // -------------------------------------------------------------------------

  private drawShapes(ctx: CanvasRenderingContext2D, drawList: DrawList): void {
    // Batch by fill colour (AC-9 analogue for shapes): accumulate all same-colour
    // shapes into one Path, set fillStyle once, and issue a single fill() per colour
    // run. This collapses N fillStyle changes + N string allocations down to one per
    // distinct colour — the dominant Canvas2D cost at 1000+ nodes (per-shape state
    // changes), not the arc() calls themselves.
    for (let b = 0; b < drawList.shapes.length; b++) {
      const batch = drawList.shapes[b]!;
      const isCircle = batch.shapeKind === 'circle';
      let prevColor = -1;
      let open = false;
      for (let i = 0; i < batch.count; i++) {
        const color = batch.fill[i]!;
        if (color !== prevColor) {
          if (open) ctx.fill();
          ctx.beginPath();
          ctx.fillStyle = cssColor(color);
          prevColor = color;
          open = true;
        }
        const x = batch.xs[i]!;
        const y = batch.ys[i]!;
        const r = batch.radii[i]!;
        if (isCircle) {
          ctx.moveTo(x + r, y); // moveTo so consecutive arcs are separate subpaths
          ctx.arc(x, y, r, 0, Math.PI * 2);
        } else {
          ctx.rect(x - r, y - r, r * 2, r * 2);
        }
      }
      if (open) ctx.fill();
    }
  }

  private drawEdges(ctx: CanvasRenderingContext2D, drawList: DrawList): void {
    for (let b = 0; b < drawList.edges.length; b++) {
      this.edgeCache.draw(ctx, drawList.edges[b]!);
    }
  }

  /**
   * Icons are blitted in DEVICE-IDENTITY space at `2·size·scale·dpr` device px so they scale
   * with world zoom (like the node circles they replace) while staying crisp from the
   * high-resolution atlas slot. Entries with `iconId === 0xFFFF` (no icon) or `size <= 0`
   * (hidden/collapsed) are skipped; off-screen icons are culled.
   */
  private drawIcons(ctx: CanvasRenderingContext2D, drawList: DrawList, viewport: Viewport): void {
    const icons = drawList.icons;
    if (icons === undefined || icons.length === 0) return;
    const s = viewport.scale;
    const tx = viewport.tx;
    const ty = viewport.ty;
    const d = this.currentDpr;
    const wDev = this.currentWidth * d;
    const hDev = this.currentHeight * d;
    const margin = 256;

    ctx.setTransform(1, 0, 0, 1, 0, 0); // device identity → crisp, zoom-scaled icons
    for (let b = 0; b < icons.length; b++) {
      const batch = icons[b]!;
      for (let i = 0; i < batch.count; i++) {
        const id = batch.iconId[i]!;
        if (id === 0xffff) continue;
        const size = batch.sizes[i]!;
        if (size <= 0) continue;
        const px = (batch.xs[i]! * s + tx) * d;
        const py = (batch.ys[i]! * s + ty) * d;
        if (px < -margin || py < -margin || px > wDev + margin || py > hDev + margin) continue;
        this.iconAtlasInst.drawIcon(ctx, id, px, py, size * 2 * s * d);
      }
    }
  }

  /**
   * Labels are drawn in DEVICE-IDENTITY space at the atlas's native (fontSize·dpr) size,
   * positioned by projecting each label's world point through the viewport. This makes
   * node-name text a CONSTANT, crisp, readable screen size at ANY world zoom — it never
   * scales or blurs with the world transform (Rule 5). Positions still move with the
   * graph; off-screen labels are culled.
   */
  private drawLabels(ctx: CanvasRenderingContext2D, drawList: DrawList, viewport: Viewport): void {
    if (drawList.labels.length === 0) return;
    const s = viewport.scale;
    const tx = viewport.tx;
    const ty = viewport.ty;
    const d = this.currentDpr;
    const wDev = this.currentWidth * d;
    const hDev = this.currentHeight * d;
    const margin = 256;

    ctx.setTransform(1, 0, 0, 1, 0, 0); // device identity → constant-size, crisp glyphs
    for (let b = 0; b < drawList.labels.length; b++) {
      const batch = drawList.labels[b]!;
      for (let i = 0; i < batch.count; i++) {
        const px = (batch.xs[i]! * s + tx) * d;
        const py = (batch.ys[i]! * s + ty) * d;
        if (px < -margin || py < -margin || px > wDev + margin || py > hDev + margin) continue;

        const start = batch.glyphOffsets[i]!;
        const end = i + 1 < batch.glyphOffsets.length ? batch.glyphOffsets[i + 1]! : batch.glyphIndices.length;
        const angle = batch.angles[i]!;

        if (angle !== 0) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);
          let pen = 0;
          for (let g = start; g < end; g++) pen += this.atlas.drawGlyph(ctx, batch.glyphIndices[g]!, pen, 0);
          ctx.restore();
        } else {
          let pen = px;
          for (let g = start; g < end; g++) pen += this.atlas.drawGlyph(ctx, batch.glyphIndices[g]!, pen, py);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Public accessors for testing / compositing
  // -------------------------------------------------------------------------

  /** Return the canvas element for a given layer (for DOM insertion). */
  canvasFor(layer: LayerId): HTMLCanvasElement | undefined {
    return this.layers.get(layer)?.canvas;
  }

  /** Expose the glyph atlas for pre-registration of codepoints. */
  get glyphAtlas(): GlyphAtlas {
    return this.atlas;
  }
}

// ---------------------------------------------------------------------------
// Utilities (module-private)
// ---------------------------------------------------------------------------

/** Cache packed-color → CSS string so the hot render loop never allocates a string. */
const _colorCache = new Map<number, string>();
function cssColor(packed: number): string {
  let s = _colorCache.get(packed);
  if (s === undefined) {
    s = unpackRGBA(packed);
    _colorCache.set(packed, s);
  }
  return s;
}

/** Unpack a packed RGBA Uint32 (0xRRGGBBAA) to a CSS rgba() string. */
function unpackRGBA(packed: number): string {
  const r = (packed >>> 24) & 0xff;
  const g = (packed >>> 16) & 0xff;
  const b = (packed >>> 8) & 0xff;
  const a = (packed & 0xff) / 255;
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}
