// The graph as its names need it: read from what is drawn, and what the layout tells of the nodes.
import { placeOn, pointsOf } from "../edge-line.js";
import type { DrawnEdge, DrawnGraph, DrawnNode } from "../graph.ts";
import type { Naming } from "../layout/naming.ts";
import type { Place } from "../layout/place.ts";
import { halfOfStrokes, reachOfStrokes } from "../strokes.js";
import type { Graph, Name, Standing } from "./named.ts";
import type { Disc } from "./through.ts";
import { Things, type Mark, type Way } from "./under.js";

// A node larger than the usual one by this is one that the application points out
const LARGER = 1.25;
// Of an arrow head in widths of its line, by the drawing library: how long it is; and what stays free around it
const HEAD = 5;
const FREE = 4.5;
// Under one or two, or in a chain, one sees whom a line leads to; from three on, lines are a fan that needs a name
const FAMILY = 3;

type Ends = [string, string];

// The disc over so much of a line, so far from the middle of the node at the end of its way
function discAt(points: readonly number[], half: number, off: number): Disc {
  const [px, py, x, y] = points.slice(-4);
  const long = Math.hypot(x - px, y - py) || 1;
  return {
    ...{ x, y, r: half, free: FREE },
    ox: (off * (x - px)) / -long,
    oy: (off * (y - py)) / -long,
  };
}

// Over the head of an arrow, and the last bit of its line
const headOf = (points: readonly number[], size: number, width: number) =>
  discAt(points, (HEAD * width) / 2, size + (HEAD * width) / 2);

const turned = (points: readonly number[]): number[] =>
  points.flatMap((_, i) =>
    i % 2 ? [] : points.slice(-i - 2, -i || undefined),
  );

// Over the strokes of a line that does not hold, where they stand (struck-place.ts): nobody is to miss them for a name
function strokesOf(
  points: readonly number[],
  [from, to]: readonly DrawnNode[],
  edge: DrawnEdge,
): Disc {
  const width = edge.full;
  const half = halfOfStrokes(reachOfStrokes(width));
  if (edge.struckAt === "source")
    return discAt(turned(points), half, from.size + half);
  if (edge.struckAt === "target")
    return discAt(points, half, to.size + HEAD * width + half);
  const { x, y } = placeOn(edge, from, to, edge.struckAt!);
  return { x, y, r: half, free: FREE, ox: 0, oy: 0 };
}

// A loop is up and to the right of its node, as far as its attribute says in half radii
const loopOf = ({ x, y, size }: DrawnNode, loopRadius = 0): Disc => {
  const reach = (loopRadius / 2) * size;
  return {
    ...{ x, y, r: (reach - size) / 2, free: 0 },
    ox: ((reach + size) / 2) * Math.SQRT1_2,
    oy: ((reach + size) / 2) * Math.SQRT1_2,
  };
};

/** Of most nodes */
function usualSize(graph: DrawnGraph): number {
  const sizes = graph.mapNodes((_, { size }) => size).sort((a, b) => a - b);
  return sizes[sizes.length >> 1] ?? 0;
}

// What all else hangs on: none in a layout that puts no node under another
const rootsOf = ({ order, parents }: Naming): string[] => {
  const over = new Set(parents.values());
  return order.filter((id) => over.has(id) && !parents.has(id));
};

// In any layout, a node that is joined to more than half of the others is what the graph is about
const isHub = (graph: DrawnGraph, key: string): boolean =>
  2 * graph.neighbors(key).length > graph.order - 1;

// The keys of the nodes: those that stand out by their size first, or by their place, then as the layout tells
function ordered(
  graph: DrawnGraph,
  keys: ReadonlyMap<string, string>,
  naming: Naming,
): { order: string[]; marked: Set<string> } {
  const large = LARGER * usualSize(graph);
  const all = naming.order.flatMap((id) => keys.get(id) ?? []);
  const sizeOf = (key: string) => graph.getNodeAttribute(key, "size");
  const marked = [
    ...all
      .filter((key) => sizeOf(key) >= large)
      .sort((a, b) => sizeOf(b) - sizeOf(a)),
    ...rootsOf(naming).flatMap((id) => keys.get(id) ?? []),
    ...all.filter((key) => isHub(graph, key)),
  ];
  const order = [...new Set([...marked, ...all, ...graph.nodes()])];
  return { order, marked: new Set(marked) };
}

function readWays(graph: DrawnGraph, index: ReadonlyMap<string, number>) {
  const ways: Way[] = [];
  const marks: Mark[] = [];
  const heads = new Map<string, number>();
  graph.forEachEdge((_, edge, ...rest) => {
    const [source, target] = rest as unknown as Ends;
    const [from, to] = [source, target].map((it) =>
      graph.getNodeAttributes(it),
    );
    if (source === target) {
      marks.push({ ...loopOf(from, edge.loopRadius), at: index.get(source)! });
      return;
    }
    const points = pointsOf(from, to, edge);
    ways.push({ points, from: index.get(source)!, to: index.get(target)! });
    marks.push({
      ...headOf(points, to.size, edge.full),
      at: index.get(target)!,
    });
    if (edge.mark)
      marks.push({
        ...strokesOf(points, [from, to], edge),
        at: index.get(edge.struckAt === "source" ? source : target)!,
      });
    const reach = HEAD * edge.full;
    heads.set(target, Math.max(heads.get(target) ?? 0, reach));
  });
  return { ways, marks, heads };
}

/** Where a node was when its name was given its place */
export interface Kept {
  readonly x: number;
  readonly y: number;
  /** What was written then: another name of the node is chosen a place for by itself */
  readonly label: string;
  readonly spot: Standing;
}

// As a disc a box is no larger than it is high: discs cover the rest of it
function discOf({ x, y, size, box }: DrawnNode, at: number) {
  if (!box) return { size, discs: [] };
  const discs = box.discs(x, y).map((disc) => ({ ...disc, at }));
  return { size: Math.min(box.w, box.h) / 2, discs };
}

// Takes the place of a node, and answers whether it is the first there: a name beside several would be read as that of any
function firstOnes(): (place: Place) => boolean {
  const taken = new Set<string>();
  return ({ x, y }) => {
    const { size } = taken;
    return taken.add(`${x} ${y}`).size > size;
  };
}

/** The graph with the keys of its nodes in the order of the names, and the usual size of a node */
export interface Read extends Graph {
  readonly keys: readonly string[];
  readonly size: number;
}

export function readGraph(
  graph: DrawnGraph,
  naming: Naming,
  kept: ReadonlyMap<string, Kept>,
): Read {
  const keys = new Map(graph.mapNodes((key, { node }) => [node.id, key]));
  const { order, marked } = ordered(graph, keys, naming);
  const index = new Map(order.map((key, i) => [key, i]));
  const { ways, marks, heads } = readWays(graph, index);
  const under = new Map<string, number>();
  for (const parent of naming.parents.values())
    under.set(parent, (under.get(parent) ?? 0) + 1);
  const isOver = (id: string, few: number) => (under.get(id) ?? 0) >= few;
  const takesPlace = firstOnes();
  // One without a name leaves its place to the next
  // A box has its name in it
  const said = (node: DrawnNode) =>
    !node.box && node.label.trim() !== "" && takesPlace(node) ? node.label : "";
  const covers: Mark[] = [];
  const onOne = graph.someNode((_, { box }) => box !== undefined);
  const names = order.map((key): Name => {
    const node = graph.getNodeAttributes(key);
    const { x, y } = node;
    const { size, discs } = discOf(node, index.get(key)!);
    covers.push(...discs);
    return {
      ...{ x, y, size },
      label: said(node),
      room: naming.rooms?.get(node.node.id),
      heads: heads.get(key) ?? 0,
      marked: marked.has(key),
      leads: isOver(node.node.id, 1),
      family: isOver(node.node.id, FAMILY),
      onOne,
      rank: naming.ranks.get(node.node.id) ?? 0,
      kept: kept.get(key)?.spot,
    };
  });
  const things = new Things(names, ways, marks, covers);
  return {
    names,
    ways,
    marks,
    covers,
    things,
    keys: order,
    size: usualSize(graph),
  };
}
