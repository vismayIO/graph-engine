import type { DrawList, EdgeBatch, IconBatch, LabelBatch, LayerId, ShapeBatch } from '@ge/renderer';
import { FLAG_HIDDEN, FLAG_PINNED, FLAG_PRIORITY } from '@ge/contracts';
import { TypedGeometryStore } from '@ge/geometry-store';
import { RadialClusterLayout } from '@ge/layout-d3';
import { CanvasRenderer } from '@ge/renderer-canvas';
import type { IconImageSource } from '@ge/renderer-canvas';
import { Camera } from '@ge/viewport';
import { QuadtreeIndex } from '@ge/spatial-index';
import { TweenAnimationEngine } from '@ge/animation';
import { buildEdgeBatch, buildLabelBatch } from '@ge/domain-radial';
import { CollapseExpandBehavior, DragNodeBehavior } from '@ge/interaction';
import { EventEmitter } from './event-emitter';
import { GraphModel } from './graph-model';
import type { GraphData } from './graph-model';

const LAYERS: LayerId[] = ['background', 'grid', 'data', 'label', 'interaction'];
const PALETTE = [0xffd166ff, 0x06d6a0ff, 0x4cc9f0ff, 0x4895efff, 0x4361eeff, 0x7209b7ff, 0xb5179eff, 0xf72585ff];
const EDGE_COLOR = packRGBA(80, 100, 130, 110);
const HOVER_FILL = packRGBA(0xff, 0xff, 0xff, 0xe6);
const SELECT_FILL = packRGBA(0xff, 0x88, 0x00, 0xee);

function packRGBA(r: number, g: number, b: number, a: number): number {
  return (((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255)) >>> 0;
}

const NO_ICON = 0xffff;

/** Icon source: an emoji/text string, an image URL or data-URI, or a loaded image/bitmap. */
export type IconSource = IconImageSource;

/** Heuristic: does this string look like an image source (vs an emoji/text glyph)? */
function isImageSrc(s: string): boolean {
  return /^(https?:|data:|blob:|\/|\.\/|\.\.\/)/.test(s) || /\.(png|jpe?g|gif|svg|webp|avif)$/i.test(s);
}

export interface GraphControllerOptions {
  /** world-space distance between adjacent leaves (drives engine auto-radius + non-overlap) */
  nodeSpacing?: number;
  /** collapse/expand + re-layout animation duration (ms) */
  animateMs?: number;
  /** constant label font size (CSS px) */
  fontSize?: number;
  /** collapse trigger gesture */
  trigger?: 'dblclick' | 'click';
  /** named icon registry available at construction: `{ name: emoji | URL | image }`. */
  icons?: Record<string, IconSource>;
}

/**
 * Framework-agnostic public API. `new GraphController(container, data, opts)` mounts a
 * radial dendrogram into a DOM element and exposes imperative methods + events. No
 * framework dependency — React/Vue/Svelte/vanilla all wrap it the same way.
 *
 * Gestures: dblclick a node → collapse/expand its whole subtree (re-layout + animate);
 * drag a node → move it and pin it (a later re-layout won't move it); click a node →
 * select; drag background → pan; wheel → zoom.
 *
 * Events: 'ready' | 'collapse' | 'expand' | 'nodedrag' | 'select' | 'hover' | 'change'.
 */
export class GraphController {
  private readonly emitter = new EventEmitter();
  private readonly model: GraphModel;
  private readonly store = new TypedGeometryStore();
  private readonly renderer: CanvasRenderer;
  private readonly camera: Camera;
  private readonly index = new QuadtreeIndex();
  private readonly animator = new TweenAnimationEngine();
  private readonly relayoutEngine: RadialClusterLayout;
  private readonly collapseBehavior: CollapseExpandBehavior;
  private readonly dragBehavior: DragNodeBehavior;

  private readonly container: HTMLElement;
  private readonly w: number;
  private readonly h: number;
  private readonly dpr: number;
  private readonly animateMs: number;
  private readonly count: number;
  private readonly baseRadius: number;
  private readonly baseRadii: Float32Array;
  private readonly fill: Uint32Array;
  private readonly nameGlyphs: Uint16Array[] = [];

  private nodesDL: DrawList;
  private edgeBatch: EdgeBatch;
  private labelBatch: LabelBatch;
  private iconBatch!: IconBatch;
  private readonly nodeIconId: Uint16Array; // atlas id per node, NO_ICON = none
  private readonly iconReady: Uint8Array; // 1 if the node's icon is loaded + drawable
  private readonly circleRadii: Float32Array; // node circle radii (0 where a ready icon replaces the circle)
  private readonly iconRegistry = new Map<string, number>(); // icon name → atlas id
  private readonly iconSrcCache = new Map<string, number>(); // inline source → atlas id (dedupe)
  private readonly dataIcons: ReadonlyArray<string | undefined> | undefined;
  private readonly selected = new Set<number>();
  private hoverIdx: number | null = null;

  private busy = false;
  private pendingHide: number[] = [];
  private pendingEmit: { kind: 'collapse' | 'expand'; id: number } | null = null;
  private wasAnimating = false;
  private viewportDirty = true;
  private geometryDirty = true; // node positions changed (drag/animation) → rebuild edges+labels
  private lastScreenX = 0;
  private lastScreenY = 0;
  private panning = false;
  private lastLabelScale = -1;
  private rafId = 0;
  private readonly listeners: Array<[string, EventListener]> = [];

  constructor(container: HTMLElement, data: GraphData, opts: GraphControllerOptions = {}) {
    this.container = container;
    this.model = new GraphModel(data);
    this.count = this.model.count;
    this.dataIcons = data.icons;
    this.nodeIconId = new Uint16Array(this.count).fill(NO_ICON);
    this.iconReady = new Uint8Array(this.count);
    this.circleRadii = new Float32Array(this.count);
    this.animateMs = opts.animateMs ?? 320;
    const nodeSpacing = opts.nodeSpacing ?? 16;

    this.w = container.clientWidth || window.innerWidth;
    this.h = container.clientHeight || window.innerHeight;
    this.dpr = window.devicePixelRatio || 1;

    // initial full layout (nothing collapsed) sizes the graph + seeds positions/depth
    const full = this.model.prunedHierarchy();
    const initial = new RadialClusterLayout({ nodeSpacing }).layout(full.input);
    this.baseRadius = initial.radius ?? Math.min(this.w, this.h) / 2;
    this.relayoutEngine = new RadialClusterLayout({ outerRadius: this.baseRadius });
    this.store.hydrate(initial); // sets x/y/depth/parentIdx/edges for the full tree (local==global initially)

    // per-node visual size + colour by depth; priority flag for shallow labels
    this.baseRadii = new Float32Array(this.count);
    this.fill = new Uint32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const d = this.store.nodes.depth[i]!;
      const r = d === 0 ? nodeSpacing * 0.6 : Math.max(nodeSpacing * 0.28, nodeSpacing * 0.6 - d);
      this.baseRadii[i] = r;
      this.store.nodes.radius[i] = r;
      this.fill[i] = PALETTE[Math.min(d, PALETTE.length - 1)]!;
      this.store.nodes.flags[i] = d <= 1 ? FLAG_PRIORITY : 0;
    }

    // renderer: one canvas per layer mounted into the container
    this.renderer = new CanvasRenderer(this.w, this.h, this.dpr, undefined, opts.fontSize ?? 12, 'sans-serif');
    for (const id of LAYERS) {
      const c = this.renderer.canvasFor(id);
      if (c) {
        c.style.position = 'absolute';
        c.style.inset = '0';
        c.style.width = `${this.w}px`;
        c.style.height = `${this.h}px`;
        container.appendChild(c);
      }
    }
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

    // register every node name in the glyph atlas
    const atlas = this.renderer.glyphAtlas;
    for (let i = 0; i < this.count; i++) this.nameGlyphs.push(atlas.registerString(this.model.names[i]!));

    // register construction-time named icons, then resolve per-node icons from data
    if (opts.icons) for (const name of Object.keys(opts.icons)) this.iconRegistry.set(name, this.resolveIcon(opts.icons[name]!));
    this.assignIcons();

    this.camera = new Camera(this.w, this.h);
    this.camera.tx = this.w / 2;
    this.camera.ty = this.h / 2;
    this.camera.scale = this.fitScale();

    this.index.build(this.store.nodes);

    this.collapseBehavior = new CollapseExpandBehavior({ trigger: opts.trigger ?? 'dblclick', onToggle: (i) => this.toggle(i) });
    this.dragBehavior = new DragNodeBehavior({
      threshold: 5,
      onMove: (i, wx, wy) => this.applyDrag(i, wx, wy),
      onEnd: (i, moved) => {
        if (moved) this.emitter.emit('nodedrag', { id: i, x: this.store.nodes.x[i]!, y: this.store.nodes.y[i]! });
      },
    });

    // static node batches reference LIVE store arrays (positions tween in place). The circle
    // batch uses `circleRadii` (0 where a ready icon replaces the circle); the icon batch maps
    // each node to an atlas slot (NO_ICON = none).
    this.iconBatch = { kind: 'icon', xs: this.store.nodes.x, ys: this.store.nodes.y, sizes: this.store.nodes.radius, iconId: this.nodeIconId, count: this.count };
    this.refreshCircleRadii();
    this.nodesDL = {
      shapes: [{ kind: 'shape', shapeKind: 'circle', xs: this.store.nodes.x, ys: this.store.nodes.y, radii: this.circleRadii, fill: this.fill, count: this.count } satisfies ShapeBatch],
      edges: [],
      labels: [],
      icons: [this.iconBatch],
    };
    this.edgeBatch = this.buildEdges();
    this.labelBatch = this.buildLabels(this.camera.scale);

    this.bindDom();
    this.rafId = requestAnimationFrame((t) => this.frame(t));
    queueMicrotask(() => this.emitter.emit('ready', { count: this.count }));
  }

  // ----------------------------------------------------------------- public API
  on<T = unknown>(event: string, fn: (payload: T) => void): () => void {
    return this.emitter.on(event, fn);
  }
  off<T = unknown>(event: string, fn: (payload: T) => void): void {
    this.emitter.off(event, fn);
  }

  isCollapsed(id: number): boolean {
    return this.model.isCollapsed(id);
  }
  collapse(id: number): void {
    if (this.busy || this.model.isCollapsed(id) || !this.model.hasChildren(id)) return;
    this.model.collapse(id);
    this.runToggle('collapse', id);
  }
  expand(id: number): void {
    if (this.busy || !this.model.isCollapsed(id)) return;
    this.model.expand(id);
    this.runToggle('expand', id);
  }
  toggle(id: number): void {
    if (this.busy) return;
    const kind = this.model.toggle(id);
    if (kind === 'noop') return;
    this.runToggle(kind, id);
  }

  /** move a node to a world position and pin it (re-layout won't move it) */
  moveNode(id: number, x: number, y: number): void {
    this.store.nodes.x[id] = x;
    this.store.nodes.y[id] = y;
    this.pin(id);
    this.geometryDirty = true;
    this.emitter.emit('change', undefined);
  }
  pin(id: number): void {
    this.store.nodes.flags[id]! |= FLAG_PINNED;
    this.model.pinned.set(id, [this.store.nodes.x[id]!, this.store.nodes.y[id]!]);
  }
  unpin(id: number): void {
    this.store.nodes.flags[id]! &= ~FLAG_PINNED;
    this.model.pinned.delete(id);
  }

  /** Register a named icon (emoji/URL/image); nodes referencing this name pick it up. */
  registerIcon(name: string, src: IconSource): void {
    this.iconRegistry.set(name, this.resolveIcon(src));
    this.assignIcons();
    this.geometryDirty = true;
  }

  /** Set (registered name or inline emoji/URL) or clear (`null`) a single node's icon. */
  setNodeIcon(id: number, nameOrSrc: string | null): void {
    this.nodeIconId[id] = nameOrSrc === null ? NO_ICON : this.resolveName(nameOrSrc);
    this.refreshIconReady();
    this.geometryDirty = true;
  }

  fit(): void {
    this.camera.scale = this.fitScale();
    this.camera.tx = this.w / 2;
    this.camera.ty = this.h / 2;
    this.viewportDirty = true;
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    for (const [type, fn] of this.listeners) this.container.removeEventListener(type, fn);
    for (const id of LAYERS) {
      const c = this.renderer.canvasFor(id);
      if (c && c.parentElement === this.container) this.container.removeChild(c);
    }
    this.emitter.clear();
  }

  // ----------------------------------------------------------------- internals
  private fitScale(): number {
    return Math.max(0.02, (Math.min(this.w, this.h) / 2 - 40) / this.baseRadius);
  }

  private runToggle(kind: 'collapse' | 'expand', id: number): void {
    const hidden = this.model.computeHidden();
    // expanding nodes: un-hide NOW so they render + tween out from the parent
    for (let i = 0; i < this.count; i++) {
      if (hidden[i] === 0 && this.store.nodes.radius[i] === 0) {
        this.store.nodes.radius[i] = this.baseRadii[i]!;
        this.store.nodes.flags[i]! &= ~FLAG_HIDDEN;
      }
    }
    // collapsing nodes: still visible during the tween; hide them once it settles
    this.pendingHide = [];
    for (let i = 0; i < this.count; i++) {
      if (hidden[i] === 1 && this.store.nodes.radius[i]! > 0) this.pendingHide.push(i);
    }
    this.pendingEmit = { kind, id };
    this.busy = true;
    this.relayout(true);
  }

  /** recompute the radial layout over the visible tree (fixed radius) and tween there */
  private relayout(animated: boolean): void {
    const { input, globalOf } = this.model.prunedHierarchy();
    const res = this.relayoutEngine.layout(input);
    const tx = new Float32Array(this.count);
    const ty = new Float32Array(this.count);
    tx.set(this.store.nodes.x);
    ty.set(this.store.nodes.y);
    for (let l = 0; l < globalOf.length; l++) {
      const g = globalOf[l]!;
      tx[g] = res.positions[2 * l]!;
      ty[g] = res.positions[2 * l + 1]!;
    }
    for (const [g, pos] of this.model.pinned) {
      tx[g] = pos[0];
      ty[g] = pos[1];
    }
    const hidden = this.model.computeHidden();
    for (let g = 0; g < this.count; g++) {
      if (hidden[g] === 1) {
        const a = this.model.nearestVisibleAncestor(g, hidden);
        tx[g] = tx[a]!;
        ty[g] = ty[a]!;
      }
    }
    if (animated) {
      this.animator.tween(this.store.nodes.x, tx, this.animateMs);
      this.animator.tween(this.store.nodes.y, ty, this.animateMs);
    } else {
      this.store.nodes.x.set(tx);
      this.store.nodes.y.set(ty);
      this.geometryDirty = true;
    }
  }

  private onSettle(): void {
    for (const i of this.pendingHide) {
      this.store.nodes.radius[i] = 0;
      this.store.nodes.flags[i]! |= FLAG_HIDDEN;
    }
    this.pendingHide = [];
    this.index.build(this.store.nodes); // rebuild hit-test over current positions
    this.busy = false;
    if (this.pendingEmit !== null) {
      this.emitter.emit(this.pendingEmit.kind, { id: this.pendingEmit.id });
      this.pendingEmit = null;
    }
    this.emitter.emit('change', undefined);
  }

  private applyDrag(i: number, wx: number, wy: number): void {
    this.store.nodes.x[i] = wx;
    this.store.nodes.y[i] = wy;
    this.pin(i);
    this.geometryDirty = true;
  }

  private isHidden(i: number): boolean {
    return (this.store.nodes.flags[i]! & FLAG_HIDDEN) !== 0;
  }

  private hitTest(wx: number, wy: number): number | null {
    const r = 14 / this.camera.scale;
    const cands = this.index.queryCircle(wx, wy, r);
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < cands.length; k++) {
      const i = cands[k]!;
      if (this.isHidden(i)) continue;
      const dx = this.store.nodes.x[i]! - wx;
      const dy = this.store.nodes.y[i]! - wy;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best < 0 ? null : best;
  }

  private buildEdges(): EdgeBatch {
    const b = buildEdgeBatch(this.store.nodes, this.store.edges, 0);
    b.fill.fill(EDGE_COLOR);
    return b;
  }

  private buildLabels(scale: number): LabelBatch {
    const lb = buildLabelBatch(this.store.nodes, { scale, glyphLookup: (id) => this.nameGlyphs[id] ?? new Uint16Array(0) });
    for (let i = 0; i < lb.count; i++) {
      const x = lb.xs[i]!;
      const y = lb.ys[i]!;
      const d = Math.hypot(x, y) || 1;
      const off = 8;
      lb.xs[i] = x + (x / d) * off;
      lb.ys[i] = y + (y / d) * off;
      lb.angles[i] = 0;
    }
    return lb;
  }

  /** Resolve an icon source to an atlas id (emoji rendered now, images loaded async + deduped). */
  private resolveIcon(src: IconSource): number {
    if (typeof src === 'string') {
      if (!isImageSrc(src)) {
        const key = `e:${src}`;
        const hit = this.iconSrcCache.get(key);
        if (hit !== undefined) return hit;
        const id = this.renderer.iconAtlas.registerEmoji(src);
        this.iconSrcCache.set(key, id);
        return id;
      }
      const key = `i:${src}`;
      const hit = this.iconSrcCache.get(key);
      if (hit !== undefined) return hit;
      const id = this.renderer.iconAtlas.registerImage(src, () => this.onIconLoaded());
      this.iconSrcCache.set(key, id);
      return id;
    }
    return this.renderer.iconAtlas.registerImage(src, () => this.onIconLoaded());
  }

  /** A registered name resolves to its id; otherwise the string is treated as an inline source. */
  private resolveName(nameOrSrc: string): number {
    const named = this.iconRegistry.get(nameOrSrc);
    return named !== undefined ? named : this.resolveIcon(nameOrSrc);
  }

  private assignIcons(): void {
    const di = this.dataIcons;
    if (di !== undefined) {
      for (let i = 0; i < this.count; i++) {
        const v = di[i];
        if (v !== undefined && v !== '') this.nodeIconId[i] = this.resolveName(v);
      }
    }
    this.refreshIconReady();
  }

  private refreshIconReady(): void {
    const atlas = this.renderer.iconAtlas;
    for (let i = 0; i < this.count; i++) {
      const id = this.nodeIconId[i]!;
      this.iconReady[i] = id !== NO_ICON && atlas.isReady(id) ? 1 : 0;
    }
  }

  /** Circle radius per node: 0 where a ready icon replaces the circle, else the node radius. */
  private refreshCircleRadii(): void {
    for (let i = 0; i < this.count; i++) {
      this.circleRadii[i] = this.iconReady[i] === 1 ? 0 : this.store.nodes.radius[i]!;
    }
  }

  private onIconLoaded(): void {
    this.refreshIconReady();
    this.geometryDirty = true;
    this.emitter.emit('iconsloaded', undefined);
  }

  private overlay(): DrawList {
    const ids: number[] = [];
    if (this.hoverIdx !== null && !this.isHidden(this.hoverIdx)) ids.push(this.hoverIdx);
    for (const s of this.selected) if (!this.isHidden(s)) ids.push(s);
    const count = ids.length;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    const radii = new Float32Array(count);
    const fill = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const n = ids[i]!;
      xs[i] = this.store.nodes.x[n]!;
      ys[i] = this.store.nodes.y[n]!;
      radii[i] = this.store.nodes.radius[n]! + 4;
      fill[i] = this.hoverIdx !== null && i === 0 ? HOVER_FILL : SELECT_FILL;
    }
    return { shapes: [{ kind: 'shape', shapeKind: 'circle', xs, ys, radii, fill, count }], edges: [], labels: [] };
  }

  private frame(now: number): void {
    this.animator.tick(now);
    const animating = this.animator.isActive();
    if (animating) this.geometryDirty = true; // tween moves positions every frame

    if (animating || this.viewportDirty || this.geometryDirty) {
      const vp = this.camera.toViewport();
      if (this.geometryDirty) this.edgeBatch = this.buildEdges(); // positions moved → recompute curves
      if (this.geometryDirty || this.camera.scale !== this.lastLabelScale) {
        this.labelBatch = this.buildLabels(this.camera.scale);
        this.lastLabelScale = this.camera.scale;
      }
      this.refreshCircleRadii(); // icon-ready / collapsed nodes draw no circle
      this.renderer.clear('grid');
      this.renderer.render('grid', { shapes: [], edges: [this.edgeBatch], labels: [] }, vp);
      this.renderer.clear('data');
      this.renderer.render('data', this.nodesDL, vp);
      this.renderer.clear('label');
      this.renderer.render('label', { shapes: [], edges: [], labels: [this.labelBatch] }, vp);
      this.viewportDirty = false;
      this.geometryDirty = false;
    }

    if (this.wasAnimating && !animating) this.onSettle();
    this.wasAnimating = animating;

    this.renderer.clear('interaction');
    this.renderer.render('interaction', this.overlay(), this.camera.toViewport());

    this.rafId = requestAnimationFrame((t) => this.frame(t));
  }

  // ----------------------------------------------------------------- DOM gestures
  private bindDom(): void {
    const add = (type: string, fn: EventListener): void => {
      this.container.addEventListener(type, fn, type === 'wheel' ? { passive: false } : undefined);
      this.listeners.push([type, fn]);
    };
    const world = (e: PointerEvent | WheelEvent): [number, number] => this.camera.screenToWorld(e.offsetX, e.offsetY);

    add('pointerdown', ((e: PointerEvent) => {
      const [wx, wy] = world(e);
      const hit = this.hitTest(wx, wy);
      this.lastScreenX = e.offsetX;
      this.lastScreenY = e.offsetY;
      if (hit !== null && !this.busy) {
        this.dragBehavior.begin(hit, wx, wy);
        this.panning = false;
      } else {
        this.dragBehavior.begin(null, wx, wy);
        this.panning = true;
      }
    }) as EventListener);

    add('pointermove', ((e: PointerEvent) => {
      const [wx, wy] = world(e);
      const hover = this.hitTest(wx, wy);
      if (hover !== this.hoverIdx) {
        this.hoverIdx = hover;
        this.emitter.emit('hover', hover === null ? null : { id: hover, name: this.model.names[hover] });
      }
      const draggingNode = this.dragBehavior.move(wx, wy);
      if (!draggingNode && this.panning && e.buttons !== 0) {
        this.camera.pan(e.offsetX - this.lastScreenX, e.offsetY - this.lastScreenY);
        this.viewportDirty = true;
      }
      this.lastScreenX = e.offsetX;
      this.lastScreenY = e.offsetY;
    }) as EventListener);

    add('pointerup', (() => {
      const { idx, moved } = this.dragBehavior.end();
      if (idx !== null && !moved) {
        // a click (no drag) → toggle selection
        if (this.selected.has(idx)) this.selected.delete(idx);
        else this.selected.add(idx);
        this.emitter.emit('select', { ids: [...this.selected] });
      }
      this.panning = false;
    }) as EventListener);

    add('pointerleave', (() => {
      if (this.hoverIdx !== null) {
        this.hoverIdx = null;
        this.emitter.emit('hover', null);
      }
      this.panning = false;
    }) as EventListener);

    add('dblclick', ((e: MouseEvent) => {
      const [wx, wy] = this.camera.screenToWorld(e.offsetX, e.offsetY);
      const hit = this.hitTest(wx, wy);
      if (hit !== null) this.collapseBehavior.toggle(hit);
    }) as EventListener);

    add('wheel', ((e: WheelEvent) => {
      e.preventDefault();
      this.camera.zoom(Math.exp(-e.deltaY * 0.001), e.offsetX, e.offsetY);
      this.viewportDirty = true;
    }) as EventListener);
  }
}
