// The labels of the hovered edge, the pointed one and the chosen ones. All of them would cover the graph.
import {
  besides,
  beyondTip,
  coursesOf,
  leaves,
  lineOf,
  readAsOf,
  type Beside,
  type Box,
  type Course,
} from "./beside-line.js";
import { middleOf, tipOf } from "./edge-line.js";
import type { DrawnGraph } from "./graph.ts";
import { inside, isIn, roomIn } from "./in-view.js";
import type { Pen } from "./label-pen.ts";
import type { Place } from "./layout/place.ts";
import { radiusIn } from "./legible.js";
import type { Sides } from "./names/choice.ts";
import { brokenAt } from "./names/spots.js";
import type { EdgeState, NodeState } from "./state-fields.js";

interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): Sides;
  graphToViewport(place: Place): Place;
  getNodeState(key: string): NodeState;
  getEdgeState(key: string): EdgeState;
}

// Where on its edge it stands, the best first: nearer to the ends it is hardly seen whose it is
const SHARES = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
// One that is wider is rather broken, in pixels
const LONG = 160;
// So many of the chosen ones are tried in each picture: more have no room beside each other, and a table may choose all
const MOST = 200;
// Among more edges than these all names stand on their lines: to look at each frame for others beside them takes too long
const CROWD = 5000;
// The names of relations often have their words joined like this
const WORDS = /[^\s_]*[\s_]+|[^\s_]+$/g;

// Where none of these is in view: so finely the part that is seen is looked for
const FINE = Array.from({ length: 199 }, (_, i) => (i + 1) / 200);

// The places on the screen that are in view, the best first: of a loop its tip, and of a line that is seen only elsewhere
// the middle of that part. None of a line that is nowhere in view
function placesOf(around: Around, key: string): Place[] {
  const { sigma } = around;
  const graph = sigma.getGraph();
  const [from, to] = graph
    .extremities(key)
    .map((node) => sigma.graphToViewport(graph.getNodeAttributes(node)));
  const edge = graph.getEdgeAttributes(key);
  if (graph.isSelfLoop(key))
    return [middleIn(around, key)].filter((at) =>
      isIn(at, sigma.getDimensions()),
    );
  const seen = (shares: readonly number[]) =>
    shares
      .map((at) => middleOf(from, to, edge, at))
      .filter((at) => isIn(at, sigma.getDimensions()));
  const best = seen(SHARES);
  if (best.length > 0) return best;
  const part = seen(FINE);
  return part.length > 0 ? [part[part.length >> 1]] : [];
}

// The ways to write it, the best first: on one line, on two or on three. What is wider than the view is cut
function blocksOf(label: string, pen: Pen, view: Sides) {
  const broken = [2, 3].flatMap((count) => {
    const lines = brokenAt(WORDS, label, count, pen.slantedWidth);
    return lines ? [lines] : [];
  });
  const all =
    pen.slantedWidth(label) > LONG
      ? [...broken, [label]]
      : [[label], ...broken];
  return all.map((lines) =>
    lines.map((line) => pen.cutTag(line, roomIn(view))),
  );
}

// A node as it is drawn, by its key
function dotOf(sigma: Seen, share: number, key: string) {
  const node = sigma.getGraph().getNodeAttributes(key);
  const { box } = node;
  return {
    key,
    ...sigma.graphToViewport(node),
    r: radiusIn(sigma, key, share),
    sides: box && { width: box.w * share, height: box.h * share },
  };
}
type Dot = ReturnType<typeof dotOf>;

// How far a place is from a box of these sides around another one
const awayFrom = (to: Place, { width, height }: Sides, { x, y }: Place) =>
  Math.hypot(
    Math.max(0, Math.abs(x - to.x) - width / 2),
    Math.max(0, Math.abs(y - to.y) - height / 2),
  );

const lieOver = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2;

/** Whether a node, as it is drawn, lies under a box or a place */
const covers = (
  { x, y, r, sides }: Dot,
  at: Place & Partial<Sides>,
): boolean => {
  const { width = 0, height = 0 } = at;
  return sides
    ? lieOver({ ...at, width, height }, { x, y, ...sides })
    : awayFrom(at, { width, height }, { x, y }) < r;
};

interface Around {
  readonly sigma: Seen;
  readonly pen: Pen;
  readonly share: number;
  readonly dots: readonly Dot[];
  /** Made once it is asked for */
  readonly courses: () => readonly Course[];
  /** Where the names of nodes stand */
  readonly names: readonly Box[];
}

interface Way {
  readonly lines: string[];
  readonly at: Place;
  readonly box: Box;
  /** The place on its line that it belongs to */
  readonly onLine: Place;
}

// The ways to write a name at the places that there are for one of its size, the best first
function waysOf(
  { sigma, pen }: Around,
  label: string,
  placesFor: (tag: Sides) => readonly (Place | Beside)[],
): Way[] {
  const view = sigma.getDimensions();
  return blocksOf(label, pen, view).flatMap((lines) => {
    const tag = pen.tagOf(lines);
    return placesFor(tag).map((place) => {
      const at = inside(place, view, tag.width, tag.height);
      const onLine = "onLine" in place ? place.onLine : place;
      return { lines, at, box: { ...at, ...tag }, onLine };
    });
  });
}

// The ways to write it beside its line, and whether a name leaves enough of that to be seen. Undefined where its name has
// its place in any case: on a line of which the view has only a part, and among very many
function besideOf(around: Around, key: string, label: string) {
  const { sigma, share } = around;
  const graph = sigma.getGraph();
  if (graph.size > CROWD) return;
  const ends = graph.extremities(key).map((one) => dotOf(sigma, share, one));
  const view = sigma.getDimensions();
  if (!ends.every((end) => isIn(end, view))) return;
  const edge = graph.getEdgeAttributes(key);
  const line = lineOf(ends[0], ends[1], edge);
  // The library draws lines twice as wide as it reckons
  const wide = 2 * edge.width * share;
  // Beyond a box its name would stand too far away from the line
  const radius = Math.max(...ends.map(({ r, sides }) => (sides ? 0 : r)));
  const isLeft = leaves(line, (at) => ends.some((end) => covers(end, at)));
  return {
    isSeen: ({ box }: Way) => isLeft(box),
    // One that has to be moved into the view would stand away from the line
    ways: () =>
      waysOf(around, label, (tag) =>
        besides(line, tag, wide, radius).filter((at) => {
          const { x, y } = inside(at, view, tag.width, tag.height);
          return x === at.x && y === at.y;
        }),
      ),
  };
}

type Sideways = ReturnType<typeof besideOf>;

// Of a loop its tip, of any other line its middle
function middleIn({ sigma, share }: Around, key: string): Place {
  const graph = sigma.getGraph();
  const edge = graph.getEdgeAttributes(key);
  const [from, to] = graph
    .extremities(key)
    .map((node) => sigma.graphToViewport(graph.getNodeAttributes(node)));
  if (!graph.isSelfLoop(key)) return middleOf(from, to, edge);
  const radius = radiusIn(sigma, graph.source(key), share);
  return tipOf(from, ((edge.loopRadius ?? 0) / 2) * radius);
}

// Where its name may stand. A hovered line is under the pointer, so in view, however little of it
function placesFor(around: Around, key: string, isHovered: boolean): Place[] {
  const seen = placesOf(around, key);
  return seen.length > 0 || !isHovered ? seen : [middleIn(around, key)];
}

// Around all of these
function boundsOf(ways: readonly Way[]): Box {
  const ends = (at: "x" | "y", long: "width" | "height") => {
    const low = Math.min(...ways.map(({ box }) => box[at] - box[long] / 2));
    const high = Math.max(...ways.map(({ box }) => box[at] + box[long] / 2));
    return [(low + high) / 2, high - low];
  };
  const [[x, width], [y, height]] = [ends("x", "width"), ends("y", "height")];
  return { x, y, width, height };
}

// Those that cover no dot. Of thousands only a few are near
function freeOf({ dots }: Around, ways: readonly Way[]): Way[] {
  if (ways.length === 0) return [];
  const all = boundsOf(ways);
  const near = dots.filter((dot) => covers(dot, all));
  return ways.filter(({ box }) => !near.some((dot) => covers(dot, box)));
}

const isOffNames =
  ({ names }: Around) =>
  ({ box }: Way): boolean =>
    !names.some((name) => lieOver(box, name));

interface Asked {
  readonly key: string;
  readonly label: string;
  /** Whether it is over no other edge's name */
  readonly hasRoom: (way: Way) => boolean;
}

// Beside its line, where it covers no dot: first the places that cover no name of a node either. None is taken where it
// would be read as the name of another line
function asideOf(
  around: Around,
  { key, hasRoom }: Asked,
  { ways, isSeen }: NonNullable<Sideways>,
): Way | undefined {
  const free = freeOf(around, ways().filter(hasRoom).filter(isSeen));
  const isItsOwn = ({ box, onLine }: Way) => {
    const isReadAs = readAsOf(box, onLine);
    return !around.courses().some((one) => one.key !== key && isReadAs(one));
  };
  const isOff = isOffNames(around);
  const best = free.find((way) => isOff(way) && isItsOwn(way));
  return best ?? free.find(isItsOwn);
}

// Beyond the tip of its loop
function beyondOf(around: Around, { key, label, hasRoom }: Asked): Way[] {
  const { sigma, share } = around;
  const graph = sigma.getGraph();
  if (graph.size > CROWD) return [];
  const node = dotOf(sigma, share, graph.source(key));
  const { sides = { width: 2 * node.r, height: 2 * node.r } } = node;
  const tip = middleIn(around, key);
  const view = sigma.getDimensions();
  const placesFor = (tag: Sides) => {
    const { x, y } = inside(tip, view, tag.width, tag.height);
    const isPushed = x !== tip.x || y !== tip.y;
    return beyondTip(tip, { ...node, ...sides }, tag, isPushed);
  };
  return waysOf(around, label, placesFor).filter(hasRoom);
}

// On the tip of a loop if it covers no dot there, else beyond it, if it covers none there. Lines of other edges do not
// count: at a node with many neighbours they are everywhere, also on the tip
function onLoop(
  around: Around,
  asked: Asked,
  onTip: readonly Way[],
): Way | undefined {
  // All at once, as each look goes through all nodes
  const free = freeOf(around, [...onTip, ...beyondOf(around, asked)]);
  return (
    free.find((way) => onTip.includes(way)) ??
    free.find(isOffNames(around)) ??
    free[0] ??
    onTip[0]
  );
}

// On its line in view or beside it. The best covers no dot and leaves its line to be seen. Where there is none, it rather
// covers its own line, and then a dot
function onLine(
  around: Around,
  asked: Asked,
  open: readonly Way[],
): Way | undefined {
  const beside = besideOf(around, asked.key, asked.label);
  const best =
    beside &&
    (freeOf(around, open.filter(beside.isSeen))[0] ??
      asideOf(around, asked, beside));
  return best ?? freeOf(around, open)[0] ?? open[0];
}

function writeEdge(
  around: Around,
  key: string,
  taken: Box[],
  isHovered: boolean,
): void {
  const label = around.sigma.getGraph().getEdgeAttribute(key, "label").trim();
  if (!label) return;
  const places = placesFor(around, key, isHovered);
  if (places.length === 0) return;
  const hasRoom = ({ box }: Way) => !taken.some((other) => lieOver(box, other));
  const open = waysOf(around, label, () => places).filter(hasRoom);
  const find = around.sigma.getGraph().isSelfLoop(key) ? onLoop : onLine;
  const way = find(around, { key, label, hasRoom }, open);
  if (!way) return;
  around.pen.tag(way.lines, way.at);
  taken.push(way.box);
}

/**
 * Writes the name of the hovered edge and then those of these, by their keys, in their order: one that has no room
 * beside those before it is not written. `names`: where those of nodes stand, which it covers only if it has to
 */
export function writeEdges(
  sigma: Seen,
  pen: Pen,
  share: number,
  chosen: readonly string[],
  names: readonly Box[] = [],
): void {
  const graph = sigma.getGraph();
  const hovered = graph.findEdge((edge) => sigma.getEdgeState(edge).isHovered);
  const all = hovered === undefined ? chosen : [hovered, ...chosen];
  const keys = new Set(all.slice(0, MOST).filter((key) => graph.hasEdge(key)));
  if (keys.size === 0) return;
  const dots = graph.mapNodes((key) => dotOf(sigma, share, key));
  let made: Course[] | undefined;
  const coursesNow = () => {
    const at = new Map(dots.map((dot) => [dot.key, dot]));
    return coursesOf(sigma, (node) => at.get(node)!);
  };
  const courses = () => (made ??= coursesNow());
  const around = { sigma, pen, share, dots, courses, names };
  const taken: Box[] = [];
  keys.forEach((key) => writeEdge(around, key, taken, key === hovered));
}
