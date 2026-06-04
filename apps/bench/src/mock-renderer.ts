import type { Viewport } from '@ge/contracts';
import type { Batch, DrawList, LayerId, Renderer } from '@ge/renderer';

/**
 * Headless, DOM-free second Renderer backend. Proves AC-1a: the identical DrawList is
 * consumable by a renderer that is neither Canvas2D nor the WebGL stub, with no
 * renderer-type branching anywhere in the producers.
 */
export class MockRenderer implements Renderer {
  shapeInstances = 0;
  edgeInstances = 0;
  labelCount = 0;
  glyphCount = 0;
  iconCount = 0;

  render(_layer: LayerId, dl: DrawList, _vp: Viewport): void {
    for (let i = 0; i < dl.shapes.length; i++) this.consume(dl.shapes[i]!);
    for (let i = 0; i < dl.edges.length; i++) this.consume(dl.edges[i]!);
    for (let i = 0; i < dl.labels.length; i++) this.consume(dl.labels[i]!);
    const icons = dl.icons ?? [];
    for (let i = 0; i < icons.length; i++) this.consume(icons[i]!);
  }

  private consume(b: Batch): void {
    switch (b.kind) {
      case 'shape':
        this.shapeInstances += b.count;
        return;
      case 'edge':
        this.edgeInstances += b.count;
        return;
      case 'label': {
        this.labelCount += b.count;
        for (let i = 0; i < b.count; i++) {
          const s = b.glyphOffsets[i]!;
          const e = i + 1 < b.glyphOffsets.length ? b.glyphOffsets[i + 1]! : b.glyphIndices.length;
          this.glyphCount += e - s;
        }
        return;
      }
      case 'icon': {
        for (let i = 0; i < b.count; i++) if (b.iconId[i]! !== 0xffff) this.iconCount++;
        return;
      }
      default: {
        const _exhaustive: never = b;
        throw new Error(String(_exhaustive));
      }
    }
  }

  clear(_layer: LayerId): void {
    this.shapeInstances = 0;
    this.edgeInstances = 0;
    this.labelCount = 0;
    this.glyphCount = 0;
    this.iconCount = 0;
  }

  resize(_w: number, _h: number, _dpr: number): void {
    /* no-op */
  }
}
