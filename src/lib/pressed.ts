// What a press is on, and what that is later on, when the data may be others.
import type { Under } from "./drawing-types.ts";
import { nodeOf, type DrawnGraph } from "./graph.js";
import type { GraphEdge } from "./types.ts";

type Now = () => DrawnGraph;

/** The node with this key, which it keeps through changes of the data */
export function nodeUnder(graph: Now, key: string): Under {
  const now = () => {
    const node = nodeOf(graph(), key);
    return node && { node };
  };
  return { ...now(), now };
}

// The key of an edge is its place in the data, so it is found by its ends, type, label and id
const SAME = ["source", "target", "type", "label", "id"] as const;
export const isSameEdge = (a: GraphEdge, b: GraphEdge): boolean =>
  SAME.every((field) => a[field] === b[field]);
const edgeLike = (graph: DrawnGraph, edge: GraphEdge): GraphEdge | undefined =>
  graph.mapEdges((_, drawn) => drawn.edge).find((one) => isSameEdge(one, edge));

/** The edge with this key */
export function edgeUnder(graph: Now, key: string): Under {
  const pressed = graph().getEdgeAttribute(key, "edge");
  const now = () => {
    const edge = edgeLike(graph(), pressed);
    return edge && { edge };
  };
  return { edge: pressed, now };
}
