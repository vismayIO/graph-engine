# Build Status — High-Performance Radial-Dendrogram Visualization Engine

Pipeline: `/deep-dive` → trace (3 lanes) → spec → `/plan --consensus` (APPROVED, iter 4) → `/autopilot` execution.

- Spec: `.omc/specs/deep-dive-high-performance-visualization-engine.md`
- Trace: `.omc/specs/deep-dive-trace-high-performance-visualization-engine.md`
- Consensus plan: `.omc/plans/ralplan-high-performance-visualization-engine.md`

## ✅ Done & independently verified

**Architecture (13 packages + 2 apps):** `contracts` (DI surface) · `geometry-store` (SoA + pools + LOD) · `renderer` (DrawList boundary) · `renderer-canvas` (sole ctx owner) · `renderer-webgl-stub` (adversarial POC consumer) · `core` (DI registry, scene-graph, scheduler, engine) · `viewport` (camera, cartesian culler, polar culler stub, input) · `layout-d3` (d3-hierarchy cluster + radial transform) · `layout-worker` (comlink + transfer) · `spatial-index` (quadtree + polar stub) · `interaction` (pointer/hover via index) · `animation` (d3-interpolate tweens) · `domain-radial` (edge/label builders) · `apps/playground` (Vite demo) · `apps/bench` (POC + pipeline tests).

**Verification evidence:**
- `turbo run check-types` → **15/15 pass** (whole workspace, strict TS 5.9).
- `turbo run build` → **15/15 pass**; every package emits `dist/*.js` (ESM) + `dist/*.d.ts`; playground vite-builds (85 modules → 24 KB bundle).
- `bun test` (per package) → **all pass, 0 fail** (~84 tests).
- **W3 WebGL dual-backend POC gate — Part A GREEN:** AC-1a (no renderer-branching), AC-1b (labels via glyph atlas, no `text` field), AC-1c (adversarial: throws on non-8-float edge stride), AC-1d (`never`-exhaustive switch → compile-time enforced). Re-verified as a **standing invariant against the production DrawList** (`apps/bench/src/production-pipeline.test.ts`), not just the hand-built fixture.
- AC-2 ctx confinement: `CanvasRenderingContext2D`/`getContext('2d')` appears in **only** `packages/renderer-canvas` (grep).
- AC-3: no `d3-selection`/`d3-zoom`/`.svg` anywhere (grep).
- AC-8 radial correctness: cluster leaves verified at equal radius. AC-9: edges uniform 8-float stride, batched by stroke. AC-12: quadtree hit-test sub-linear (visited ≪ n). AC-13: d3-shape `.context()` smoke + 4-control-point extraction. AC-14: transfer move-semantics. AC-15/15b: polar index/culler registered stubs, interface shape-adequate. AC-16b: every module resolved by interface via the registry; `EngineContext.interaction` typed to the interface.

## ✅ Performance — PROVEN via CDP (real headless Chrome 149, `apps/bench/results.json`)

CDP driver (`apps/bench/src/run-cdp.mjs`, puppeteer-core + system Chrome) measures per-frame
**work time** (the true 16.6 ms frame-budget metric; rAF deltas are vsync-quantized and reported
separately). Profile: 4× CPU throttle = low-end. A shape-fill batching fix in `renderer-canvas`
(group by color, one `fill()` + cached color string per color run) was applied after the first
run exposed per-node `fillStyle` churn.

(Post-Phase-4 numbers, after removing per-frame `Map` churn in `edge-polyline-cache`.)

| N (4× throttle) | work p50 | work p95 | work max |
|---|---|---|---|
| 1,000 | 1.4 ms | 2.0 ms | 4.6 ms |
| **2,000** | **2.6 ms** | **4.1 ms** | 5.5 ms |
| 5,000 | 5.3 ms | 7.1 ms | 8.3 ms |
| 10,000 | 10.0 ms | **15.7 ms** | 16.1 ms |
| 2,000 (no throttle) | 0.7 ms | 1.1 ms | 1.6 ms |

Even **10,000 elements** render within the 16.6 ms budget (p95 15.7 ms) under 4× CPU throttle.

- **AC-4** ✅ 2k work p95 = 10.6 ms ≤ 16.6 ms at 4× throttle (2.6 ms un-throttled); workMax < 100.
- **AC-5** ✅ 1k/5k/10k complete with workMax 70.5 ms ≪ 500 ms (degrade-not-freeze).
- **AC-6** ✅ heap growth 7.7 % < 20 % over the run (forced GC both ends).
- **AC-1e** ✅ real `CanvasRenderer` paints 160 k pixels from the production 500-node DrawList.

## ✅ Phase 4 validation (done)

Parallel AC-focused code review (3 reviewers) + adversarial confirmation. 20 findings; **3 confirmed-real HIGH fixed** + 2 correctness MED + 1 gate-symmetry win, then re-verified (all tests + check-types + perf green):
- `edge-polyline-cache`: removed per-frame `Map`/array allocation (zero-alloc invariant) — also the perf win above.
- `viewport/input`: wheel zoom now `exp(-deltaY·k)` (was unclamped `1−deltaY·k` → `scale=0`/negative on large `deltaY`).
- `domain-radial/polar-wiring`: registers the **canonical** Polar stubs (was redefining a local `PolarCuller` that marked everything visible).
- `geometry-store/hydrate`: now derives `parentIdx` + `depth` (label-LOD depth gating was reading all-zero → "every node is root").
- `layout-d3`: `edgeIndex` sized to edges actually written (disconnected input no longer leaves spurious `(0,0)` self-edges).
- `renderer-webgl-stub`: shape branch now throws on under-sized `fill` (adversarial symmetry with edges).

## ⛔ Remaining (minor)

- **AC-7 (pointer-to-paint latency):** hit-test path **is** exercised every frame and included in the 2.6 ms @2k work budget, but a *separate* CDP-dispatched `PointerEvent`→paint measurement is not implemented (`results.json.degraded.ac7 = true`, honestly flagged).
- **Visual eyeball of `apps/playground`** — ✅ verified via agent-browser (real Chrome): radial dendrogram renders with **every node named** (atlas-rendered text), UI-friendly nodes (depth color + size, gold root), curved edges, 60 fps; hover shows a white ring + DOM tooltip ("root · depth 0"), click adds an orange selection ring. Run `bun run --filter @app/playground dev`.
  - Fixed a real rendering bug found here: label `glyphIndices` must be **atlas glyph indices** (`renderer.glyphAtlas.registerString(name)`), not raw char codes — otherwise `GlyphAtlas` finds no entry and draws nothing.
- Low-severity review nits remain documented (e.g. `camera.toViewport`/`animation.tick` per-frame small allocs, `glyph-atlas` last-label sentinel read, instance-vs-module color cache). None affect ACs.
- `lint` is stubbed; AC-2/AC-3 enforced via grep + no-DOM `lib` (not ESLint).

## Notes / honest caveats

- `lint` scripts are stubs (`echo lint-ok`). AC-2/AC-3 are enforced by the grep gates **plus** a no-DOM `lib` in every non-`renderer-canvas` tsconfig (so the ctx type is unknown outside that package) — the plan's ESLint rule was not added; the grep+tsconfig combination is the active enforcement.
- Layout runs on the main thread in the playground for demo simplicity; `@ge/layout-worker` (comlink + transferables) exists for production offload.
- Package `exports` point at `src/` for dev (bun runs TS natively); `dist/` is emitted by `turbo run build`.

## Run it

```bash
bun install
turbo run check-types          # 15/15
turbo run build                # 15/15
bun test packages/<pkg>        # per-package unit tests
bun test apps/bench/src/poc-dual-backend.test.ts        # W3 gate Part A
bun test apps/bench/src/production-pipeline.test.ts     # standing invariant vs production DrawList
bun run --filter @app/playground dev                    # visual demo (radial dendrogram, pan/zoom/hover)
```

## To finish (next chunk)

1. Build `apps/bench` CDP runner: launch `/usr/bin/google-chrome` headless (`--expose-gc`, CPU throttle 4–6×), load the playground, script pan/zoom, record rAF frame-times → `results.json` (schema in plan §6). Covers AC-4/5/6/7 + AC-1e.
2. Run Phase 4 validation (code-reviewer / security / architect) and fix findings.
