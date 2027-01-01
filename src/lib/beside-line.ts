// Where a name leaves its line to be seen, and the places beside the line for one that does not.
import { middleOf, pointsOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph } from "./graph.ts";
import { boxAt, crosses, passes, type Box as Bounds } from "./layout/boxes.js";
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

/** A place beside a line, and the one on the line that it is beside */
export type Beside = Place & { readonly of: Place };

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
    const long = far(a, b) || 1;
    const aside = { x: (b.y - a.y) / long, y: (a.x - b.x) / long };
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
        return { x: at.x + aside.x * by, y: at.y + aside.y * by, of: at };
      }),
    );
  const distances = radius > head ? [head, radius] : [head];
  return distances.flatMap(placesAt);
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

// A bent line gets no further aside than its ends are from each other
function boundsOf(a: Place, b: Place, isBent: boolean): Bounds {
  const more = isBent ? far(a, b) : 0;
  return {
    left: Math.min(a.x, b.x) - more,
    right: Math.max(a.x, b.x) + more,
    low: Math.min(a.y, b.y) - more,
    high: Math.max(a.y, b.y) + more,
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
      bounds: boundsOf(placeOf(source), placeOf(target), edge.path !== "line"),
      points: () => (made ??= pointsNow()),
    };
  };
  return graph.mapEdges(courseOf).filter(({ key }) => !graph.isSelfLoop(key));
}

const isApart = (a: Bounds, b: Bounds): boolean =>
  a.right < b.left || b.right < a.left || a.high < b.low || b.high < a.low;

const isAny = (
  { points }: Course,
  test: (from: Place, to: Place) => boolean,
): boolean => points().some((at, i, all) => i > 0 && test(all[i - 1], at));

/** Answers whether a line runs through the middle of a box, or through as much of it as is told: 1 is the whole */
export function runsIn(box: Box, part = 0.5): (course: Course) => boolean {
  const [w, h] = [(part * box.width) / 2, (part * box.height) / 2];
  const inner = boxAt(box.x, box.y, [w, w, h, h]);
  return (course) =>
    !isApart(course.bounds, inner) &&
    isAny(course, (from, to) => passes(from, to, inner));
}

/** Answers whether a line runs between two places */
export const runsBetween =
  (a: Place, b: Place): ((course: Course) => boolean) =>
  (course) =>
    isAny(course, (from, to) => crosses(a, b, from, to));
