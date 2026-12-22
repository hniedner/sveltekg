import { MultiDirectedGraph } from "graphology";
import type { GraphData } from "./data.ts";
import type { Place, Places } from "./layout/place.ts";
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

// The drawing library writes every character it is given, also those far out of view
const LONGEST = 200;
const written = (label: string | null | undefined) =>
  label && label.length > LONGEST
    ? `${label.slice(0, LONGEST - 1)}…`
    : (label ?? "");

// What the styles may change of a node and of an edge, and an application that changes a label in place
const nodeLook = (
  node: GraphNode,
  style: NodeStyle,
  { labelColor, states }: Styles,
) => ({
  ...style,
  label: written(node.label),
  labelColor,
  states: states.node,
});
const edgeLook = (
  edge: GraphEdge,
  { color, width, curved }: EdgeStyle,
  { labelColor, states }: Styles,
): DrawnEdge => ({
  edge,
  label: written(edge.label ?? edge.type),
  labelColor,
  color,
  width,
  ...(curved ? { path: "curved", curvature: 0.25 } : { path: "line" }),
  states: states.edge,
});

/**
 * The keys of the drawn nodes: numbers, not ids. graphology and sigma look keys up in plain objects, where an id such
 * as "__proto__" would reach the built-in ones. A node keeps its key through changes of the data, by which sigma knows
 * what is hovered or dragged.
 */
export class Keys {
  readonly #byId = new Map<string, string>();

  of(id: string): string {
    const key = this.#byId.get(id) ?? String(this.#byId.size);
    this.#byId.set(id, key);
    return key;
  }
}

/** The data as the graph the drawing reads. The key of an edge is its place in the data. */
export function toGraph(
  { nodes, edges }: GraphData,
  styles: Styles,
  places: Places,
  keys = new Keys(),
): DrawnGraph {
  const graph: DrawnGraph = new MultiDirectedGraph();
  nodes.forEach((node, index) =>
    graph.addNode(keys.of(node.id), {
      ...nodeLook(node, styles.nodes[index], styles),
      ...places.get(node.id)!,
      node,
    }),
  );
  edges.forEach((edge, index) =>
    graph.addEdgeWithKey(
      String(index),
      keys.of(edge.source),
      keys.of(edge.target),
      edgeLook(edge, styles.edges[index], styles),
    ),
  );
  return graph;
}

/** The application's node with a key; undefined for one that is gone, as from under a pressed pointer */
export const nodeOf = (
  graph: DrawnGraph,
  key: string,
): GraphNode | undefined =>
  graph.hasNode(key) ? graph.getNodeAttribute(key, "node") : undefined;

/** Puts a node elsewhere; one that is hidden meanwhile is not in the graph */
export function putNodes(graph: DrawnGraph, places: Places): void {
  graph.updateEachNodeAttributes(
    (_, drawn) => ({ ...drawn, ...places.get(drawn.node.id) }),
    // By which sigma does no more than it must
    { attributes: ["x", "y"] },
  );
}

export function putNode(graph: DrawnGraph, key: string, place: Place): void {
  if (graph.hasNode(key)) graph.mergeNodeAttributes(key, place);
}

/** Gives the nodes and edges of a graph other styles, where they are, and the labels they have now */
export function restyle(graph: DrawnGraph, styles: Styles): void {
  // The graph holds its nodes in the order of the data
  let index = 0;
  graph.updateEachNodeAttributes((_, drawn) => ({
    ...drawn,
    ...nodeLook(drawn.node, styles.nodes[index++], styles),
  }));
  graph.updateEachEdgeAttributes(
    (key, { edge }) => edgeLook(edge, styles.edges[Number(key)], styles),
    // The hint has sigma index the edges anew, as it does the nodes: else it throws where it has not yet drawn them
    { attributes: ["zIndex" as never] },
  );
}
