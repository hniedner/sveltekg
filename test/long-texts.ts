// Graphs for the tests of one long text that many records share.
import type { GraphData } from "../src/lib/data.ts";
import type { GraphEdge, GraphNode } from "../src/lib/index.ts";

export const MILLION = 1_000_000;
// The longest text that can be an id or a type of a node, or a type or label of an edge
export const LONGEST = 16_383;
export const long = (letter: string, length = MILLION): string =>
  letter.repeat(length);

/** `count` nodes in a ring */
export const ring = (
  count: number,
  node: Partial<GraphNode> = {},
  edge: Partial<GraphEdge> = {},
): GraphData => ({
  nodes: Array.from({ length: count }, (_, i) => ({
    ...{ id: `n${i}`, label: `Node ${i}` },
    ...node,
  })),
  edges: Array.from({ length: count }, (_, i) => ({
    ...{ source: `n${i}`, target: `n${(i + 1) % count}` },
    ...edge,
  })),
});
