import type { Viewport } from '@ge/contracts';
import type { DrawList, LayerId } from './draw-list';

/**
 * The replaceable renderer (Rule 1). Implementations consume a DrawList + Viewport and
 * nothing else — they NEVER receive a ctx. Canvas2DRenderer and a future WebGLRenderer
 * implement this same interface, so swapping the backend touches zero core code.
 */
export interface Renderer {
  /**
   * Paint all batches in `drawList` onto `layer` using the current `viewport` transform.
   * Called once per layer per frame; the backend must not retain `drawList` across calls.
   */
  render(layer: LayerId, drawList: DrawList, viewport: Viewport): void;
  /**
   * Erase all previously painted content on `layer`.
   * Called before `render` whenever the layer needs a full repaint.
   */
  clear(layer: LayerId): void;
  /**
   * Notify the backend that the output surface dimensions have changed.
   * @param width  - New logical width in CSS pixels.
   * @param height - New logical height in CSS pixels.
   * @param dpr    - Device pixel ratio (e.g. `window.devicePixelRatio`).
   */
  resize(width: number, height: number, dpr: number): void;
}
