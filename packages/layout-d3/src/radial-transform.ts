/**
 * Converts polar coordinates from d3.cluster output to Cartesian [x, y].
 *
 * d3.cluster with size([2π, radius]) sets:
 *   node.x ∈ [0, 2π)  — the angular dimension (breadth)
 *   node.y ∈ [0, radius] — the radial dimension (depth, 0 = root)
 *
 * The -π/2 rotation aligns angle=0 to the top (12 o'clock) rather than
 * the right (3 o'clock), matching the conventional radial dendrogram orientation.
 *
 * @param angle - angle in radians, output from d3.cluster x coordinate in [0, 2π)
 * @param radius - radial depth, output from d3.cluster y coordinate
 * @returns [x, y] Cartesian coordinates
 */
export function radialTransform(angle: number, radius: number): [number, number] {
  return [
    Math.cos(angle - Math.PI / 2) * radius,
    Math.sin(angle - Math.PI / 2) * radius,
  ];
}
