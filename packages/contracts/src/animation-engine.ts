import type { TweenHandle } from './shared-types';

/**
 * Drives Float32Array value tweens independently of any rendering layer.
 * Consumers must call `tick` once per frame with the current timestamp.
 */
export interface AnimationEngine {
  /**
   * Starts a tween that interpolates `target` from its current values toward `to`
   * over `durationMs` milliseconds using an optional easing function.
   * @param target - The Float32Array whose values will be mutated in-place.
   * @param to - Destination values (same length as `target`).
   * @param durationMs - Duration of the tween in milliseconds.
   * @param ease - Optional easing function; receives normalised time [0,1] and returns a mapped value.
   * @returns An opaque handle that can be passed to `cancel`.
   */
  tween(
    target: Float32Array,
    to: Float32Array,
    durationMs: number,
    ease?: (t: number) => number,
  ): TweenHandle;

  /**
   * Advances all active tweens to `nowMs`. Call once per animation frame.
   * @param nowMs - Current time in milliseconds (e.g. `performance.now()`).
   */
  tick(nowMs: number): void;

  /**
   * Cancels an in-flight tween immediately, leaving `target` at its current interpolated value.
   * @param h - The handle returned by `tween`.
   */
  cancel(h: TweenHandle): void;

  /** Returns `true` if there is at least one active tween pending. */
  isActive(): boolean;
}
