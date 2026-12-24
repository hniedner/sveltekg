// What is seen of the graph, for the overview map and the ring of the keyboard.
import type { Drawing } from "./drawing-types.ts";
import type { DrawnGraph, Keys } from "./graph.ts";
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

export const mapped = (
  sigma: Seen,
  keys: Keys,
  { share }: { readonly share: () => number },
): Pick<Drawing, "dots" | "corners" | "radius"> => ({
  radius: (id) => radiusIn(sigma, keys.of(id), share()),
  dots: () =>
    sigma.getGraph().mapNodes((key, node) => ({
      x: node.x,
      y: node.y,
      color: colorOf(node, sigma.getNodeState(key)),
    })),
  corners() {
    const { width: x, height: y } = sigma.getDimensions();
    return [
      sigma.viewportToGraph({ x: 0, y: 0 }),
      sigma.viewportToGraph({ x, y }),
    ];
  },
});
