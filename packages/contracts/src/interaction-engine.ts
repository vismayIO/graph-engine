import type { Behavior, PointerLikeEvent } from './shared-types';

/**
 * Routes DOM-free pointer events and performs accelerated hit testing over the node store.
 * All hit tests must go through the `SpatialIndex` — linear scans are forbidden.
 */
export interface InteractionEngine {
  /**
   * Dispatches a pointer event to the active set of `Behavior` handlers.
   * @param event - A DOM-free pointer event struct.
   */
  handlePointer(event: PointerLikeEvent): void;

  /**
   * Returns the index of the topmost node at world-space coordinates `(x, y)`,
   * or `null` if no node is hit. Uses the `SpatialIndex` — never a linear scan.
   * @param x - World-space x coordinate.
   * @param y - World-space y coordinate.
   */
  hitTest(x: number, y: number): number | null;

  /**
   * Replaces the active behavior stack with `behaviors`.
   * @param behaviors - Ordered list of named behaviors to activate.
   */
  setBehaviors(behaviors: readonly Behavior[]): void;
}
