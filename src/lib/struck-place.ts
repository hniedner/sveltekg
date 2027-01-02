// Where on its line the strokes of a relation that does not hold stand, so that nobody takes them for those of another
// line: near a node to which it comes by itself, before the head of its arrow if it can be, else where on its way the
// others are furthest. It is a matter of the graph and not of the view, and is chosen when lines or nodes change.
import { CLOSE, placeOn, pointsOf, sharesAlong } from "./edge-line.js";
import { AGAIN } from "./edge-look.js";
import type { DrawnEdge, DrawnGraph, DrawnNode, Ranks } from "./graph.ts";
import type { Place } from "./layout/place.ts";

/** Near its beginning or its end, or at a share of its way */
export type StruckAt = "source" | "target" | number;

/** Of the way, or of its bent part: the middle first, which stays where no other is better */
const SHARES = [6, 5, 7, 4, 8, 3, 9, 2, 10].map((twelfth) => twelfth / 12);

// So many pairs of a line whose strokes look for a place and another one are looked at. With more there is no room left to
// be found, and to look for it would hold up nodes that move
const MOST = 100_000;

const partOf = ({ from, to }: Ranks, share: number) =>
  from + (to - from) * share;

type Points = readonly number[];

// The lines that run together near a node: those along the ranks that leave it to the same side, or all others. One that
// goes round boxes comes to them at the left, as those along the ranks do that come from there
function sideOf(
  key: string,
  { ranks, path }: DrawnEdge,
  at: Place & Pick<DrawnNode, "box">,
  to: Place,
): string {
  if (path === "round" && at.box) return `${key} -1 x`;
  if (path !== "ranks") return key;
  const { along } = ranks!;
  return `${key} ${Math.sign(to[along] - at[along])} ${along}`;
}

// Answers whether a line runs by itself near a node. Between the same two nodes lines are bent apart, but along the ranks
// and where they go round they come to them together
function aloneIn(graph: DrawnGraph) {
  const others = new Map<string, string | undefined>();
  const meet = (side: string, other: string) =>
    others.set(
      side,
      !others.has(side) || others.get(side) === other ? other : undefined,
    );
  graph.forEachEdge((key, edge, source, target, from, to) => {
    const isApart = edge.path === "line" || edge.path === "curved";
    meet(sideOf(source, edge, from, to), isApart ? target : key);
    meet(sideOf(target, edge, to, from), isApart ? source : key);
  });
  return (side: string) => others.get(side) !== undefined;
}

// Of the bent part of a line along the ranks: with as few as its name needs the nearest place is pixels off
const FINE = Array.from({ length: 17 }, (_, i) => i / 16);

function linedOf(edge: DrawnEdge, from: Place, to: Place): Points {
  if (edge.path !== "ranks") return pointsOf(from, to, edge);
  const ranks = edge.ranks!;
  const bent = FINE.map((part) => partOf(ranks, part));
  return sharesAlong(ranks, bent).flatMap((share) => {
    const { x, y } = placeOn(edge, from, to, share);
    return [x, y];
  });
}

// From a place to the nearest one of a line in straight pieces, squared
function awayFrom({ x, y }: Place, line: Points): number {
  let least = Infinity;
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i - 2];
    const ay = line[i - 1];
    const dx = line[i] - ax;
    const dy = line[i + 1] - ay;
    const share = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
    const part = Math.min(1, Math.max(0, share));
    const px = ax + part * dx - x;
    const py = ay + part * dy - y;
    least = Math.min(least, px * px + py * py);
  }
  return least;
}

// Where boxes stand in one column a line has for itself what leads from the corner to the lower one of its boxes: so many
// units from there, before the line that comes out of that box
const TURNED = 15;

interface Ends {
  readonly from: Place;
  readonly to: Place;
  readonly isBox: boolean;
}

// The lengths of a line that goes round, and where it has turned to its lower end
function roundAbout(round: number, { from, to }: Ends) {
  const high = Math.abs(to.y - from.y);
  const out = round * high;
  // Nothing where both are at one place
  const whole = 2 * out + high + to.x - from.x || 1;
  const turned = to.y < from.y ? out + high + TURNED : out - TURNED;
  return { turned: turned / whole, middle: (out + high / 2) / whole };
}

// Along ranks in the bent part and half way of what is straight on each side of it, but not so near a node that lines
// beside each other come together there. On one that goes round boxes there is no place under these
function placesOn(edge: DrawnEdge, ends: Ends): number[] {
  if (edge.path === "ranks") return alongRanks(edge.ranks!);
  if (edge.path !== "round" || !ends.isBox) return SHARES;
  const { turned, middle } = roundAbout(edge.round!, ends);
  return [edge.run.isMain ? turned : middle];
}

function alongRanks(ranks: Ranks): number[] {
  const { from, to } = ranks;
  const within = (share: number) => Math.min(1 - CLOSE, Math.max(CLOSE, share));
  return [
    ...SHARES.map((share) => partOf(ranks, share)),
    ...[(CLOSE + from) / 2, (to + 1 - CLOSE) / 2],
  ].map(within);
}

/** A line in straight pieces, and the box around it */
interface Lined {
  readonly points: Points;
  readonly left: number;
  readonly right: number;
  readonly low: number;
  readonly high: number;
}

function boxed(points: Points): Lined {
  const [xs, ys] = [0, 1].map((odd) => points.filter((_, i) => i % 2 === odd));
  return {
    points,
    ...{ left: Math.min(...xs), right: Math.max(...xs) },
    ...{ low: Math.min(...ys), high: Math.max(...ys) },
  };
}

// To the box around a line, squared: the line is no nearer
function awayFromBox({ x, y }: Place, box: Lined): number {
  const aside = Math.max(box.left - x, 0, x - box.right);
  const above = Math.max(box.low - y, 0, y - box.high);
  return aside * aside + above * above;
}

// From a place to the nearest of the lines but its own. It is asked for so many of them that it makes no lists
function nearest(place: Place, lines: ReadonlyMap<string, Lined>, own: string) {
  let least = Infinity;
  for (const [key, line] of lines)
    if (key !== own && awayFromBox(place, line) < least)
      least = Math.min(least, awayFrom(place, line.points));
  return least;
}

// The ends of an edge as the graph has them by now
const endsOf = (graph: DrawnGraph, key: string) =>
  graph
    .extremities(key)
    .map((node) => ({ key: node, at: graph.getNodeAttributes(node) }));

function drawnEnds(graph: DrawnGraph, key: string): Ends {
  const [from, to] = endsOf(graph, key).map(({ at }) => at);
  return { from, to, isBox: Boolean(from.box ?? to.box) };
}

type Choice = readonly [key: string, at: StruckAt | undefined];

// Undefined where others join it at both ends
function byItself(graph: DrawnGraph, struck: readonly string[]): Choice[] {
  const isAlone = aloneIn(graph);
  return struck.map((key) => {
    const edge = graph.getEdgeAttributes(key);
    const [from, to] = endsOf(graph, key);
    if (isAlone(sideOf(to.key, edge, to.at, from.at))) return [key, "target"];
    if (isAlone(sideOf(from.key, edge, from.at, to.at))) return [key, "source"];
    return [key, undefined];
  });
}

// The share of the way of a line at which the others are furthest
function finding(graph: DrawnGraph): (key: string) => number {
  const lines = new Map(
    graph.mapEdges((key, edge, _source, _target, from, to) => [
      key,
      boxed(linedOf(edge, from, to)),
    ]),
  );
  return (key) => {
    const edge = graph.getEdgeAttributes(key);
    const ends = drawnEnds(graph, key);
    const all = placesOn(edge, ends).map((share) => {
      const place = placeOn(edge, ends.from, ends.to, share);
      return { share, away: nearest(place, lines, key) };
    });
    return all.reduce((best, one) => (one.away > best.away ? one : best)).share;
  };
}

function chosenIn(graph: DrawnGraph): Map<string, StruckAt> {
  const struck = graph.filterEdges((_, { mark }) => mark !== undefined);
  const all = byItself(graph, struck);
  const joined = all.filter(([, at]) => at === undefined).length;
  const halfWay = (key: string) =>
    placesOn(graph.getEdgeAttributes(key), drawnEnds(graph, key))[0];
  const find =
    joined === 0 || joined * graph.size > MOST ? halfWay : finding(graph);
  return new Map(all.map(([key, at]) => [key, at ?? find(key)]));
}

/** To be called when the lines of a graph are others, or its nodes stand elsewhere */
export function placeStrokes(graph: DrawnGraph): void {
  if (!graph.someEdge((_, { mark }) => mark !== undefined)) return;
  const chosen = chosenIn(graph);
  const isOther = (key: string, { struckAt }: DrawnEdge) =>
    chosen.has(key) && chosen.get(key) !== struckAt;
  // The drawing library takes up all lines anew when it is told of others
  if (!graph.someEdge(isOther)) return;
  graph.updateEachEdgeAttributes(
    (key, edge) =>
      isOther(key, edge) ? { ...edge, struckAt: chosen.get(key) } : edge,
    AGAIN,
  );
}
