/** Mock glyph atlas: proves labels have an atlas-friendly (GPU-uploadable) representation. */
export interface GlyphQuad {
  /** Left UV coordinate (0–1) within the atlas texture. */
  u0: number;
  /** Top UV coordinate (0–1) within the atlas texture. */
  v0: number;
  /** Right UV coordinate (0–1) within the atlas texture. */
  u1: number;
  /** Bottom UV coordinate (0–1) within the atlas texture. */
  v1: number;
  /** Horizontal advance (in normalised atlas units) after this glyph. */
  advance: number;
}

/**
 * Stub implementation of a GPU glyph atlas.
 *
 * Returns deterministic, index-derived UV quads without performing any real
 * font rasterization. Used by {@link WebGLRenderer} to validate that label
 * batches carry atlas-friendly `glyphIndices`/`glyphOffsets` rather than raw
 * text strings.
 */
export class GlyphAtlasStub {
  /**
   * Return a mock {@link GlyphQuad} for the given glyph index.
   *
   * UVs are derived deterministically from the low byte of `glyphIndex` so
   * the output is stable across test runs without a real atlas texture.
   *
   * @param glyphIndex - Zero-based index into the (mock) atlas texture.
   * @returns A {@link GlyphQuad} with normalised UV coordinates and unit advance.
   */
  quad(glyphIndex: number): GlyphQuad {
    // deterministic mock UVs derived from the index — no real rasterization needed
    const col = glyphIndex & 0xff;
    return { u0: col / 256, v0: 0, u1: (col + 1) / 256, v1: 1, advance: 1 };
  }
}
