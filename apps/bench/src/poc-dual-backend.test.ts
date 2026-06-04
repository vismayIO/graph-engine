import { describe, expect, test } from 'bun:test';
import type { Viewport } from '@ge/contracts';
import type { EdgeBatch } from '@ge/renderer';
import { WebGLRenderer } from '@ge/renderer-webgl-stub';
import { MockRenderer } from './mock-renderer';
import { buildPocDrawList, EDGE_COUNT, NODE_COUNT, totalGlyphs } from './poc-fixture';

const VP: Viewport = { tx: 0, ty: 0, scale: 1, width: 800, height: 600 };

describe('WebGL dual-backend POC gate — Part A (pure data, no DOM)', () => {
  test('AC-1a: the SAME DrawList is consumed by two distinct Renderer backends', () => {
    const dl = buildPocDrawList();
    const gl = new WebGLRenderer();
    const mock = new MockRenderer();

    expect(() => gl.render('data', dl, VP)).not.toThrow();
    expect(() => mock.render('data', dl, VP)).not.toThrow();

    // both backends saw identical primitive counts from the same DrawList
    expect(mock.shapeInstances).toBe(NODE_COUNT);
    expect(mock.edgeInstances).toBe(EDGE_COUNT);

    const glEdge = gl.calls.find((c) => c.kind === 'edge')!;
    const glShape = gl.calls.find((c) => c.kind === 'shape')!;
    expect(glShape.instances).toBe(NODE_COUNT);
    expect(glEdge.instances).toBe(EDGE_COUNT);
  });

  test('AC-1b: labels consumed via glyph atlas — NO `text` field to fall back to', () => {
    const dl = buildPocDrawList();
    const gl = new WebGLRenderer();
    const mock = new MockRenderer();
    gl.render('label', dl, VP);
    mock.render('label', dl, VP);

    const expected = totalGlyphs();
    expect(gl.glyphQuadCounts[0]).toBe(expected);
    expect(mock.glyphCount).toBe(expected);
    expect(dl.labels[0]!.glyphIndices.length).toBe(expected);

    // structural proof: the public LabelBatch carries no string escape hatch
    expect('text' in dl.labels[0]!).toBe(false);
  });

  test('AC-1c: edges are per-instance with a uniform 8-float stride', () => {
    const dl = buildPocDrawList();
    const gl = new WebGLRenderer();
    gl.render('data', dl, VP);

    const glEdge = gl.calls.find((c) => c.kind === 'edge')!;
    expect(glEdge.perInstanceColor).toBe(true);
    expect(dl.edges[0]!.controlPoints.length).toBe(EDGE_COUNT * 8);
    expect(dl.edges[0]!.fill.length).toBe(EDGE_COUNT);
  });

  test('AC-1c adversarial: a non-8-stride (variable-length) edge batch THROWS', () => {
    const dl = buildPocDrawList();
    const bad: EdgeBatch = {
      ...dl.edges[0]!,
      controlPoints: new Float32Array(EDGE_COUNT * 8 + 3), // non-integral stride
    };
    const gl = new WebGLRenderer();
    expect(() => gl.render('data', { shapes: [], edges: [bad], labels: [] }, VP)).toThrow(
      /uniform 8-float edge stride/,
    );
  });
});
