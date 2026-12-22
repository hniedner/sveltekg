import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import { usualDistance } from "./layout/place-new.js";
import { closestAt, shareAt } from "./legible.js";

/** Sigma's own state for the whole of its box */
export const WHOLE: CameraState = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
// Close enough to tell a node from its neighbours in a small graph, unless the view is closer already
const NEAR = 0.5;

interface Seen {
  getGraph(): DrawnGraph;
  graphToFramedGraph(place: Place): Place;
  framedGraphToViewport(
    place: Place,
    seen?: { readonly cameraState: CameraState },
  ): Place;
  getDimensions(): { width: number; height: number };
  setSetting(key: "minCameraRatio", ratio: number): unknown;
  getCamera(): { readonly ratio: number };
}

const distanceIn = (graph: DrawnGraph) =>
  usualDistance(
    new Map(graph.mapNodes((key, { x, y }) => [key, { x, y }] as const)),
  );

// How long a distance in the graph is on the screen where the whole of it is seen
function onScreen(sigma: Seen, distance: number): number {
  const at = (x: number) =>
    sigma.framedGraphToViewport(sigma.graphToFramedGraph({ x, y: 0 }), {
      cameraState: WHOLE,
    });
  const [from, to] = [at(0), at(distance)];
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** All of it can be called apart from the object it is in */
export interface Measured {
  /** Measures the graph as it is drawn */
  readonly look: (this: void) => void;
  /** The same after other styles, of which this is the usual radius */
  readonly measure: (this: void, size: number) => void;
  /** The user has moved the view, which may from now on come no closer than the graph allows */
  readonly tighten: (this: void) => void;
  readonly closest: (this: void) => number;
  /** The share of their size that things are drawn at, now or at another ratio of the camera */
  readonly share: (this: void, ratio?: number) => number;
  /** The camera's ratio for a node to be looked at: in a large graph where the nodes have just come to their size */
  readonly near: (this: void) => number;
}

/** How much room there is between the nodes, by which things are drawn smaller and the view comes closer */
export function measurer(sigma: Seen): Measured {
  const camera = sigma.getCamera();
  // Between neighbours, in the graph's units, and in pixels where the whole graph is seen in a view of these sides
  let distance = 0;
  let apart = Infinity;
  let sides = "";
  let size = 1;
  let limit = 0;
  const scale = () => {
    // One node, or several on one place, have all the room
    apart = distance > 0 ? onScreen(sigma, distance) : Infinity;
  };
  const room = () => {
    const { width, height } = sigma.getDimensions();
    const now = `${width} ${height}`;
    if (now !== sides) scale();
    sides = now;
    return apart;
  };
  // A view that is closer already stays, until the user has left it
  const closest = () => Math.min(closestAt(room()), camera.ratio);
  const tighten = () => {
    const now = closest();
    if (now !== limit) sigma.setSetting("minCameraRatio", now);
    limit = now;
  };
  const look = () => {
    distance = distanceIn(sigma.getGraph());
    scale();
    tighten();
  };
  return {
    look,
    tighten,
    closest,
    measure(now: number) {
      size = now;
      look();
    },
    share: (ratio = camera.ratio) => shareAt(room() / ratio, size),
    near: () => Math.min(NEAR, shareAt(room(), size)),
  };
}
