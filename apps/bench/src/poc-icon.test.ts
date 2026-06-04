import { describe, expect, test } from 'bun:test';
import type { Viewport } from '@ge/contracts';
import type { DrawList, IconBatch } from '@ge/renderer';
import { WebGLRenderer } from '@ge/renderer-webgl-stub';
import { MockRenderer } from './mock-renderer';

const VP: Viewport = { tx: 0, ty: 0, scale: 1, width: 800, height: 600 };

function iconDrawList(n: number): DrawList {
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  const sizes = new Float32Array(n);
  const iconId = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = i;
    ys[i] = i;
    sizes[i] = 4;
    iconId[i] = i % 2 === 0 ? i : 0xffff; // half the nodes have an icon
  }
  return { shapes: [], edges: [], labels: [], icons: [{ kind: 'icon', xs, ys, sizes, iconId, count: n }] };
}

describe('IconBatch — new DrawList kind handled by both backends (exhaustiveness gate)', () => {
  test('WebGL stub + Mock consume an IconBatch (the `never` switch handles `icon`)', () => {
    const dl = iconDrawList(10);
    const gl = new WebGLRenderer();
    const mock = new MockRenderer();
    expect(() => gl.render('data', dl, VP)).not.toThrow();
    expect(() => mock.render('data', dl, VP)).not.toThrow();

    const call = gl.calls.find((c) => c.kind === 'icon')!;
    expect(call.instances).toBe(10); // one instanced textured draw covering all entries
    expect(mock.iconCount).toBe(5); // 5 had a real (non-0xFFFF) atlas id
  });

  test('WebGL stub throws on an undersized iconId buffer (adversarial symmetry)', () => {
    const bad: IconBatch = {
      kind: 'icon',
      xs: new Float32Array(4),
      ys: new Float32Array(4),
      sizes: new Float32Array(4),
      iconId: new Uint16Array(2), // fewer than count
      count: 4,
    };
    const gl = new WebGLRenderer();
    expect(() => gl.render('data', { shapes: [], edges: [], labels: [], icons: [bad] }, VP)).toThrow();
  });
});
