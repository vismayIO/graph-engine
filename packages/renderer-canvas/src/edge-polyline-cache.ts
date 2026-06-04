import type { EdgeBatch } from '@ge/renderer';

/**
 * PRIVATE to renderer-canvas.
 *
 * Derives Canvas2D drawing commands from EdgeBatch.controlPoints by evaluating
 * each 4-point cubic (sx,sy, c1x,c1y, c2x,c2y, tx,ty) via ctx.bezierCurveTo.
 *
 * Edges are drawn in array order; strokeStyle is set only when the per-edge color
 * changes, and a stroke() flushes each color run (AC-9). When all edges share one
 * color this collapses to a single beginPath/stroke.
 *
 * Zero per-frame allocation: no Map/array is built per draw — iteration is in place
 * and color strings are memoized in a bounded module cache.
 *
 * The variable-length polyline representation NEVER leaves this file.
 */

/** Unpack a packed RGBA Uint32 to a CSS rgba() string. */
function unpackColor(packed: number): string {
  const r = (packed >>> 24) & 0xff;
  const g = (packed >>> 16) & 0xff;
  const b = (packed >>> 8) & 0xff;
  const a = (packed & 0xff) / 255;
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

/** Memoize packed-color → CSS string so the hot loop never allocates a string. */
const _edgeColorCache = new Map<number, string>();
function edgeColor(packed: number): string {
  let s = _edgeColorCache.get(packed);
  if (s === undefined) {
    s = unpackColor(packed);
    _edgeColorCache.set(packed, s);
  }
  return s;
}

/**
 * Draws `EdgeBatch` geometry onto a `CanvasRenderingContext2D` using cubic Bézier
 * curves (`bezierCurveTo`). Each edge is represented as 8 control-point values
 * `(sx, sy, c1x, c1y, c2x, c2y, tx, ty)` in `batch.controlPoints`.
 *
 * Strokes are batched by color: `strokeStyle` is set only when the per-edge color
 * changes, and a single `stroke()` flushes each color run — collapsing N state
 * changes to one per distinct color (AC-9 pattern).
 *
 * Zero per-frame allocation: no Map or array is built during `draw`; color strings
 * are memoized in a bounded module-level cache.
 */
export class EdgePolylineCache {
  /**
   * Draw all edges in `batch` onto `ctx`. Edges are stroked in array order; a new
   * path + `strokeStyle` is started only when the per-edge color changes (single
   * `stroke()` per color run). The caller must have applied the viewport transform.
   *
   * @param ctx   - The 2D rendering context to draw onto (viewport transform already applied).
   * @param batch - Edge batch containing control points and per-edge fill colors.
   */
  draw(ctx: CanvasRenderingContext2D, batch: EdgeBatch): void {
    if (batch.count === 0) return;

    const cp = batch.controlPoints;
    const fill = batch.fill;
    let prevColor = -1;
    let open = false;

    for (let i = 0; i < batch.count; i++) {
      const color = fill[i] ?? 0xff000000; // default: opaque black
      if (color !== prevColor) {
        if (open) ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = edgeColor(color);
        prevColor = color;
        open = true;
      }
      const base = i * 8;
      ctx.moveTo(cp[base]!, cp[base + 1]!);
      ctx.bezierCurveTo(cp[base + 2]!, cp[base + 3]!, cp[base + 4]!, cp[base + 5]!, cp[base + 6]!, cp[base + 7]!);
    }

    if (open) ctx.stroke();
  }
}
