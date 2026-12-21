import { MultiDirectedGraph } from "graphology";
import type { GraphData } from "./data.ts";
import type { GraphNode } from "./types.ts";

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

/**
 * The data as the graph the drawing reads. A key of the graph is the node's place in the data, not its id: graphology
 * and sigma look keys up in plain objects, where an id such as "__proto__" would reach the built-in ones.
 */
export function toGraph({
  nodes,
  edges,
}: GraphData): MultiDirectedGraph<DrawnNode> {
  const graph = new MultiDirectedGraph<DrawnNode>();
  const keys = new Map(nodes.map((node, index) => [node.id, String(index)]));
  nodes.forEach((node, index) => {
    const at = place(index, nodes.length);
    graph.addNode(String(index), { node, label: node.label, ...at });
  });
  for (const { source, target } of edges)
    graph.addEdge(keys.get(source), keys.get(target));
  return graph;
}
