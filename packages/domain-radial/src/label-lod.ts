/**
 * Label LOD batch builder (AC-13: label LOD).
 *
 * Visibility rules (viewportNodeSize = radius * scale):
 *   < 4px  → hide all labels
 *   < 8px  → show only root nodes (parentIdx[i] === i or depth===0) and
 *             high-degree nodes (flagged via flags byte bit 0)
 *   >=16px → show all labels
 *   8–15px → show priority labels (same as <8px rule)
 *
 * Output: LabelBatch with NO text field — glyphIndices/glyphOffsets/advances
 * are populated via the caller-supplied glyphLookup function.
 */
import type { NodeArrays } from '@ge/contracts';
import type { LabelBatch } from '@ge/renderer';

/**
 * Options for {@link buildLabelBatch}.
 *
 * `scale` drives the LOD visibility thresholds; `glyphLookup` resolves a node
 * identifier to its pre-shaped glyph index run so that the batch builder
 * remains font-renderer agnostic.
 */
export interface LabelBatchOpts {
  /** Current viewport scale (pixels per world unit). Used to compute viewportNodeSize = radius * scale. */
  scale: number;
  /** Returns the glyph index run for a given node id; may return an empty array for nodes with no label. */
  glyphLookup: (nodeId: number) => Uint16Array;
}

// flag bit 0 = high-degree / priority label
const FLAG_PRIORITY = 0x01;

/**
 * Determine whether a node should have its label visible at the given scale.
 */
function isLabelVisible(
  i: number,
  nodes: NodeArrays,
  scale: number,
): boolean {
  const radius = nodes.radius[i]!;
  const viewportSize = radius * scale;

  if (viewportSize < 4) return false;
  if (viewportSize >= 16) return true;

  // 4–15px: show only root or high-priority nodes
  const isRoot = nodes.depth[i] === 0;
  const isHighDegree = (nodes.flags[i]! & FLAG_PRIORITY) !== 0;
  return isRoot || isHighDegree;
}

/**
 * Compute the angle (radians) that a label should be rendered at.
 * For radial layouts, labels tangent to the circumference: atan2(x, -y).
 */
function nodeAngle(i: number, nodes: NodeArrays): number {
  const x = nodes.x[i]!;
  const y = nodes.y[i]!;
  return Math.atan2(x, -y);
}

/**
 * Build a LabelBatch from NodeArrays using LOD visibility rules.
 *
 * @param nodes       NodeArrays (x/y in Cartesian radial space, radius, depth, flags)
 * @param opts.scale        viewport scale for computing viewportNodeSize
 * @param opts.glyphLookup  maps node id → Uint16Array of glyph indices
 */
export function buildLabelBatch(
  nodes: NodeArrays,
  opts: LabelBatchOpts,
): LabelBatch {
  const { scale, glyphLookup } = opts;

  // First pass: collect visible node indices and their glyph runs
  const visibleIndices: number[] = [];
  const glyphRuns: Uint16Array[] = [];
  let totalGlyphs = 0;

  for (let i = 0; i < nodes.count; i++) {
    if (!isLabelVisible(i, nodes, scale)) continue;

    const nodeId = nodes.id[i]!;
    const run = glyphLookup(nodeId);
    visibleIndices.push(i);
    glyphRuns.push(run);
    totalGlyphs += run.length;
  }

  const count = visibleIndices.length;

  // Allocate typed arrays
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);
  const angles = new Float32Array(count);
  const glyphIndices = new Uint16Array(totalGlyphs);
  const glyphOffsets = new Uint32Array(count + 1); // sentinel at end
  const advances = new Float32Array(totalGlyphs);

  // Second pass: fill arrays
  let glyphCursor = 0;
  for (let li = 0; li < count; li++) {
    const ni = visibleIndices[li]!;
    xs[li] = nodes.x[ni]!;
    ys[li] = nodes.y[ni]!;
    angles[li] = nodeAngle(ni, nodes);
    glyphOffsets[li] = glyphCursor;

    const run = glyphRuns[li]!;
    for (let g = 0; g < run.length; g++) {
      glyphIndices[glyphCursor + g] = run[g]!;
      // Default advance of 8 world units per glyph; callers can supply real metrics
      advances[glyphCursor + g] = 8;
    }
    glyphCursor += run.length;
  }
  // sentinel: glyphOffsets[count] marks the end of the last label's glyph run
  glyphOffsets[count] = glyphCursor;

  return {
    kind: 'label',
    xs,
    ys,
    angles,
    glyphIndices,
    glyphOffsets,
    advances,
    count,
  };
}
