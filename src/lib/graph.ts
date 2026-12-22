import { MultiDirectedGraph } from "graphology";
import type { GraphData } from "./data.ts";
import type { Places } from "./layout/place.ts";
import type { StateStyles, Styles } from "./style.ts";
import type { EdgeStyle, GraphEdge, GraphNode, NodeStyle } from "./types.ts";

/** What the drawing reads from a node. `node` is the application's own object, handed back in events. */
export interface DrawnNode extends NodeStyle {
  readonly node: GraphNode;
  readonly label: string;
  readonly labelColor: string;
  readonly x: number;
  readonly y: number;
  readonly states: StateStyles["node"];
}

/** What the drawing reads from an edge */
export interface DrawnEdge {
  readonly edge: GraphEdge;
  readonly label: string;
  readonly labelColor: string;
  readonly color: string;
  readonly width: number;
  readonly path: "line" | "curved";
  readonly curvature?: number;
  readonly states: StateStyles["edge"];
}

export type DrawnGraph = MultiDirectedGraph<DrawnNode, DrawnEdge>;

// What the styles may change of a node and of an edge, and an application that changes a label in place
const nodeLook = (
  node: GraphNode,
  style: NodeStyle,
  { labelColor, states }: Styles,
) => ({ ...style, label: node.label, labelColor, states: states.node });
const edgeLook = (
  edge: GraphEdge,
  { color, width, curved }: EdgeStyle,
  { labelColor, states }: Styles,
): DrawnEdge => ({
  edge,
  label: edge.label ?? edge.type ?? "",
  labelColor,
  color,
  width,
  ...(curved ? { path: "curved", curvature: 0.25 } : { path: "line" }),
  states: states.edge,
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
  const graph: DrawnGraph = new MultiDirectedGraph();
  const keys = new Map(nodes.map((node, index) => [node.id, String(index)]));
  nodes.forEach((node, index) =>
    graph.addNode(String(index), {
      ...nodeLook(node, styles.nodes[index], styles),
      ...places.get(node.id)!,
      node,
    }),
  );
  edges.forEach((edge, index) =>
    graph.addEdgeWithKey(
      String(index),
      keys.get(edge.source),
      keys.get(edge.target),
      edgeLook(edge, styles.edges[index], styles),
    ),
  );
  return graph;
}

/** Gives the nodes and edges of a graph other styles, where they are, and the labels they have now */
export function restyle(graph: DrawnGraph, styles: Styles): void {
  graph.updateEachNodeAttributes((key, drawn) => ({
    ...drawn,
    ...nodeLook(drawn.node, styles.nodes[Number(key)], styles),
  }));
  graph.updateEachEdgeAttributes((key, { edge }) =>
    edgeLook(edge, styles.edges[Number(key)], styles),
  );
}
