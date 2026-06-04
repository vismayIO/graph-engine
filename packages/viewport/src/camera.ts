import type { Viewport } from '@ge/contracts';

/**
 * Mutable 2-D camera representing a pan-and-zoom viewport transform.
 *
 * The transform maps world coordinates to screen coordinates as:
 * ```
 * screenX = worldX * scale + tx
 * screenY = worldY * scale + ty
 * ```
 *
 * All mutation goes through {@link Camera.pan} and {@link Camera.zoom}.
 * World-space origin maps to `(tx, ty)` in screen space; `scale` is pixels per world unit.
 */
export class Camera {
  /** Horizontal translation of the world origin in screen pixels. */
  tx: number;
  /** Vertical translation of the world origin in screen pixels. */
  ty: number;
  /** Zoom level — screen pixels per world unit. */
  scale: number;
  /** Viewport width in screen pixels. */
  width: number;
  /** Viewport height in screen pixels. */
  height: number;

  /**
   * Creates a camera centred on the world origin at 1:1 scale.
   * @param width - Viewport width in screen pixels.
   * @param height - Viewport height in screen pixels.
   */
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tx = 0;
    this.ty = 0;
    this.scale = 1;
  }

  /** Translate the camera by (dx, dy) in screen pixels. */
  pan(dx: number, dy: number): void {
    this.tx += dx;
    this.ty += dy;
  }

  /**
   * Zoom by `factor` about screen point (cx, cy).
   * Keeps the world point under (cx, cy) fixed after the zoom.
   */
  zoom(factor: number, cx: number, cy: number): void {
    // world point under (cx, cy) before zoom:
    //   wx = (cx - tx) / scale
    //   wy = (cy - ty) / scale
    // after zoom newScale = scale * factor the same world point must map to (cx, cy):
    //   cx = wx * newScale + newTx  => newTx = cx - wx * newScale
    const wx = (cx - this.tx) / this.scale;
    const wy = (cy - this.ty) / this.scale;
    this.scale *= factor;
    this.tx = cx - wx * this.scale;
    this.ty = cy - wy * this.scale;
  }

  /** Returns the current state as a Viewport snapshot. */
  toViewport(): Viewport {
    return {
      tx: this.tx,
      ty: this.ty,
      scale: this.scale,
      width: this.width,
      height: this.height,
    };
  }

  /** Convert world coordinates to screen coordinates. */
  worldToScreen(x: number, y: number): [number, number] {
    return [x * this.scale + this.tx, y * this.scale + this.ty];
  }

  /** Convert screen coordinates to world coordinates. */
  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.tx) / this.scale, (sy - this.ty) / this.scale];
  }
}
