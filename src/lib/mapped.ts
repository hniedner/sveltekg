// What the overview map is told of the drawing.
import type { Drawing } from "./drawing-types.ts";
import type { DrawnGraph } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import { ofNode, type NodeState } from "./state-fields.js";

/** What it needs of the drawing library */
interface Seen {
  getGraph(): DrawnGraph;
  getNodeState(key: string): NodeState;
  getDimensions(): { width: number; height: number };
  viewportToGraph(spot: Place): Place;
}

const colorOf = ofNode("color");

export const mapped = (sigma: Seen): Pick<Drawing, "dots" | "corners"> => ({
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
