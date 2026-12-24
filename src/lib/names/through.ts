// From which zoom on nothing lies under a name any more. A name keeps its size on the screen while distances grow, so a
// line or a node that is under it leaves it as the view comes closer, unless it begins at the name's own node.
import type { Spot } from "./spots.ts";
import type { Phase } from "./swell.ts";

/** Of a name: how far its middle is from the node's (spots.ts), and its size */
export type Box = Pick<Spot, "x0" | "y0" | "x1" | "y1" | "w" | "h">;

/** A disc at a place of the graph. In pixels, all but `free` with the share of its size that a node has */
export interface Disc {
  readonly x: number;
  readonly y: number;
  readonly ox: number;
  readonly oy: number;
  readonly r: number;
  /** What stays free around it, at every zoom */
  readonly free: number;
}

/** The sides of a name in a phase, in pixels with y upwards, from a place that is `x` and `y` units from the node */
export interface Bounds {
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
  readonly x: number;
  readonly y: number;
}

// What is free around the letters: beside them the outline needs a little, over them the line's height leaves some
const ASIDE = 2;
const OVER = 1;

export function boundsIn(
  { x0, y0, x1, y1, w, h }: Box,
  { at, by }: Phase,
): Bounds {
  const [dx, dy] = [x0 + at * x1, y0 + at * y1];
  const [wide, tall] = [w / 2 + ASIDE, h / 2 - OVER];
  return {
    ...{ left: dx - wide, right: dx + wide },
    ...{ low: dy - tall, high: dy + tall },
    ...{ x: by * x1, y: by * y1 },
  };
}

/** How far the furthest corner of a name is from its node, in pixels */
export const reachOf = ({ x0, y0, x1, y1, w, h }: Box): number =>
  Math.hypot(Math.abs(x0 + x1) + w / 2 + ASIDE, Math.abs(y0 + y1) + h / 2);

// The factors by which a number comes to lie between two others: the first and the last
const first = (at: number, from: number, to: number): number => {
  if (at === 0) return from < 0 && to > 0 ? 0 : Infinity;
  return Math.max(0, at > 0 ? from / at : to / at);
};
const last = (at: number, from: number, to: number): number => {
  if (at === 0) return Infinity;
  return at > 0 ? to / at : from / at;
};

// The largest factor by which a point comes to lie in the box; 0 if none does, as for the node itself beside it
function furthest(x: number, y: number, box: Bounds): number {
  const into = Math.max(
    first(x, box.left, box.right),
    first(y, box.low, box.high),
  );
  const out = Math.min(
    last(x, box.left, box.right),
    last(y, box.low, box.high),
  );
  return into < Infinity && into <= out ? out : 0;
}

/** Whether a line that leaves the node this way runs through its own name, where nodes have this share of their size */
export function leavesThrough(
  x: number,
  y: number,
  box: Box,
  share: number,
): boolean {
  const phase = { from: 0, to: Infinity, at: share, by: 0 };
  return furthest(x, y, boundsIn(box, phase)) > 0;
}

/** A straight piece of a line, from the name's node in units of the graph */
export interface Piece {
  px: number;
  py: number;
  qx: number;
  qy: number;
}

// The factor with which the piece from p to q meets a corner of the box, where it passes the direction of that
function atCorner(
  px: number,
  py: number,
  ex: number,
  ey: number,
  x: number,
  y: number,
): number {
  const share = (py * x - px * y) / (ex * y - ey * x);
  if (!(share > 0 && share < 1)) return 0;
  const ax = px + ex * share;
  const ay = py + ey * share;
  return Math.max(0, (x * ax + y * ay) / (ax * ax + ay * ay));
}

// Whether two numbers are both on the side of 0 where what is between two others is not
const isBehind = (a: number, b: number, from: number, to: number): boolean =>
  from > 0 ? Math.max(a, b) <= 0 : to < 0 && Math.min(a, b) >= 0;

// Whether a piece runs exactly through the node or ends there: its ends leave the name as the view comes closer, and it
// does not
const isThrough = (px: number, py: number, qx: number, qy: number) =>
  px * qy === py * qx && px * qx + py * qy <= 0;

/** The closest zoom at which a piece of a line runs through the name; 0 if it does at none */
export function lastThrough(piece: Piece, box: Bounds): number {
  const px = piece.px - box.x;
  const py = piece.py - box.y;
  const qx = piece.qx - box.x;
  const qy = piece.qy - box.y;
  if (isBehind(px, qx, box.left, box.right)) return 0;
  if (isBehind(py, qy, box.low, box.high)) return 0;
  const [ex, ey] = [qx - px, qy - py];
  const ends = Math.max(furthest(px, py, box), furthest(qx, qy, box));
  if (isThrough(px, py, qx, qy)) return ends > 0 ? Infinity : 0;
  return Math.max(
    ends,
    atCorner(px, py, ex, ey, box.left, box.low),
    atCorner(px, py, ex, ey, box.left, box.high),
    atCorner(px, py, ex, ey, box.right, box.low),
    atCorner(px, py, ex, ey, box.right, box.high),
  );
}

// Two things on one line touch: what the numbers lose must not have them meet at every zoom
const TOUCH = 1e-6;

// From which zoom, and up to which, `rise` times the zoom is less than a limit
const begins = (rise: number, limit: number): number => {
  if (rise < 0) return Math.max(0, limit / rise);
  return rise === 0 && limit <= 0 ? Infinity : 0;
};
const ends = (rise: number, limit: number): number =>
  rise > 0 ? limit / rise : Infinity;

/** How far two things are apart along one axis: `by` times the zoom and `at` pixels, of which they need `reach` */
interface Apart {
  readonly by: number;
  readonly at: number;
  readonly reach: number;
}

// The closest zoom at which they are nearer than that along both, where it is `more` for each zoom of 1; 0 if at none
function lastNear(x: Apart, y: Apart, more: number): number {
  const into = Math.max(
    begins(x.by - more, x.reach - TOUCH - x.at),
    begins(-x.by - more, x.reach - TOUCH + x.at),
    begins(y.by - more, y.reach - TOUCH - y.at),
    begins(-y.by - more, y.reach - TOUCH + y.at),
  );
  const out = Math.min(
    ends(x.by - more, x.reach - TOUCH - x.at),
    ends(-x.by - more, x.reach - TOUCH + x.at),
    ends(y.by - more, y.reach - TOUCH - y.at),
    ends(-y.by - more, y.reach - TOUCH + y.at),
  );
  return into < out ? out : 0;
}

/**
 * Whether two things are apart along an axis at a zoom and at every closer one: `far` pixels at that zoom, less `off`, and
 * as much of `more` further as nodes have of their size, of which they need `reach` and as much of `r`. The smallest and
 * the largest nodes tell it, where the view that comes closer only takes the two further from each other
 */
const isApart = (
  far: number,
  more: number,
  r: number,
  reach: number,
  off: number,
): boolean =>
  far + Math.min(0, more - r) >= Math.max(0, off + reach) ||
  far + Math.max(0, more + r) <= Math.min(0, off - reach);

/** Whether a disc is beside the name of a node, which is at `x` and `y`, at a zoom and closer, as is quickly told */
export function isBeside(
  { x: dx, y: dy, ox, oy, r, free }: Disc,
  x: number,
  y: number,
  { x0, y0, x1, y1, w, h }: Box,
  zoom: number,
): boolean {
  return (
    isApart(zoom * (dx - x), ox - x1, r, w / 2 + free, x0) ||
    isApart(zoom * (dy - y), oy - y1, r, h / 2 - OVER + free, y0)
  );
}

/** The closest zoom at which a disc lies under the name of a node, which is at `x` and `y`. 0 if it does at none */
export function lastOver(
  disc: Disc,
  x: number,
  y: number,
  box: Box,
  { at, by }: Phase,
): number {
  const [sx, sy] = [disc.ox - box.x1, disc.oy - box.y1];
  const reach = disc.free + at * disc.r;
  return lastNear(
    {
      by: disc.x - x + by * sx,
      at: at * sx - box.x0,
      reach: box.w / 2 + reach,
    },
    {
      by: disc.y - y + by * sy,
      at: at * sy - box.y0,
      reach: box.h / 2 - OVER + reach,
    },
    by * disc.r,
  );
}

/** A name at its node */
export interface Placed extends Box {
  readonly x: number;
  readonly y: number;
}

// Between two names, in pixels
const ROOM = { x: 8, y: 1 };

/** Whether two names do not meet at a zoom or closer, as is quickly told of most */
export const areApart = (a: Placed, b: Placed, zoom: number): boolean =>
  isApart(
    zoom * (a.x - b.x),
    a.x1 - b.x1,
    0,
    (a.w + b.w) / 2 + ROOM.x,
    b.x0 - a.x0,
  ) ||
  isApart(
    zoom * (a.y - b.y),
    a.y1 - b.y1,
    0,
    (a.h + b.h) / 2 + ROOM.y,
    b.y0 - a.y0,
  );

/** The closest zoom at which two names meet; 0 if they do at none */
export function lastMeeting(a: Placed, b: Placed, { at, by }: Phase): number {
  const [sx, sy] = [a.x1 - b.x1, a.y1 - b.y1];
  return lastNear(
    {
      by: a.x - b.x + by * sx,
      at: a.x0 - b.x0 + at * sx,
      reach: (a.w + b.w) / 2 + ROOM.x,
    },
    {
      by: a.y - b.y + by * sy,
      at: a.y0 - b.y0 + at * sy,
      reach: (a.h + b.h) / 2 + ROOM.y,
    },
    0,
  );
}
