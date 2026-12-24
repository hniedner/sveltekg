// The search for an order with fewer crossings ends where a graph takes more work than it may have.
import { expect, test } from "vitest";
import { netOf } from "./ranks/net.ts";
import { order } from "./ranks/order.ts";
import { apart, type Seat } from "./ranks/seats.ts";
import { startOf } from "./ranks/start.ts";
import { graph, random } from "../../../test/graphs.ts";

const WIDE = 1000;
const PARENTS = 25;

// Under one root a rank of 1,000, and under that another, each of which hangs on 25 of the first: once through all
// neighbours is more work than the search may take
function dense() {
  const next = random(1);
  const over = Array.from({ length: WIDE }, (_, i) => `a${i}`);
  const under = Array.from({ length: WIDE }, (_, i) => `b${i}`);
  const edges = [
    ...over.map((id) => `${id}>r`),
    ...under.flatMap((id) => {
      const parents = new Set<string>();
      while (parents.size < PARENTS)
        parents.add(over[Math.floor(next() * WIDE)]);
      return [...parents].map((parent) => `${id}>${parent}`);
    }),
  ];
  const data = graph(["r", ...over, ...under].join(" "), edges.join(" "));
  const net = netOf(data, undefined);
  return { net, seats: apart(net, [...data.nodes.keys()]) };
}

// The order of these seats, and how often it asked a seat for its nodes, which it does to count the crossings, and for
// its first rank, which it does to try two neighbours
function counted(hasStood: boolean) {
  const { net, seats } = dense();
  const reads = { nodes: 0, first: 0 };
  const watched = seats.map((seat): Seat => ({
    ...seat,
    get nodes() {
      reads.nodes += 1;
      return seat.nodes;
    },
    get first() {
      reads.first += 1;
      return seat.first;
    },
  }));
  const ranks = order(watched, startOf(net, []), hasStood);
  return { ranks, reads, seats: seats.length };
}

// How often a seat is read is no promise, but tells of the work without a clock. As the code is, about 19 readings of the
// first rank for each seat and way that it sets out, and 31 with a search that does not end there
test.each([
  ["that stood, which it sets out on one way", true, 1],
  ["that is new, which it sets out on two ways", false, 2],
])(
  "in a graph %s and that takes that much, the crossings are counted a few times and neighbours tried once through",
  (_, hasStood, ways) => {
    const { ranks, reads, seats } = counted(hasStood);
    expect(ranks.flat()).toHaveLength(seats);
    expect(reads.nodes).toBeLessThan(40 * ways * seats);
    expect(reads.first).toBeLessThan(25 * ways * seats);
  },
);
