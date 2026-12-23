import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "./graph.ts";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { usualDistance } from "./layout/place-new.js";
import { closestAt, shareAt } from "./legible.js";
import { withRoom, zoomOf, type End } from "./room.js";

/** Sigma's own state for the whole of its box */
export const WHOLE: CameraState = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
// Close enough to tell a node from its neighbours in a small graph, unless the view is closer already
const NEAR = 0.5;

// Nodes that are closer than this part of the graph's length stand on one place, but for what the numbers lose. They, and
// one node alone, have all the room
const SAME = 1e-6;

type Box = ReturnType<typeof boxOf>;
/** Where the labels end that show once the whole graph is seen at a zoom */
export type Ends = (whole: number) => readonly End[];

interface Seen {
  getGraph(): DrawnGraph;
  framedGraphToViewport(
    place: Place,
    seen?: { readonly cameraState: CameraState },
  ): Place;
  getDimensions(): { width: number; height: number };
  setSetting(key: "minCameraRatio", ratio: number): unknown;
  getCamera(): { readonly ratio: number };
}

const placesIn = (graph: DrawnGraph): Places =>
  new Map(graph.mapNodes((key, { x, y }) => [key, { x, y }] as const));

// Which sigma makes one unit of its own; of a box without a side it takes one of the graph's
const longestOf = ({ x, y }: Box) => Math.max(x[1] - x[0], y[1] - y[0]) || 1;

// How long a distance in sigma's units is on the screen where the whole graph is seen
function onScreen(sigma: Seen, distance: number): number {
  const at = (x: number) =>
    sigma.framedGraphToViewport({ x, y: 0 }, { cameraState: WHOLE });
  const [from, to] = [at(0), at(distance)];
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** All of it can be called apart from the object it is in */
export interface Measured {
  /**
   * Measures the graph where its nodes are now, in the box that sigma scales it to. Answers with the one that it is to
   * have: with room for the labels that end beside it, if the nodes have room themselves. To be called before it is drawn
   */
  readonly scale: (this: void, box: Box, ends: Ends) => Box;
  /** With the whole graph in view all nodes have room for their size, but for what the labels beside it take */
  readonly hasRoom: (this: void) => boolean;
  /** Measures a graph that is about to be drawn in the same box. `size` is the usual radius of its nodes */
  readonly measure: (this: void, size?: number, graph?: DrawnGraph) => void;
  /** The view may from now on come as close as the graph allows, or as it is already */
  readonly limit: (this: void) => void;
  /** Answers with what brings back what is measured now */
  readonly keep: (this: void) => () => void;
  readonly closest: (this: void) => number;
  /** The share of their size that things are drawn at, now or at another ratio of the camera */
  readonly share: (this: void, ratio?: number) => number;
  /** The camera's ratio for a node to be looked at: in a large graph where the nodes have just come to their size */
  readonly near: (this: void) => number;
}

// How far neighbours are from each other in pixels, where the whole graph is seen
function ruler(sigma: Seen) {
  // In the graph's units, of which the box that sigma scales it to is so many long
  let distance = 0;
  let longest: number | undefined;
  // In pixels, in a view of these sides
  let apart = Infinity;
  let sides = "";
  return {
    measure(this: void, places: Places, box?: Box) {
      if (box) longest = longestOf(box);
      longest ??= longestOf(boxOf(places));
      distance = usualDistance(places);
      // Measured anew when it is next asked for
      sides = "";
    },
    /** What is usually between neighbours in units; Infinity where that is nothing */
    usual: () => (distance / (longest ?? 1) > SAME ? distance : Infinity),
    room(this: void) {
      const { width, height } = sigma.getDimensions();
      const now = `${width} ${height}`;
      if (now === sides) return apart;
      sides = now;
      const part = distance / (longest ?? 1);
      apart = part > SAME ? onScreen(sigma, part) : Infinity;
      return apart;
    },
    keep: (): (() => void) => {
      const before = [distance, longest, apart, sides] as const;
      return () => {
        [distance, longest, apart, sides] = before;
      };
    },
  };
}

/** How much room there is between the nodes, by which things are drawn smaller and the view comes closer */
export function measurer(sigma: Seen): Measured {
  const camera = sigma.getCamera();
  const { measure, room, keep, usual } = ruler(sigma);
  // By how much the graph is smaller than it could be, for the labels beside it
  let given = 1;
  const isRoomy = (apart: number) => shareAt(apart, size) === 1;
  let size = 1;
  let limited = 0;
  // A view that is closer already stays, until the user has left it
  const closest = () => Math.min(closestAt(room(), size), camera.ratio);
  const limitTo = (now: number) => {
    if (now !== limited) sigma.setSetting("minCameraRatio", now);
    limited = now;
  };
  const limit = () => limitTo(closest());
  return {
    scale(box, ends) {
      const view = sigma.getDimensions();
      measure(placesIn(sigma.getGraph()), box);
      const zoom = zoomOf(box, view);
      given = 1;
      const roomy = isRoomy(usual() * zoom) ? withRoom(box, view, ends) : box;
      if (roomy === box) return box;
      given = zoom / zoomOf(roomy, view);
      measure(placesIn(sigma.getGraph()), roomy);
      return roomy;
    },
    // A digit may be lost on the way there and back
    hasRoom: () => isRoomy(room() * given * (1 + SAME)),
    measure(now = size, graph = sigma.getGraph()) {
      size = now;
      measure(placesIn(graph));
      limit();
    },
    limit,
    keep() {
      const [back, before, room] = [keep(), limited, given];
      return () => {
        back();
        given = room;
        limitTo(before);
      };
    },
    closest,
    share: (ratio = camera.ratio) => shareAt(room() / ratio, size),
    near() {
      const ratio = Math.min(NEAR, shareAt(room(), size));
      if (ratio < limited) limit();
      return ratio;
    },
  };
}
