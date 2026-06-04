/**
 * Controls per-node geometry detail tiers so distant or dense regions render cheaper geometry.
 * Clustering implementation is deferred; this is an interface-only contract.
 */
export interface GeometryLOD {
  /**
   * Per-node detail tier (Rule 9). `0` means full detail; higher values mean progressively
   * coarser geometry. Indexed in parallel with `NodeArrays`.
   */
  lodLevel: Uint8Array;

  /**
   * Recomputes `lodLevel` for all nodes at the given zoom/cluster level.
   * @param level - Zoom or cluster level used to determine detail reduction.
   */
  simplify(level: number): void;
}
