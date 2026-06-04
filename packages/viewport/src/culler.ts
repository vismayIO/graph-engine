import type { Culler, NodeArrays, Viewport } from '@ge/contracts';

/** Extra pixels outside the viewport edges that are still considered visible. */
const MARGIN = 64;

/**
 * CartesianCuller projects each node's world (x, y) through the viewport transform
 * and marks it visible (1) if the circle falls within [0,width]x[0,height] + margin.
 */
export class CartesianCuller implements Culler {
  /**
   * Fills `out[i]` with `1` if node `i` is visible, `0` otherwise.
   *
   * A node is visible when its screen-space bounding circle intersects the
   * viewport rectangle expanded by {@link MARGIN} pixels on every side.
   * Requires `out.length >= nodes.count`.
   *
   * @param nodes - Struct-of-Arrays node store.
   * @param viewport - Current camera state.
   * @param out - Pre-allocated output buffer written in-place.
   * @returns The same `out` buffer.
   */
  cull(nodes: NodeArrays, viewport: Viewport, out: Uint8Array): Uint8Array {
    const { tx, ty, scale, width, height } = viewport;
    const { x, y, radius, count } = nodes;
    const left = -MARGIN;
    const top = -MARGIN;
    const right = width + MARGIN;
    const bottom = height + MARGIN;

    for (let i = 0; i < count; i++) {
      const sx = x[i]! * scale + tx;
      const sy = y[i]! * scale + ty;
      const sr = radius[i]! * scale;
      out[i] = sx + sr >= left && sx - sr <= right && sy + sr >= top && sy - sr <= bottom ? 1 : 0;
    }
    return out;
  }
}

/**
 * PolarCuller — registered interface stub (AC-15).
 * All methods exist but bodies throw NotImplemented until a polar layout is wired in.
 */
export class PolarCuller implements Culler {
  /**
   * Not yet implemented — throws `NotImplemented: PolarCuller`.
   *
   * Reserved for a future polar-coordinate layout. The method signature
   * satisfies the {@link Culler} interface so it can be registered as a
   * drop-in replacement once the polar layout is wired in.
   *
   * @throws {Error} Always throws with message `"NotImplemented: PolarCuller"`.
   */
  cull(_nodes: NodeArrays, _viewport: Viewport, _out: Uint8Array): Uint8Array {
    throw new Error('NotImplemented: PolarCuller');
  }
}
