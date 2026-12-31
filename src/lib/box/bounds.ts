// What of the graph is to be seen with its boxes, whole: as far as they reach beyond their nodes.
import type { DrawnGraph } from "../graph.ts";
import type { Place } from "../layout/place.ts";
import type { Cover } from "../names/choice.ts";
import type { End } from "../room.ts";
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

/** What the boxes need that would lie under the buttons, were this place in the middle of the view at this zoom */
export const underButtons = (
  graph: DrawnGraph,
  buttons: Cover | undefined,
  middle: Place,
  { width, height }: { readonly width: number; readonly height: number },
  zoom: number,
): End[] =>
  graph
    .mapNodes((_key, { box, x, y }) => {
      const at = {
        x: width / 2 + (x - middle.x) * zoom,
        y: height / 2 - (y - middle.y) * zoom,
      };
      const up = buttons && box?.under(at, zoom, buttons);
      return up === undefined
        ? []
        : [
            {
              ...{ x, y, up },
              ...{ right: 0, left: 0, down: 0, from: 0 },
              isFirm: true,
            },
          ];
    })
    .flat();
