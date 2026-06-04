import type { EngineContext } from './engine-context';
import { RenderQueue } from './render-queue';
import { SceneGraph } from './scene-graph';

/**
 * Engine (R9/R10) — wire-only frame driver.
 *
 * Frame pipeline per dirty layer:
 *   1. Cull nodes against the current viewport.
 *   2. Apply LOD simplification based on scale.
 *   3. Build the render queue (DrawList) from culled/LOD geometry.
 *   4. Submit each dirty layer's DrawList to the renderer.
 *
 * No DOM. No requestAnimationFrame. The calling application drives the loop.
 */
export class Engine {
  readonly context: EngineContext;
  readonly sceneGraph: SceneGraph;
  private readonly queue: RenderQueue;
  /** Scratch buffer for cull output; grown lazily, never shrunk. */
  private visOut: Uint8Array;

  constructor(context: EngineContext) {
    this.context = context;
    this.sceneGraph = new SceneGraph();
    this.queue = new RenderQueue();
    this.visOut = new Uint8Array(0);
  }

  /**
   * Drive a single frame. Iterates every dirty layer, runs cull -> lod ->
   * queue -> render, then clears the dirty flag.
   *
   * The caller must mark layers dirty (via `sceneGraph.markDirty`) before
   * calling `frame()`, and must manage the animation loop externally.
   */
  frame(): void {
    const { store, viewport, renderer, culler } = this.context;
    const { nodes } = store;

    // Grow the visibility scratch buffer if needed (no-alloc on steady state).
    if (this.visOut.length < nodes.count) {
      this.visOut = new Uint8Array(nodes.count);
    }

    // LOD level: coarser as the user zooms out (level 0 = full detail).
    const lodLevel = Math.max(0, Math.floor(1 / viewport.scale) - 1) & 0xff;

    this.sceneGraph.eachDirtyLayer((layer) => {
      this.queue.reset();

      if (layer === 'data') {
        // Cull nodes for the data layer.
        const vis = culler.cull(nodes, viewport, this.visOut);
        // Apply LOD to each visible node.
        for (let i = 0; i < nodes.count; i++) {
          if (vis[i]) {
            nodes.lodLevel[i] = lodLevel;
          }
        }
        // The render-queue builder produces an empty DrawList for now; a future
        // compositor fills ShapeBatch/EdgeBatch from the SoA arrays directly.
      }

      renderer.render(layer, this.queue.drawList, viewport);
      this.sceneGraph.clearDirty(layer);
    });
  }
}
