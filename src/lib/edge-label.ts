// The label of the hovered edge. All of them would cover the graph.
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
// The names of relations often have their words joined like this
const WORDS = /[^\s_]*[\s_]+|[^\s_]+$/g;

// Where none of these is in view: so finely the part that is seen is looked for
const FINE = Array.from({ length: 199 }, (_, i) => (i + 1) / 200);

// The places on the screen that are in view, the best first: of a loop its tip, and of a line that is seen only elsewhere
// the middle of that part
function placesOf(sigma: Seen, key: string, share: number): Place[] {
  const graph = sigma.getGraph();
  const [from, to] = graph
    .extremities(key)
    .map((node) => sigma.graphToViewport(graph.getNodeAttributes(node)));
  const edge = graph.getEdgeAttributes(key);
  if (graph.isSelfLoop(key)) {
    const radius = radiusIn(sigma, graph.source(key), share);
    return [tipOf(from, ((edge.loopRadius ?? 0) / 2) * radius)];
  }
  const seen = (shares: readonly number[]) =>
    shares
      .map((at) => middleOf(from, to, edge, at))
      .filter((at) => isIn(at, sigma.getDimensions()));
  const best = seen(SHARES);
  if (best.length > 0) return best;
  const part = seen(FINE);
  return [part[part.length >> 1] ?? middleOf(from, to, edge)];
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
  }));

// How far a place is from a box of these sides around another one
const awayFrom = (to: Place, { width, height }: Sides, { x, y }: Place) =>
  Math.hypot(
    Math.max(0, Math.abs(x - to.x) - width / 2),
    Math.max(0, Math.abs(y - to.y) - height / 2),
  );

/** Writes it on its edge in view, where it covers no dot if there is such a place */
export function writeEdge(sigma: Seen, pen: Pen, share: number): void {
  const graph = sigma.getGraph();
  const key = graph.findEdge((edge) => sigma.getEdgeState(edge).isHovered);
  const label = key && graph.getEdgeAttribute(key, "label").trim();
  if (!label) return;
  const [view, dots] = [sigma.getDimensions(), dotsOf(sigma, share)];
  const places = placesOf(sigma, key, share);
  const ways = blocksOf(label, pen, view).flatMap((lines) => {
    const tag = pen.tagOf(lines);
    return places.map((place) => {
      const at = inside(place, view, tag.width, tag.height);
      const isFree = dots.every((dot) => awayFrom(at, tag, dot) >= dot.r);
      return { lines, at, isFree };
    });
  });
  const { lines, at } = ways.find(({ isFree }) => isFree) ?? ways[0];
  pen.tag(lines, at);
}
