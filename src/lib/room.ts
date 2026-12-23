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

/** How many pixels one unit of the graph has where all of the box is seen */
export const zoomOf = (box: Box, view: Sides): number => zoomWith(box, view, 0);

// What is to be left free beside the box, in units, for a label to end inside the view. The box is in the middle: first
// the graph moves to the left as far as it can, and then it gets smaller
function freeFor(box: Box, view: Sides, { x, reach }: End): number {
  const { width: inner, height } = innerOf(view);
  const wide = lengthOf(box.x);
  const right = x - box.x[0];
  const zoom = height / lengthOf(box.y);
  const beyond = right * zoom + reach + FREE - view.width / 2;
  const moved = (2 * beyond) / zoom - wide;
  if ((wide + moved) * zoom <= inner) return moved;
  // From the left edge on
  const left = (view.width + inner) / 2 - FREE - reach;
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

// One place alone: a unit of the graph is as wide as the view, and the box is around the place where that is to be seen
function aroundPlace(box: Box, view: Sides, ends: readonly End[]): Box {
  const reach = ends.reduce((most, end) => Math.max(most, end.reach), 0);
  const inner = innerOf(view).width;
  const margin = (view.width - inner) / 2;
  const at = view.width - FREE - reach;
  if (at >= view.width / 2) return box;
  const from = box.x[0] - Math.max(0, at - margin) / inner;
  return { ...box, x: [from, from + 1] };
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

/** The box with room at its right for the labels that show where all of it is seen, which `ends` tells for a zoom */
export function withRoom(
  box: Box,
  view: Sides,
  ends: (whole: number) => readonly End[],
): Box {
  if (innerOf(view).width <= 0) return box;
  if (lengthOf(box.x) + lengthOf(box.y) === 0)
    return aroundPlace(box, view, ends(zoomOf({ ...box, x: [0, 1] }, view)));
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
  return { ...box, x: [box.x[0], box.x[1] + free] };
}
