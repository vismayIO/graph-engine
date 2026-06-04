import type { LayerId } from '@ge/renderer';

/**
 * Optional factory function used to create an `HTMLCanvasElement` of the given
 * pixel dimensions without relying on `document.createElement`. Pass this to
 * `LayerCanvas` or `CanvasRenderer` when constructing outside a browser (e.g. in
 * bun tests or server-side rendering).
 */
export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement;

const INTERACTIVE_LAYERS = new Set<LayerId>(['interaction']);

/**
 * Wraps one `HTMLCanvasElement` and its lazily-acquired `CanvasRenderingContext2D`
 * for a single named layer. Non-interactive layers have `pointerEvents: 'none'`
 * applied so pointer events fall through to the `interaction` layer only.
 *
 * DOM-guard: the 2D context is acquired on first access so this class can be
 * constructed in non-browser environments. Provide a `CanvasFactory` to avoid
 * any `document` reference entirely.
 */
export class LayerCanvas {
  /** The `LayerId` this canvas belongs to (e.g. `'data'`, `'label'`). */
  readonly layerId: LayerId;
  /** The underlying `HTMLCanvasElement` — append to the DOM for compositing. */
  readonly canvas: HTMLCanvasElement;
  private _ctx: CanvasRenderingContext2D | null = null;

  /**
   * @param layerId - Logical layer name; non-interactive layers get `pointerEvents: 'none'`.
   * @param width   - Physical canvas width in device pixels.
   * @param height  - Physical canvas height in device pixels.
   * @param factory - Optional factory that creates the canvas element; falls back to `document.createElement`.
   */
  constructor(
    layerId: LayerId,
    width: number,
    height: number,
    factory?: CanvasFactory,
  ) {
    this.layerId = layerId;

    if (factory !== undefined) {
      this.canvas = factory(width, height);
    } else {
      // Live DOM path — only reached inside a browser / CDP context.
      this.canvas = document.createElement('canvas');
      this.canvas.width = width;
      this.canvas.height = height;
    }

    if (!INTERACTIVE_LAYERS.has(layerId)) {
      this.canvas.style.pointerEvents = 'none';
    }
  }

  /** Lazily acquire the 2D context. Returns null when called outside a browser. */
  get ctx(): CanvasRenderingContext2D | null {
    if (this._ctx !== null) return this._ctx;
    // getContext is only available on a real HTMLCanvasElement in the browser.
    // In bun the canvas object may be a stub; guard so importing the module never throws.
    if (typeof this.canvas.getContext === 'function') {
      const acquired = this.canvas.getContext('2d');
      if (acquired !== null) {
        this._ctx = acquired;
      }
    }
    return this._ctx;
  }

  /**
   * Resize the canvas to the new logical dimensions at the given device pixel ratio.
   * Resets the cached 2D context because resizing a canvas element invalidates it.
   *
   * @param width  - New logical width in CSS pixels.
   * @param height - New logical height in CSS pixels.
   * @param dpr    - Device pixel ratio (physical pixels per CSS pixel).
   */
  resize(width: number, height: number, dpr: number): void {
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    // reset cached ctx — canvas resize invalidates the state
    this._ctx = null;
  }

  /** Clear the canvas to fully transparent, resetting the transform to identity first. */
  clear(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
