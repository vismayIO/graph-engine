import type { NodeArrays, SpatialIndex } from '@ge/contracts';

/**
 * Polar-coordinate spatial index — registered interface-only stub (AC-15b).
 *
 * Proves the Cartesian-shaped {@link SpatialIndex} contract is shape-adequate
 * for a polar implementation without requiring any interface revision. All
 * query methods throw `NotImplemented` until a real polar implementation
 * replaces this stub.
 */
export class PolarIndex implements SpatialIndex {
  /**
   * No-op placeholder. A real polar implementation would convert the
   * Cartesian `NodeArrays` positions to polar coordinates and build its
   * internal index here.
   *
   * @param _nodes - Ignored by this stub.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  build(_nodes: NodeArrays): void {
    // stub — no storage required
  }

  /**
   * Not yet implemented.
   * @throws {Error} Always throws `NotImplemented: PolarIndex`.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  queryRect(_x0: number, _y0: number, _x1: number, _y1: number): Uint32Array {
    throw new Error('NotImplemented: PolarIndex');
  }

  /**
   * Not yet implemented.
   * @throws {Error} Always throws `NotImplemented: PolarIndex`.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  queryCircle(_cx: number, _cy: number, _r: number): Uint32Array {
    throw new Error('NotImplemented: PolarIndex');
  }

  /**
   * Not yet implemented.
   * @throws {Error} Always throws `NotImplemented: PolarIndex`.
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  remove(_idx: number): void {
    throw new Error('NotImplemented: PolarIndex');
  }
}
