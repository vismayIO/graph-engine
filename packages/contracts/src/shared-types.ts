// DOM-free shared structs. This package depends on NOTHING — it is the DI surface
// that every swappable module interface references, so no concrete impl owns an abstraction.

/** Camera/viewport state — the single source of truth shared by all 5 layers. */
export interface Viewport {
  tx: number;
  ty: number;
  scale: number;
  width: number;
  height: number;
}

/** Struct-of-Arrays node store (Rule 8). `count` is the live node count. */
export interface NodeArrays {
  x: Float32Array;
  y: Float32Array;
  radius: Float32Array;
  id: Uint32Array;
  parentIdx: Uint32Array;
  depth: Uint8Array;
  lodLevel: Uint8Array;
  flags: Uint8Array;
  count: number;
}

/** Struct-of-Arrays edge store. */
export interface EdgeArrays {
  source: Uint32Array;
  target: Uint32Array;
  stroke: Uint8Array;
  count: number;
}

/** DOM-free hierarchy description consumed by a LayoutEngine. */
export interface HierarchyInput {
  /** number of nodes */
  count: number;
  /** parentIndex[i] = index of node i's parent, or -1 for the root */
  parentIndex: Int32Array;
  /** optional stable ids; defaults to the array index */
  ids?: Uint32Array;
}

/** Opaque handle to an in-flight tween. */
export interface TweenHandle {
  readonly id: number;
}

export type PointerKind = 'down' | 'move' | 'up' | 'wheel';

/** DOM-free pointer struct so no interface package depends on the DOM lib. */
export interface PointerLikeEvent {
  readonly type: PointerKind;
  readonly x: number;
  readonly y: number;
  readonly buttons: number;
  readonly deltaY?: number;
}

/** Named interaction behavior marker attached to an `InteractionEngine`. */
export interface Behavior {
  readonly name: string;
}
