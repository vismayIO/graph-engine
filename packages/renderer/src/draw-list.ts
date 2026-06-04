// The load-bearing boundary (Rule 1). A DrawList is DECLARATIVE typed-array command
// lists with a discriminated `kind` tag — NOT a live 2D-context proxy. No method here
// exposes beginPath/moveTo/arc, so immediate-mode semantics cannot leak into
// core/domain/interaction and a WebGL backend can consume the identical DrawList.
// (The 2d-context type name is intentionally not spelled here so the AC-2 ctx-confinement
// grep matches only packages/renderer-canvas.)

/** Discriminant identifying which primitive shape a `ShapeBatch` contains. */
export type ShapeKind = 'circle' | 'rect';

/**
 * Discriminant for the three typed-array batch kinds.
 * Used for AC-1d exhaustiveness checks when dispatching over a `Batch`.
 */
export type BatchKind = 'shape' | 'edge' | 'label' | 'icon';

/**
 * A typed-array batch of homogeneous circle or rect primitives.
 * All arrays are parallel and length-`count`; positions are in world space.
 */
export interface ShapeBatch {
  /** Batch discriminant — always `'shape'`. */
  kind: 'shape';
  /** The specific primitive shape represented by this batch. */
  shapeKind: ShapeKind;
  /** World-space x-coordinates, one per shape. */
  xs: Float32Array;
  /** World-space y-coordinates, one per shape. */
  ys: Float32Array;
  /** Per-shape radius (circles) or half-width (rects). */
  radii: Float32Array;
  /** Packed RGBA fill color per shape (0xRRGGBBAA). */
  fill: Uint32Array;
  /** Number of valid entries across all parallel arrays. */
  count: number;
}

/**
 * A typed-array batch of cubic-bezier edges, grouped by stroke style.
 * Geometry uses a uniform 8-float-per-edge stride, making the batch
 * directly consumable as a WebGL instanced draw call.
 */
export interface EdgeBatch {
  /** Batch discriminant — always `'edge'`. */
  kind: 'edge';
  /** Canvas2D draw-grouping key (batch-by-stroke); per-edge color still in `fill`. */
  strokeId: number;
  /**
   * CANONICAL, uniform-stride edge geometry: 8 floats/edge =
   * [sx,sy, c1x,c1y, c2x,c2y, tx,ty] (the standard 4-point cubic-radial edge
   * form). Instance-friendly: a vertex shader can evaluate the
   * cubic. A variable-length polyline is intentionally NOT representable here.
   */
  controlPoints: Float32Array;
  /** Packed per-edge fill color (0xRRGGBBAA); per-instance attribute (AC-1c). */
  fill: Uint32Array;
  /** Edge count; invariant: `controlPoints.length === count * 8`. */
  count: number;
}

/**
 * A typed-array batch of glyph-atlas labels.
 * Text is represented exclusively as glyph-atlas indices — there is no
 * `text: string[]` field; any fast-path string handling is private to the
 * backend renderer.
 */
export interface LabelBatch {
  /** Batch discriminant — always `'label'`. */
  kind: 'label';
  /** World-space x-coordinate of each label's anchor point. */
  xs: Float32Array;
  /** World-space y-coordinate of each label's anchor point. */
  ys: Float32Array;
  /** Rotation angle in radians for each label. */
  angles: Float32Array;
  /** Index into the glyph atlas, one entry per glyph — the sole text representation. */
  glyphIndices: Uint16Array;
  /** Start offset per label into `glyphIndices`; label `i` spans `[glyphOffsets[i], glyphOffsets[i+1])`. */
  glyphOffsets: Uint32Array;
  /** Per-glyph x-advance for horizontal glyph positioning. */
  advances: Float32Array;
  /** Number of labels (not glyphs) in this batch. */
  count: number;
  // NO `text: string[]` field. A Canvas2D fillText fast path, if any, is a PRIVATE
  // field inside renderer-canvas derived from glyphIndices — never a public DrawList field.
}

/**
 * A typed-array batch of textured node icons drawn from an icon atlas.
 * Instance-friendly: per-icon position + size + atlas index map directly to a WebGL
 * instanced textured-quad draw. `0xFFFF` in `iconId` means "no icon" (skip).
 */
export interface IconBatch {
  /** Batch discriminant — always `'icon'`. */
  kind: 'icon';
  /** World-space x-coordinate of each icon's centre. */
  xs: Float32Array;
  /** World-space y-coordinate of each icon's centre. */
  ys: Float32Array;
  /** Per-icon world-space size (the node radius; drawn at 2×size). */
  sizes: Float32Array;
  /** Atlas slot index per node; `0xFFFF` = no icon (entry skipped). */
  iconId: Uint16Array;
  /** Number of entries across the parallel arrays. */
  count: number;
}

/** Discriminated union of all batch types; use `kind` for exhaustive dispatch. */
export type Batch = ShapeBatch | EdgeBatch | LabelBatch | IconBatch;

/**
 * The top-level declarative command list produced by the graph-engine core and
 * consumed by any `Renderer` implementation. Contains three typed-array-backed
 * batch arrays — one per primitive category. Backends iterate these directly
 * on the hot path; use `batchesOf` only for tests or one-off iteration.
 */
export interface DrawList {
  /** All shape (circle/rect) batches for this frame. */
  shapes: ShapeBatch[];
  /** All cubic-bezier edge batches for this frame. */
  edges: EdgeBatch[];
  /** All glyph-atlas label batches for this frame. */
  labels: LabelBatch[];
  /** All textured-icon batches for this frame. Optional — absent means no icons. */
  icons?: IconBatch[];
}

/**
 * Named render layer passed to each `Renderer.render` / `Renderer.clear` call.
 * Layers are composited in declaration order: `background` → `grid` → `data` → `label` → `interaction`.
 */
export type LayerId = 'background' | 'grid' | 'data' | 'label' | 'interaction';

/**
 * Flatten a DrawList into a single Batch[] for exhaustive dispatch.
 * NOTE: allocates — for tests / one-off iteration, not the per-frame hot path
 * (renderers iterate the three typed-array-backed batch arrays directly).
 */
export function batchesOf(list: DrawList): Batch[] {
  const out: Batch[] = [];
  for (let i = 0; i < list.shapes.length; i++) out.push(list.shapes[i]!);
  for (let i = 0; i < list.edges.length; i++) out.push(list.edges[i]!);
  for (let i = 0; i < list.labels.length; i++) out.push(list.labels[i]!);
  const icons = list.icons ?? [];
  for (let i = 0; i < icons.length; i++) out.push(icons[i]!);
  return out;
}
