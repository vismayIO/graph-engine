export type Listener<T = unknown> = (payload: T) => void;

/** Tiny framework-agnostic event emitter — the public API's subscription surface. */
export class EventEmitter {
  private readonly map = new Map<string, Set<Listener>>();

  on<T = unknown>(event: string, fn: Listener<T>): () => void {
    let set = this.map.get(event);
    if (set === undefined) {
      set = new Set();
      this.map.set(event, set);
    }
    set.add(fn as Listener);
    return () => this.off(event, fn);
  }

  off<T = unknown>(event: string, fn: Listener<T>): void {
    this.map.get(event)?.delete(fn as Listener);
  }

  emit(event: string, payload?: unknown): void {
    const set = this.map.get(event);
    if (set === undefined) return;
    for (const fn of [...set]) fn(payload);
  }

  clear(): void {
    this.map.clear();
  }
}
