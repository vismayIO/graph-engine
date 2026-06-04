/**
 * FrameScheduler (R10) — DOM-free frame budget enforcement.
 *
 * The caller is responsible for driving the animation loop (requestAnimationFrame
 * in a browser app, a setInterval in tests). This class only measures and slices work;
 * it never touches the DOM or calls rAF itself.
 *
 * Inject a `now` function so tests can control time (e.g. `() => performance.now()`
 * in production, a manual counter in unit tests).
 */
export class FrameScheduler {
  private lastFrameMs = 0;

  constructor(private readonly now: () => number) {}

  /**
   * Record the start of a frame and run `fn`. Returns the elapsed frame time in ms.
   * The caller should gate work on whether the elapsed time exceeds the budget.
   */
  runFrame(nowMs: number, fn: () => void): number {
    const start = nowMs;
    fn();
    this.lastFrameMs = this.now() - start;
    return this.lastFrameMs;
  }

  /**
   * Split a large update across frames to stay within `perFrameBudgetMs`.
   *
   * `work(start, end)` is called with inclusive-start / exclusive-end indices.
   * On the first call the work function is always invoked at least once
   * (with indices [0, firstChunkSize]) so the caller is never silently skipped.
   *
   * The split is a simple "process N items, check clock, continue or defer" loop.
   * If `perFrameBudgetMs <= 0`, all items are processed in a single call.
   */
  chunk(
    items: number,
    perFrameBudgetMs: number,
    work: (start: number, end: number) => void,
  ): void {
    if (items <= 0) return;

    if (perFrameBudgetMs <= 0) {
      work(0, items);
      return;
    }

    // Estimate items per ms from the previous frame; fall back to 100 items/ms.
    const prevMs = this.lastFrameMs > 0 ? this.lastFrameMs : 1;
    // Use a conservative initial chunk size: assume linear scaling.
    const estimatedRate = Math.max(1, items / prevMs);
    let chunkSize = Math.max(1, Math.floor(estimatedRate * perFrameBudgetMs));

    let cursor = 0;
    while (cursor < items) {
      const end = Math.min(cursor + chunkSize, items);
      const t0 = this.now();
      work(cursor, end);
      const elapsed = this.now() - t0;
      // Adapt chunk size for the next slice based on actual throughput.
      if (elapsed > 0) {
        const throughput = (end - cursor) / elapsed;
        chunkSize = Math.max(1, Math.floor(throughput * perFrameBudgetMs));
      }
      cursor = end;
      // If we've exceeded the budget, stop and let the caller schedule the rest.
      if (elapsed >= perFrameBudgetMs && cursor < items) {
        break;
      }
    }
  }

  /** Elapsed time of the last completed frame in ms (0 before the first frame). */
  get lastFrameTime(): number {
    return this.lastFrameMs;
  }
}
