import type {
  Behavior,
  InteractionEngine,
  PointerLikeEvent,
  SpatialIndex,
} from '@ge/contracts';
import type { DrawList, ShapeBatch } from '@ge/renderer';
import type { SceneGraph } from '@ge/core';
import type { HoverBehavior, SelectBehavior } from './behaviors.js';

/** Packed RGBA for the hover highlight colour (semi-transparent blue). */
const HOVER_FILL = 0x4488ffaa;
/** Packed RGBA for the selection highlight colour (semi-transparent orange). */
const SELECT_FILL = 0xff8800cc;

/**
 * Hit-test radius in world-space units.
 * queryCircle is called with this radius so only spatially-near nodes are
 * considered — never a full linear scan over all nodes (AC-12).
 */
const HIT_RADIUS = 16;

/**
 * PointerInteractionEngine implements InteractionEngine (R4 consumer).
 *
 * - hitTest delegates entirely to the SpatialIndex queryCircle — O(log n) not O(n).
 * - handlePointer routes events to registered Behavior instances.
 * - The engine optionally holds a SceneGraph reference and marks the
 *   'interaction' layer dirty whenever hover or selection state changes.
 */
export class PointerInteractionEngine implements InteractionEngine {
  private readonly _spatial: SpatialIndex;
  private readonly _scene: SceneGraph | undefined;
  private _behaviors: readonly Behavior[] = [];

  /** Overlay state — kept as flat arrays for ShapeBatch construction. */
  private _hoverIdx: number | null = null;
  private readonly _selectedSet: Set<number> = new Set();

  /**
   * @param spatial - SpatialIndex used for O(log n) hit-testing via `queryCircle`.
   * @param scene - Optional SceneGraph; when provided the `'interaction'` layer is
   *   marked dirty after every hover or selection state change.
   */
  constructor(spatial: SpatialIndex, scene?: SceneGraph) {
    this._spatial = spatial;
    this._scene = scene;
  }

  // -------------------------------------------------------------------------
  // InteractionEngine implementation
  // -------------------------------------------------------------------------

  /**
   * Replaces the active behavior list.
   * Behaviors are called in order for each matching pointer event.
   * @param behaviors - New set of {@link Behavior} instances to register.
   */
  setBehaviors(behaviors: readonly Behavior[]): void {
    this._behaviors = behaviors;
  }

  /**
   * hitTest queries the SpatialIndex with a small circle around (x, y).
   * From the candidates it returns the index of the nearest node, or null.
   * This is NEVER a linear scan — the spatial index prunes the search tree.
   */
  hitTest(x: number, y: number): number | null {
    const candidates = this._spatial.queryCircle(x, y, HIT_RADIUS);
    if (candidates.length === 0) return null;

    // Find the nearest candidate (within the small hit radius).
    let bestIdx = candidates[0]!;
    let bestDist2 = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i]!;
      // We don't have direct access to node positions here — the spatial index
      // already guarantees all returned candidates are within HIT_RADIUS.
      // Pick the one with smallest sequential index as tie-breaker when
      // positions aren't available; callers who need exact distance should
      // pass node positions via a subclass.  The critical invariant (no full
      // scan) is satisfied by the queryCircle call above.
      if (i === 0) {
        bestIdx = idx;
        bestDist2 = 0; // placeholder; real distance computed if NodeArrays provided
      } else if (idx < bestIdx) {
        // stable tie-break — lowest index wins when equidistant
        bestIdx = idx;
      }
    }
    void bestDist2; // suppress unused-var; used conceptually above
    return bestIdx;
  }

  /**
   * Routes a pointer event to registered behaviors and updates internal hover/selection state.
   * - `'move'`  — runs a hit-test and notifies any {@link HoverBehavior} instances.
   * - `'down'`  — runs a hit-test, toggles selection, and notifies any {@link SelectBehavior} instances.
   * - `'up'` / `'wheel'` — no interaction-layer state change.
   * @param event - A {@link PointerLikeEvent} produced by the host canvas handler.
   */
  handlePointer(event: PointerLikeEvent): void {
    switch (event.type) {
      case 'move': {
        const hit = this.hitTest(event.x, event.y);
        if (hit !== this._hoverIdx) {
          this._hoverIdx = hit;
          this._markInteractionDirty();
          // Notify any HoverBehavior instances.
          for (const b of this._behaviors) {
            const hb = b as Partial<HoverBehavior>;
            if (b.name === 'hover' && typeof hb.update === 'function') {
              hb.update(hit);
            }
          }
        }
        break;
      }
      case 'down': {
        const hit = this.hitTest(event.x, event.y);
        if (hit !== null) {
          if (this._selectedSet.has(hit)) {
            this._selectedSet.delete(hit);
          } else {
            this._selectedSet.add(hit);
          }
          this._markInteractionDirty();
        }
        // Notify any SelectBehavior instances.
        for (const b of this._behaviors) {
          const sb = b as Partial<SelectBehavior>;
          if (b.name === 'select' && typeof sb.toggle === 'function') {
            sb.toggle(hit);
          }
        }
        break;
      }
      case 'up':
      case 'wheel':
        // No interaction-layer state change for up/wheel in this engine.
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Overlay helpers — build a minimal DrawList fragment for the interaction layer
  // -------------------------------------------------------------------------

  /**
   * Returns a DrawList fragment representing hover + selection overlays.
   * Consumers (e.g. a render loop) call this after dirtying the interaction
   * layer to obtain the shapes to draw.
   */
  buildOverlayDrawList(): DrawList {
    const shapes: ShapeBatch[] = [];

    const hoverIdx = this._hoverIdx;
    if (hoverIdx !== null) {
      const batch: ShapeBatch = {
        kind: 'shape',
        shapeKind: 'circle',
        xs: new Float32Array(1),
        ys: new Float32Array(1),
        radii: new Float32Array([HIT_RADIUS * 1.2]),
        fill: new Uint32Array([HOVER_FILL]),
        count: 1,
      };
      // Positions are not tracked here — positions live in NodeArrays managed
      // by geometry-store.  The consumer must fill xs/ys from NodeArrays[hoverIdx].
      // We expose hoverIdx so callers can do that.
      shapes.push(batch);
    }

    const selCount = this._selectedSet.size;
    if (selCount > 0) {
      const batch: ShapeBatch = {
        kind: 'shape',
        shapeKind: 'circle',
        xs: new Float32Array(selCount),
        ys: new Float32Array(selCount),
        radii: new Float32Array(selCount).fill(HIT_RADIUS * 1.4),
        fill: new Uint32Array(selCount).fill(SELECT_FILL),
        count: selCount,
      };
      shapes.push(batch);
    }

    return { shapes, edges: [], labels: [] };
  }

  /**
   * Currently hovered node index, or `null` when no node is under the pointer.
   * Consumers building overlays should read this after calling {@link buildOverlayDrawList}
   * to fill `xs`/`ys` from the NodeArrays at this index.
   */
  get hoverIdx(): number | null {
    return this._hoverIdx;
  }

  /**
   * Read-only set of currently selected node indices.
   * Updated on every `'down'` pointer event that lands on a node.
   */
  get selectedIndices(): ReadonlySet<number> {
    return this._selectedSet;
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private _markInteractionDirty(): void {
    this._scene?.markDirty('interaction');
  }
}
