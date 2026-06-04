import type { HierarchyInput } from '@ge/contracts';

export interface GraphData {
  /** parentIndex[i] = parent node index, or -1 for a root */
  parentIndex: ArrayLike<number>;
  /** optional per-node display names (defaults to "root"/"n<i>") */
  names?: readonly string[];
  /**
   * Optional per-node icon: a registered icon name, OR an inline source (emoji like "🌟",
   * an image URL, or a data-URI). `undefined` = no icon (the node draws its circle).
   */
  icons?: ReadonlyArray<string | undefined>;
}

export interface PrunedHierarchy {
  /** re-indexed hierarchy over the currently-visible nodes (for the LayoutEngine) */
  input: HierarchyInput;
  /** local visible index → global node index */
  globalOf: Uint32Array;
}

/**
 * DOM-free hierarchy model: owns parent links, names, the collapsed set, and pinned
 * positions, and derives the visible (pruned) tree. This is the testable core of the
 * collapse/expand + drag feature; the GraphController wires it to render/layout/animate.
 */
export class GraphModel {
  readonly count: number;
  readonly parentIndex: Int32Array;
  readonly names: string[];
  readonly collapsed = new Set<number>();
  /** node index → pinned [x, y] (a dragged node the layout must not move) */
  readonly pinned = new Map<number, [number, number]>();
  private readonly children: number[][];

  constructor(data: GraphData) {
    this.count = data.parentIndex.length;
    this.parentIndex = Int32Array.from(data.parentIndex as ArrayLike<number>);
    this.names = new Array<string>(this.count);
    for (let i = 0; i < this.count; i++) {
      this.names[i] = data.names?.[i] ?? (i === 0 ? 'root' : `n${i}`);
    }
    this.children = Array.from({ length: this.count }, () => [] as number[]);
    for (let i = 0; i < this.count; i++) {
      const p = this.parentIndex[i]!;
      if (p >= 0) this.children[p]!.push(i);
    }
  }

  hasChildren(i: number): boolean {
    return (this.children[i]?.length ?? 0) > 0;
  }
  isCollapsed(i: number): boolean {
    return this.collapsed.has(i);
  }

  /** toggle; returns what happened (leaf nodes are a no-op) */
  toggle(i: number): 'collapse' | 'expand' | 'noop' {
    if (!this.hasChildren(i)) return 'noop';
    if (this.collapsed.has(i)) {
      this.collapsed.delete(i);
      return 'expand';
    }
    this.collapsed.add(i);
    return 'collapse';
  }
  collapse(i: number): boolean {
    if (!this.hasChildren(i) || this.collapsed.has(i)) return false;
    this.collapsed.add(i);
    return true;
  }
  expand(i: number): boolean {
    return this.collapsed.delete(i);
  }

  /** hidden[i] = 1 if ANY ancestor is collapsed (the collapsed node itself stays visible) */
  computeHidden(out?: Uint8Array): Uint8Array {
    const hidden = out !== undefined && out.length >= this.count ? out : new Uint8Array(this.count);
    hidden.fill(0);
    const stack: number[] = []; // pairs flattened: [node, underFlag]
    for (let i = 0; i < this.count; i++) if (this.parentIndex[i]! < 0) stack.push(i, 0);
    while (stack.length > 0) {
      const under = stack.pop()!;
      const node = stack.pop()!;
      hidden[node] = under;
      const childUnder = under === 1 || this.collapsed.has(node) ? 1 : 0;
      const kids = this.children[node]!;
      for (let k = 0; k < kids.length; k++) stack.push(kids[k]!, childUnder);
    }
    return hidden;
  }

  visibleIndices(): number[] {
    const hidden = this.computeHidden();
    const out: number[] = [];
    for (let i = 0; i < this.count; i++) if (hidden[i] === 0) out.push(i);
    return out;
  }

  /** pruned, re-indexed hierarchy over visible nodes (ancestors of a visible node are visible) */
  prunedHierarchy(): PrunedHierarchy {
    const visible = this.visibleIndices();
    const localOf = new Int32Array(this.count).fill(-1);
    for (let l = 0; l < visible.length; l++) localOf[visible[l]!] = l;
    const parentIndex = new Int32Array(visible.length);
    for (let l = 0; l < visible.length; l++) {
      const g = visible[l]!;
      const pg = this.parentIndex[g]!;
      parentIndex[l] = pg < 0 ? -1 : localOf[pg]!;
    }
    return { input: { count: visible.length, parentIndex }, globalOf: Uint32Array.from(visible) };
  }

  /** nearest ancestor that is NOT hidden — the position a hidden node animates toward */
  nearestVisibleAncestor(i: number, hidden: Uint8Array): number {
    let p = this.parentIndex[i]!;
    while (p >= 0 && hidden[p] === 1) p = this.parentIndex[p]!;
    return p < 0 ? i : p;
  }
}
