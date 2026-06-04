/**
 * Glyph atlas for the Canvas2D renderer.
 *
 * Packs glyph bitmaps into an offscreen canvas, maps unicode codepoints to Uint16
 * glyph indices (so LabelBatch.glyphIndices carries no strings), and blits glyphs onto
 * a target context.
 *
 * Glyphs are rasterized at `fontSize · dpr` device pixels so that, when the renderer
 * draws them 1:1 in device space (see CanvasRenderer.drawLabels), labels appear at a
 * constant `fontSize` CSS px and stay CRISP at any world zoom — never a stretched bitmap.
 *
 * DOM-guard: all methods are no-ops / return zeros when called outside a browser.
 */

const DEFAULT_FONT_SIZE = 12;
const DEFAULT_FONT_FAMILY = 'sans-serif';
const ATLAS_WIDTH = 1024;
const ATLAS_HEIGHT = 1024;

interface GlyphEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  /** x-advance to the next glyph (device px) */
  advance: number;
  bearingX: number;
  bearingY: number;
}

/**
 * Offscreen glyph atlas for the Canvas 2D renderer.
 *
 * Packs glyph bitmaps for unicode codepoints into a single offscreen canvas
 * (`ATLAS_WIDTH × ATLAS_HEIGHT` device pixels). Codepoints are mapped to compact
 * `Uint16` indices so `LabelBatch.glyphIndices` carries no string allocations.
 *
 * Glyphs are rasterised at `fontSize * dpr` device pixels. The renderer draws them
 * in device-identity space (`ctx.setTransform(1,0,0,1,0,0)`) so labels always appear
 * at a constant `fontSize` CSS px regardless of world zoom — never scaled or blurred.
 *
 * DOM-guard: all methods are no-ops / return zeros when called outside a browser.
 */
export class GlyphAtlas {
  /** Requested font size in CSS px. */
  private readonly fontSizeCss: number;
  /** device-pixel rasterization size = fontSizeCss * dpr */
  private readonly renderPx: number;
  private readonly fontFamily: string;

  private readonly codepointToIndex = new Map<number, number>();
  private readonly entries: GlyphEntry[] = [];

  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasCtx: CanvasRenderingContext2D | null = null;

  private packX = 0;
  private packY = 0;
  private rowHeight = 0;

  /**
   * @param fontSize   - Label font size in CSS px; defaults to `12`.
   * @param fontFamily - CSS font-family string; defaults to `'sans-serif'`.
   * @param dpr        - Device pixel ratio used to rasterise glyphs at physical resolution; defaults to `1`.
   */
  constructor(fontSize = DEFAULT_FONT_SIZE, fontFamily = DEFAULT_FONT_FAMILY, dpr = 1) {
    this.fontSizeCss = fontSize;
    this.renderPx = Math.max(1, Math.round(fontSize * dpr));
    this.fontFamily = fontFamily;
    this.initAtlas();
  }

  /** the constant CSS pixel size labels render at (independent of world zoom) */
  get cssFontSize(): number {
    return this.fontSizeCss;
  }

  private get font(): string {
    return `${this.renderPx}px ${this.fontFamily}`;
  }

  private initAtlas(): void {
    if (typeof document === 'undefined') return;
    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = ATLAS_WIDTH;
    this.atlasCanvas.height = ATLAS_HEIGHT;
    const ctx = this.atlasCanvas.getContext('2d');
    if (ctx === null) return;
    this.atlasCtx = ctx;
    ctx.font = this.font;
    ctx.textBaseline = 'alphabetic';
  }

  /** Register a codepoint and return its glyph index. Idempotent. */
  registerCodepoint(codepoint: number): number {
    const existing = this.codepointToIndex.get(codepoint);
    if (existing !== undefined) return existing;

    const char = String.fromCodePoint(codepoint);
    const idx = this.entries.length;

    if (this.atlasCtx !== null) {
      const ctx = this.atlasCtx;
      ctx.font = this.font;
      const metrics = ctx.measureText(char);

      const advance = metrics.width;
      const bearingX = 'actualBoundingBoxLeft' in metrics ? metrics.actualBoundingBoxLeft : 0;
      const bearingY = 'actualBoundingBoxAscent' in metrics ? metrics.actualBoundingBoxAscent : this.renderPx;
      const glyphW =
        'actualBoundingBoxLeft' in metrics && 'actualBoundingBoxRight' in metrics
          ? Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) + 2
          : Math.ceil(advance) + 2;
      const glyphH = this.renderPx + 4;

      if (this.packX + glyphW > ATLAS_WIDTH) {
        this.packX = 0;
        this.packY += this.rowHeight + 1;
        this.rowHeight = 0;
      }
      if (this.rowHeight < glyphH) this.rowHeight = glyphH;

      ctx.fillStyle = 'white';
      ctx.fillText(char, this.packX + bearingX, this.packY + bearingY);

      this.entries.push({ x: this.packX, y: this.packY, width: glyphW, height: glyphH, advance, bearingX, bearingY });
      this.packX += glyphW + 1;
    } else {
      this.entries.push({ x: 0, y: 0, width: 0, height: 0, advance: this.renderPx * 0.6, bearingX: 0, bearingY: this.renderPx });
    }

    this.codepointToIndex.set(codepoint, idx);
    return idx;
  }

  /** Register every codepoint in a string and return their glyph indices. */
  registerString(text: string): Uint16Array {
    const indices = new Uint16Array(text.length);
    for (let i = 0; i < text.length; i++) {
      indices[i] = this.registerCodepoint(text.codePointAt(i) ?? 0);
    }
    return indices;
  }

  /** Device-px x-advance for a glyph index (0 for unknown). */
  advance(glyphIdx: number): number {
    return this.entries[glyphIdx]?.advance ?? 0;
  }

  /**
   * Blit one glyph onto `ctx` at device-pixel pen position (x = left, y = baseline),
   * 1:1 from the atlas (crisp). Returns the device-px advance to the next glyph.
   * The caller is responsible for the ctx transform (identity device space for
   * constant-size labels).
   */
  drawGlyph(ctx: CanvasRenderingContext2D, glyphIdx: number, x: number, y: number): number {
    if (this.atlasCanvas === null) return 0;
    const e = this.entries[glyphIdx];
    if (e === undefined) return 0;
    if (e.width > 0 && e.height > 0) {
      ctx.drawImage(this.atlasCanvas, e.x, e.y, e.width, e.height, x - e.bearingX, y - e.bearingY, e.width, e.height);
    }
    return e.advance;
  }

  /** Expose the atlas canvas for binding as a texture in alternative renderers. */
  get atlasTexture(): HTMLCanvasElement | null {
    return this.atlasCanvas;
  }
}
