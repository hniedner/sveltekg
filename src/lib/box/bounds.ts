// What of the graph is to be seen with its boxes, whole: as far as they reach beyond their nodes.
import type { DrawnGraph } from "../graph.ts";
import type { boxOf } from "../layout/place.ts";

type Bounds = ReturnType<typeof boxOf>;

const wider = (
  [low, high]: [number, number],
  at: number,
  side: number,
): [number, number] => [
  Math.min(low, at - side / 2),
  Math.max(high, at + side / 2),
];

/** These bounds with the boxes of all nodes, or of those with these keys */
export function withBoxes(
  graph: DrawnGraph,
  bounds: Bounds,
  keys: readonly string[] = graph.nodes(),
): Bounds {
  return keys.reduce((found, key) => {
    const { x, y, box } = graph.getNodeAttributes(key);
    return box
      ? { x: wider(found.x, x, box.w), y: wider(found.y, y, box.h) }
      : found;
  }, bounds);
}
