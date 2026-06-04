/**
 * AC-13 smoke test: d3-shape linkRadial() / lineRadial() path command emission
 * and 4-control-point (8 floats/edge) extraction shape.
 */
import { test, expect, describe } from 'bun:test';
import { linkRadial, lineRadial } from 'd3-shape';

// ---------------------------------------------------------------------------
// Mock canvas 2D context that records path method calls (no DOM required)
// ---------------------------------------------------------------------------

interface PathCall {
  method: string;
  args: number[];
}

function makeMockContext(): { calls: PathCall[]; ctx: object } {
  const calls: PathCall[] = [];

  function record(method: string, ...args: number[]): void {
    calls.push({ method, args });
  }

  const ctx = {
    moveTo: (x: number, y: number) => record('moveTo', x, y),
    lineTo: (x: number, y: number) => record('lineTo', x, y),
    bezierCurveTo: (
      c1x: number, c1y: number,
      c2x: number, c2y: number,
      tx: number, ty: number,
    ) => record('bezierCurveTo', c1x, c1y, c2x, c2y, tx, ty),
    arc: (cx: number, cy: number, r: number, a0: number, a1: number) =>
      record('arc', cx, cy, r, a0, a1),
    closePath: () => record('closePath'),
  };

  return { calls, ctx };
}

// ---------------------------------------------------------------------------
// Helper: derive 4 cubic control points from two polar nodes (manual fallback)
// This is the same logic used in the edge renderer's fallback path.
// ---------------------------------------------------------------------------

interface PolarNode {
  angle: number;  // radians
  radius: number; // distance from origin
}

function polarToCartesian(angle: number, radius: number): [number, number] {
  // d3 radial: angle 0 = -y (12 o'clock); x = sin(a)*r, y = -cos(a)*r
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
}

function deriveControlPoints(src: PolarNode, tgt: PolarNode): Float32Array {
  const [sx, sy] = polarToCartesian(src.angle, src.radius);
  const [tx, ty] = polarToCartesian(tgt.angle, tgt.radius);

  // cubic-radial: control points interpolate along radius/angle
  const midR = (src.radius + tgt.radius) / 2;
  const [c1x, c1y] = polarToCartesian(src.angle, midR);
  const [c2x, c2y] = polarToCartesian(tgt.angle, midR);

  return new Float32Array([sx!, sy!, c1x!, c1y!, c2x!, c2y!, tx!, ty!]);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('linkRadial smoke test (AC-13)', () => {
  test('linkRadial().context(mock)(datum) emits >0 path commands', () => {
    const { calls, ctx } = makeMockContext();

    const generator = linkRadial<
      { source: [number, number]; target: [number, number] },
      [number, number]
    >()
      .angle((d) => d[0]!)
      .radius((d) => d[1]!)
      // cast needed: our mock satisfies the runtime shape but not the DOM type
      .context(ctx as unknown as null);

    // draw one link: source at angle=0, radius=50; target at angle=Math.PI/2, radius=80
    generator({ source: [0, 50], target: [Math.PI / 2, 80] });

    expect(calls.length).toBeGreaterThan(0);
    // linkRadial always starts with moveTo
    const methods = calls.map((c) => c.method);
    expect(methods).toContain('moveTo');
    // linkRadial emits bezierCurveTo for its cubic radial spline
    expect(methods.some((m) => m === 'bezierCurveTo' || m === 'lineTo')).toBe(true);
  });

  test('lineRadial().context(mock)([[a,r],...]) emits >0 path commands', () => {
    const { calls, ctx } = makeMockContext();

    const gen = lineRadial<[number, number]>()
      .angle((d) => d[0]!)
      .radius((d) => d[1]!)
      .context(ctx as unknown as null);

    gen([[0, 50], [Math.PI / 4, 70], [Math.PI / 2, 60]]);

    expect(calls.length).toBeGreaterThan(0);
    const methods = calls.map((c) => c.method);
    expect(methods).toContain('moveTo');
  });
});

describe('4-control-point extraction shape (8 floats/edge)', () => {
  test('deriveControlPoints returns Float32Array of length 8', () => {
    const src: PolarNode = { angle: 0, radius: 50 };
    const tgt: PolarNode = { angle: Math.PI / 2, radius: 80 };
    const pts = deriveControlPoints(src, tgt);
    expect(pts).toBeInstanceOf(Float32Array);
    expect(pts.length).toBe(8);
  });

  test('control point layout: [sx,sy,c1x,c1y,c2x,c2y,tx,ty]', () => {
    const src: PolarNode = { angle: 0, radius: 100 };
    const tgt: PolarNode = { angle: Math.PI, radius: 100 };
    const pts = deriveControlPoints(src, tgt);
    // angle=0 → x=sin(0)*100=0, y=-cos(0)*100=-100
    expect(pts[0]!).toBeCloseTo(0, 3);    // sx
    expect(pts[1]!).toBeCloseTo(-100, 3); // sy
    // angle=PI → x=sin(PI)*100≈0, y=-cos(PI)*100=100
    expect(pts[6]!).toBeCloseTo(0, 3);   // tx
    expect(pts[7]!).toBeCloseTo(100, 3); // ty
    // c1 is at src.angle with midR=100; same as src coords
    expect(pts[2]!).toBeCloseTo(0, 3);    // c1x = sin(0)*100
    expect(pts[3]!).toBeCloseTo(-100, 3); // c1y = -cos(0)*100
  });

  test('multiple edges: each produces 8 floats independently', () => {
    const edges: Array<[PolarNode, PolarNode]> = [
      [{ angle: 0, radius: 50 }, { angle: Math.PI / 2, radius: 80 }],
      [{ angle: Math.PI / 4, radius: 60 }, { angle: Math.PI, radius: 40 }],
      [{ angle: Math.PI / 2, radius: 90 }, { angle: (3 * Math.PI) / 2, radius: 70 }],
    ];

    const allPts = new Float32Array(edges.length * 8);
    for (let i = 0; i < edges.length; i++) {
      const [src, tgt] = edges[i]!;
      const pts = deriveControlPoints(src!, tgt!);
      allPts.set(pts, i * 8);
    }

    expect(allPts.length).toBe(edges.length * 8);
    // Verify each block of 8 is filled (non-NaN)
    for (let i = 0; i < allPts.length; i++) {
      expect(isNaN(allPts[i]!)).toBe(false);
    }
  });
});
