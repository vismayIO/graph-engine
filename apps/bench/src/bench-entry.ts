// In-page bench harness. Wires the full engine for a parameterizable node count
// (?n=) and exposes window.__bench for the CDP driver to drive frames + read metrics.
import type { DrawList, LabelBatch, LayerId, ShapeBatch } from '@ge/renderer';
import type { HierarchyInput } from '@ge/contracts';
import { TypedGeometryStore } from '@ge/geometry-store';
import { RadialClusterLayout } from '@ge/layout-d3';
import { buildEdgeBatch, buildLabelBatch } from '@ge/domain-radial';
import { CanvasRenderer } from '@ge/renderer-canvas';
import { Camera } from '@ge/viewport';
import { QuadtreeIndex } from '@ge/spatial-index';

interface SweepMetrics {
  n: number;
  frames: number;
  // rAF interval (vsync-quantized → displayed framerate)
  p50: number;
  p95: number;
  p99: number;
  maxFrame: number;
  // synchronous per-frame WORK time (the real 16.6ms frame-budget metric, not vsync-bound)
  workP50: number;
  workP95: number;
  workP99: number;
  workMax: number;
}
interface BenchApi {
  ready: boolean;
  nodeCount: number;
  run(durationMs: number): Promise<SweepMetrics>;
  renderEquivalencePaintCount(): number;
}
declare global {
  interface Window {
    __bench: BenchApi;
  }
}

function packRGBA(r: number, g: number, b: number, a: number): number {
  return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0;
}
function genBalancedTree(count: number, branching: number): HierarchyInput {
  const parentIndex = new Int32Array(count);
  parentIndex[0] = -1;
  for (let i = 1; i < count; i++) parentIndex[i] = Math.floor((i - 1) / branching);
  return { count, parentIndex };
}
function glyphLookup(id: number): Uint16Array {
  const s = String(id);
  const a = new Uint16Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

const params = new URLSearchParams(location.search);
const N = Math.max(1, Number.parseInt(params.get('n') ?? '2000', 10));
const W = window.innerWidth || 1280;
const H = window.innerHeight || 800;
const dpr = window.devicePixelRatio || 1;

const store = new TypedGeometryStore();
store.hydrate(new RadialClusterLayout().layout(genBalancedTree(N, 4)));
store.nodes.radius.fill(4);

const nodeFill = new Uint32Array(store.nodes.count);
nodeFill.fill(packRGBA(64, 156, 255, 255));
const nodesDL: DrawList = {
  shapes: [
    {
      kind: 'shape',
      shapeKind: 'circle',
      xs: store.nodes.x,
      ys: store.nodes.y,
      radii: store.nodes.radius,
      fill: nodeFill,
      count: store.nodes.count,
    } satisfies ShapeBatch,
  ],
  edges: [],
  labels: [],
};
const edgeBatch = buildEdgeBatch(store.nodes, store.edges, 0);
edgeBatch.fill.fill(packRGBA(110, 130, 160, 150));
const edgesDL: DrawList = { shapes: [], edges: [edgeBatch], labels: [] };

const renderer = new CanvasRenderer(W, H, dpr);
const stage = document.getElementById('stage')!;
for (const id of ['background', 'grid', 'data', 'label', 'interaction'] as LayerId[]) {
  const c = renderer.canvasFor(id);
  if (c) {
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    c.style.position = 'absolute';
    c.style.inset = '0';
    stage.appendChild(c);
  }
}
const camera = new Camera(W, H);
camera.tx = W / 2;
camera.ty = H / 2;
const index = new QuadtreeIndex();
index.build(store.nodes);

let lastScale = -1;
let labelBatch: LabelBatch = buildLabelBatch(store.nodes, { scale: camera.scale, glyphLookup });

function renderAll(): void {
  const vp = camera.toViewport();
  renderer.clear('grid');
  renderer.render('grid', edgesDL, vp);
  renderer.clear('data');
  renderer.render('data', nodesDL, vp);
  // rebuild label LOD only on a significant zoom change (avoid per-frame allocation)
  if (lastScale < 0 || Math.abs(camera.scale - lastScale) / lastScale > 0.05) {
    labelBatch = buildLabelBatch(store.nodes, { scale: camera.scale, glyphLookup });
    lastScale = camera.scale;
  }
  renderer.clear('label');
  renderer.render('label', { shapes: [], edges: [], labels: [labelBatch] }, vp);
}

function pct(arr: number[]): (p: number) => number {
  const s = [...arr].sort((a, b) => a - b);
  return (p: number): number => (s.length === 0 ? 0 : s[Math.min(s.length - 1, Math.floor(p * s.length))]!);
}
function summarize(deltas: number[], work: number[], n: number): SweepMetrics {
  const r = pct(deltas);
  const w = pct(work);
  const wmax = work.length === 0 ? 0 : Math.max(...work);
  const rmax = deltas.length === 0 ? 0 : Math.max(...deltas);
  return {
    n,
    frames: deltas.length,
    p50: +r(0.5).toFixed(2), p95: +r(0.95).toFixed(2), p99: +r(0.99).toFixed(2), maxFrame: +rmax.toFixed(2),
    workP50: +w(0.5).toFixed(2), workP95: +w(0.95).toFixed(2), workP99: +w(0.99).toFixed(2), workMax: +wmax.toFixed(2),
  };
}

const api: BenchApi = {
  ready: false,
  nodeCount: N,
  run(durationMs: number): Promise<SweepMetrics> {
    return new Promise<SweepMetrics>((resolve) => {
      const deltas: number[] = [];
      const work: number[] = [];
      let prev = performance.now();
      const t0 = prev;
      const loop = (now: number): void => {
        const dt = now - prev;
        prev = now;
        const el = now - t0;
        const ws = performance.now();
        const t = el / 1000;
        camera.tx = W / 2 + Math.cos(t) * 100;
        camera.ty = H / 2 + Math.sin(t) * 100;
        camera.scale = 1 + 0.4 * Math.sin(t * 1.3);
        // exercise the interaction (hit-test) path under load every frame
        const [wx, wy] = camera.screenToWorld(W / 2 + Math.cos(t * 2) * 200, H / 2 + Math.sin(t * 2) * 200);
        index.queryCircle(wx, wy, 16);
        renderAll();
        const workMs = performance.now() - ws;
        if (el > 200) {
          // skip warmup frames
          deltas.push(dt);
          work.push(workMs);
        }
        if (el < durationMs) requestAnimationFrame(loop);
        else resolve(summarize(deltas, work, N));
      };
      requestAnimationFrame(loop);
    });
  },
  renderEquivalencePaintCount(): number {
    const vp = camera.toViewport();
    renderer.clear('data');
    renderer.render('data', { shapes: nodesDL.shapes, edges: [edgeBatch], labels: [] }, vp);
    const c = renderer.canvasFor('data');
    if (!c) return 0;
    const ctx = c.getContext('2d');
    if (!ctx) return 0;
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    let painted = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) painted++;
    return painted;
  },
};
window.__bench = api;
api.ready = true;
