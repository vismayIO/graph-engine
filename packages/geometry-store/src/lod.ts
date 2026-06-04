import type { GeometryLOD } from '@ge/contracts';

/**
 * Geometry-LOD (Rule 9) — interface present, clustering deferred per spec:51. `simplify`
 * currently writes a uniform level into `lodLevel`; a future clustering pass replaces the
 * body without changing the interface or its consumers.
 */
export class GeometryLODImpl implements GeometryLOD {
  /** Per-node detail tier (`0` = full detail). Written by `simplify`; consumed by renderers. */
  lodLevel: Uint8Array;

  constructor(nodeCount = 0) {
    this.lodLevel = new Uint8Array(nodeCount);
  }

  /** Reallocates `lodLevel` to `nodeCount` if the length has changed; no-op otherwise. */
  resize(nodeCount: number): void {
    if (this.lodLevel.length !== nodeCount) this.lodLevel = new Uint8Array(nodeCount);
  }

  simplify(level: number): void {
    this.lodLevel.fill(level & 0xff);
  }
}
