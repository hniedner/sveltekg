import { MultiDirectedGraph } from "graphology";
import type { GraphEdge, GraphNode } from "./types.ts";

/** What the drawing reads from a node. `node` is the application's own object, handed back in events. */
export interface DrawnNode {
  readonly node: GraphNode;
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

// Evenly on a circle in the order of the data; a single node in its centre
function place(index: number, count: number): { x: number; y: number } {
  if (count === 1) return { x: 0, y: 0 };
  const angle = (2 * Math.PI * index) / count;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** The data as the graph the drawing reads. The first of two nodes with one id wins; an edge needs both its nodes. */
export function toGraph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): MultiDirectedGraph<DrawnNode> {
  const graph = new MultiDirectedGraph<DrawnNode>();
  nodes.forEach((node, index) => {
    if (graph.hasNode(node.id)) return;
    graph.addNode(node.id, {
      node,
      label: node.label,
      ...place(index, nodes.length),
    });
  });
  for (const { source, target } of edges)
    if (graph.hasNode(source) && graph.hasNode(target))
      graph.addEdge(source, target);
  return graph;
}
