/**
 * AC-14 zero-copy transport contract test.
 *
 * Proves move-semantics: after a transferable ArrayBuffer is transferred,
 * the source byteLength becomes 0 (the buffer is detached/neutered).
 *
 * NOTE: True Comlink.transfer integration (worker ↔ main thread) is an
 * application-level integration test and cannot be run reliably inside bun
 * test (no real Worker thread environment). This test validates the underlying
 * platform contract — structuredClone with a transfer list — which Comlink
 * relies on to achieve zero-copy sends.
 */

import { test, expect, describe } from 'bun:test';

describe('Transfer move-semantics (AC-14)', () => {
  test('structuredClone with transfer list detaches the source buffer', () => {
    const original = new Float32Array([1, 2, 3, 4]);
    const buf = original.buffer;

    expect(buf.byteLength).toBe(16); // 4 × 4 bytes

    // Transfer the buffer — this is exactly what postMessage(msg, [buf]) does.
    structuredClone({ data: original }, { transfer: [buf] });

    // After transfer, the source ArrayBuffer is detached (byteLength === 0).
    expect(buf.byteLength).toBe(0);
  });

  test('LayoutResult buffers are individually transferable', () => {
    const positions = new Float32Array([0, 0, 1, 1]);
    const edgeIndex = new Uint32Array([0, 1]);

    const posBuf = positions.buffer;
    const edgeBuf = edgeIndex.buffer;

    // Simulate zero-copy hand-off of both LayoutResult typed arrays.
    structuredClone({ positions, edgeIndex }, { transfer: [posBuf, edgeBuf] });

    expect(posBuf.byteLength).toBe(0);
    expect(edgeBuf.byteLength).toBe(0);
  });

  test('non-transferred typed arrays are cloned (source intact)', () => {
    const arr = new Float32Array([9, 8, 7]);
    const buf = arr.buffer;

    // Clone without transfer — source must remain intact.
    const cloned = structuredClone({ arr });

    expect(buf.byteLength).toBe(12);          // source still alive
    expect(cloned.arr[0]).toBe(9);            // clone has correct data
    // Ensure the clone's buffer is a different object (deep copy).
    expect(cloned.arr.buffer).not.toBe(buf);
  });
});
