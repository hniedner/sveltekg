// What of the graph is to be seen with its boxes, whole: as far as they reach beyond their nodes.
import type { DrawnGraph } from "../graph.ts";
import type { Bounds } from "./drawn.ts";

/** These bounds with the boxes of all nodes, or of those with these keys */
export function withBoxes(
  graph: DrawnGraph,
  bounds: Bounds,
  keys: readonly string[] = graph.nodes(),
): Bounds {
  return keys.reduce((found, key) => {
    const node = graph.getNodeAttributes(key);
    return node.box?.widen(found, node) ?? found;
  }, bounds);
}
