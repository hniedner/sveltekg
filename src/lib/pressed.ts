// What a press is on, and what that is later on, when the data may be others.
import type { Under } from "./drawing-types.ts";
// Its types alone: the page itself loads this file, and graph.ts would bring graphology with it
import type { DrawnGraph } from "./graph.ts";
import type { LineUnder } from "./reach.ts";
import type { GraphEdge, GraphNode } from "./types.ts";

type Now = () => DrawnGraph;

/** The application's node with a key; undefined for one that is gone, as from under a pressed pointer */
export const nodeOf = (
  graph: DrawnGraph,
  key: string,
): GraphNode | undefined =>
  graph.hasNode(key) ? graph.getNodeAttribute(key, "node") : undefined;

// The key of an edge is its place in the data, so it is found by its ends, type, label and id
const SAME = ["source", "target", "type", "label", "id"] as const;
export const isSameEdge = (a: GraphEdge, b: GraphEdge): boolean =>
  SAME.every((field) => a[field] === b[field]);

const edgeLike = (graph: DrawnGraph, edge: GraphEdge): GraphEdge | undefined =>
  graph.mapEdges((_, drawn) => drawn.edge).find((one) => isSameEdge(one, edge));

/**
 * The node with this key, which it keeps through changes of the data. It may be beside the finger, and that on a `line`
 */
export function nodeUnder(
  graph: Now,
  key: string,
  isBeside = false,
  line?: LineUnder,
): Under {
  const pressed = line && {
    edge: graph().getEdgeAttribute(line.key, "edge"),
    isMiddle: line.isMiddle,
  };
  const now = () => {
    const node = nodeOf(graph(), key);
    if (!node) return undefined;
    if (!pressed) return { node, isBeside };
    const { edge, isMiddle } = pressed;
    return { node, isBeside, line: edgeLike(graph(), edge), isMiddle };
  };
  return { ...now(), now };
}

/** The edge with this key, which may be beside the finger */
export function edgeUnder(graph: Now, key: string, isBeside = false): Under {
  const pressed = graph().getEdgeAttribute(key, "edge");
  const now = () => {
    const edge = edgeLike(graph(), pressed);
    return edge && { edge, isBeside };
  };
  return { edge: pressed, isBeside, now };
}
