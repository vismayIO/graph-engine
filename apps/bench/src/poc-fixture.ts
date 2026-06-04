import type { DrawList } from '@ge/renderer';

export const NODE_COUNT = 500;
export const EDGE_COUNT = NODE_COUNT - 1; // a tree

function packRGBA(r: number, g: number, b: number, a: number): number {
  return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0;
}

/** glyph count assigned to label i (deterministic, 1..6) */
function glyphsForLabel(i: number): number {
  return (i % 6) + 1;
}

/**
 * Hand-constructed 500-node radial DrawList with real glyph data and 8-float/edge
 * control points — no layout engine, no DOM. Shared by Part A (bun) and Part B (CDP).
 */
export function buildPocDrawList(): DrawList {
  const n = NODE_COUNT;
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  const radii = new Float32Array(n);
  const fill = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    const r = (1 + (i % 5)) * 40;
    xs[i] = Math.cos(angle) * r;
    ys[i] = Math.sin(angle) * r;
    radii[i] = 3;
    fill[i] = packRGBA(30, 120, 220, 255);
  }

  const ec = EDGE_COUNT;
  const controlPoints = new Float32Array(ec * 8);
  const edgeFill = new Uint32Array(ec);
  for (let e = 0; e < ec; e++) {
    const child = e + 1;
    const parent = Math.floor((child - 1) / 2);
    const sx = xs[parent]!;
    const sy = ys[parent]!;
    const tx = xs[child]!;
    const ty = ys[child]!;
    const o = e * 8;
    controlPoints[o] = sx;
    controlPoints[o + 1] = sy;
    controlPoints[o + 2] = sx + (tx - sx) / 3;
    controlPoints[o + 3] = sy + (ty - sy) / 3;
    controlPoints[o + 4] = sx + (2 * (tx - sx)) / 3;
    controlPoints[o + 5] = sy + (2 * (ty - sy)) / 3;
    controlPoints[o + 6] = tx;
    controlPoints[o + 7] = ty;
    edgeFill[e] = packRGBA(150, 150, 150, 180);
  }

  const glyphOffsets = new Uint32Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    glyphOffsets[i] = total;
    total += glyphsForLabel(i);
  }
  const glyphIndices = new Uint16Array(total);
  const advances = new Float32Array(total);
  const angles = new Float32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const count = glyphsForLabel(i);
    for (let g = 0; g < count; g++) {
      glyphIndices[k] = 65 + ((i + g) % 26); // 'A'..'Z'
      advances[k] = 1;
      k++;
    }
    angles[i] = Math.atan2(ys[i]!, xs[i]!);
  }

  return {
    shapes: [{ kind: 'shape', shapeKind: 'circle', xs, ys, radii, fill, count: n }],
    edges: [{ kind: 'edge', strokeId: 0, controlPoints, fill: edgeFill, count: ec }],
    labels: [
      {
        kind: 'label',
        xs: xs.slice(),
        ys: ys.slice(),
        angles,
        glyphIndices,
        glyphOffsets,
        advances,
        count: n,
      },
    ],
  };
}

/** total glyphs across all labels in the fixture */
export function totalGlyphs(): number {
  let t = 0;
  for (let i = 0; i < NODE_COUNT; i++) t += glyphsForLabel(i);
  return t;
}
