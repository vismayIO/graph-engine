import type { Viewport } from '@ge/contracts';
import type { Batch, DrawList, LayerId, Renderer } from '@ge/renderer';
import { GlyphAtlasStub } from './glyph-atlas-stub';

/** What a (mock) GPU draw call would carry — recorded for POC-gate assertions. */
export interface DrawCallDescriptor {
  kind: Batch['kind'];
  /** number of instanced primitives this call would issue */
  instances: number;
  /** whether a per-instance color attribute was supplied */
  perInstanceColor: boolean;
}

/** Uniform stride (floats per edge) that GPU instancing requires for the 4-point cubic. */
export const EDGE_STRIDE = 8;

/**
 * The POC backend: consumes the SAME DrawList as the Canvas2D renderer and proves the
 * boundary is retained-mode + instance-friendly for every day-1 primitive. It is:
 *  - ADVERSARIAL (AC-1c): throws unless every edge has the uniform 8-float stride, so a
 *    variable-length polyline representation fails the gate at week 1.
 *  - LABEL-PORTABLE (AC-1b): reads glyphIndices/glyphOffsets via a glyph atlas; there is
 *    no `.text` field to fall back to.
 *  - EXHAUSTIVE (AC-1d): the kind-switch `default` assigns to `never`, so any future batch
 *    kind without a WebGL mirror is a `tsc` compile error.
 * No real GL is needed (trace:108).
 */
export class WebGLRenderer implements Renderer {
  /**
   * Ordered log of every mock draw call issued during the last {@link render}
   * invocation. Inspected by POC-gate assertions to confirm one instanced call
   * per batch kind.
   */
  readonly calls: DrawCallDescriptor[] = [];
  /** Per consumed LabelBatch: the number of glyph quads emitted. */
  readonly glyphQuadCounts: number[] = [];
  private readonly atlas = new GlyphAtlasStub();

  /**
   * Consume `drawList` and record mock GPU draw calls for every batch.
   *
   * Processes shapes, edges, and labels in that order. Throws immediately if
   * any batch violates GPU-instanceability constraints (wrong edge stride or
   * missing per-instance color data).
   *
   * @param _layer - Layer identifier (unused by the stub).
   * @param drawList - The draw list to consume.
   * @param _viewport - Current viewport (unused by the stub).
   */
  render(_layer: LayerId, drawList: DrawList, _viewport: Viewport): void {
    for (let i = 0; i < drawList.shapes.length; i++) this.consume(drawList.shapes[i]!);
    for (let i = 0; i < drawList.edges.length; i++) this.consume(drawList.edges[i]!);
    for (let i = 0; i < drawList.labels.length; i++) this.consume(drawList.labels[i]!);
    const icons = drawList.icons ?? [];
    for (let i = 0; i < icons.length; i++) this.consume(icons[i]!);
  }

  private consume(batch: Batch): void {
    switch (batch.kind) {
      case 'shape': {
        // adversarial symmetry with the edge branch: an under-sized color buffer is a
        // malformed per-instance attribute, so throw rather than silently degrade.
        if (batch.fill.length < batch.count) {
          throw new Error('ShapeBatch.fill must carry one packed color per shape for per-instance color');
        }
        // upload xs/ys/radii + packed fill into a mock instanced buffer
        this.calls.push({ kind: 'shape', instances: batch.count, perInstanceColor: true });
        return;
      }
      case 'edge': {
        const stride = batch.controlPoints.length / batch.count;
        if (!Number.isInteger(stride) || stride !== EDGE_STRIDE) {
          throw new Error(
            `WebGL instancing requires a uniform ${EDGE_STRIDE}-float edge stride; got ${stride} ` +
              `(controlPoints.length=${batch.controlPoints.length}, count=${batch.count}). ` +
              `A variable-length polyline is non-instanceable.`,
          );
        }
        if (batch.fill.length < batch.count) {
          throw new Error('EdgeBatch.fill must carry one packed color per edge for per-instance color');
        }
        // record one instanced draw call covering all edges, with a per-instance color attribute
        this.calls.push({ kind: 'edge', instances: batch.count, perInstanceColor: true });
        return;
      }
      case 'label': {
        let glyphs = 0;
        for (let i = 0; i < batch.count; i++) {
          const start = batch.glyphOffsets[i]!;
          const end = i + 1 < batch.glyphOffsets.length ? batch.glyphOffsets[i + 1]! : batch.glyphIndices.length;
          for (let g = start; g < end; g++) {
            this.atlas.quad(batch.glyphIndices[g]!); // atlas-friendly, no string
            glyphs++;
          }
        }
        this.glyphQuadCounts.push(glyphs);
        this.calls.push({ kind: 'label', instances: glyphs, perInstanceColor: false });
        return;
      }
      case 'icon': {
        // textured instanced quads: per-instance position + size + atlas UV (from iconId).
        // No per-instance color (the atlas supplies texels); fully instanceable.
        if (batch.iconId.length < batch.count) {
          throw new Error('IconBatch.iconId must carry one atlas index per node');
        }
        this.calls.push({ kind: 'icon', instances: batch.count, perInstanceColor: false });
        return;
      }
      default: {
        const _exhaustive: never = batch;
        throw new Error(`unhandled batch kind: ${String(_exhaustive)}`);
      }
    }
  }

  /**
   * Reset all recorded draw calls and glyph quad counts for `_layer`.
   *
   * @param _layer - Layer identifier (unused; the stub clears all state).
   */
  clear(_layer: LayerId): void {
    this.calls.length = 0;
    this.glyphQuadCounts.length = 0;
  }

  /**
   * Notify the renderer of a canvas resize.
   *
   * No-op in the stub — there is no real GL viewport to update.
   *
   * @param _w - New width in CSS pixels.
   * @param _h - New height in CSS pixels.
   * @param _dpr - Device pixel ratio.
   */
  resize(_w: number, _h: number, _dpr: number): void {
    /* mock GPU viewport — no-op */
  }
}
