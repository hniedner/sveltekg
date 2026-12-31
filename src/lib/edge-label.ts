// The labels of the hovered edge, the pointed one and the chosen ones. All of them would cover the graph.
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

const dotsOf = (sigma: Seen, share: number) =>
  sigma.getGraph().mapNodes((key, node) => ({
    ...sigma.graphToViewport(node),
    r: radiusIn(sigma, key, share),
    sides: node.box && {
      width: node.box.w * share,
      height: node.box.h * share,
    },
  }));

// How far a place is from a box of these sides around another one
const awayFrom = (to: Place, { width, height }: Sides, { x, y }: Place) =>
  Math.hypot(
    Math.max(0, Math.abs(x - to.x) - width / 2),
    Math.max(0, Math.abs(y - to.y) - height / 2),
  );

/** Where a name stands: its middle and its sides */
type Box = Place & Sides;

const lieOver = (a: Box, b: Box): boolean =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2;

interface Around {
  readonly sigma: Seen;
  readonly pen: Pen;
  readonly share: number;
  readonly dots: ReturnType<typeof dotsOf>;
}

// The ways to write a name at these places, the best first
function waysOf(
  { sigma, pen }: Around,
  label: string,
  places: readonly Place[],
) {
  const view = sigma.getDimensions();
  return blocksOf(label, pen, view).flatMap((lines) => {
    const tag = pen.tagOf(lines);
    return places.map((place) => {
      const at = inside(place, view, tag.width, tag.height);
      return { lines, at, box: { ...at, ...tag } };
    });
  });
}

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

// Writes it on its edge in view, over no other name, and where it covers no dot if there is such a place
function writeEdge(
  around: Around,
  key: string,
  taken: Box[],
  isHovered: boolean,
): void {
  const { sigma, pen, dots } = around;
  const label = sigma.getGraph().getEdgeAttribute(key, "label").trim();
  if (!label) return;
  const places = placesFor(around, key, isHovered);
  if (places.length === 0) return;
  const open = waysOf(around, label, places).filter(
    ({ box }) => !taken.some((other) => lieOver(box, other)),
  );
  const isFree = ({ at, box }: (typeof open)[number]) =>
    dots.every(({ x, y, r, sides }) =>
      sides
        ? !lieOver(box, { x, y, ...sides })
        : awayFrom(at, box, { x, y }) >= r,
    );
  const way = open.find(isFree) ?? open[0];
  if (!way) return;
  pen.tag(way.lines, way.at);
  taken.push(way.box);
}

/**
 * Writes the name of the hovered edge and then those of these, by their keys, in their order: one that has no room
 * beside those before it is not written
 */
export function writeEdges(
  sigma: Seen,
  pen: Pen,
  share: number,
  chosen: readonly string[],
): void {
  const graph = sigma.getGraph();
  const hovered = graph.findEdge((edge) => sigma.getEdgeState(edge).isHovered);
  const all = hovered === undefined ? chosen : [hovered, ...chosen];
  const keys = new Set(all.slice(0, MOST).filter((key) => graph.hasEdge(key)));
  if (keys.size === 0) return;
  const around = { sigma, pen, share, dots: dotsOf(sigma, share) };
  const taken: Box[] = [];
  keys.forEach((key) => writeEdge(around, key, taken, key === hovered));
}
