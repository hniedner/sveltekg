import { MultiDirectedGraph } from "graphology";
import type { GraphData } from "./data.ts";
import { reachOf } from "./edge-line.js";
import type { Place, Places } from "./layout/place.ts";
import type { StateStyles, Styles } from "./style.ts";
import type { EdgeStyle, GraphEdge, GraphNode, NodeStyle } from "./types.ts";

/** What the drawing reads from a node. `node` is the application's own object, handed back in events. */
export interface DrawnNode extends NodeStyle {
  readonly node: GraphNode;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly states: StateStyles["node"];
}

/** What the drawing reads from an edge */
export interface DrawnEdge {
  readonly edge: GraphEdge;
  readonly label: string;
  readonly color: string;
  readonly width: number;
  readonly path: "line" | "curved";
  readonly curvature?: number;
  /** Of a loop, in radii of its node. The drawing library takes it for the diameter */
  readonly loopRadius?: number;
  readonly states: StateStyles["edge"];
}

export type DrawnGraph = MultiDirectedGraph<DrawnNode, DrawnEdge>;

// A label can be a whole text by mistake, and each is measured. Not half of a character of two code units
const LONGEST = 200;
const HALF = /[\uD800-\uDBFF]$/;
const written = (label: string | null | undefined) =>
  label && label.length > LONGEST
    ? `${label.slice(0, LONGEST - 1).replace(HALF, "")}…`
    : (label ?? "");

// What the styles may change of a node and of an edge, and an application that changes a label in place
const nodeLook = (node: GraphNode, style: NodeStyle, { states }: Styles) => ({
  ...style,
  label: written(node.label),
  states: states.node,
});
const edgeLook = (
  edge: GraphEdge,
  { color, width, curved }: EdgeStyle,
  { states }: Styles,
): DrawnEdge => ({
  edge,
  label: written(edge.label ?? edge.type),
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

/** The key of a node, if there is one to look for */
export const keyOf = (keys: Keys, id: string | undefined) =>
  id === undefined ? undefined : keys.of(id);

// Gives the loops of each node their size, the first in the data the least
function sizeLoops(graph: DrawnGraph): void {
  const before = new Map<string, number>();
  graph.forEachEdge((key, { width }, source, target, { size }) => {
    if (source !== target) return;
    const index = before.get(source) ?? 0;
    before.set(source, index + 1);
    const loopRadius = 2 * reachOf(size, width, index);
    graph.setEdgeAttribute(key, "loopRadius", loopRadius);
  });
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
  sizeLoops(graph);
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

/**
 * Gives the nodes and edges of a graph other styles, where they are, and the labels they have now. Answers whether a
 * label or the size of a node is another one
 */
export function restyle(graph: DrawnGraph, styles: Styles): boolean {
  // The graph holds its nodes in the order of the data
  let index = 0;
  let isOther = false;
  graph.updateEachNodeAttributes((_, drawn) => {
    const look = nodeLook(drawn.node, styles.nodes[index++], styles);
    isOther ||= look.label !== drawn.label || look.size !== drawn.size;
    return { ...drawn, ...look };
  });
  graph.updateEachEdgeAttributes(
    (key, { edge }) => edgeLook(edge, styles.edges[Number(key)], styles),
    // The hint has sigma index the edges anew, as it does the nodes: else it throws where it has not yet drawn them
    { attributes: ["zIndex" as never] },
  );
  sizeLoops(graph);
  return isOther;
}
