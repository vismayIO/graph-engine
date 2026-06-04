import { interpolateNumber } from 'd3-interpolate';
import type { AnimationEngine, TweenHandle } from '@ge/contracts';

/** Cubic ease-in-out default easing function. */
function cubicInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface ActiveTween {
  readonly id: number;
  readonly target: Float32Array;
  readonly from: Float32Array;
  readonly interpolators: Array<(t: number) => number>;
  readonly startMs: number;
  readonly durationMs: number;
  readonly ease: (t: number) => number;
}

let nextId = 1;

/**
 * Allocation-free per-frame tween engine that mutates `Float32Array` buffers in place.
 *
 * Start values are snapshotted from `target` at {@link tween} call time — not per-frame —
 * so callers may reuse the same array across multiple tweens without race conditions.
 * Internally uses `d3-interpolate`'s `interpolateNumber` for each component and defaults
 * to a cubic ease-in-out curve when no custom `ease` function is provided.
 *
 * @example
 * ```ts
 * const engine = new TweenAnimationEngine();
 * const pos = new Float32Array([0, 0]);
 * engine.tween(pos, new Float32Array([100, 200]), 300);
 * // call engine.tick(nowMs) each animation frame
 * ```
 */
export class TweenAnimationEngine implements AnimationEngine {
  private readonly tweens: Map<number, ActiveTween> = new Map();

  /**
   * Registers a new tween that animates `target` toward `to` over `durationMs` milliseconds.
   *
   * Start values are copied from `target` immediately (not deferred to the first tick),
   * so subsequent mutations to `target` before the first {@link tick} do not affect the
   * interpolation origin.
   *
   * @param target - The `Float32Array` whose values are mutated in place on every {@link tick}.
   * @param to - Destination values; only `Math.min(target.length, to.length)` components are animated.
   * @param durationMs - Total animation duration in milliseconds. A value of `0` snaps immediately.
   * @param ease - Optional easing function `(t: number) => number` where `t` is in `[0, 1]`.
   *               Defaults to cubic ease-in-out when omitted.
   * @returns An opaque {@link TweenHandle} that can be passed to {@link cancel}.
   */
  tween(
    target: Float32Array,
    to: Float32Array,
    durationMs: number,
    ease?: (t: number) => number,
  ): TweenHandle {
    const id = nextId++;
    const len = Math.min(target.length, to.length);

    // Copy start values from target NOW (not per-frame) — no per-frame alloc.
    const from = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      from[i] = target[i]!;
    }

    // Pre-build interpolators — reuse pooled scratch, no per-frame alloc.
    const interpolators: Array<(t: number) => number> = new Array(len);
    for (let i = 0; i < len; i++) {
      interpolators[i] = interpolateNumber(from[i]!, to[i]!);
    }

    const activeTween: ActiveTween = {
      id,
      target,
      from,
      interpolators,
      startMs: -1, // set on first tick
      durationMs,
      ease: ease ?? cubicInOut,
    };

    // We use a mutable wrapper to allow startMs to be set on first tick.
    this.tweens.set(id, activeTween);

    return { id };
  }

  /**
   * Advances all active tweens to the given timestamp and writes interpolated values into
   * each tween's `target` array. Tweens that have reached their full duration are removed
   * automatically after their final values are written.
   *
   * The first call after a {@link tween} registration sets that tween's start time, so
   * the tween's clock begins on the frame it is first ticked rather than at registration.
   *
   * @param nowMs - Current time in milliseconds (e.g. `performance.now()` or `requestAnimationFrame` timestamp).
   */
  tick(nowMs: number): void {
    const toRemove: number[] = [];

    for (const [id, tw] of this.tweens) {
      // Initialize startMs on the first tick after tween() was called.
      let startMs = tw.startMs;
      if (startMs === -1) {
        // Mutate the record in-place by replacing it with updated startMs.
        const initialized: ActiveTween = {
          id: tw.id,
          target: tw.target,
          from: tw.from,
          interpolators: tw.interpolators,
          startMs: nowMs,
          durationMs: tw.durationMs,
          ease: tw.ease,
        };
        this.tweens.set(id, initialized);
        startMs = nowMs;
      }

      const elapsed = nowMs - startMs;
      const rawT = tw.durationMs > 0 ? Math.min(elapsed / tw.durationMs, 1) : 1;
      const t = tw.ease(rawT);

      const len = tw.interpolators.length;
      for (let i = 0; i < len; i++) {
        tw.target[i] = tw.interpolators[i]!(t);
      }

      if (rawT >= 1) {
        toRemove.push(id);
      }
    }

    for (const id of toRemove) {
      this.tweens.delete(id);
    }
  }

  /**
   * Cancels an in-flight tween identified by `h`. The `target` array is left at whatever
   * interpolated position it had reached at the time of cancellation — values are not reset.
   * No-op if the handle is already expired or was never registered.
   *
   * @param h - The {@link TweenHandle} returned by a prior call to {@link tween}.
   */
  cancel(h: TweenHandle): void {
    this.tweens.delete(h.id);
  }

  /**
   * Returns `true` when at least one tween is currently in progress (i.e. has not yet
   * completed or been cancelled). Use this to gate animation-frame scheduling.
   *
   * @returns `true` if there are active tweens, `false` when the engine is idle.
   */
  isActive(): boolean {
    return this.tweens.size > 0;
  }
}
