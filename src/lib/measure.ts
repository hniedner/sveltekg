import type { CameraState } from "sigma/types";
import type { DrawnGraph } from "./graph.ts";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { usualDistance } from "./layout/place-new.js";
import { closestAt, dottedAt, FURTHEST, mostAt, shareAt } from "./legible.js";
import { middleOf, withRoom, zoomOf, type End } from "./room.js";

/** Sigma's own state for the whole of its box */
export const WHOLE: CameraState = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
// Close enough to tell a node from its neighbours in a small graph, unless the view is closer already
const NEAR = 0.5;

// Nodes that are closer than this part of the graph's length stand on one place, but for what the numbers lose. They, and
// one node alone, have all the room
const SAME = 1e-6;

// Between which ratios the camera may be, until the graph is measured
const LIMITS = { minCameraRatio: 0, maxCameraRatio: FURTHEST };

type Box = ReturnType<typeof boxOf>;
/**
 * Where the labels end that show once the whole graph is seen at a zoom. It is asked again with the place that is in the
 * middle of the view by then
 */
export type Ends = (whole: number, again?: Place) => readonly End[];

interface Seen {
  getGraph(): DrawnGraph;
  framedGraphToViewport(
    place: Place,
    seen?: { readonly cameraState: CameraState },
  ): Place;
  getDimensions(): { width: number; height: number };
  setSetting(key: keyof typeof LIMITS, ratio: number): unknown;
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
  /** Measures a graph that is about to be drawn in the same box. `size` is the usual radius of its nodes */
  readonly measure: (
    this: void,
    size?: number,
    graph?: DrawnGraph,
    /** So far apart, in units of the graph, its layout lets nodes be taken to stand; `null`: as they do */
    apart?: number | null,
    /** One unit of its places is a pixel, as in the package's own layouts: the whole view enlarges it no further */
    inPixels?: boolean,
    /** A node is a box: all is drawn to scale, a unit of its places being a pixel at 1:1 */
    isScaled?: boolean,
  ) => void;
  /** Whether it is drawn so */
  readonly isScaled: (this: void) => boolean;
  /** The view may from now on come as close as the graph allows, or as it is already; or it is to have this ratio */
  readonly limit: (this: void, ratio?: number) => void;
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
  let granted: number | null = null;
  let longest: number | undefined;
  // In pixels, in a view of these sides
  let apart = Infinity;
  let sides = "";
  return {
    grant(this: void, apart: number | null) {
      granted = apart;
    },
    measure(this: void, places: Places, box?: Box) {
      if (box) longest = longestOf(box);
      longest ??= longestOf(boxOf(places));
      distance = granted ?? usualDistance(places);
      // Measured anew when it is next asked for
      sides = "";
    },
    // Pixels to a unit of the graph where the whole graph is seen
    unit: (): number => onScreen(sigma, 1 / (longest ?? 1)),
    room(this: void) {
      const { width, height } = sigma.getDimensions();
      const now = `${width} ${height}`;
      if (now === sides) return apart;
      sides = now;
      const part = distance / (longest ?? 1);
      // Nothing is as long as nothing in a view that is only as high as what stays free at its edges. A camera that came so
      // close to a node would never come back
      apart = (part > SAME && onScreen(sigma, part)) || Infinity;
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

// Pixels to a unit where the graph is whole; as `before` where nothing is said
const mostFor = (inPixels: boolean | undefined, before: number) =>
  inPixels === undefined ? before : inPixels ? 1 : Infinity;

// Of a graph that is drawn to scale: the closest view, in pixels to a unit
const CLOSEST_SCALE = 4;

// `measure`: how large things are drawn in a box. In the one with room for the names they may have other sizes than in
// the one without, and so some may need other places
function roomyFor(
  box: Box,
  view: Parameters<typeof withRoom>[1],
  ends: Ends,
  { most, isScaled }: { readonly most: number; readonly isScaled: boolean },
  measure: (box: Box) => void,
): Box {
  let shown: readonly End[] = [];
  const room = (all: (zoom: number) => readonly End[]) =>
    withRoom(box, view, all, most, isScaled);
  const roomy = room((at) => (shown = ends(at)));
  if (roomy === box) return box;
  measure(roomy);
  const moved = ends(zoomOf(roomy, view), middleOf(roomy));
  if (moved.length === 0) return roomy;
  const both = room(() => [...shown, ...moved]);
  measure(both);
  return both;
}

function limiter(sigma: Pick<Seen, "setSetting">) {
  let limited = LIMITS;
  return {
    limited: () => limited,
    // Another one has all drawn once more
    limitTo(this: void, now: typeof LIMITS): void {
      for (const key of ["minCameraRatio", "maxCameraRatio"] as const)
        if (now[key] !== limited[key]) sigma.setSetting(key, now[key]);
      limited = now;
    },
  };
}

// How large things are drawn, and how close the view comes, by how the graph is drawn
function sizing(sigma: Seen, { room, unit }: ReturnType<typeof ruler>) {
  const camera = sigma.getCamera();
  let size = 1;
  let isScaled = false;
  const share = (ratio = camera.ratio) => {
    if (isScaled) return unit() / ratio;
    const even = mostAt(sigma.getGraph().order, sigma.getDimensions(), ratio);
    return dottedAt(Math.min(even, shareAt(room() / ratio, size)), size);
  };
  // The camera's ratio of the closest view. 0 where the view has no room
  const closest = () =>
    isScaled ? unit() / CLOSEST_SCALE : closestAt(room(), size);
  return {
    share,
    closest,
    isScaled: () => isScaled,
    set(now = size, scaled = isScaled): void {
      [size, isScaled] = [now, scaled];
    },
    // Not by the share they are drawn at, which has dots a little larger than their distance gives them
    near: () => (isScaled ? unit() : Math.min(NEAR, shareAt(room(), size))),
  };
}

/** How much room there is between the nodes, by which things are drawn smaller and the view comes closer */
export function measurer(sigma: Seen): Measured {
  const camera = sigma.getCamera();
  const rules = ruler(sigma);
  const { measure, keep, grant } = rules;
  const how = sizing(sigma, rules);
  let most = Infinity;
  const { limited, limitTo } = limiter(sigma);
  // A view that is closer already stays, until the user has left it
  const closest = (ratio = camera.ratio) => Math.min(how.closest(), ratio);
  const limit = (ratio = camera.ratio) =>
    limitTo({
      minCameraRatio: closest(ratio),
      maxCameraRatio: Math.max(FURTHEST, ratio),
    });
  return {
    scale(box, ends) {
      const view = sigma.getDimensions();
      measure(placesIn(sigma.getGraph()), box);
      const rule = { most, isScaled: how.isScaled() };
      return roomyFor(box, view, ends, rule, (now) =>
        measure(placesIn(sigma.getGraph()), now),
      );
    },
    measure(now, graph = sigma.getGraph(), apart, inPixels, isScaled) {
      how.set(now, isScaled);
      most = mostFor(isScaled || inPixels, most);
      if (apart !== undefined) grant(apart);
      measure(placesIn(graph));
      limit();
    },
    limit,
    keep() {
      const [back, before] = [keep(), limited()];
      return () => {
        back();
        limitTo(before);
      };
    },
    closest,
    share: how.share,
    isScaled: how.isScaled,
    near() {
      const ratio = how.near();
      if (ratio < limited().minCameraRatio) limit();
      return ratio;
    },
  };
}
