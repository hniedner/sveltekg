// One graph that hangs together, drawn in ranks.
import { RADIUS, sidesOf } from "../seen.js";
import { scaleOf } from "./fit.js";
import {
  BESIDE,
  FREE,
  LINE,
  gapsIn,
  largestOf,
  sumOf,
  endsOf,
  type Form,
  type Put,
  type Reach,
} from "./form.js";
import { ARROW } from "./boxed.js";
import { besideRanks } from "./beside.js";
import { boxedRows } from "./boxed-rows.js";
import type { Line } from "../line.ts";
import type { BoxSides, Names } from "./names.ts";
import type { Net } from "./net.ts";
import { begin, order } from "./order.js";
import { asideOf } from "./places.js";
import { apart, hanging, single } from "./seats.js";
import { outlineOf, pairOf, type Parents } from "./outline.js";
import {
  draft,
  largest,
  putAll,
  ranksAlong,
  refined,
  rough,
  type Sized,
  type Tried,
} from "./tries.js";

export interface Island {
  readonly isLying: boolean;
  readonly spots: ReadonlyMap<
    number,
    Pick<Put, "along" | "aside" | "side" | "lines" | "width" | "hook">
  >;
  /** The one node that a node stands under */
  readonly parents: Parents;
  /** How an edge between two nodes runs */
  readonly line: (source: number, target: number) => Line;
  /** The size of all with the names; both ways it begins at 0 */
  readonly along: number;
  readonly aside: number;
}

export interface Asks extends Names {
  readonly net: Net;
  /** By node, its number in the order they first come in */
  readonly start: readonly number[];
  /** That is how they stood before */
  readonly hasStood: boolean;
}

// So many times farther apart, along and aside, that a graph fills the view on both sides. One that has room at full size
// stays as it is: longer lines would tell no more
const spare = ({ along, aside }: Sized) => {
  const [long, wide] = [Math.min(1, along), Math.min(1, aside)];
  return { longer: Math.max(1, long / wide), wider: Math.max(1, wide / long) };
};

// Of the nodes that one hangs under by edges that rank, or else by any, the nearest in the nearest rank
function parentsOf({ up, ranked, rank }: Net, puts: readonly Put[]): Parents {
  const aside = new Map(puts.map((put) => [put.node, put.aside]));
  const parents = new Map<number, number>();
  for (const [node, at] of aside) {
    const over = up[node].slice(0, ranked[node] || undefined);
    const last = largestOf(over.map((to) => rank[to]));
    const away = (to: number) => Math.abs(aside.get(to)! - at);
    const [parent] = over
      .filter((to) => rank[to] === last)
      .sort((a, b) => away(a) - away(b));
    if (over.length > 0) parents.set(node, parent);
  }
  return parents;
}

// Aside of the edge that joins two of one rank, in its lengths
const BEND = 0.25;

type Laid = Pick<Island, "isLying" | "along" | "parents"> & {
  readonly puts: readonly Put[];
  /** So many times farther apart aside */
  readonly wider: number;
  /** Where an edge goes over that leads to no leaf beside a line, by the earlier one of its two ranks */
  readonly ways: readonly (readonly [number, number])[];
  /** Where it goes round others, by its nodes: aside, or where ranks stand side by side along them */
  readonly round: ReadonlyMap<string, number>;
};

// Of a way so long, what goes straight into a box: up to its middle, where the line ends, and the head of the arrow
const MOST_EVEN = 0.95;
const evenInto = (box: BoxSides | undefined, long: number) =>
  box && { even: Math.min(MOST_EVEN, (box.w / 2 + ARROW) / Math.abs(long)) };

type Spot = Pick<Put, "along" | "aside">;

// How far out its lane is, in its lengths
function roundOf(from: Spot, to: Spot, lane: number, isLying: boolean): Line {
  const [out, length] = isLying
    ? (["along", "aside"] as const)
    : (["aside", "along"] as const);
  return { round: (from[out] - lane) / Math.abs(to[length] - from[length]) };
}

const runOf = (
  run: { readonly from: number; readonly to: number },
  isLying: boolean,
  box: BoxSides | undefined,
  long: number,
): Line =>
  isLying
    ? { along: "x", ...run, ...evenInto(box, long) }
    : { along: "y", ...run };

function finish(laid: Laid, { net: { rank }, seen, boxes }: Asks): Island {
  const { isLying, ways, wider, along, parents, round } = laid;
  const puts = laid.puts.map((put) => ({ ...put, aside: wider * put.aside }));
  // Side by side a name may stand over its node
  const high = RADIUS + 2 * FREE + seen.line;
  const reach = ({ wide, high: own = [high, high] }: Put): Reach =>
    isLying ? own : wide;
  const [least, most] = endsOf([
    ...(isLying ? [] : round.values()),
    ...puts.map((put) => put.aside - reach(put)[0]),
    ...puts.map((put) => put.aside + reach(put)[1]),
  ]);
  const spots = new Map(
    puts.map((put) => [put.node, { ...put, aside: put.aside - least }]),
  );
  // All else begins at 0 by now
  const moved = isLying ? 0 : least;
  const lanes = new Map([...round].map(([pair, at]) => [pair, at - moved]));
  const line: Island["line"] = (source, target) => {
    const [over, under] = [source, target].sort(
      (a, b) => rank[a] - rank[b] || a - b,
    );
    const lane = lanes.get(pairOf(under, over));
    const from = spots.get(source)!;
    const to = spots.get(target)!;
    const long = to.along - from.along;
    if (lane !== undefined) return roundOf(from, to, lane, isLying);
    if (rank[over] === rank[under]) return { bend: BEND };
    const crossing = spots.get(under)!.hook ?? ways[rank[over]];
    const [first, last] = endsOf(
      crossing.map((at) => (at - from.along) / long),
    );
    return runOf({ from: first, to: last }, isLying, boxes?.[target], long);
  };
  return { isLying, spots, parents, line, along, aside: most - least };
}

// Names may be so much nearer to each other than at full size, as their nodes are smaller
const NEAR = 0.85;

// All that a rank has room for, half of that, and so on, until the whole takes hardly more: it would be seen smaller
const PARTS = [1, 0.5, 0.25];
const HARDLY = 1.1;
// In a picture so small, few names are seen for it
const TINY = 0.1;
// Beside the nodes of ranks one below the other names have room enough down to this scale
const HALF = 0.5;

// Names have the same size where the graph is seen at a `scale`: in a rank that has the room its nodes are as much
// further apart, but not the lines between them. One below the other walls would draw the chain of roots to one side
function roomier(tried: Tried, scale: number): Float64Array {
  const { ranked, form, at, isLying } = tried;
  const { seats, order } = ranked;
  const walls = endsOf([...at]);
  const extent = walls[1] - walls[0];
  const isNamed = (from: number, to: number, rank: number) =>
    seats[from].own === rank && seats[to].own === rank;
  const free = order.map((rank, number) => {
    const gaps = gapsIn(form, rank, number);
    const named = gaps.filter((_, i) => isNamed(rank[i], rank[i + 1], number));
    return (extent - sumOf(gaps)) / (1 + sumOf(named));
  });
  for (const part of PARTS) {
    const times = free.map((room) =>
      Math.max(1, Math.min(NEAR / scale, 1 + part * room)),
    );
    const gap: Form["gap"] = (from, to, rank) =>
      (isNamed(from, to, rank) ? times[rank] : 1) * form.gap(from, to, rank);
    const next = asideOf(ranked, { ...form, gap }, isLying ? walls : []);
    const [first, last] = endsOf([...next]);
    if (last - first <= HARDLY * extent) return next;
  }
  return at;
}

// So far apart that the view is filled
function spread(tried: Tried) {
  const { form, ways, isLying } = tried;
  const { longer, wider } = spare(tried);
  const { along: least, end } = ranksAlong(form, ways);
  const [first, last] = endsOf(least);
  const scale = Math.min(1, tried.along, tried.aside);
  const isRoomier = scale < (isLying ? 1 : HALF) && scale > TINY;
  const at = isRoomier ? roomier(tried, scale) : tried.at;
  // Side by side names have the same size at that scale, and room for it first. Else all is as much farther apart
  const rungs = isLying
    ? ranksAlong(form, ways, (longer - 1) * (last - first), 1 / scale)
    : ranksAlong(form, ways, (longer - 1) * end, longer);
  return { at, rungs, wider };
}

function inRanks(tried: Tried, { net, boxes }: Asks): Laid {
  const { ranked, form, isLying } = tried;
  // With boxes names are to scale: farther apart nothing would be seen better
  const { at, rungs, wider } =
    isLying && boxes
      ? { at: tried.at, rungs: ranksAlong(form, tried.ways), wider: 1 }
      : spread(tried);
  const puts = putAll(ranked, form, at, rungs);
  const parents = parentsOf(net, puts);
  const { ways, end: along } = rungs;
  const round = isLying && boxes ? besideRanks(net, puts) : new Map();
  return { isLying, puts, wider, parents, ways, round, along };
}

// For lines beside the outermost nodes, in pixels
const EDGE = 20;
// What the whole view keeps free at the left of the outermost node and at the right of a name (room.ts), and at the least
// beside these lines, in pixels
const [BEFORE, AFTER, INSIDE] = [30, 8, 3];
// The rows are farther apart where names have little room aside, but no more than ten times: a name may have none
const NARROWEST = 0.1;

// How far the whole view reaches at the left of a column that is all of the graph. It shows that larger than the names
// have full room, where their letters are smaller
function freeBeside(
  puts: readonly Put[],
  along: number,
  { seen, count }: Names,
): number {
  // Several parts keep the room by which they stand beside each other: with less, one would move for a line of another
  if (puts.length < count) return Infinity;
  const { width } = sidesOf(seen);
  const { letters = 1 } = seen;
  const marks = puts.map((put) => ({
    at: put.aside,
    wide: [BEFORE, BESIDE + letters * put.width + AFTER] as const,
  }));
  const scale = Math.min(1, along, scaleOf(marks, width, true));
  const right = largestOf(marks.map(({ at, wide }) => scale * at + wide[1]));
  // It stands in the middle of what is left over
  const over = Math.max(0, width - BEFORE - right);
  return (BEFORE + over / 2 - INSIDE) / scale;
}

// The same order as in ranks, down one column of leaves and on down the next
function inRows(tried: Tried, asks: Asks): Laid {
  const { ranked, form, at, ways } = tried;
  const parents = parentsOf(
    asks.net,
    putAll(ranked, form, at, ranksAlong(form, ways)),
  );
  const order = ranked.seats
    .map(({ nodes }, seat) => ({ nodes, at: at[seat] }))
    .sort((a, b) => a.at - b.at)
    .flatMap(({ nodes }) => nodes);
  if (asks.boxes) {
    const rows = boxedRows(asks, order, parents);
    return { ...rows, isLying: false, wider: 1, parents, ways: [] };
  }
  const outline = outlineOf(asks, order, parents);
  const { longer, wider } = spare({
    ...outline,
    aside: Math.max(NARROWEST, outline.aside),
  });
  const puts = outline.puts.map((put) => {
    const along = put.along * longer;
    const hook = [along - RADIUS - 2, along] as const;
    return { ...put, along, hook };
  });
  // Beside the outermost node, in the free edge of the view
  const scale = Math.min(1, outline.along, outline.aside);
  // A dot reaches further in units where all is seen smaller, but not beyond the first lane (`clearOf` in upright.ts)
  const dot = Math.min(2 * RADIUS, RADIUS / scale);
  const most = freeBeside(puts, outline.along / longer, asks);
  const free = Math.min(EDGE / scale + RADIUS, most) - dot;
  const lane = Math.min(LINE, free / outline.lanes.length);
  const round = new Map(
    outline.lanes.flatMap((pairs, i) =>
      pairs.map((pair) => [pair, -dot - (i + 1) * lane] as const),
    ),
  );
  const last = puts[puts.length - 1].along + RADIUS;
  return { isLying: false, puts, wider, parents, ways: [], round, along: last };
}

const seatsFor = ({ boxes }: Asks, lies: boolean) => {
  if (!lies) return hanging;
  return boxes ? single : apart;
};

/** Drawn side by side or one below the other, as asked or as it is seen the largest; or `folded` into one column */
export function island(
  asks: Asks,
  nodes: readonly number[],
  isLying: boolean | undefined,
  isFolded: boolean,
): Island {
  const { net, start, hasStood } = asks;
  // How large it is seen hardly depends on the order, which takes the longest to find
  const drafts = [true, false]
    .filter((lies) => (isFolded ? lies : (isLying ?? lies) === lies))
    .flatMap((lies) => {
      const seats = seatsFor(asks, lies)(net, nodes);
      return rough({ seats, order: begin(seats, start) }, asks, lies);
    });
  const best = largest(drafts, nodes.length);
  const { seats } = best.ranked;
  const ranked = { seats, order: order(seats, start, hasStood) };
  return finish(
    isFolded
      ? inRows(draft(ranked, asks, true, best.choice).full(), asks)
      : inRanks(refined(ranked, asks, best), asks),
    asks,
  );
}
