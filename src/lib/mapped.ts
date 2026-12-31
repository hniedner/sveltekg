// What is seen of the graph, for the overview map and the ring of the keyboard.
import type { Drawing } from "./drawing-types.ts";
import type { DrawnGraph, DrawnNode, Keys } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import { radiusIn } from "./legible.js";
import { ofNode, type NodeState } from "./state-fields.js";

/** What it needs of the drawing library */
interface Seen {
  getGraph(): DrawnGraph;
  getNodeState(key: string): NodeState;
  getDimensions(): { width: number; height: number };
  viewportToGraph(spot: Place): Place;
}

const colorOf = ofNode("color");

// A box is as large on the map as beside its distances. One without a fill has the colour of its text, unless its state
// fills it
function seenAs({ box, mapColor, color: own }: DrawnNode, color: string) {
  if (!box) return { color };
  const seen = color === own ? (mapColor ?? color) : color;
  return { color: seen, w: box.w, h: box.h };
}

export const mapped = (
  sigma: Seen,
  keys: Keys,
  { share }: { readonly share: () => number },
): Pick<Drawing, "dots" | "corners" | "radius" | "sides"> => ({
  radius: (id) => radiusIn(sigma, keys.of(id), share()),
  sides(id) {
    const graph = sigma.getGraph();
    const key = keys.of(id);
    const box = graph.hasNode(key)
      ? graph.getNodeAttribute(key, "box")
      : undefined;
    return box && { width: box.w * share(), height: box.h * share() };
  },
  dots: () =>
    sigma.getGraph().mapNodes((key, node) => {
      const color = colorOf(node, sigma.getNodeState(key));
      return { x: node.x, y: node.y, ...seenAs(node, color) };
    }),
  corners() {
    const { width: x, height: y } = sigma.getDimensions();
    return [
      sigma.viewportToGraph({ x: 0, y: 0 }),
      sigma.viewportToGraph({ x, y }),
    ];
  },
});
