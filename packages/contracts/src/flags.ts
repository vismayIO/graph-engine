// Bit flags packed into NodeArrays.flags (Uint8Array), shared across the engine.

/** High-degree / priority label. Used by the label LOD system to decide which labels to show first. */
export const FLAG_PRIORITY = 0x01; // high-degree / priority label (used by label LOD)

/** Position fixed by a drag — layout and re-layout must not move this node. */
export const FLAG_PINNED = 0x02; // position fixed by a drag — layout/re-layout must not move it

/** This node's subtree is collapsed. The node itself remains visible; its descendants are hidden. */
export const FLAG_COLLAPSED = 0x04; // this node's subtree is collapsed (node itself stays visible)

/** Hidden because an ancestor is collapsed. Renderers and hit-testers should skip this node entirely. */
export const FLAG_HIDDEN = 0x08; // hidden because an ancestor is collapsed — skip render/hit-test
