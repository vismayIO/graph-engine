/**
 * Free-list object pool (Rule 6). Acquire reuses a released instance or creates one;
 * release returns it for reuse. Used to keep the render loop allocation-free.
 */
export class ObjectPool<T> {
  private readonly free: T[] = [];
  private readonly factory: () => T;
  private readonly reset: (t: T) => void;

  constructor(factory: () => T, reset: (t: T) => void = () => {}) {
    this.factory = factory;
    this.reset = reset;
  }

  /** Returns a pooled instance if one is available, otherwise creates a new one via `factory`. */
  acquire(): T {
    const t = this.free.pop();
    return t !== undefined ? t : this.factory();
  }

  /** Resets `t` via the pool's reset function and returns it to the free list for reuse. */
  release(t: T): void {
    this.reset(t);
    this.free.push(t);
  }

  /** number of instances currently available for reuse */
  get available(): number {
    return this.free.length;
  }
}
