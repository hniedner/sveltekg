// What a press is on, and what that is later on, when the data may be others.
import type { Under } from "./drawing-types.ts";
// Its types alone: the page itself loads this file, and graph.ts would bring graphology with it
import type { DrawnGraph } from "./graph.ts";
import { quiet } from "./data.js";
import { own } from "./own.js";
import type { GraphEdge, GraphNode } from "./types.ts";

type Now = () => DrawnGraph;

/** The application's node with a key; undefined for one that is gone, as from under a pressed pointer */
export const nodeOf = (
  graph: DrawnGraph,
  key: string,
): GraphNode | undefined =>
  graph.hasNode(key) ? graph.getNodeAttribute(key, "node") : undefined;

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

const isFlat = ([, value]: [string, unknown]) =>
  typeof value !== "object" && typeof value !== "function";
// Unchecked data may throw where they are read
const flatOf = (edge: GraphEdge) =>
  quiet(() => Object.entries(own<object>(edge)).filter(isFlat)) ?? [];

/**
 * Whether an edge that is found in the place of another tells something else, and is not that one, given as another object.
 * What is in its fields in turn is not looked into: an application may make that anew each time
 */
export function isOtherEdge(
  before: GraphEdge | undefined,
  now: GraphEdge | undefined,
): boolean {
  if (!before || !now || before === now) return false;
  const [one, other] = [new Map(flatOf(before)), flatOf(now)];
  return (
    one.size !== other.length ||
    other.some(([field, value]) => !Object.is(value, one.get(field)))
  );
}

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
