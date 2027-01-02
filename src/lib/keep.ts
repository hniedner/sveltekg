// Whether a view that has shown the whole graph still does after a change of it.
import type { CameraState } from "sigma/types";
import { unitOf } from "./fit-some.js";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { middleOf, PADDING, withSides, zoomOf, type End } from "./room.js";
import { AT_ONCE } from "./names/chooser.js";
import type { Scaled, Seen } from "./view.ts";

// So much of the length that it would have the graph has at least: less is a quarter of the area
const LEAST = 1 / 2;

/** What a view shows: the place in its middle, and how many pixels one unit of the graph has */
export interface Look {
  readonly middle: Place;
  readonly zoom: number;
}

/**
 * Where the view is to begin in a graph that is higher than it, or to go on from a look at it, as far as that is known.
 * Of one that is not it has the whole
 */
export type Begins = (look?: Aim) => Partial<CameraState>;

/** What is known of a look: in the height that it may have, and as large as there is room for, where nothing is said */
export interface Aim {
  readonly middle?: Place | undefined;
  readonly zoom?: number | undefined;
}

/** As if the camera were there */
export function lookOf(sigma: Seen, cameraState: CameraState): Look {
  const seen = { cameraState };
  const { width, height } = sigma.getDimensions();
  const zoom = unitOf(sigma, seen);
  const zero = sigma.graphToFramedGraph({ x: 0, y: 0 });
  const { x, y } = sigma.framedGraphToViewport(zero, seen);
  return {
    middle: { x: (width / 2 - x) / zoom, y: (y - height / 2) / zoom },
    zoom,
  };
}

// What reaches as far from its middle to each side
const dotAt = ({ x, y }: Place, radius = 0): End => ({
  ...{ x, y, from: 0 },
  ...{ left: radius, right: radius, up: radius, down: radius },
});

const isBeyond =
  (
    { middle, zoom }: Look,
    { width, height }: ReturnType<Seen["getDimensions"]>,
  ) =>
  ({ x, y, left, right, up, down }: End): boolean => {
    const [across, above] = [(x - middle.x) * zoom, (y - middle.y) * zoom];
    return (
      Math.max(left - across, across + right) > width / 2 ||
      Math.max(down - above, above + up) > height / 2
    );
  };

/**
 * Whether the graph is partly out of sight, with the names that have room where it is whole, or small by now. Of a large
 * one the nodes alone tell it: to choose all its names in one go would hold up the page
 */
export function isLost(
  sigma: Seen,
  measured: Scaled,
  places: Places,
  look: Look,
): boolean {
  const view = sigma.getDimensions();
  const share = measured.share();
  const nodes = sigma
    .getGraph()
    .mapNodes((_, { x, y, size }) => dotAt({ x, y }, size * share));
  const areNamesOut = (at: Look) =>
    measured
      .ends(at.zoom)
      .filter(({ from }) => from <= at.zoom)
      .some(isBeyond(at, view));
  // Also those that are hidden, for which there is room in the whole too
  const spots = [...places.values()].map((place) => dotAt(place));
  if ([...nodes, ...spots].some(isBeyond(look, view))) return true;
  const isSmall = (whole: number) => look.zoom < whole * LEAST;
  // The names only make it smaller
  const isSmallAlone = isSmall(zoomOf(withSides(boxOf(places)), view));
  if (nodes.length > AT_ONCE) return isSmallAlone;
  const isOut = areNamesOut(look);
  if (!isOut && !isSmallAlone) return false;
  return measured.asWhole(places, (box) => {
    const whole = { middle: middleOf(box)!, zoom: zoomOf(box, view) };
    return isSmall(whole.zoom) || (isOut && !areNamesOut(whole));
  });
}

// For more than what is left free around the graph
const hasRoom = (sigma: Seen) => {
  const { width, height } = sigma.getDimensions();
  return Math.min(width, height) > 2 * PADDING;
};

/** Whether a view is to show the graph whole again, by where the camera is or goes to. `isMidway`: it is not there yet */
export const keeper =
  (sigma: Seen, measured: Scaled, state: () => CameraState) =>
  (places: Places, isMidway: boolean): boolean =>
    hasRoom(sigma) &&
    // Drawn to scale it is seen whole at another size of the view, though nothing of it is out of sight
    (isMidway ||
      measured.isScaled() ||
      isLost(sigma, measured, places, lookOf(sigma, state())));
