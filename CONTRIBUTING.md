# Contributing

Thanks for working on `graph-engine`. This guide covers setup, the invariants that keep the
engine fast and replaceable, and how to add new pieces. Read
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) first for the why.

## Setup

```sh
bun install                 # workspaces + d3/comlink/tsup/vite
turbo run check-types       # strict TS across all packages — must be clean
turbo run build             # tsup ESM + .d.ts per package; Vite for apps
bun run test                # bun test, scoped to our packages (vendor excluded)
```

Toolchain: TypeScript 5.9 (strict), bun, turbo, Node ≥18. Each `packages/*` ships ESM +
`.d.ts`; package `exports` point at `src/` for dev (bun runs TS directly).

## Invariants (do not break these)

These are enforced by tests/grep/`check-types` — a PR that violates one will fail.

1. **`CanvasRenderingContext2D` lives only in `@ge/renderer-canvas`.** Everywhere else,
   produce a `DrawList`. Check: `grep -rlE "CanvasRenderingContext2D|getContext\(['\"]2d" packages --include="*.ts"` must list only `renderer-canvas`.
2. **No `d3-selection` / `d3-zoom` / SVG.** d3 is math/layout/spatial + `d3-shape` into
   canvas only. Check: `grep -rE "from ['\"]d3-selection|from ['\"]d3-zoom" packages apps`.
3. **No renderer-type branching** (`renderer === …`, `instanceof` renderer, `isCanvas`) in
   core/domain/viewport/interaction/animation — the backend is chosen once, behind `Renderer`.
4. **`DrawList` stays declarative + exhaustive.** New batch kinds go in the discriminated
   union and every `Renderer` backend must handle them (the `never`-switch makes a missing
   mirror a compile error). `EdgeBatch.controlPoints` stays a uniform 8 floats/edge;
   `LabelBatch` carries glyph indices, never a `text` string.
5. **Zero per-frame allocation** on the render/animation hot path — use the SoA store +
   object pools + reused typed arrays. The bench heap check (`< 20%` growth) is the regressor.
6. **No linear scans** for hover/click/drag — go through `SpatialIndex`.
7. **Interfaces live in `@ge/contracts`.** Concrete packages import the interface, never
   redefine it. A swappable module is registered via `@ge/core` `register(category,type,Ctor)`.

Run the WebGL POC gate after touching the renderer boundary or `DrawList`:
`bun test apps/bench/src/poc-dual-backend.test.ts`.

## How to add things

- **A renderer backend:** implement `Renderer` from `@ge/renderer` (consume `DrawList`).
  Keep all backend-specific context inside the new package. Mirror every `Batch.kind`.
- **A layout:** implement `LayoutEngine` from `@ge/contracts`; return `{positions, edgeIndex, radius}`.
- **A spatial index:** implement `SpatialIndex`; `QuadtreeIndex` is the reference, `PolarIndex`
  shows the registered-stub seam.
- **A behavior:** implement `Behavior` in `@ge/interaction`; the controller/host invokes it.
- **A domain (new chart type):** build `EdgeBatch`/`LabelBatch` from the SoA store (see
  `@ge/domain-radial`); expose it through (or alongside) `@ge/graph`.
- **A new package:** add `packages/<name>/` with `package.json` (`@ge/<name>`, `exports` →
  `src/index.ts`, scripts `build`=`tsup`, `check-types`=`tsc --noEmit`), `tsconfig.json`
  extending `../../tsconfig.base.json`, `tsup.config.ts`, and `src/index.ts`. Use DOM `lib`
  only if the package needs the DOM (most are DOM-free). `bun install` to wire it.

## Code conventions

- Strict TS: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`.
  Use `import type` / `export type` for types; `arr[i]!` (or guard) for indexed access.
- Public exports get a TSDoc `/** … */` comment on the declaration (editor hovers).
- Keep modules DOM-free unless they must touch the DOM; document which a package is.
- Tests use `bun:test` and live next to source as `*.test.ts` (excluded from `tsc` via each
  `tsconfig.json` exclude; they run under `bun test`).

## Before you push

- [ ] `turbo run check-types` clean
- [ ] `turbo run build` green
- [ ] `bun run test` green (incl. the POC gate if the renderer/DrawList changed)
- [ ] grep invariants (1–2 above) clean
- [ ] docs updated if the public API changed (`packages/<pkg>/README.md`, `packages/graph/README.md`)

## Commits

Branch off `main` (default). Keep commits scoped. Commit/push only when asked. Commit message
trailer:

```
Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
```
