import type { LayerId } from '@ge/renderer';

/**
 * SceneGraph (R7) — tracks per-layer dirty state so the render loop only re-renders
 * layers that have changed. Background is cached semantically: it starts clean and
 * only gets dirtied on an explicit markDirty('background') call (e.g. theme change,
 * first paint), which keeps the background layer out of the per-frame path.
 */

const LAYERS: readonly LayerId[] = [
  'background',
  'grid',
  'data',
  'label',
  'interaction',
];

export class SceneGraph {
  private readonly dirty: Map<LayerId, boolean>;

  constructor() {
    this.dirty = new Map<LayerId, boolean>();
    for (const layer of LAYERS) {
      this.dirty.set(layer, false);
    }
  }

  /** Mark `layer` as needing re-render on the next frame. */
  markDirty(layer: LayerId): void {
    this.dirty.set(layer, true);
  }

  /** Returns `true` if `layer` has been marked dirty and not yet cleared. */
  isDirty(layer: LayerId): boolean {
    return this.dirty.get(layer) ?? false;
  }

  /** Clear the dirty flag for `layer`. Called automatically by `Engine#frame` after rendering. */
  clearDirty(layer: LayerId): void {
    this.dirty.set(layer, false);
  }

  /** Iterate every layer that is currently dirty, invoking cb for each. */
  eachDirtyLayer(cb: (layer: LayerId) => void): void {
    for (const layer of LAYERS) {
      if (this.dirty.get(layer) === true) {
        cb(layer);
      }
    }
  }
}
