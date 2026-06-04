import type {
  AnimationEngine,
  Culler,
  InteractionEngine,
  LayoutEngine,
  SpatialIndex,
  Viewport,
} from '@ge/contracts';
import type { Renderer } from '@ge/renderer';
import type { TypedGeometryStore } from '@ge/geometry-store';

/**
 * EngineContext (R9/AC-16b) — the single bag-of-services passed between subsystems.
 * Every member is typed to the CONTRACT INTERFACE, never a concrete class.
 * `interaction` is explicitly `InteractionEngine` (AC-16b invariant).
 */
export interface EngineContext {
  /** SoA geometry store holding all node/edge data for the active graph. */
  store: TypedGeometryStore;
  /** Current viewport describing the visible area, pan offset, and zoom scale. */
  viewport: Viewport;
  /** Layer renderer — submits DrawLists for each dirty `LayerId`. */
  renderer: Renderer;
  /** Spatial index for fast region/hit queries against the node set. */
  spatialIndex: SpatialIndex;
  /** Layout engine that computes node positions. */
  layout: LayoutEngine;
  /** Animation engine that drives per-frame property interpolation. */
  animation: AnimationEngine;
  /** Viewport culler that produces a visibility mask for the current frame. */
  culler: Culler;
  /** AC-16b: typed to InteractionEngine interface, never a concrete class */
  interaction: InteractionEngine;
}
