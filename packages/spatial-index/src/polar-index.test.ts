import { test, expect, describe } from 'bun:test';
import { PolarIndex } from './polar-index';
import type { SpatialIndex, NodeArrays } from '@ge/contracts';

function emptyNodes(): NodeArrays {
  return {
    x: new Float32Array(0),
    y: new Float32Array(0),
    radius: new Float32Array(0),
    id: new Uint32Array(0),
    parentIdx: new Uint32Array(0),
    depth: new Uint8Array(0),
    lodLevel: new Uint8Array(0),
    flags: new Uint8Array(0),
    count: 0,
  };
}

describe('PolarIndex (AC-15b)', () => {
  test('PolarIndex instance is assignable to SpatialIndex', () => {
    // Type-level: assigning to SpatialIndex-typed variable compiles
    const index: SpatialIndex = new PolarIndex();
    expect(index).toBeDefined();
  });

  test('queryCircle accepts args and throws NotImplemented', () => {
    const index: SpatialIndex = new PolarIndex();
    expect(() => index.queryCircle(0, 0, 5)).toThrow('NotImplemented: PolarIndex');
  });

  test('queryRect accepts args and throws NotImplemented', () => {
    const index: SpatialIndex = new PolarIndex();
    expect(() => index.queryRect(-10, -10, 10, 10)).toThrow('NotImplemented: PolarIndex');
  });

  test('remove throws NotImplemented', () => {
    const index: SpatialIndex = new PolarIndex();
    expect(() => index.remove(0)).toThrow('NotImplemented: PolarIndex');
  });

  test('build accepts NodeArrays without throwing', () => {
    const index: SpatialIndex = new PolarIndex();
    // build is a no-op stub — must not throw
    expect(() => index.build(emptyNodes())).not.toThrow();
  });
});
