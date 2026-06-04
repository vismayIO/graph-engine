import { describe, expect, test } from 'bun:test';
import { GraphModel } from './graph-model';
import { EventEmitter } from './event-emitter';

/**
 *        0
 *      / | \
 *     1  2  3
 *    /|     |
 *   4 5     6
 */
function tree(): GraphModel {
  // parent: 0=root, 1/2/3→0, 4/5→1, 6→3
  return new GraphModel({ parentIndex: [-1, 0, 0, 0, 1, 1, 3] });
}

describe('GraphModel collapse/expand visible-set', () => {
  test('default names + all visible initially', () => {
    const m = tree();
    expect(m.count).toBe(7);
    expect(m.names[0]).toBe('root');
    expect(m.names[4]).toBe('n4');
    expect(m.visibleIndices()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  test('collapsing a node hides its WHOLE subtree (recursive), node itself stays visible', () => {
    const m = tree();
    expect(m.toggle(1)).toBe('collapse'); // node 1 has children 4,5
    const hidden = m.computeHidden();
    expect(hidden[1]).toBe(0); // the collapsed node stays visible
    expect(hidden[4]).toBe(1); // descendants hidden
    expect(hidden[5]).toBe(1);
    expect(hidden[0]).toBe(0);
    expect(hidden[2]).toBe(0);
    expect(m.visibleIndices()).toEqual([0, 1, 2, 3, 6]);
  });

  test('collapsing the root hides everything except root', () => {
    const m = tree();
    m.collapse(0);
    expect(m.visibleIndices()).toEqual([0]);
  });

  test('nested collapse + expand restores', () => {
    const m = tree();
    m.collapse(0);
    expect(m.visibleIndices()).toEqual([0]);
    expect(m.toggle(0)).toBe('expand');
    expect(m.visibleIndices()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  test('leaf toggle is a no-op', () => {
    const m = tree();
    expect(m.toggle(4)).toBe('noop'); // 4 is a leaf
  });

  test('prunedHierarchy re-indexes visible nodes with valid parents', () => {
    const m = tree();
    m.collapse(1); // hide 4,5
    const { input, globalOf } = m.prunedHierarchy();
    expect(input.count).toBe(5); // 0,1,2,3,6
    expect([...globalOf]).toEqual([0, 1, 2, 3, 6]);
    // every non-root local parent points to a valid local index
    for (let l = 0; l < input.count; l++) {
      const p = input.parentIndex[l]!;
      if (p === -1) continue;
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(input.count);
    }
    // node 6's parent (global 3) → local index of 3
    const local6 = [...globalOf].indexOf(6);
    const local3 = [...globalOf].indexOf(3);
    expect(input.parentIndex[local6]).toBe(local3);
  });

  test('nearestVisibleAncestor of a hidden node is the collapsed node', () => {
    const m = tree();
    m.collapse(1);
    const hidden = m.computeHidden();
    expect(m.nearestVisibleAncestor(4, hidden)).toBe(1);
    expect(m.nearestVisibleAncestor(5, hidden)).toBe(1);
  });
});

describe('EventEmitter', () => {
  test('on/emit/off', () => {
    const e = new EventEmitter();
    let n = 0;
    const off = e.on('x', () => n++);
    e.emit('x');
    e.emit('x');
    expect(n).toBe(2);
    off();
    e.emit('x');
    expect(n).toBe(2);
  });
});
