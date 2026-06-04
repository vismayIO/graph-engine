import type { DrawList } from '@ge/renderer';

/**
 * RenderQueue — thin builder that assembles a per-layer {@link DrawList} from
 * culling / LOD outputs. Reset once per layer per frame, then submit via
 * `drawList` to the renderer.
 *
 * Kept deliberately minimal: future work adds typed-array pooling and
 * zero-copy batch slicing here without changing the public interface.
 */
export class RenderQueue {
  private _list: DrawList;

  constructor() {
    this._list = RenderQueue.empty();
  }

  private static empty(): DrawList {
    return { shapes: [], edges: [], labels: [] };
  }

  /** Reset the queue for a new frame (does not free typed-array memory). */
  reset(): void {
    this._list = RenderQueue.empty();
  }

  /** Append a pre-built DrawList into the current queue (shallow merge). */
  append(list: DrawList): void {
    for (let i = 0; i < list.shapes.length; i++) this._list.shapes.push(list.shapes[i]!);
    for (let i = 0; i < list.edges.length; i++) this._list.edges.push(list.edges[i]!);
    for (let i = 0; i < list.labels.length; i++) this._list.labels.push(list.labels[i]!);
  }

  /** Return the assembled DrawList for submission to the renderer. */
  get drawList(): DrawList {
    return this._list;
  }
}
