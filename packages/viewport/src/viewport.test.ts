import { describe, expect, test } from 'bun:test';
import type { NodeArrays, Viewport } from '@ge/contracts';
import { Camera } from './camera.js';
import { CartesianCuller, PolarCuller } from './culler.js';
import { InputController } from './input.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeNodes(xs: number[], ys: number[], radii?: number[]): NodeArrays {
  const count = xs.length;
  const x = new Float32Array(xs);
  const y = new Float32Array(ys);
  const radius = new Float32Array(radii ?? new Array<number>(count).fill(1));
  return {
    x,
    y,
    radius,
    id: new Uint32Array(count),
    parentIdx: new Uint32Array(count),
    depth: new Uint8Array(count),
    lodLevel: new Uint8Array(count),
    flags: new Uint8Array(count),
    count,
  };
}

// ---------------------------------------------------------------------------
// Camera — pan
// ---------------------------------------------------------------------------

describe('Camera pan', () => {
  test('starts at origin', () => {
    const cam = new Camera(800, 600);
    expect(cam.tx).toBe(0);
    expect(cam.ty).toBe(0);
    expect(cam.scale).toBe(1);
  });

  test('accumulates pan deltas', () => {
    const cam = new Camera(800, 600);
    cam.pan(10, 20);
    cam.pan(-3, 5);
    expect(cam.tx).toBe(7);
    expect(cam.ty).toBe(25);
  });

  test('toViewport reflects mutation', () => {
    const cam = new Camera(400, 300);
    cam.pan(50, 75);
    const vp: Viewport = cam.toViewport();
    expect(vp.tx).toBe(50);
    expect(vp.ty).toBe(75);
    expect(vp.width).toBe(400);
    expect(vp.height).toBe(300);
  });
});

// ---------------------------------------------------------------------------
// Camera — zoom
// ---------------------------------------------------------------------------

describe('Camera zoom', () => {
  test('zoom doubles scale', () => {
    const cam = new Camera(800, 600);
    cam.zoom(2, 0, 0);
    expect(cam.scale).toBeCloseTo(2);
  });

  test('zoom about screen center keeps world point fixed', () => {
    const cam = new Camera(800, 600);
    // Place world origin at screen (100, 100)
    cam.pan(100, 100);
    // Zoom x2 about screen point (100, 100)
    cam.zoom(2, 100, 100);
    // The world point (0,0) should still map to screen (100, 100)
    const [sx, sy] = cam.worldToScreen(0, 0);
    expect(sx).toBeCloseTo(100);
    expect(sy).toBeCloseTo(100);
  });

  test('zoom about non-origin keeps anchor fixed', () => {
    const cam = new Camera(800, 600);
    // Zoom x2 about screen point (400, 300)
    cam.zoom(2, 400, 300);
    // world point under (400,300) before zoom was (400,300)/1 = (400,300)
    const [sx, sy] = cam.worldToScreen(400, 300);
    expect(sx).toBeCloseTo(400);
    expect(sy).toBeCloseTo(300);
  });

  test('scale halves on factor 0.5', () => {
    const cam = new Camera(800, 600);
    cam.zoom(0.5, 0, 0);
    expect(cam.scale).toBeCloseTo(0.5);
  });
});

// ---------------------------------------------------------------------------
// Camera — worldToScreen / screenToWorld roundtrip
// ---------------------------------------------------------------------------

describe('Camera coordinate transforms', () => {
  test('worldToScreen roundtrip via screenToWorld', () => {
    const cam = new Camera(800, 600);
    cam.pan(50, 30);
    cam.zoom(1.5, 400, 300);
    const wx = 120;
    const wy = 80;
    const [sx, sy] = cam.worldToScreen(wx, wy);
    const [bx, by] = cam.screenToWorld(sx, sy);
    expect(bx).toBeCloseTo(wx);
    expect(by).toBeCloseTo(wy);
  });
});

// ---------------------------------------------------------------------------
// CartesianCuller
// ---------------------------------------------------------------------------

describe('CartesianCuller', () => {
  const culler = new CartesianCuller();
  const viewport: Viewport = { tx: 0, ty: 0, scale: 1, width: 100, height: 100 };

  test('marks on-screen node as 1', () => {
    const nodes = makeNodes([50], [50]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(1);
  });

  test('marks off-screen node (far right) as 0', () => {
    // x=300 >> width=100+margin=164
    const nodes = makeNodes([300], [50]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(0);
  });

  test('marks off-screen node (far below) as 0', () => {
    const nodes = makeNodes([50], [300]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(0);
  });

  test('marks off-screen node (far left) as 0', () => {
    const nodes = makeNodes([-300], [50]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(0);
  });

  test('marks off-screen node (above) as 0', () => {
    const nodes = makeNodes([50], [-300]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(0);
  });

  test('mixed: 2 on-screen, 2 off-screen', () => {
    // viewport 100x100 scale=1; margin=64 so effective [-64,164]x[-64,164]
    const nodes = makeNodes(
      [10,  90,  200, -200],
      [10,  90,  200, -200],
    );
    const out = new Uint8Array(4);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(1);  // (10,10)  — in
    expect(out[1]).toBe(1);  // (90,90)  — in
    expect(out[2]).toBe(0);  // (200,200)— out
    expect(out[3]).toBe(0);  // (-200,-200)— out
  });

  test('node within margin (just outside edge) is visible', () => {
    // x=130 is outside width=100 but within margin of 64 (100+64=164)
    const nodes = makeNodes([130], [50]);
    const out = new Uint8Array(1);
    culler.cull(nodes, viewport, out);
    expect(out[0]).toBe(1);
  });

  test('respects viewport pan offset (tx=100)', () => {
    // world node at x=0,y=0 with tx=100 maps to screen x=100 (inside 100x100)
    const vp: Viewport = { tx: 100, ty: 100, scale: 1, width: 100, height: 100 };
    const nodes = makeNodes([0], [0]);
    const out = new Uint8Array(1);
    culler.cull(nodes, vp, out);
    expect(out[0]).toBe(1);
  });

  test('respects viewport scale', () => {
    // world node at x=200 with scale=0.1 maps to screen x=20 (inside 100x100)
    const vp: Viewport = { tx: 0, ty: 0, scale: 0.1, width: 100, height: 100 };
    const nodes = makeNodes([200], [50]);
    const out = new Uint8Array(1);
    culler.cull(nodes, vp, out);
    expect(out[0]).toBe(1);
  });

  test('returns the same out array reference', () => {
    const nodes = makeNodes([50], [50]);
    const out = new Uint8Array(1);
    const result = culler.cull(nodes, viewport, out);
    expect(result).toBe(out);
  });
});

// ---------------------------------------------------------------------------
// PolarCuller — stub throws NotImplemented
// ---------------------------------------------------------------------------

describe('PolarCuller', () => {
  test('cull throws NotImplemented', () => {
    const polar = new PolarCuller();
    const nodes = makeNodes([0], [0]);
    const out = new Uint8Array(1);
    const viewport: Viewport = { tx: 0, ty: 0, scale: 1, width: 100, height: 100 };
    expect(() => polar.cull(nodes, viewport, out)).toThrow('NotImplemented: PolarCuller');
  });
});

// ---------------------------------------------------------------------------
// InputController
// ---------------------------------------------------------------------------

describe('InputController', () => {
  test('drag pans the camera', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    ctrl.apply({ type: 'down', x: 100, y: 100, buttons: 1 }, cam);
    ctrl.apply({ type: 'move', x: 130, y: 150, buttons: 1 }, cam);
    expect(cam.tx).toBeCloseTo(30);
    expect(cam.ty).toBeCloseTo(50);
  });

  test('move without down does not pan', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    ctrl.apply({ type: 'move', x: 100, y: 100, buttons: 1 }, cam);
    expect(cam.tx).toBe(0);
    expect(cam.ty).toBe(0);
  });

  test('up stops drag', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    ctrl.apply({ type: 'down', x: 0, y: 0, buttons: 1 }, cam);
    ctrl.apply({ type: 'up', x: 50, y: 50, buttons: 0 }, cam);
    ctrl.apply({ type: 'move', x: 100, y: 100, buttons: 1 }, cam);
    // after up, no pan should happen
    expect(cam.tx).toBe(0);
    expect(cam.ty).toBe(0);
  });

  test('wheel zooms about cursor position', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    // deltaY = -100 → factor = exp(-(-100)*0.001) = exp(0.1) ≈ 1.10517 (always > 0)
    ctrl.apply({ type: 'wheel', x: 400, y: 300, buttons: 0, deltaY: -100 }, cam);
    expect(cam.scale).toBeCloseTo(Math.exp(0.1));
    // world point under (400,300) before was (400,300); should still be so
    const [sx, sy] = cam.worldToScreen(400, 300);
    expect(sx).toBeCloseTo(400);
    expect(sy).toBeCloseTo(300);
  });

  test('wheel with no deltaY does not crash and uses 0', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    // deltaY absent → 0 → factor = 1 → no change
    ctrl.apply({ type: 'wheel', x: 400, y: 300, buttons: 0 }, cam);
    expect(cam.scale).toBeCloseTo(1);
  });

  test('move with buttons=0 while dragging does not pan', () => {
    const cam = new Camera(800, 600);
    const ctrl = new InputController();
    ctrl.apply({ type: 'down', x: 0, y: 0, buttons: 1 }, cam);
    // buttons released but no up event yet — pointer without button shouldn't pan
    ctrl.apply({ type: 'move', x: 50, y: 50, buttons: 0 }, cam);
    expect(cam.tx).toBe(0);
    expect(cam.ty).toBe(0);
  });
});
