/**
 * Icon atlas for the Canvas 2D renderer (sibling of `GlyphAtlas`).
 *
 * Packs node icons into slots of a single offscreen atlas canvas so they stay batched and
 * GPU-uploadable (a WebGL backend binds the atlas + per-instance UV). Two sources:
 *  - `registerEmoji(char)` — rendered synchronously via `fillText` (colour emoji), ready at once.
 *  - `registerImage(src)`  — URL / data-URI / HTMLImageElement / ImageBitmap, drawn into its slot;
 *    string/Image sources load asynchronously and flip `ready` on load.
 *
 * Slots are rasterized at `slotPx · dpr` device pixels for crispness when scaled by zoom.
 * DOM-guard: outside a browser all methods are no-ops / return ids without drawing.
 */

const DEFAULT_SLOT_PX = 64;
const ATLAS_SIZE = 2048;

export type IconImageSource = string | HTMLImageElement | ImageBitmap;

interface IconSlot {
  /** atlas x (device px) */
  x: number;
  /** atlas y (device px) */
  y: number;
  /** drawn + ready to blit */
  ready: boolean;
}

export class IconAtlas {
  private readonly slotPxDevice: number;
  private readonly cols: number;
  private readonly maxSlots: number;
  private next = 0;
  private readonly slots: IconSlot[] = [];

  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasCtx: CanvasRenderingContext2D | null = null;

  constructor(slotPx = DEFAULT_SLOT_PX, dpr = 1) {
    this.slotPxDevice = Math.max(8, Math.round(slotPx * dpr));
    this.cols = Math.max(1, Math.floor(ATLAS_SIZE / this.slotPxDevice));
    this.maxSlots = this.cols * this.cols;
    if (typeof document !== 'undefined') {
      this.atlasCanvas = document.createElement('canvas');
      this.atlasCanvas.width = ATLAS_SIZE;
      this.atlasCanvas.height = ATLAS_SIZE;
      this.atlasCtx = this.atlasCanvas.getContext('2d');
    }
  }

  private allocSlot(): { id: number; slot: IconSlot } {
    const id = this.next < this.maxSlots ? this.next++ : 0; // wrap if exhausted (rare)
    const x = (id % this.cols) * this.slotPxDevice;
    const y = Math.floor(id / this.cols) * this.slotPxDevice;
    const slot: IconSlot = { x, y, ready: false };
    this.slots[id] = slot;
    return { id, slot };
  }

  /** Register a unicode emoji/text icon (rendered synchronously). Returns the slot id. */
  registerEmoji(char: string): number {
    const { id, slot } = this.allocSlot();
    const ctx = this.atlasCtx;
    if (ctx !== null) {
      const s = this.slotPxDevice;
      ctx.clearRect(slot.x, slot.y, s, s);
      ctx.font = `${Math.round(s * 0.78)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(char, slot.x + s / 2, slot.y + s / 2);
    }
    slot.ready = true;
    return id;
  }

  /** Register an image icon. Returns the slot id immediately; bitmaps draw now, URLs load async. */
  registerImage(src: IconImageSource, onReady?: () => void): number {
    const { id, slot } = this.allocSlot();
    if (this.atlasCtx === null) {
      slot.ready = true; // non-DOM stub
      return id;
    }
    if (typeof src === 'string') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = (): void => {
        this.blit(slot, img, img.naturalWidth, img.naturalHeight);
        onReady?.();
      };
      img.src = src;
    } else if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap) {
      this.blit(slot, src, src.width, src.height);
    } else {
      const el = src as HTMLImageElement;
      if (el.complete && el.naturalWidth > 0) {
        this.blit(slot, el, el.naturalWidth, el.naturalHeight);
      } else {
        el.addEventListener('load', () => {
          this.blit(slot, el, el.naturalWidth, el.naturalHeight);
          onReady?.();
        });
      }
    }
    return id;
  }

  private blit(slot: IconSlot, img: CanvasImageSource, iw: number, ih: number): void {
    const ctx = this.atlasCtx;
    if (ctx === null || iw <= 0 || ih <= 0) return;
    const s = this.slotPxDevice;
    ctx.clearRect(slot.x, slot.y, s, s);
    // contain: fit the whole image into the square slot, centered
    const scale = Math.min(s / iw, s / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, slot.x + (s - dw) / 2, slot.y + (s - dh) / 2, dw, dh);
    slot.ready = true;
  }

  isReady(id: number): boolean {
    return this.slots[id]?.ready ?? false;
  }

  /**
   * Blit icon `id` centered at device pixel `(cx, cy)`, scaled to a `devicePx` square.
   * Caller must set an identity (device-space) transform. No-op if the slot isn't ready.
   */
  drawIcon(ctx: CanvasRenderingContext2D, id: number, cx: number, cy: number, devicePx: number): void {
    if (this.atlasCanvas === null) return;
    const slot = this.slots[id];
    if (slot === undefined || !slot.ready) return;
    const s = this.slotPxDevice;
    const half = devicePx / 2;
    ctx.drawImage(this.atlasCanvas, slot.x, slot.y, s, s, cx - half, cy - half, devicePx, devicePx);
  }

  /** Expose the atlas canvas for binding as a texture in alternative renderers. */
  get atlasTexture(): HTMLCanvasElement | null {
    return this.atlasCanvas;
  }
}
