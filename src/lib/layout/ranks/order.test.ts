// The order of the nodes in their ranks: few edges that cross, counted here pair by pair.
import { expect, test } from "vitest";
import { graph } from "../../../../test/graphs.ts";
import { netOf } from "./net.ts";
import { order, type Order } from "./order.ts";
import { apart, type Seat } from "./seats.ts";
import { startOf } from "./start.ts";

// An edge to a node or group over it goes through the ranks between in its own place
function crossingsOf(seats: readonly Seat[], ranks: Order): number {
  const at = (seat: number, rank: number) => ranks[rank].indexOf(seat);
  const lines = ranks.map(
    (): [from: number, to: number, weight: number][] => [],
  );
  seats.forEach(({ first, last, own, up, nodes }, seat) => {
    for (let rank = first + 1; rank <= last; rank += 1)
      lines[rank].push([at(seat, rank - 1), at(seat, rank), nodes.length]);
    for (const to of up) {
      const next = seats[to].own + 1;
      if (first <= next && next <= own)
        lines[next].push([at(to, next - 1), at(seat, next), nodes.length]);
    }
  });
  let count = 0;
  for (const all of lines)
    all.forEach(([a, b, weight], i) => {
      for (const [c, d, other] of all.slice(i + 1))
        if ((a - c) * (b - d) < 0) count += weight * other;
    });
  return count;
}

// By rank, the seats in their order; `hasStood`: they were drawn like this before
function ordered(ids: string, edges: string, hasStood = false) {
  const data = graph(ids, edges);
  const net = netOf(data, undefined);
  const seats = apart(net, [...data.nodes.keys()]);
  return { seats, ranks: order(seats, startOf(net, []), hasStood) };
}

function crossingsIn(ids: string, edges: string): number {
  const { seats, ranks } = ordered(ids, edges);
  return crossingsOf(seats, ranks);
}

// Small graphs with further parents, and the fewest crossings that they can be drawn with or nearly so
test.each([
  ["a b c d e f g h i j", "b>a c>b d>c e>d f>e g>a h>g i>g j>c i>c g>e g>b", 0],
  [
    "a b c d e f g h i j k l",
    "b>a c>a d>c e>d f>d g>b h>e i>a j>a k>i l>j l>c h>b c>b g>c l>f",
    0,
  ],
  ["a b c d e f g h i j", "b>a c>b d>c e>c f>d g>f h>e i>h j>g g>b f>e", 0],
  [
    "a b c d e f g h i",
    "b>a c>b d>b e>d f>d g>f h>c i>g g>f i>a i>c f>a g>e",
    1,
  ],
  // With a second root, from which no line comes down into its rank
  ["a b c d e f", "b>a c>b d>a e>c d>c e>f", 0],
  [
    "a b c d e f g h i j k",
    "b>a c>b d>a e>d f>c g>c h>b i>b i>a i>f g>a f>j e>k",
    0,
  ],
])("the nodes %s are ordered so that few edges cross", (ids, edges, most) => {
  expect(crossingsIn(ids, edges)).toBeLessThanOrEqual(most);
});

// `c0` to `c505` under each other: a line from the far end to the top passes more ranks than are kept free for it
const chain = Array.from({ length: 506 }, (_, i) => `c${i}`);

test("a line too long to have room of its own does not put the ranks near the top out of order", () => {
  const edges = [
    ...chain.slice(1).map((id, i) => `${id}>${chain[i]}`),
    ...["a>c0", "b>a", "x>c505", "x>b"],
  ];
  const ids = [...chain, "a", "b", "x"];
  expect(crossingsIn(ids.join(" "), edges.join(" "))).toBe(0);
});

test("nodes that have stood keep their order, where a new drawing changes it for one crossing less", () => {
  const ids = "a b c d e f";
  const edges = "b>a c>b d>b e>b d>a e>a d>c d>f";
  const [stood, fresh] = [true, false].map((hasStood) =>
    ordered(ids, edges, hasStood),
  );
  // `b`, `d` and `e` under `a`, as in the data
  expect(stood.ranks[1]).toEqual([1, 3, 4]);
  expect(crossingsOf(stood.seats, stood.ranks)).toBe(1);
  expect(crossingsOf(fresh.seats, fresh.ranks)).toBe(0);
});
