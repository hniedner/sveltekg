// Where a name leaves its line to be seen, and the places beside the line for one that does not.
import { middleOf, pointsOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph } from "./graph.ts";
import { boxAt, passes } from "./layout/boxes.js";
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

/**
 * The places for a name of this size beside a line of this width, above it first and where it bends outside first. Those
 * that are also beyond dots of this radius at its ends come last, as they are further away
 */
export function besides(
  line: At,
  { width, height }: Sides,
  wide: number,
  radius: number,
): Place[] {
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
        return { x: at.x + aside.x * by, y: at.y + aside.y * by };
      }),
    );
  return [head, ...(radius > head ? [radius] : [])].flatMap(placesAt);
}

interface Draws {
  getGraph(): DrawnGraph;
  graphToViewport(place: Place): Place;
}

/** The line of an edge, from each of these places on the screen to the next */
export interface Course {
  readonly key: string;
  readonly points: readonly Place[];
}

/** Those of all edges but loops */
export function coursesOf(sigma: Draws): Course[] {
  const graph = sigma.getGraph();
  const edges = graph.filterEdges((key) => !graph.isSelfLoop(key));
  return edges.map((key) => {
    const [from, to] = graph
      .extremities(key)
      .map((node) => graph.getNodeAttributes(node));
    const all = pointsOf(from, to, graph.getEdgeAttributes(key));
    const points = all.flatMap((x, i) =>
      i % 2 === 0 ? [sigma.graphToViewport({ x, y: all[i + 1] })] : [],
    );
    return { key, points };
  });
}

/** Answers whether a line runs through this share of a box, around the middle of that */
export function runIn(box: Box, share = 1): (course: Course) => boolean {
  const [w, h] = [(share * box.width) / 2, (share * box.height) / 2];
  const part = boxAt(box.x, box.y, [w, w, h, h]);
  return ({ points }) =>
    points.some((at, i) => i > 0 && passes(points[i - 1], at, part));
}
