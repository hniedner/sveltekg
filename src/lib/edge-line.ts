import type { Place } from "./layout/place.ts";

/** What the drawing library knows of an edge's line */
export interface Line {
  readonly path?: string;
  /** How far its control point is beside it, in lengths of the edge */
  readonly curvature?: number;
}

/** The middle of an edge on the screen. One of several between the same nodes is bent, whatever its path */
export function middleOf(
  from: Place,
  to: Place,
  { path, curvature = 0 }: Line,
  isOneOfMany: boolean,
): Place {
  const bend = path === "curved" || isOneOfMany ? curvature / 2 : 0;
  return {
    x: (from.x + to.x) / 2 + (to.y - from.y) * bend,
    y: (from.y + to.y) / 2 - (to.x - from.x) * bend,
  };
}

/**
 * How far the loops of a node reach from its middle, in its radii: the `index`th of them, around those before it. By the
 * drawing library's own measure a loop is hardly seen, and one with a wide line not at all: its arrow head has no room
 */
export const reachOf = (size: number, width: number, index: number): number =>
  2 + (10 * width + index * (10 + 2 * width)) / size;

/** The tip of a loop, up and to the right of its node, from which it is so many pixels */
export function tipOf({ x, y }: Place, reach: number): Place {
  const beside = reach * Math.SQRT1_2;
  return { x: x + beside, y: y - beside };
}
