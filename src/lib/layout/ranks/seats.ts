// What takes room in the ranks: a node, or a group of leaves that hang under the same nodes. A node that hangs under one
// several ranks up keeps its own line free from there on, so that the edge to it runs over nothing.
import { Numbers } from "../../data.js";
import type { Net } from "./net.ts";
import { sumOf } from "./form.js";
import { groupsOf } from "./parts.js";

export interface Seat {
  /** By number; several are a group */
  readonly nodes: readonly number[];
  /** Its rank */
  readonly own: number;
  /** The ranks where its line is kept free */
  first: number;
  last: number;
  /** Other seats, by number: in earlier and in later ranks */
  readonly up: number[];
  readonly down: number[];
  /** Groups of leaves that hang beside the line of the node in the next rank, one below the other */
  readonly hung: readonly (readonly number[])[];
  /** The type of the edges that hold it, where those do not rank */
  readonly held: string | undefined;
  /** Whether it is joined with others of its rank; told of boxes alone */
  readonly isBeside?: boolean;
}

// Leaves that hang under the same nodes by the same relation, those that do so under several nodes or by a far edge too
const alike = (
  { up, down, held }: Net,
  nodes: readonly number[],
): number[][] => {
  const leaves = nodes.filter(
    (at) => down[at].length === 0 && up[at].length > 0,
  );
  const types = new Numbers();
  const keyOf = (at: number) =>
    [types.of(held[at]), ...[...up[at]].sort((a, b) => a - b)].join(" ");
  return [...groupsOf(leaves, keyOf).values()];
};

// So many ranks a line keeps free at most, and all lines together: beyond that all is drawn so small that nobody sees
// what a line runs over, and the room for lines would be most of the picture and of the time it takes
const LONGEST = 500;
const TOGETHER = 2e4;

function withRoom(seats: readonly Seat[]): readonly Seat[] {
  const longOf = ({ first, own }: Seat) => own - first;
  const most = sumOf(seats.map(longOf)) > TOGETHER ? 0 : LONGEST;
  for (const seat of seats) if (longOf(seat) > most) seat.first = seat.own;
  return seats;
}

/** A seat for each of these, joined as their nodes are */
function seated(
  { rank, up, held }: Net,
  all: readonly (readonly number[])[],
  hungAt?: ReadonlyMap<number, number[][]>,
): readonly Seat[] {
  const of = new Map<number, number>();
  const seats = all.map((nodes, index): Seat => {
    for (const at of nodes) of.set(at, index);
    const [first] = nodes;
    const own = rank[first];
    const hung = hungAt?.get(first) ?? [];
    return {
      ...{ nodes, own, hung, held: held[first], up: [], down: [] },
      first: own,
      last: hung.length > 0 ? own + 1 : own,
    };
  });
  seats.forEach((seat, index) => {
    for (const over of up[seat.nodes[0]]) {
      const to = of.get(over)!;
      seat.up.push(to);
      seats[to].down.push(index);
      // The line to it runs free through the ranks between
      seat.first = Math.min(seat.first, seats[to].own + 1);
    }
  });
  return withRoom(seats);
}

const without = (
  nodes: readonly number[],
  groups: readonly (readonly number[])[],
) => {
  const inGroup = new Set(groups.flat());
  return nodes.filter((at) => !inGroup.has(at)).map((at) => [at]);
};

/** Each group on a seat of its own, for ranks that stand side by side */
export function apart(net: Net, nodes: readonly number[]) {
  const groups = alike(net, nodes).filter(({ length }) => length > 1);
  return seated(net, [...without(nodes, groups), ...groups]);
}

const isBeside = ({ beside }: Net, node: number) => beside[node].length > 0;

/** Each node on a seat of its own, for boxes: they stay in their order, whether others are under them or not */
export const single = (net: Net, nodes: readonly number[]) =>
  seated(
    net,
    nodes.map((node) => [node]),
  ).map((seat) => ({ ...seat, isBeside: isBeside(net, seat.nodes[0]) }));

/** All leaves that one node holds beside the line of that, for ranks that lie one below the other */
export function hanging(net: Net, nodes: readonly number[]) {
  const { up, rank } = net;
  const isBeside = (at: number) =>
    up[at].length === 1 && rank[at] === rank[up[at][0]] + 1;
  const groups = alike(net, nodes).filter(([first]) => isBeside(first));
  const hung = groupsOf(groups, ([first]) => up[first][0]);
  for (const [holder, each] of hung)
    if (each.flat().length < 2) hung.delete(holder);
  return seated(net, without(nodes, [...hung.values()].flat()), hung);
}
