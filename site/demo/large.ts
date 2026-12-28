import type { GraphEdge, GraphNode } from "@coding_doc/sveltekg";

const TYPES = ["system", "organ", "part", "vessel", "nerve"];

/** A made-up tree of so many nodes, the same each time */
export function large(count: number): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  let seed = 7;
  const dice = (most: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % most;
  };
  const nodes = Array.from({ length: count }, (_, i) => ({
    id: `${i}`,
    label: i === 0 ? "Body" : `Made up ${i}`,
    type: TYPES[Math.min(Math.floor(Math.log2(i + 1) / 2.4), 4)],
  }));
  nodes[0].id = "Body";
  const edges = nodes.slice(1).map(({ id }, i) => ({
    source: id,
    target: nodes[Math.floor(dice(i + 1) / 3)].id,
    type: "part of",
  }));
  return { nodes, edges };
}
