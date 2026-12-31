// The strokes across the lines of the kinds that do not hold (`mark: "struck"`), on a canvas of their own under the drawing
// library's: so they are under the dots and the names, and follow each line as it is drawn at the moment. The canvas is
// made with the first such kind, and a graph without one costs nothing when it is drawn.
import { middleOf } from "./edge-line.js";
import type { DrawnEdge, DrawnGraph, DrawnNode } from "./graph.ts";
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
const NEAR = [0, 0.02, 0.04, 0.08];
const PIECES = Array.from({ length: 13 }, (_, i) => i / 12);

const eased = (share: number) => {
  const t = Math.min(1, share / 0.08);
  return t * t * (3 - 2 * t);
};

function alongRanks(from: Place, to: Place, edge: DrawnEdge): Place[] {
  const ranks = edge.ranks!;
  const bent = PIECES.map((at) => ranks.from + (ranks.to - ranks.from) * at);
  const shares = [...NEAR, ...bent, ...NEAR.map((at) => 1 - at)];
  return shares
    .sort((a, b) => a - b)
    .map((share) => {
      const aside = ranks.aside * eased(share) * eased(1 - share);
      return middleOf(from, to, { ...edge, ranks: { ...ranks, aside } }, share);
    });
}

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

// As arrow-head.ts draws it: five widths of its line long, and shorter where the dot is small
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
  /** From its end to the middle of its bent part, or of all of it */
  readonly middle: number;
}

/** Where near a node a line runs by itself */
type Alone = Partial<Record<"source" | "target", boolean>>;

// How far back from the end the middle of the strokes is: before the head. Where other lines join this one there nobody
// could tell whose strokes they are: they are at its beginning then, or if it is joined there too, half way. On a line
// that is too short for all they are in the middle between the nodes, however little of it is seen
function farIn(room: Room, gap: number, alone: Alone): number {
  const { long, source, target, half, head } = room;
  const usual = target + head + gap + half;
  if (usual + half + gap > long - source) return (long + target - source) / 2;
  if (alone.target) return usual;
  return alone.source ? long - source - gap - half : room.middle;
}

// The lines that run together near a node: those along the ranks that leave it to the same side, or all others
const sideOf = (
  key: string,
  { ranks, path }: DrawnEdge,
  at: Place,
  to: Place,
) =>
  path === "ranks"
    ? `${key} ${Math.sign(to[ranks!.along] - at[ranks!.along])} ${ranks!.along}`
    : key;

/** Answers near which of its nodes a line runs by itself, or beside no other than those to the same node */
function togetherIn(graph: DrawnGraph): (key: string) => Alone {
  const others = new Map<string, string | undefined>();
  const meet = (side: string, other: string) =>
    others.set(
      side,
      !others.has(side) || others.get(side) === other ? other : undefined,
    );
  graph.forEachEdge((_, edge, source, target, from, to) => {
    meet(sideOf(source, edge, from, to), target);
    meet(sideOf(target, edge, to, from), source);
  });
  return (key) => {
    const edge = graph.getEdgeAttributes(key);
    const [source, target] = graph.extremities(key);
    const [from, to] = [source, target].map((node) =>
      graph.getNodeAttributes(node),
    );
    return {
      source: others.get(sideOf(source, edge, from, to)) !== undefined,
      target: others.get(sideOf(target, edge, to, from)) !== undefined,
    };
  };
}

// Of a square the corners are further out
function radiusOf(sigma: Seen, key: string, share: number): number {
  const node: DrawnNode = sigma.getGraph().getNodeAttributes(key);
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
  readonly aloneAt: (key: string) => Alone;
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
  const radius = radiusOf(sigma, target, share);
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
  const far = farIn(
    {
      long,
      source: isLoop ? radius : radiusOf(sigma, source, share),
      target: radius,
      half: halfOfStrokes(reach, size),
      head: headOf(radius, width),
      // The bent part is in the middle of those pieces
      middle:
        edge.path === "ranks" ? longOf(way.slice(way.length >> 1)) : long / 2,
    },
    GAP * size,
    painting.aloneAt(key),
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
      aloneAt: togetherIn(sigma.getGraph()),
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
