import { describe, test, expect } from 'bun:test';
import { TweenAnimationEngine } from './animation-engine';

describe('TweenAnimationEngine', () => {
  test('tweens Float32Array from [0,0] to [10,20] over 100ms with linear ease', () => {
    const engine = new TweenAnimationEngine();
    const target = new Float32Array([0, 0]);
    const to = new Float32Array([10, 20]);
    const linearEase = (t: number) => t;

    engine.tween(target, to, 100, linearEase);

    // Tick at t=0: startMs is initialized, elapsed=0, rawT=0 => values stay at [0,0]
    engine.tick(0);
    expect(target[0]).toBeCloseTo(0, 5);
    expect(target[1]).toBeCloseTo(0, 5);
    expect(engine.isActive()).toBe(true);

    // Tick at t=50ms: elapsed=50, rawT=0.5 => values ~ [5,10]
    engine.tick(50);
    expect(target[0]).toBeCloseTo(5, 1);
    expect(target[1]).toBeCloseTo(10, 1);
    expect(engine.isActive()).toBe(true);

    // Tick at t=100ms: elapsed=100, rawT=1 => values == [10,20], tween complete
    engine.tick(100);
    expect(target[0]).toBeCloseTo(10, 5);
    expect(target[1]).toBeCloseTo(20, 5);
    expect(engine.isActive()).toBe(false);
  });

  test('cancel removes the tween', () => {
    const engine = new TweenAnimationEngine();
    const target = new Float32Array([0]);
    const to = new Float32Array([100]);

    const handle = engine.tween(target, to, 500);
    engine.tick(0);
    expect(engine.isActive()).toBe(true);

    engine.cancel(handle);
    expect(engine.isActive()).toBe(false);
  });

  test('isActive returns false when no tweens registered', () => {
    const engine = new TweenAnimationEngine();
    expect(engine.isActive()).toBe(false);
  });

  test('default ease (cubic in-out) is applied when no ease provided', () => {
    const engine = new TweenAnimationEngine();
    const target = new Float32Array([0]);
    const to = new Float32Array([1]);

    engine.tween(target, to, 100);
    engine.tick(0);
    engine.tick(50);

    // At midpoint with cubic in-out, value should be 0.5 (symmetric)
    expect(target[0]).toBeCloseTo(0.5, 1);
  });
});
