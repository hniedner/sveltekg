// The label of the hovered edge. All of them would cover the graph.
import { middleOf, tipOf } from "./edge-line.js";
import type { DrawnGraph } from "./graph.ts";
import type { Pen } from "./label-pen.ts";
import type { Place } from "./layout/place.ts";
import { radiusIn } from "./legible.js";
import { brokenAt } from "./names/spots.js";
import type { EdgeState, NodeState } from "./state-fields.js";

interface Seen {
  getGraph(): DrawnGraph;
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

// The places on the screen, the best first; of a loop its tip
function placesOf(sigma: Seen, key: string, share: number): Place[] {
  const graph = sigma.getGraph();
  const [from, to] = graph
    .extremities(key)
    .map((node) => sigma.graphToViewport(graph.getNodeAttributes(node)));
  const edge = graph.getEdgeAttributes(key);
  if (!graph.isSelfLoop(key))
    return SHARES.map((at) => middleOf(from, to, edge, at));
  const radius = radiusIn(sigma, graph.source(key), share);
  return [tipOf(from, ((edge.loopRadius ?? 0) / 2) * radius)];
}

// The ways to write it, the best first: on one line, on two or on three
function blocksOf(label: string, width: (text: string) => number) {
  const broken = [2, 3].flatMap((count) => {
    const lines = brokenAt(WORDS, label, count, width);
    return lines ? [lines] : [];
  });
  return width(label) > LONG ? [...broken, [label]] : [[label], ...broken];
}

const dotsOf = (sigma: Seen, share: number) =>
  sigma.getGraph().mapNodes((key, node) => ({
    ...sigma.graphToViewport(node),
    r: radiusIn(sigma, key, share),
  }));

/** Writes it on its edge, where it covers no dot if there is such a place */
export function writeEdge(sigma: Seen, pen: Pen, share: number): void {
  const graph = sigma.getGraph();
  const key = graph.findEdge((edge) => sigma.getEdgeState(edge).isHovered);
  const label = key && graph.getEdgeAttribute(key, "label");
  if (!label) return;
  const dots = dotsOf(sigma, share);
  const places = placesOf(sigma, key, share);
  const ways = blocksOf(label, pen.slantedWidth).flatMap((lines) => {
    const { width, height } = pen.tagOf(lines);
    return places.map((at) => ({
      ...{ lines, at },
      isFree: dots.every(
        ({ x, y, r }) =>
          Math.hypot(
            Math.max(0, Math.abs(x - at.x) - width / 2),
            Math.max(0, Math.abs(y - at.y) - height / 2),
          ) >= r,
      ),
    }));
  });
  const { lines, at } = ways.find(({ isFree }) => isFree) ?? ways[0];
  pen.tag(lines, at);
}
