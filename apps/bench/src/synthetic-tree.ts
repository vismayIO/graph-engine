import type { HierarchyInput } from '@ge/contracts';

/**
 * Generate a balanced hierarchy of `count` nodes with the given branching factor.
 * Node 0 is the root (parent -1); node i's parent is floor((i-1)/branching).
 * Parameterizable to N for the element-count sweep (1k/2k/5k/10k).
 */
export function genBalancedTree(count: number, branching = 4): HierarchyInput {
  const parentIndex = new Int32Array(count);
  parentIndex[0] = -1;
  for (let i = 1; i < count; i++) {
    parentIndex[i] = Math.floor((i - 1) / branching);
  }
  return { count, parentIndex };
}
