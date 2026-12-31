// Where on its line the strokes of a relation that does not hold stand, so that nobody takes them for those of another
// line: near a node to which it comes by itself, before the head of its arrow if it can be, else where on its way the
// others are furthest. It is a matter of the graph and not of the view, and is chosen when lines or nodes change.
import { placeOn, pointsOf } from "./edge-line.js";
import { AGAIN } from "./edge-look.js";
import type { DrawnEdge, DrawnGraph, Ranks } from "./graph.ts";
import type { Place } from "./layout/place.ts";

/** Near its beginning or its end, or at a share of its way */
export type StruckAt = "source" | "target" | number;

/** Of the way, or of its bent part: the middle first, which stays where no other is better */
const SHARES = [6, 5, 7, 4, 8, 3, 9, 2, 10].map((twelfth) => twelfth / 12);

/** Of the way: so near a node lines along the ranks come to it from beside the others (path-one.ts) */
export const CLOSE = 0.08;

// With more lines only those are looked at that join one, and no more of them than this
const MOST = 100;
// With so many lines no place is free, and to look for one would hold up nodes that move
const CROWD = 1000;

const partOf = ({ from, to }: Ranks, share: number) =>
  from + (to - from) * share;

type Points = readonly number[];
type PointsAt = (key: string) => Points;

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

// Answers whether a line runs by itself near a node. Between the same two nodes lines are bent apart, but along the ranks
// they come to them together
function aloneIn(graph: DrawnGraph) {
  const others = new Map<string, string | undefined>();
  const meet = (side: string, other: string) =>
    others.set(
      side,
      !others.has(side) || others.get(side) === other ? other : undefined,
    );
  graph.forEachEdge((key, edge, source, target, from, to) => {
    const isApart = edge.path !== "ranks";
    meet(sideOf(source, edge, from, to), isApart ? target : key);
    meet(sideOf(target, edge, to, from), isApart ? source : key);
  });
  return (side: string) => others.get(side) !== undefined;
}

// Of the bent part of a line along the ranks: with as few as its name needs the nearest place is pixels off
const FINE = Array.from({ length: 17 }, (_, i) => i / 16);

const linedOf = (edge: DrawnEdge, from: Place, to: Place): Points =>
  edge.path === "ranks"
    ? [0, ...FINE.map((part) => partOf(edge.ranks!, part)), 1].flatMap(
        (share) => {
          const { x, y } = placeOn(edge, from, to, share);
          return [x, y];
        },
      )
    : pointsOf(from, to, edge);

// From a place to the nearest one of a line in straight pieces, squared
function awayFrom([x, y]: Points, line: Points): number {
  let least = Infinity;
  for (let i = 2; i < line.length; i += 2) {
    const [ax, ay] = [line[i - 2], line[i - 1]];
    const [dx, dy] = [line[i] - ax, line[i + 1] - ay];
    const share = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
    const part = Math.min(1, Math.max(0, share));
    const [px, py] = [ax + part * dx - x, ay + part * dy - y];
    least = Math.min(least, px * px + py * py);
  }
  return least;
}

// Along ranks in the bent part, but not so near a node that lines beside each other come together there
const shareIn = ({ path, ranks }: DrawnEdge, share: number): number => {
  if (path !== "ranks") return share;
  return Math.min(1 - CLOSE, Math.max(CLOSE, partOf(ranks!, share)));
};

const nearTo = (graph: DrawnGraph, key: string): string[] =>
  graph.size <= MOST
    ? graph.edges()
    : graph
        .extremities(key)
        .flatMap((node) => graph.edges(node).slice(0, MOST));

// The ends of an edge as the graph has them by now
const endsOf = (graph: DrawnGraph, key: string) =>
  graph
    .extremities(key)
    .map((node) => ({ key: node, at: graph.getNodeAttributes(node) }));

function freest(graph: DrawnGraph, key: string, pointsAt: PointsAt): number {
  const edge = graph.getEdgeAttributes(key);
  const [from, to] = endsOf(graph, key).map(({ at }) => at);
  if (graph.size > CROWD) return shareIn(edge, SHARES[0]);
  const others = nearTo(graph, key)
    .filter((other) => other !== key)
    .map(pointsAt);
  const all = SHARES.map((part) => {
    const share = shareIn(edge, part);
    const { x, y } = placeOn(edge, from, to, share);
    const away = others.map((line) => awayFrom([x, y], line));
    return { share, away: Math.min(...away) };
  });
  return all.reduce((best, one) => (one.away > best.away ? one : best)).share;
}

function choosing(graph: DrawnGraph): (key: string) => StruckAt {
  const isAlone = aloneIn(graph);
  const lines = new Map<string, Points>();
  const pointsAt = (key: string): Points => {
    const [from, to] = endsOf(graph, key);
    const line =
      lines.get(key) ?? linedOf(graph.getEdgeAttributes(key), from.at, to.at);
    lines.set(key, line);
    return line;
  };
  return (key) => {
    const edge = graph.getEdgeAttributes(key);
    const [from, to] = endsOf(graph, key);
    if (isAlone(sideOf(to.key, edge, to.at, from.at))) return "target";
    if (isAlone(sideOf(from.key, edge, from.at, to.at))) return "source";
    return freest(graph, key, pointsAt);
  };
}

/** To be called when the lines of a graph are others, or its nodes stand elsewhere */
export function placeStrokes(graph: DrawnGraph): void {
  const isStruck = ({ mark }: DrawnEdge) => mark !== undefined;
  if (!graph.someEdge((_, edge) => isStruck(edge))) return;
  const at = choosing(graph);
  graph.updateEachEdgeAttributes(
    (key, edge) => (isStruck(edge) ? { ...edge, struckAt: at(key) } : edge),
    AGAIN,
  );
}
