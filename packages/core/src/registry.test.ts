import { test, expect, describe } from 'bun:test';
import { register, get } from './registry';
import type {
  AnimationEngine,
  Culler,
  GeometryLOD,
  InteractionEngine,
  LayoutEngine,
  LayoutResult,
  NodeArrays,
  SpatialIndex,
  TweenHandle,
  Viewport,
  Behavior,
  PointerLikeEvent,
  HierarchyInput,
} from '@ge/contracts';
import type { Renderer } from '@ge/renderer';
import type { DrawList, LayerId } from '@ge/renderer';
import type { EngineContext } from './engine-context';
import { TypedGeometryStore } from '@ge/geometry-store';

// ---------------------------------------------------------------------------
// Minimal mock implementations — typed to CONTRACT INTERFACES only
// ---------------------------------------------------------------------------

class MockRenderer implements Renderer {
  render(_layer: LayerId, _drawList: DrawList, _viewport: Viewport): void {}
  clear(_layer: LayerId): void {}
  resize(_w: number, _h: number, _dpr: number): void {}
}

class MockSpatialIndex implements SpatialIndex {
  build(_nodes: NodeArrays): void {}
  queryRect(_x0: number, _y0: number, _x1: number, _y1: number): Uint32Array {
    return new Uint32Array(0);
  }
  queryCircle(_cx: number, _cy: number, _r: number): Uint32Array {
    return new Uint32Array(0);
  }
  remove(_idx: number): void {}
}

class MockLayoutEngine implements LayoutEngine {
  layout(_data: HierarchyInput): LayoutResult {
    return { positions: new Float32Array(0), edgeIndex: new Uint32Array(0) };
  }
}

class MockAnimationEngine implements AnimationEngine {
  tween(
    _target: Float32Array,
    _to: Float32Array,
    _durationMs: number,
    _ease?: (t: number) => number,
  ): TweenHandle {
    return { id: 0 };
  }
  tick(_nowMs: number): void {}
  cancel(_h: TweenHandle): void {}
  isActive(): boolean { return false; }
}

class MockCuller implements Culler {
  cull(_nodes: NodeArrays, _viewport: Viewport, out: Uint8Array): Uint8Array {
    return out;
  }
}

class MockGeometryLOD implements GeometryLOD {
  lodLevel: Uint8Array = new Uint8Array(0);
  simplify(_level: number): void {}
}

class MockInteractionEngine implements InteractionEngine {
  handlePointer(_event: PointerLikeEvent): void {}
  hitTest(_x: number, _y: number): number | null { return null; }
  setBehaviors(_behaviors: readonly Behavior[]): void {}
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('registry', () => {
  test('register and resolve Renderer', () => {
    register('renderer', 'webgl', MockRenderer);
    const Ctor = get('renderer', 'webgl');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as Renderer;
    expect(typeof instance.render).toBe('function');
  });

  test('register and resolve SpatialIndex', () => {
    register('spatialIndex', 'grid', MockSpatialIndex);
    const Ctor = get('spatialIndex', 'grid');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as SpatialIndex;
    expect(typeof instance.build).toBe('function');
    expect(typeof instance.queryRect).toBe('function');
  });

  test('register and resolve LayoutEngine', () => {
    register('layout', 'radial', MockLayoutEngine);
    const Ctor = get('layout', 'radial');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as LayoutEngine;
    expect(typeof instance.layout).toBe('function');
  });

  test('register and resolve AnimationEngine', () => {
    register('animation', 'tween', MockAnimationEngine);
    const Ctor = get('animation', 'tween');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as AnimationEngine;
    expect(typeof instance.tween).toBe('function');
    expect(typeof instance.tick).toBe('function');
    expect(typeof instance.cancel).toBe('function');
    expect(typeof instance.isActive).toBe('function');
  });

  test('register and resolve Culler', () => {
    register('culler', 'frustum', MockCuller);
    const Ctor = get('culler', 'frustum');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as Culler;
    expect(typeof instance.cull).toBe('function');
  });

  test('register and resolve GeometryLOD', () => {
    register('lod', 'cluster', MockGeometryLOD);
    const Ctor = get('lod', 'cluster');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as GeometryLOD;
    expect(typeof instance.simplify).toBe('function');
    expect(instance.lodLevel).toBeInstanceOf(Uint8Array);
  });

  test('register and resolve InteractionEngine', () => {
    register('interaction', 'pointer', MockInteractionEngine);
    const Ctor = get('interaction', 'pointer');
    expect(Ctor).toBeDefined();
    const instance = new Ctor!() as InteractionEngine;
    expect(typeof instance.handlePointer).toBe('function');
    expect(typeof instance.hitTest).toBe('function');
    expect(typeof instance.setBehaviors).toBe('function');
  });

  test('get returns undefined for unknown category/type', () => {
    expect(get('unknown', 'thing')).toBeUndefined();
    expect(get('renderer', 'nonexistent')).toBeUndefined();
  });
});

describe('EngineContext AC-16b — interaction typed as InteractionEngine interface', () => {
  test('construct minimal EngineContext and verify interaction is InteractionEngine', () => {
    const viewport: Viewport = { tx: 0, ty: 0, scale: 1, width: 800, height: 600 };

    const ctx: EngineContext = {
      store: new TypedGeometryStore(),
      viewport,
      renderer: new MockRenderer(),
      spatialIndex: new MockSpatialIndex(),
      layout: new MockLayoutEngine(),
      animation: new MockAnimationEngine(),
      culler: new MockCuller(),
      interaction: new MockInteractionEngine(),
    };

    // AC-16b: typed local variable asserts interaction is the interface type.
    const ie: InteractionEngine = ctx.interaction;
    expect(typeof ie.handlePointer).toBe('function');
    expect(typeof ie.hitTest).toBe('function');
    expect(typeof ie.setBehaviors).toBe('function');
    expect(ie.hitTest(0, 0)).toBeNull();
  });
});
