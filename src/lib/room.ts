// The room beside a graph that is shown whole, for the names that reach beyond its nodes.
import type { boxOf, Place } from "./layout/place.ts";

/** What stays free beside the outermost nodes of a graph that is shown whole, in pixels, at least */
export const PADDING = 30;
// Between a name and the edge of the view
const FREE = 8;
// How much smaller a graph is drawn for its names, at most
const SHARE = 1 / 2;
// The same for what is firm
const FIRM = 1 / 5;
const TRIES = 16;

// Of the other side, for one of no length
const LEAST = 1e-6;

type Box = ReturnType<typeof boxOf>;

/** A name: where its node is, how many pixels from that it reaches, and the zoom from which it shows */
export interface End {
  readonly x: number;
  readonly y: number;
  readonly right: number;
  readonly left: number;
  readonly up: number;
  readonly down: number;
  readonly from: number;
  /** The graph is drawn somewhat smaller for it, if need be */
  readonly isFirm?: boolean;
}

export interface Sides {
  readonly width: number;
  readonly height: number;
}

// What the drawing library fills with the box
function innerOf({ width, height }: Sides): Sides {
  const share = 1 - (2 * PADDING) / Math.min(width, height);
  return { width: width * share, height: height * share };
}

const lengthOf = ([from, to]: readonly [number, number]) => to - from;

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

const zoomInto = (box: Box, { width, height }: Sides): number =>
  Math.min(width / lengthOf(box.x), height / lengthOf(box.y));

/** How many pixels one unit of the graph has where all of the box is seen */
export const zoomOf = (box: Box, view: Sides): number =>
  zoomInto(box, innerOf(view));

/** The place in the middle of a box */
export const middleOf = (box: Box | null): Place | undefined =>
  box
    ? { x: (box.x[0] + box.x[1]) / 2, y: (box.y[0] + box.y[1]) / 2 }
    : undefined;

type Reach = readonly [at: number, before: number, after: number];

// Between which places the middle of the view may be along one side, so that all is inside; the first is the larger
// one if that cannot be
function middles(
  all: readonly Reach[],
  half: number,
  zoom: number,
): [least: number, most: number] {
  let [least, most] = [-Infinity, Infinity];
  for (const [at, before, after] of all) {
    least = Math.max(least, at + (after + FREE - half) / zoom);
    most = Math.min(most, at + (half - before - FREE) / zoom);
  }
  // Where all just fits they may cross by what is lost to rounding
  return [least, (least - most) * zoom < 1e-6 ? Math.max(least, most) : most];
}

function bothSides(
  ends: readonly End[],
  { width, height }: Sides,
  zoom: number,
) {
  const across = ends.map(({ x, left, right }) => [x, left, right] as const);
  const down = ends.map(({ y, down, up }) => [y, down, up] as const);
  return [
    middles(across, width / 2, zoom),
    middles(down, height / 2, zoom),
  ] as const;
}

function middleFor(
  ends: readonly End[],
  view: Sides,
  zoom: number,
): Place | undefined {
  const [x, y] = bothSides(ends, view, zoom).map(([least, most]) =>
    least <= most ? (least + most) / 2 : undefined,
  );
  return x === undefined || y === undefined ? undefined : { x, y };
}

// Where the names cannot all be in view: as far towards them as leaves the graph in it
function leaning(
  ends: readonly End[],
  graph: readonly End[],
  view: Sides,
  zoom: number,
): Place | undefined {
  const wished = bothSides(ends, view, zoom);
  const [x, y] = bothSides(graph, view, zoom).map(([least, most], side) => {
    const [from, to] = wished[side];
    const at = Math.min(most, Math.max(least, (from + to) / 2));
    return least <= most ? at : undefined;
  });
  return x === undefined || y === undefined ? undefined : { x, y };
}

const cornersOf = ({ x, y }: Box): End[] => {
  const free = PADDING - FREE;
  const around = { right: free, left: free, up: free, down: free, from: 0 };
  return [0, 1].map((i) => ({ x: x[i], y: y[i], ...around }));
};

/** How large a view is that has all of the box and these names in it at 1:1, in whole pixels */
export function sidesAt(box: Box, names: readonly End[]): Sides {
  const ends = [...cornersOf(box), ...names];
  const [width, height] = bothSides(ends, { width: 0, height: 0 }, 1).map(
    ([least, most]) => Math.ceil(least - most),
  );
  return { width, height };
}

// The largest zoom, from one to another, at which all of it is in view
function largest(ends: readonly End[], view: Sides, low: number, high: number) {
  if (middleFor(ends, view, high)) return high;
  let [fits, not] = [low, high];
  for (let i = 0; i < TRIES; i += 1) {
    const half = (fits + not) / 2;
    if (middleFor(ends, view, half)) fits = half;
    else not = half;
  }
  return fits;
}

/** The box that the library is told for a place in the middle of the view, at a zoom */
const boxAt = (
  { x, y }: Place,
  { width, height }: Sides,
  zoom: number,
): Box => ({
  x: [x - width / 2 / zoom, x + width / 2 / zoom],
  y: [y - height / 2 / zoom, y + height / 2 / zoom],
});

// The box for which these names are in view at a zoom or, where they need more room, somewhat further off: no further
// than `least`
function boxFor(
  box: Box,
  view: Sides,
  shown: readonly End[],
  { zoom, least }: { readonly zoom: number; readonly least: number },
) {
  const corners = [...cornersOf(box), ...shown.filter(isFirm)];
  const all = [...corners, ...shown];
  const now = largest(all, view, least, zoom);
  // Where the graph is not to get smaller, the middle goes to the side of the names
  const without = () =>
    least === zoom
      ? leaning(all, corners, view, now)
      : middleFor(corners, view, now);
  const at = middleFor(all, view, now) ?? without();
  return at ? boxAt(at, innerOf(view), now) : box;
}

const isFirm = (end: End) => end.isFirm === true;

// The zoom, or a smaller one at which all that is firm is in view too. In a view that is too low for it, as one that is
// little higher than a row of boxes, the graph is seen as if nothing were
function firmly(
  box: Box,
  view: Sides,
  shown: readonly End[],
  zoom: number,
): { readonly zoom: number; readonly shown: readonly End[] } {
  const firm = shown.filter(isFirm);
  if (firm.length === 0) return { zoom, shown };
  const all = [...cornersOf(box), ...firm];
  const least = zoom * (1 - FIRM);
  return middleFor(all, view, least)
    ? { zoom: largest(all, view, least, zoom), shown }
    : { zoom, shown: shown.filter((end) => !isFirm(end)) };
}

// Whether the library is left to fit the box, as there is nothing to make room for
const isLeft = (shown: readonly End[], isFilled: boolean, isScaled?: boolean) =>
  !isScaled && isFilled && shown.length === 0;

const leastOf = (zoom: number, fill: number, isScaled?: boolean) =>
  isScaled && fill >= 1 ? zoom : Math.min(1, zoom * (1 - SHARE));

/**
 * The box with room at each side for the names that show where all of it is seen, which `ends` tells for a zoom. It is
 * no more than somewhat smaller for them: a name that does not fit then goes to another side of its node, or waits. It
 * has at most `most` pixels to a unit, so a small graph leaves the rest of the view empty.
 *
 * `isScaled`: of a graph that is drawn to scale, whose letters grow and shrink with it. One that is seen whole at 1:1
 * stays so: a name then goes where there is room at that
 */
export function withRoom(
  box: Box,
  view: Sides,
  ends: (whole: number) => readonly End[],
  most = Infinity,
  isScaled?: boolean,
): Box {
  const inner = innerOf(view);
  if (Math.min(inner.width, inner.height) <= 0) return box;
  // The library leaves more than its padding free at the longer side
  const fill = zoomInto(box, {
    width: view.width - 2 * PADDING,
    height: view.height - 2 * PADDING,
  });
  const wished = Math.min(most, fill);
  const all = ends(wished).filter(({ from }) => from <= wished);
  const { zoom, shown } = firmly(box, view, all, wished);
  // The library alone shows the box a little smaller than `fill`, which letters to scale would tell
  return isLeft(shown, zoom === fill, isScaled)
    ? box
    : boxFor(box, view, shown, { zoom, least: leastOf(zoom, fill, isScaled) });
}
