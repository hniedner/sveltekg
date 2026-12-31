// The strokes across the lines of the kinds that do not hold (`mark: "struck"`), on a canvas of their own under the drawing
// library's: so they are under the dots and the names, and follow each line as it is drawn at the moment. The canvas is
// made with the first such kind, and a graph without one costs nothing when it is drawn.
import { middleOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph, DrawnNode, Ranks } from "./graph.ts";
import { cornersOf } from "./layout/line.js";
import type { Place } from "./layout/place.ts";
import { radiusIn } from "./legible.js";
import { loopAt } from "./path-one.js";
import {
  ofEdge,
  ofNode,
  type EdgeState,
  type NodeState,
} from "./state-fields.js";
import { halfOfStrokes, INK, reachOfStrokes, strokesAt } from "./strokes.js";
import { CLOSE, type StruckAt } from "./struck-place.js";
import type { Styles } from "./style.ts";

/** What of the drawing library it needs */
interface Seen {
  getGraph(): DrawnGraph;
  getDimensions(): { width: number; height: number };
  graphToViewport(place: Place): Place;
  getNodeState(key: string): NodeState;
  getEdgeState(key: string): EdgeState;
  createCanvas(id: string, options: { beforeLayer: string }): HTMLCanvasElement;
  on(name: "afterRender" | "webglContextLost", listener: () => void): unknown;
}

// Between the strokes and the arrow head, in pixels
const GAP = 2;
// Of the way, near each end of a line along ranks, in which it comes to its node from beside the others (path-one.ts)
const NEAR = [0, 0.25, 0.5, 1].map((part) => part * CLOSE);
const PIECES = Array.from({ length: 13 }, (_, i) => i / 12);

const eased = (share: number) => {
  const t = Math.min(1, share / CLOSE);
  return t * t * (3 - 2 * t);
};

const sharesOf = ({ from, to }: Ranks, at: StruckAt | undefined): number[] =>
  [
    ...PIECES.map((part) => from + (to - from) * part),
    ...NEAR.flatMap((share) => [share, 1 - share]),
    ...(typeof at === "number" ? [at] : []),
  ].sort((a, b) => a - b);

const alongRanks = (from: Place, to: Place, edge: DrawnEdge): Place[] =>
  sharesOf(edge.ranks!, edge.struckAt).map((share) => {
    const ranks = edge.ranks!;
    const aside = ranks.aside * eased(share) * eased(1 - share);
    return middleOf(from, to, { ...edge, ranks: { ...ranks, aside } }, share);
  });

// A loop, whose tip is so many pixels from the middle of its node
const around = ({ x, y }: Place, tip: number): Place[] =>
  PIECES.map((t) => ({
    x: x + tip * loopAt(t, "x"),
    y: y - tip * loopAt(t, "y"),
  }));

// The line on the screen in straight pieces, from the middle of its source to that of its target
function wayOf(from: Place, to: Place, edge: DrawnEdge): readonly Place[] {
  if (edge.path === "line") return [from, to];
  if (edge.path === "round") return cornersOf(edge.round!, from, to);
  if (edge.path === "ranks") return alongRanks(from, to, edge);
  return PIECES.map((share) => middleOf(from, to, edge, share));
}

const longOf = (way: readonly Place[]) =>
  way
    .slice(1)
    .reduce(
      (sum, { x, y }, i) => sum + Math.hypot(x - way[i].x, y - way[i].y),
      0,
    );

// From the end of a way back to the share that is chosen for the strokes, which along ranks is between two pieces
function farAt(
  { path, ranks, struckAt }: DrawnEdge,
  way: readonly Place[],
  long: number,
): number {
  const share = Number(struckAt);
  if (path !== "ranks") return (1 - share) * long;
  return longOf(way.slice(sharesOf(ranks!, struckAt).indexOf(share)));
}

// The place so far back from the end of the way; its beginning where it is not so long
function back(way: readonly Place[], far: number): Place {
  let left = far;
  for (let i = way.length - 1; i > 0; i -= 1) {
    const [to, from] = [way[i], way[i - 1]];
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    if (left < long) {
      const share = left / long;
      return {
        x: to.x + (from.x - to.x) * share,
        y: to.y + (from.y - to.y) * share,
      };
    }
    left -= long;
  }
  return way[0];
}

// As arrow-head.ts draws it: five widths of its line long, and shorter where the node is small. `radius`: of the node as
// the library knows it, which of a box is its longer half, also where the line comes to the other side
const headOf = (radius: number, width: number) =>
  1.25 * Math.min(4, Math.max(2.5, (2 * radius) / width - 1)) * width;

interface Room {
  /** Of the whole way */
  readonly long: number;
  /** What of it is in the node at its beginning, and in that at its end */
  readonly source: number;
  readonly target: number;
  /** What the strokes and the head of the arrow take of it */
  readonly half: number;
  readonly head: number;
  /** From its end to the share of its way that is chosen for them, if one is */
  readonly far: number;
}

// How far back from the end the middle of the strokes is. On a line that is too short for all they are in the middle
// between the nodes, however little of it is seen
function farIn(room: Room, gap: number, at: StruckAt): number {
  const { long, source, target, half, head } = room;
  const usual = target + head + gap + half;
  if (usual + half + gap > long - source) return (long + target - source) / 2;
  const first = long - source - gap - half;
  if (at === "target") return usual;
  return at === "source" ? first : Math.min(first, Math.max(usual, room.far));
}

// Of a square the corners are further out, and of a box it goes by the way that leaves its middle
function radiusOf(
  sigma: Seen,
  key: string,
  share: number,
  way: () => readonly Place[],
): number {
  const node: DrawnNode = sigma.getGraph().getNodeAttributes(key);
  if (node.box) return node.box.covered(way(), share);
  const shape = ofNode("shape")(node, sigma.getNodeState(key));
  const radius = radiusIn(sigma, key, share);
  return shape === "square" ? Math.SQRT2 * radius : radius;
}

interface Painting {
  readonly sigma: Seen;
  readonly context: CanvasRenderingContext2D;
  /** The share of their size that lines and nodes are drawn at */
  readonly share: number;
  /** Closer the strokes stay as they are, further out they shrink with the heads */
  readonly size: number;
  /** Of the strokes that are in the path by now */
  color?: string;
}

// The strokes across a way, so far back from its end
function strike(
  { context }: Painting,
  way: readonly Place[],
  far: number,
  reach: number,
  size: number,
): void {
  const middle = back(way, far);
  const [before, after] = [back(way, far + 4), back(way, Math.max(0, far - 4))];
  const long = Math.hypot(after.x - before.x, after.y - before.y) || 1;
  const [x, y] = [(after.x - before.x) / long, (after.y - before.y) / long];
  for (const ends of strokesAt(reach, size)) {
    const [from, to] = ends.map(({ along, across }) => ({
      x: middle.x + x * along - y * across,
      y: middle.y + y * along + x * across,
    }));
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
  }
}

// One path for all of a colour that follow each other: a call for each line costs more
function inColour(painting: Painting, color: string): void {
  if (color === painting.color) return;
  const { context } = painting;
  context.stroke();
  context.beginPath();
  context.strokeStyle = painting.color = color;
}

function paint(painting: Painting, key: string, edge: DrawnEdge): void {
  const { sigma, share, size } = painting;
  const graph = sigma.getGraph();
  const [source, target] = graph.extremities(key);
  const [from, to] = [source, target].map((node) =>
    sigma.graphToViewport(graph.getNodeAttributes(node)),
  );
  const state = sigma.getEdgeState(key);
  // As the library draws it, of which half a pixel is the least
  const width = Math.max(0.5, ofEdge("width")(edge, state) * share);
  const reach = reachOfStrokes(width, size);
  const isLoop = source === target;
  // Of a loop, how far its tip is from the middle of its node
  const tip = () =>
    ((edge.loopRadius ?? 0) / 2) * radiusIn(sigma, source, share);
  const way = isLoop ? around(from, tip()) : wayOf(from, to, edge);
  const long = longOf(way);
  const radius = radiusOf(sigma, target, share, () => [...way].reverse());
  const far = farIn(
    {
      long,
      source: isLoop ? radius : radiusOf(sigma, source, share, () => way),
      target: radius,
      half: halfOfStrokes(reach, size),
      head: headOf(radiusIn(sigma, target, share), width),
      far: farAt(edge, way, long),
    },
    GAP * size,
    edge.struckAt!,
  );
  inColour(painting, ofEdge("color")(edge, state));
  strike(painting, way, far, reach, size);
}

// With as many pixels as the drawing has at the moment, also for a picture
function cleared(
  sigma: Seen,
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
): void {
  const { width, height } = sigma.getDimensions();
  const ratio = window.devicePixelRatio;
  // Which clears it too
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  // The library sizes it only with the drawing, which may be long after it is made
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
  context.scale(ratio, ratio);
}

// Has the strokes drawn after each time the graph is, while `isAny`
function begin(sigma: Seen, share: () => number, isAny: () => boolean): void {
  // Before the library's own, so under it and in a picture too
  const canvas = sigma.createCanvas("struck", { beforeLayer: "stage" });
  canvas.style.pointerEvents = "none";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d")!;
  let isClear = true;
  sigma.on("afterRender", () => {
    if (isClear && !isAny()) return;
    cleared(sigma, canvas, context);
    isClear = !isAny();
    if (isClear) return;
    const now = share();
    const painting: Painting = {
      ...{ sigma, context, share: now },
      size: Math.min(1, now),
    };
    context.lineWidth = Math.max(1, INK * painting.size);
    context.beginPath();
    sigma.getGraph().forEachEdge((key, edge) => {
      if (edge.mark) paint(painting, key, edge);
    });
    context.stroke();
  });
  sigma.on("webglContextLost", () => cleared(sigma, canvas, context));
}

/** To be told of the styles before they are drawn, which it hands back as `next` does */
export function striking(
  sigma: Seen,
  share: () => number,
  next: (styles: Styles) => Styles,
): (styles: Styles) => Styles {
  let isAny = false;
  let isBegun = false;
  return (styles) => {
    isAny = styles.edges.some(({ mark }) => mark !== undefined);
    if (isAny && !isBegun) {
      isBegun = true;
      begin(sigma, share, () => isAny);
    }
    return next(styles);
  };
}
