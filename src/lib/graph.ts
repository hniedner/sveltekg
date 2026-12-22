import { MultiDirectedGraph } from "graphology";
import type { GraphData } from "./data.ts";
import type { Places } from "./layout/place.ts";
import type { Styles } from "./style.ts";
import type { EdgeStyle, GraphNode, NodeStyle } from "./types.ts";

/** What the drawing reads from a node. `node` is the application's own object, handed back in events. */
export interface DrawnNode extends NodeStyle {
  readonly node: GraphNode;
  readonly label: string;
  readonly labelColor: string;
  readonly x: number;
  readonly y: number;
}

/** What the drawing reads from an edge */
export interface DrawnEdge {
  readonly color: string;
  readonly size: number;
  readonly path: "line" | "curved";
  readonly curvature?: number;
}

export type DrawnGraph = MultiDirectedGraph<DrawnNode, DrawnEdge>;

// Sigma draws an edge half as wide as its size, and a border half as wide as it is told (measured, 4.1.2)
const drawnNode = (style: NodeStyle): NodeStyle => ({
  ...style,
  borderWidth: 2 * style.borderWidth,
});
const drawnEdge = ({ color, width, curved }: EdgeStyle): DrawnEdge => ({
  color,
  size: 2 * width,
  ...(curved ? { path: "curved", curvature: 0.25 } : { path: "line" }),
});

/**
 * The data as the graph the drawing reads. A key of the graph is the node's or edge's place in the data, not an id:
 * graphology and sigma look keys up in plain objects, where an id such as "__proto__" would reach the built-in ones.
 */
export function toGraph(
  { nodes, edges }: GraphData,
  styles: Styles,
  places: Places,
): DrawnGraph {
  const { labelColor } = styles;
  const graph: DrawnGraph = new MultiDirectedGraph();
  const keys = new Map(nodes.map((node, index) => [node.id, String(index)]));
  nodes.forEach((node, index) => {
    const at = places.get(node.id)!;
    const style = drawnNode(styles.nodes[index]);
    const { label } = node;
    graph.addNode(String(index), { ...style, ...at, node, label, labelColor });
  });
  edges.forEach(({ source, target }, index) =>
    graph.addEdgeWithKey(
      String(index),
      keys.get(source),
      keys.get(target),
      drawnEdge(styles.edges[index]),
    ),
  );
  return graph;
}

/**
 * Gives the nodes and edges of a graph other styles, where they are, and the labels their nodes have now: an
 * application may change one in place
 */
export function restyle(graph: DrawnGraph, styles: Styles): void {
  const { labelColor } = styles;
  graph.updateEachNodeAttributes((key, node) => ({
    ...node,
    ...drawnNode(styles.nodes[Number(key)]),
    label: node.node.label,
    labelColor,
  }));
  graph.updateEachEdgeAttributes((key) => drawnEdge(styles.edges[Number(key)]));
}
