import type { Behavior } from '@ge/contracts';

/**
 * Tracks the currently hovered node index and fires enter/leave callbacks.
 *
 * Register with {@link PointerInteractionEngine.setBehaviors}; the engine
 * calls {@link update} on every `pointermove` hit-test result.
 */
export class HoverBehavior implements Behavior {
  readonly name = 'hover';

  private _hoveredIdx: number | null = null;
  private readonly _onEnter: ((idx: number) => void) | undefined;
  private readonly _onLeave: ((idx: number) => void) | undefined;

  /**
   * @param opts.onEnter - Called with the node index when the pointer first enters a node.
   * @param opts.onLeave - Called with the node index when the pointer leaves a node.
   */
  constructor(opts?: {
    onEnter?: (idx: number) => void;
    onLeave?: (idx: number) => void;
  }) {
    this._onEnter = opts?.onEnter;
    this._onLeave = opts?.onLeave;
  }

  /** Currently hovered node index, or `null` when no node is under the pointer. */
  get hoveredIdx(): number | null {
    return this._hoveredIdx;
  }

  /** Called by PointerInteractionEngine on pointer-move with the hit result. */
  update(idx: number | null): void {
    if (idx === this._hoveredIdx) return;
    if (this._hoveredIdx !== null) {
      this._onLeave?.(this._hoveredIdx);
    }
    this._hoveredIdx = idx;
    if (idx !== null) {
      this._onEnter?.(idx);
    }
  }
}

/**
 * Maintains a set of selected node indices and fires select/deselect callbacks.
 *
 * Register with {@link PointerInteractionEngine.setBehaviors}; the engine
 * calls {@link toggle} on every `pointerdown` hit-test result.
 */
export class SelectBehavior implements Behavior {
  readonly name = 'select';

  private readonly _selected: Set<number> = new Set();
  private readonly _onSelect: ((idx: number) => void) | undefined;
  private readonly _onDeselect: ((idx: number) => void) | undefined;

  /**
   * @param opts.onSelect   - Called with the node index when a node is added to the selection.
   * @param opts.onDeselect - Called with the node index when a node is removed from the selection.
   */
  constructor(opts?: {
    onSelect?: (idx: number) => void;
    onDeselect?: (idx: number) => void;
  }) {
    this._onSelect = opts?.onSelect;
    this._onDeselect = opts?.onDeselect;
  }

  /** Read-only set of currently selected node indices. */
  get selectedIndices(): ReadonlySet<number> {
    return this._selected;
  }

  /** Called by PointerInteractionEngine on pointer-down with the hit result. */
  toggle(idx: number | null): void {
    if (idx === null) return;
    if (this._selected.has(idx)) {
      this._selected.delete(idx);
      this._onDeselect?.(idx);
    } else {
      this._selected.add(idx);
      this._onSelect?.(idx);
    }
  }

  /** Clears the full selection, firing `onDeselect` for every previously selected node. */
  clear(): void {
    for (const idx of this._selected) {
      this._onDeselect?.(idx);
    }
    this._selected.clear();
  }
}

/**
 * Toggles a node's subtree collapsed/expanded state.
 *
 * This behavior is logic-only: the host (GraphController) decides which DOM
 * gesture maps to a toggle and calls {@link toggle} with the target node index.
 * The configured `trigger` value is advisory — the host uses it to decide which
 * gesture to listen for (`'dblclick'` by default, the standard collapse/expand gesture).
 */
export class CollapseExpandBehavior implements Behavior {
  readonly name = 'collapse-expand';
  /** Gesture that triggers a toggle: `'dblclick'` (default) or `'click'`. */
  readonly trigger: 'dblclick' | 'click';
  private readonly _onToggle: (idx: number) => void;

  /**
   * @param opts.trigger  - DOM gesture that maps to a toggle (`'dblclick'` by default).
   * @param opts.onToggle - Required callback invoked with the node index to toggle.
   */
  constructor(opts: { trigger?: 'dblclick' | 'click'; onToggle: (idx: number) => void }) {
    this.trigger = opts.trigger ?? 'dblclick';
    this._onToggle = opts.onToggle;
  }

  /** Called by the host when the configured trigger fires on node `idx`. */
  toggle(idx: number | null): void {
    if (idx === null) return;
    this._onToggle(idx);
  }
}

/**
 * Single-node drag behavior with a movement threshold.
 *
 * A drag is distinguished from a click by exceeding `threshold` world units of
 * movement. The host feeds {@link begin}/{@link move}/{@link end} from raw pointer
 * events; this behavior fires `onMove` once the threshold is crossed and `onEnd`
 * when the pointer is released so the host can persist the new node position.
 */
export class DragNodeBehavior implements Behavior {
  readonly name = 'drag-node';
  private readonly threshold: number;
  private readonly _onMove: ((idx: number, wx: number, wy: number) => void) | undefined;
  private readonly _onEnd: ((idx: number, moved: boolean) => void) | undefined;

  private _idx: number | null = null;
  private _startX = 0;
  private _startY = 0;
  private _moved = false;

  /**
   * @param opts.threshold - Minimum world-unit movement before a drag is recognised (default `5`).
   * @param opts.onMove    - Called on every move tick once the threshold is crossed; receives node index and world position.
   * @param opts.onEnd     - Called when the drag ends; receives node index and whether it actually moved.
   */
  constructor(opts?: {
    threshold?: number;
    onMove?: (idx: number, wx: number, wy: number) => void;
    onEnd?: (idx: number, moved: boolean) => void;
  }) {
    this.threshold = opts?.threshold ?? 5;
    this._onMove = opts?.onMove;
    this._onEnd = opts?.onEnd;
  }

  /**
   * Starts tracking a potential drag originating on node `idx` at world position `(wx, wy)`.
   * Pass `null` for `idx` when the pointer is pressed on the background (drag will be ignored).
   */
  begin(idx: number | null, wx: number, wy: number): void {
    this._idx = idx;
    this._startX = wx;
    this._startY = wy;
    this._moved = false;
  }

  /**
   * Reports pointer movement in world coordinates.
   * @returns `true` once the movement threshold is exceeded and a node drag is in progress;
   *   the host should suppress canvas pan while this returns `true`.
   */
  move(wx: number, wy: number): boolean {
    if (this._idx === null) return false;
    if (!this._moved && Math.hypot(wx - this._startX, wy - this._startY) < this.threshold) return false;
    this._moved = true;
    this._onMove?.(this._idx, wx, wy);
    return true;
  }

  /**
   * Ends the drag interaction and resets internal state.
   * @returns An object with `idx` (the dragged node, or `null`) and `moved` (whether the
   *   threshold was crossed — `false` means it was a click, not a drag).
   */
  end(): { idx: number | null; moved: boolean } {
    const result = { idx: this._idx, moved: this._moved };
    if (this._idx !== null) this._onEnd?.(this._idx, this._moved);
    this._idx = null;
    this._moved = false;
    return result;
  }

  /** `true` while a node is being dragged (threshold crossed, pointer still down). */
  get isDragging(): boolean {
    return this._idx !== null && this._moved;
  }
}
