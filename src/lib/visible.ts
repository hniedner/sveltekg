import type { GraphData } from "./data.ts";
import type { GraphEdge, GraphNode } from "./types.ts";

const always = () => true;

/** The data without what the application hides, and without the edges of a hidden node; the same object if nothing is */
export function visibleData(
  data: GraphData,
  showNode: (node: GraphNode) => boolean = always,
  showEdge: (edge: GraphEdge) => boolean = always,
): GraphData {
  const nodes = data.nodes.filter((node) => showNode(node));
  const ids = new Set(nodes.map(({ id }) => id));
  const edges = data.edges.filter(
    (edge) => ids.has(edge.source) && ids.has(edge.target) && showEdge(edge),
  );
  const hidden =
    data.nodes.length - nodes.length + data.edges.length - edges.length;
  return hidden === 0 ? data : { nodes, edges };
}
