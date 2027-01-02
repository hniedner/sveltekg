// Where a name leaves its line to be seen, and the places beside the line for one that does not.
import { middleOf, pointsOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph, Ranks } from "./graph.ts";
import { boxAt, passes, sideOf, type Box as Bounds } from "./layout/boxes.js";
import type { Place } from "./layout/place.ts";
import type { Sides } from "./names/choice.ts";

/** What is asked of a line: where a share of its way is on the screen */
type At = (share: number) => Place;

/** Where a name stands: its middle and its sides */
export type Box = Place & Sides;

// So many pixels of a line are to be seen before a name on it and after it: an arrow head and a little of the line
const SEEN = 16;
// Between the head of an arrow and a name beside it, in pixels. The head is four times as wide as its line
const GAP = 2;
const HEAD = 4;
const STEPS = 60;
const SHARES = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
// The best first
const BESIDE = [0.5, 0.35, 0.65];

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

const isOver = ({ x, y, width, height }: Box, at: Place): boolean =>
  Math.abs(at.x - x) < width / 2 && Math.abs(at.y - y) < height / 2;

/** The line of an edge between two places on the screen */
export const lineOf =
  (from: Place, to: Place, edge: DrawnEdge): At =>
  (share) =>
    middleOf(from, to, edge, share);

/**
 * Answers whether a name leaves enough of its line to be seen at both ends, or all of it. `isHidden` says where the line
 * is under a node
 */
export function leaves(
  line: At,
  isHidden: (at: Place) => boolean,
): (box: Box) => boolean {
  const seen = SHARES.map(line).filter((at) => !isHidden(at));
  return (box) => {
    const first = seen.findIndex((at) => isOver(box, at));
    if (first < 0) return true;
    const last = seen.findLastIndex((at) => isOver(box, at));
    const ends = [
      [seen[0], seen[first]],
      [seen[last], seen[seen.length - 1]],
    ];
    return ends.every(([a, b]) => far(a, b) >= SEEN);
  };
}

// Above the line, or to the right of one that runs straight down
const isAbove = ({ x, y }: Place): boolean =>
  Math.abs(y) < 0.01 ? x > 0 : y < 0;

// Square to the way from a to b, one pixel long. Between nodes on one point there is no way: the name stands above them
function asideOf(a: Place, b: Place): Place {
  const long = far(a, b);
  if (long === 0) return { x: 0, y: -1 };
  return { x: (b.y - a.y) / long, y: (a.x - b.x) / long };
}

/** A place beside a line, and the one on the line that it is beside */
export type Beside = Place & { readonly onLine: Place };

/**
 * The places for a name of this size beside a line of this width, above it first and where it bends outside first. Where
 * dots of this radius at its ends are in the way there, the same follow further away, beyond the dots
 */
export function besides(
  line: At,
  { width, height }: Sides,
  wide: number,
  radius: number,
): Beside[] {
  const [from, middle, to] = [0, 0.5, 1].map(line);
  const bend = {
    x: middle.x - (from.x + to.x) / 2,
    y: middle.y - (from.y + to.y) / 2,
  };
  const places = BESIDE.map((share) => {
    const [a, b] = [line(share - 0.05), line(share + 0.05)];
    const aside = asideOf(a, b);
    const turn = bend.x * aside.x + bend.y * aside.y;
    const isOut = Math.abs(turn) > 1 ? turn > 0 : isAbove(aside);
    return { at: line(share), aside, way: isOut ? 1 : -1 };
  });
  const head = (HEAD * wide) / 2;
  const placesAt = (away: number) =>
    [1, -1].flatMap((side) =>
      places.map(({ at, aside, way }) => {
        const half =
          (Math.abs(aside.x) * width + Math.abs(aside.y) * height) / 2;
        const by = side * way * (half + away + GAP);
        return { x: at.x + aside.x * by, y: at.y + aside.y * by, onLine: at };
      }),
    );
  const distances = radius > head ? [head, radius] : [head];
  return distances.flatMap(placesAt);
}

// From the tip of a loop to where its name is off the node in any case: in so many steps
const STEPS_OUT = 4;

/**
 * The places beyond the tip of a loop for a name of this size: from the tip away from the node, the nearest first, and
 * then to the right of the node and above it, for a tip at the edge of the view. None where a name on the tip is beside the
 * sides of the node or above them. If it `isPushed` from the tip into the view, it may not be: then these two
 */
export function beyondTip(
  tip: Place,
  node: Box,
  { width, height }: Sides,
  isPushed: boolean,
): Place[] {
  // So far from the middle of the node a name is beside it, or above it
  const beside = (node.width + width) / 2 + GAP;
  const above = (node.height + height) / 2 + GAP;
  // The tip is as far to the right of the node as it is above it
  const tipAway = tip.x - node.x;
  const missing = Math.min(beside, above) - tipAway;
  if (missing <= 0 && !isPushed) return [];
  const steps = missing > 0 ? STEPS_OUT : 0;
  const outwards = Array.from({ length: steps }, (_, i) => {
    const away = tipAway + (missing * (i + 1)) / STEPS_OUT;
    return { x: node.x + away, y: node.y - away };
  });
  return [
    ...outwards,
    { x: node.x + beside, y: tip.y },
    { x: tip.x, y: node.y - above },
  ];
}

interface Draws {
  getGraph(): DrawnGraph;
  graphToViewport(place: Place): Place;
}

/** The line of an edge on the screen */
export interface Course {
  readonly key: string;
  /** All of it lies in here */
  readonly bounds: Bounds;
  /** From each of these to the next it is straight */
  readonly points: () => readonly Place[];
}

// How far a line gets out of the box around its ends
const outOf = (
  a: Place,
  b: Place,
  { curvature = 0, round = 0, ranks }: DrawnEdge,
): number =>
  Math.max(
    (Math.abs(curvature) / 2) * far(a, b),
    Math.abs(round * (a.y - b.y)),
    (ranks ? widthOf(ranks) : 0) * far(a, b),
  );

const widthOf = ({ aside, beside = { along: 0, over: 0 } }: Ranks) =>
  Math.max(Math.abs(aside), Math.hypot(beside.along, beside.over));

function boundsOf(a: Place, b: Place, edge: DrawnEdge): Bounds {
  const out = outOf(a, b, edge);
  return {
    left: Math.min(a.x, b.x) - out,
    right: Math.max(a.x, b.x) + out,
    low: Math.min(a.y, b.y) - out,
    high: Math.max(a.y, b.y) + out,
  };
}

/** Those of all edges but loops. `placeOf` says where a node is on the screen */
export function coursesOf(
  sigma: Draws,
  placeOf: (node: string) => Place,
): Course[] {
  const graph = sigma.getGraph();
  const courseOf = (
    key: string,
    edge: DrawnEdge,
    source: string,
    target: string,
  ): Course => {
    let made: Place[] | undefined;
    const pointsNow = () => {
      const [from, to] = [source, target].map((node) =>
        graph.getNodeAttributes(node),
      );
      const all = pointsOf(from, to, edge);
      return all.flatMap((x, i) =>
        i % 2 === 0 ? [sigma.graphToViewport({ x, y: all[i + 1] })] : [],
      );
    };
    return {
      key,
      bounds: boundsOf(placeOf(source), placeOf(target), edge),
      points: () => (made ??= pointsNow()),
    };
  };
  return graph.mapEdges(courseOf).filter(({ key }) => !graph.isSelfLoop(key));
}

const isApart = (a: Bounds, b: Bounds): boolean =>
  a.right < b.left || b.right < a.left || a.high < b.low || b.high < a.low;

// Whether the way from a to b is cut by this piece of a line, also where just the end of the piece is on it: the next one
// begins there, and would else not count either
const isCut = (a: Place, b: Place, from: Place, to: Place): boolean =>
  sideOf(a, b, from.x, from.y) > 0 !== sideOf(a, b, to.x, to.y) > 0 &&
  sideOf(from, to, a.x, a.y) * sideOf(from, to, b.x, b.y) < 0;

/**
 * Answers whether a name in this box would be read as that of another line, which runs through the middle of the name or
 * between it and the place on its own line
 */
export function readAsOf(box: Box, onLine: Place): (other: Course) => boolean {
  const [w, h] = [box.width / 4, box.height / 4];
  const inner = boxAt(box.x, box.y, [w, w, h, h]);
  const all = {
    left: Math.min(inner.left, onLine.x),
    right: Math.max(inner.right, onLine.x),
    low: Math.min(inner.low, onLine.y),
    high: Math.max(inner.high, onLine.y),
  };
  const isOn = (from: Place, to: Place) =>
    passes(from, to, inner) || isCut(box, onLine, from, to);
  return ({ bounds, points }) =>
    !isApart(bounds, all) &&
    points().some((at, i, line) => i > 0 && isOn(line[i - 1], at));
}
