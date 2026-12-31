// Moves of the view from where it is, at the zoom it has.
import type { Keys } from "./graph.ts";
import { isIn } from "./in-view.js";
import type { Place } from "./layout/place.ts";
import type { Mover } from "./mover.ts";
import type { Seen, View } from "./view.ts";

// How near to the edge a node may be, in pixels: less than sigma leaves around the whole graph
const MARGIN = 24;

// How far the view must go along one side for a node to be well inside: then a quarter of the side from the edge, to
// show what lies beyond it too. Of a box, `half` of whose side is that long, all is to be inside where it has room
function toInside(at: number, side: number, half: number): number {
  const quarter = side / 4;
  const own = 2 * half < side ? half : 0;
  const margin = own + Math.min(MARGIN, (side / 2 - own) / 2);
  if (at >= margin && at <= side - margin) return 0;
  const goal = Math.max(quarter, margin);
  return at < side / 2 ? at - goal : at - side + goal;
}

// The same along both sides, with the box of the node if it is one, at this share of its size
function wayTo(sigma: Seen, key: string, at: Place, share: number): Place {
  const { width, height } = sigma.getDimensions();
  const box = sigma.getGraph().getNodeAttribute(key, "box");
  const { w, h } = box ?? { w: 0, h: 0 };
  return {
    x: toInside(at.x, width, (w * share) / 2),
    y: toInside(at.y, height, (h * share) / 2),
  };
}

/** Moves the view over the graph, from where its own glide goes and at that zoom */
export function panner(
  sigma: Seen,
  keys: Keys,
  { aim, state, jump, glide }: Mover,
  share: View["share"],
  leave: () => void,
): Pick<View, "pan" | "center" | "reveal" | "isSeen"> {
  const goal = () => ({ cameraState: state() });
  const by = (x: number, y: number, still: boolean) => {
    const seen = goal();
    const from = sigma.viewportToFramedGraph({ x: 0, y: 0 }, seen);
    const to = sigma.viewportToFramedGraph({ x, y }, seen);
    const { cameraState } = seen;
    leave();
    (still ? jump : glide)({
      ...aim(),
      x: cameraState.x + to.x - from.x,
      y: cameraState.y + to.y - from.y,
    });
  };
  // Where a node is once the glide is at its end. What changes while the browser has taken the drawing away is not in it yet
  const spotOf = (id: string): Place | undefined => {
    const graph = sigma.getGraph();
    const key = keys.of(id);
    if (!graph.hasNode(key)) return undefined;
    const place = sigma.graphToFramedGraph(graph.getNodeAttributes(key));
    return sigma.framedGraphToViewport(place, goal());
  };
  return {
    pan(x, y, still) {
      const { width, height } = sigma.getDimensions();
      by(x * width, -y * height, still);
    },
    center(place) {
      const { ratio } = aim();
      leave();
      jump({ ...sigma.graphToFramedGraph(place), ratio });
    },
    reveal(id, still) {
      const at = spotOf(id);
      if (!at) return;
      const { x, y } = wayTo(sigma, keys.of(id), at, share(aim().ratio));
      if (x !== 0 || y !== 0) by(x, y, still);
    },
    isSeen(id) {
      const at = spotOf(id);
      return at !== undefined && isIn(at, sigma.getDimensions());
    },
  };
}
