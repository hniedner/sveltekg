// The room beside a graph that is shown whole, for the labels that end furthest to the right.
import type { boxOf } from "./layout/place.ts";

/** What the drawing library leaves free at the shorter sides of the whole graph, in pixels, and in proportion at the others */
export const PADDING = 30;
// Between a label and the edge of the view
const FREE = 4;
// Of the view's width, at most
const SHARE = 1 / 3;
// Few have been enough in all that was tried
const TRIES = 8;

// Of the other side, for one of no length
const LEAST = 1e-6;

type Box = ReturnType<typeof boxOf>;

/** A label: where its node is, how many pixels right of that it ends, and the zoom from which it shows */
export interface End {
  readonly x: number;
  readonly reach: number;
  readonly from: number;
}

interface Sides {
  readonly width: number;
  readonly height: number;
}

// What the whole graph may take
function innerOf({ width, height }: Sides): Sides {
  const share = 1 - (2 * PADDING) / Math.min(width, height);
  return { width: width * share, height: height * share };
}

const lengthOf = ([from, to]: readonly [number, number]) => to - from;

// So many pixels to one unit where so much is left free beside the box
function zoomWith(box: Box, view: Sides, free: number): number {
  const { width, height } = innerOf(view);
  return Math.min(width / (lengthOf(box.x) + free), height / lengthOf(box.y));
}

/**
 * With two sides: the library takes a side of no length for one unit of the graph, which may be more than the other. One
 * place alone is in the middle of a unit's height
 */
export function withSides({ x, y }: Box): Box {
  const [wide, high] = [lengthOf(x), lengthOf(y)];
  const half = high === 0 ? (wide * LEAST || 1) / 2 : 0;
  const across = wide === 0 ? (high || 1) * LEAST : 0;
  return { x: [x[0], x[1] + across], y: [y[0] - half, y[1] + half] };
}

/** How many pixels one unit of the graph has where all of the box is seen */
export const zoomOf = (box: Box, view: Sides): number => zoomWith(box, view, 0);

// What is to be left free beside the box, in units, for a label to end inside the view. The box is in the middle: first
// the graph moves to the left as far as it can, and then it gets smaller
function freeFor(box: Box, view: Sides, { x, reach }: End): number {
  const { width: inner, height } = innerOf(view);
  const wide = lengthOf(box.x);
  const right = x - box.x[0];
  const zoom = height / lengthOf(box.y);
  // Where its node may be at most, from the left edge on
  const left = (view.width + inner) / 2 - FREE - reach;
  if (right * zoom <= left) {
    const beyond = right * zoom + reach + FREE - view.width / 2;
    return (2 * beyond) / zoom - wide;
  }
  return left > 0
    ? Math.max(inner / zoom, (inner * right) / left) - wide
    : Infinity;
}

// Where the graph is at the left edge, and as much smaller as it may get
function mostFor(box: Box, view: Sides): number {
  const { width: inner, height } = innerOf(view);
  const wide = lengthOf(box.x);
  const moved = (inner * lengthOf(box.y)) / height - wide;
  const rest = Math.max(1, inner - SHARE * view.width);
  return Math.max(moved, (wide * inner) / rest - wide);
}

type Needed = (free: number) => number;

// More room may have other labels show, which need more: from none on until it is enough
function settle(neededAt: Needed): number {
  let free = 0;
  for (let i = 0; i < TRIES; i += 1) {
    const needed = neededAt(free);
    if (needed <= free) break;
    free = needed;
  }
  return free;
}

// The label that has asked for the room may show no more once there is some: then less may be enough
function tighten(neededAt: Needed, enough: number): number {
  let [least, most] = [neededAt(enough), enough];
  let free = least;
  for (let i = 0; i < TRIES && least < most; i += 1) {
    if (neededAt(free) <= free) most = free;
    else least = free;
    free = (least + most) / 2;
  }
  return most;
}

/**
 * The box with room at its right for the labels that show where all of it is seen, which `ends` tells for a zoom. The view
 * has room for the box itself
 */
export function withRoom(
  box: Box,
  view: Sides,
  ends: (whole: number) => readonly End[],
): Box {
  const most = mostFor(box, view);
  // What the labels need that show where so much is free
  const neededAt = (free: number) => {
    const zoom = zoomWith(box, view, free);
    const needed = ends(zoom)
      .filter(({ from }) => from <= zoom)
      .map((end) => freeFor(box, view, end));
    return Math.min(most, Math.max(0, ...needed));
  };
  const free = tighten(neededAt, settle(neededAt));
  if (free === 0) return box;
  return { ...box, x: [box.x[0], box.x[1] + free] };
}
