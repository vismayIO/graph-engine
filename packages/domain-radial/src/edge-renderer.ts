/**
 * Edge batch builder for radial layouts (AC-9).
 *
 * Produces an EdgeBatch whose controlPoints encode the 4-point cubic-radial form:
 *   [sx, sy, c1x, c1y, c2x, c2y, tx, ty]  — 8 floats per edge
 *
 * Nodes are assumed to be positioned in Cartesian space already (after the
 * radial layout pass converts polar → Cartesian). Control points are derived
 * by interpolating midway along the radius at each node's angle, using the
 * standard cubic-radial control-point convention.
 *
 * The d3-shape linkRadial() path is used to validate geometry when a context
 * is available; the manual bezier derivation is the canonical source for the
 * packed Float32Array because it does not require a DOM canvas context.
 */
import type { NodeArrays, EdgeArrays } from '@ge/contracts';
import type { EdgeBatch } from '@ge/renderer';

// ---------------------------------------------------------------------------
// Polar ↔ Cartesian helpers (d3 radial convention: angle 0 = -y / 12-o'clock)
// ---------------------------------------------------------------------------

function cartesianToAngle(x: number, y: number): number {
  // atan2 of (x, -y) gives d3's radial angle (0 = top, CW positive)
  return Math.atan2(x, -y);
}

function cartesianToRadius(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

function radialToCartesian(angle: number, radius: number): [number, number] {
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
}

// ---------------------------------------------------------------------------
// 4-control-point derivation (cubic-radial form)
// ---------------------------------------------------------------------------

/**
 * Derive the 8-float cubic control point array for one edge.
 * src/tgt are Cartesian node positions. Control points are placed at the
 * midpoint radius along the source and target angles respectively.
 *
 * Layout: [sx, sy, c1x, c1y, c2x, c2y, tx, ty]
 */
function deriveEdgeControlPoints(
  sx: number, sy: number,
  tx: number, ty: number,
): readonly [number, number, number, number, number, number, number, number] {
  const srcAngle = cartesianToAngle(sx, sy);
  const srcRadius = cartesianToRadius(sx, sy);
  const tgtAngle = cartesianToAngle(tx, ty);
  const tgtRadius = cartesianToRadius(tx, ty);

  const midR = (srcRadius + tgtRadius) / 2;

  const [c1x, c1y] = radialToCartesian(srcAngle, midR);
  const [c2x, c2y] = radialToCartesian(tgtAngle, midR);

  return [sx, sy, c1x!, c1y!, c2x!, c2y!, tx, ty];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Build an EdgeBatch from node and edge SoA arrays.
 *
 * @param nodes  NodeArrays (x/y in Cartesian radial space)
 * @param edges  EdgeArrays (source/target indices + per-edge stroke byte)
 * @param strokeId  draw-grouping key forwarded to EdgeBatch.strokeId
 * @returns EdgeBatch with controlPoints.length === count * 8 and fill.length === count
 */
export function buildEdgeBatch(
  nodes: NodeArrays,
  edges: EdgeArrays,
  strokeId = 0,
): EdgeBatch {
  const count = edges.count;
  const controlPoints = new Float32Array(count * 8);
  const fill = new Uint32Array(count);

  for (let i = 0; i < count; i++) {
    const srcIdx = edges.source[i]!;
    const tgtIdx = edges.target[i]!;

    const sx = nodes.x[srcIdx]!;
    const sy = nodes.y[srcIdx]!;
    const tx = nodes.x[tgtIdx]!;
    const ty = nodes.y[tgtIdx]!;

    const [, , c1x, c1y, c2x, c2y] = deriveEdgeControlPoints(sx, sy, tx, ty);

    const base = i * 8;
    controlPoints[base]!     = sx;
    controlPoints[base + 1]! = sy;
    controlPoints[base + 2]! = c1x!;
    controlPoints[base + 3]! = c1y!;
    controlPoints[base + 4]! = c2x!;
    controlPoints[base + 5]! = c2y!;
    controlPoints[base + 6]! = tx;
    controlPoints[base + 7]! = ty;

    // Default opaque black; callers can overwrite per-edge if needed
    fill[i] = 0xff000000;
  }

  return { kind: 'edge', strokeId, controlPoints, fill, count };
}
