import type { GraphData } from "../data.ts";
import { written } from "../label-text.js";
import type { GraphEdge, LayoutOptions } from "../types.ts";
import { bendsOf } from "./bends.js";
import type { Drawn, NameRoom } from "./drawn.ts";
import { usualDistance } from "./place-new.js";
import type { Line } from "./line.ts";
import type { Place, Places } from "./place.ts";
import { island, type Island } from "./ranks/island.js";
import { namesOf } from "./ranks/names.js";
import { netOf, type Net } from "./ranks/net.js";
import { isNarrow } from "./ranks/outline.js";
import { pack } from "./ranks/pack.js";
import { split } from "./ranks/parts.js";
import { startOf } from "./ranks/start.js";
import { USUAL } from "./ranks/tries.js";
import { clearOf } from "./ranks/upright.js";
import { sidesOf, UNSEEN, type Seen } from "./seen.js";

export type Direction = "BT" | "TB" | "LR" | "RL";

/** With the direction that was asked for, or else chosen */
export interface DrawnHierarchy extends Drawn {
  readonly direction: Direction;
}

type Pair = readonly [source: number, target: number];

const WAYS: readonly Direction[] = ["BT", "TB", "LR", "RL"];
const isLying = (direction: Direction) =>
  direction === "LR" || direction === "RL";

// The first rank is at the top or at the left. There the target of an edge stands, or the source where edges lead down or
// to the right
const isDown = (direction: LayoutOptions["direction"]) =>
  direction === "TB" || direction === "LR";
const turn = (edge: GraphEdge): GraphEdge => ({
  ...edge,
  source: edge.target,
  target: edge.source,
});
/** The edges from the later rank to the earlier */
const edgesOf = ({ edges }: GraphData, { direction }: LayoutOptions) =>
  isDown(direction) ? edges.map(turn) : edges;

const SIDES = { over: "above", before: "left", after: "right" } as const;

// Nodes are drawn by the two that are nearest, which may have two thirds of the height between them, and not by where most
// stand: none is drawn on another
const NEAREST = 0;
const GRANTED = 1.6;

// Each graph that hangs together, with its first rank as 0
function islandsOf(net: Net, pairs: readonly Pair[]) {
  const near = net.up.map((over, at) => [...over, ...net.down[at]]);
  for (const [source, target] of pairs) {
    near[source].push(target);
    near[target].push(source);
  }
  const { all, of } = split(near);
  const first = all.map((nodes) =>
    nodes.reduce((a, at) => Math.min(a, net.rank[at]), Infinity),
  );
  const rank = net.rank.map((each, at) => each - first[of[at]]);
  return { all, of, net: { ...net, rank } };
}

type Islands = ReturnType<typeof islandsOf>;

// How far the nodes stood along the side on which they have their order
function stoodAside(
  { nodes }: GraphData,
  before: Places | undefined,
  isFolded: boolean,
  lies = false,
): (number | undefined)[] {
  const asideOf = ({ x, y }: Place) => (isFolded || lies ? -y : x);
  return nodes.map(({ id }) => {
    const place = before?.get(id);
    return place && asideOf(place);
  });
}

// The names, and the nodes that are boxes
function measured({ nodes }: GraphData, seen: Seen) {
  const { boxes } = seen;
  const labels = nodes.map(({ label }) => written(label));
  return {
    ...namesOf(labels, seen),
    boxes: boxes && nodes.map(({ id }) => boxes.of(id)),
  };
}

// All islands drawn the same way: as asked, or as the largest is seen best
function draw(
  { all, net }: Islands,
  data: GraphData,
  seen: Seen,
  before: Places | undefined,
  direction: Direction | undefined,
) {
  const names = measured(data, seen);
  let lies = direction && isLying(direction);
  const isFolded = lies !== true && isNarrow(net, names, USUAL);
  const start = startOf(net, stoodAside(data, before, isFolded, lies));
  const hasStood = before !== undefined;
  const asks = { net, start, hasStood, ...names };
  const bySize = all
    .map((_, index) => index)
    .sort((a, b) => all[b].length - all[a].length);
  const drawn: Island[] = [];
  for (const index of bySize) {
    drawn[index] = island(asks, all[index], lies, isFolded);
    lies ??= drawn[index].isLying;
  }
  return { drawn, lies: lies === true, isFolded };
}

// Where the islands and their nodes go, and under which node each of these stands
function place(
  { nodes }: GraphData,
  { of }: Islands,
  { drawn, lies, isFolded }: ReturnType<typeof draw>,
  seen: Seen,
): Pick<Drawn, "places" | "parents" | "names"> {
  const { width, height } = sidesOf(seen);
  const corners = pack(
    drawn.map(({ along, aside }) =>
      lies ? { width: along, height: aside } : { width: aside, height: along },
    ),
    width / height,
  );
  const places = new Map<string, Place>();
  const parents = new Map<string, string>();
  const names = new Map<string, NameRoom>();
  nodes.forEach(({ id }, node) => {
    const { spots, parents: over } = drawn[of[node]];
    const { x, y } = corners[of[node]];
    const { along, aside, side, lines, width } = spots.get(node)!;
    names.set(id, { side: SIDES[side], lines, width, only: isFolded });
    places.set(
      id,
      lies ? { x: x + along, y: -y - aside } : { x: x + aside, y: -y - along },
    );
    const parent = over.get(node);
    if (parent !== undefined) parents.set(id, nodes[parent].id);
  });
  return { places, parents, names };
}

// Side by side and in one column lines stay as near to nodes in every graph
function apartIn(places: Places, { lies, isFolded }: ReturnType<typeof draw>) {
  const { past } = clearOf(lies || isFolded ? 0 : places.size);
  return Math.min(past, GRANTED * usualDistance(places, NEAREST));
}

// How far aside the middle of an edge goes that joins two of one rank, in its lengths, the best first
const ARCS = [0.25, 0.2, 0.3, 0.15, 0.35, 0.1, 0.45, 0.05, 0.6, 0.8].flatMap(
  (bend) => [bend, -bend],
);
// Of what dots are granted: the largest dot (legible.ts) and half a line
const REACH = 0.32;

// The lines that join two of one rank are led beside the dots
function arched(
  data: GraphData,
  drawn: Pick<Drawn, "places" | "lines"> & { apart: number },
  isTurned: boolean,
): Line[] {
  const { places, lines, apart } = drawn;
  const within = lines.flatMap((line, i) => ("bend" in line ? [i] : []));
  const edges = within.map((i) => data.edges[i]);
  const bends = bendsOf({ ...data, edges }, places, {
    clear: REACH * apart,
    bends: isTurned ? ARCS.map((bend) => -bend) : ARCS,
  });
  const bent = new Map(within.map((edge, i) => [edge, bends.get(i)]));
  return lines.map((line, i) => {
    const bend = bent.get(i);
    return bend === undefined ? line : { bend };
  });
}

/**
 * Ranks along the edges, every parent before all its children: side by side in columns as wide as their names, or one
 * below the other; `auto` is the way in which it is seen larger. `before`: where nodes stood in the same direction,
 * whose order is kept where no edges cross more for it.
 */
export function drawHierarchy(
  data: GraphData,
  options: LayoutOptions,
  seen: Seen = UNSEEN,
  before?: Places,
): DrawnHierarchy {
  const { hierarchyTypes, direction } = options;
  // Any other, as from an address, is `auto`
  const wanted = WAYS.find((way) => way === direction);
  const edges = edgesOf(data, options);
  const numbers = new Map(data.nodes.map(({ id }, index) => [id, index]));
  const pairs = edges.map(({ source, target }): Pair => [
    numbers.get(source)!,
    numbers.get(target)!,
  ]);
  const islands = islandsOf(netOf({ ...data, edges }, hierarchyTypes), pairs);
  const all = draw(islands, data, seen, before, wanted);
  const { drawn, lies } = all;
  const placed = place(data, islands, all, seen);
  // From the source of an edge in the data to its target there
  const lineOf = ([late, early]: Pair): Line => {
    const { line } = drawn[islands.of[late]];
    if (!isDown(direction)) return line(late, early);
    const back = line(early, late);
    return "bend" in back ? { bend: -back.bend } : back;
  };
  const lines = pairs.map(lineOf);
  const apart = apartIn(placed.places, all);
  return {
    ...placed,
    apart,
    direction: wanted ?? (lies ? "RL" : "BT"),
    boxes: seen.boxes?.key,
    lines: arched(data, { ...placed, lines, apart }, isDown(direction)),
  };
}
