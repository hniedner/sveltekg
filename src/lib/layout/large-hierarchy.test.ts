// What a hierarchy of thousands of nodes costs where many lines run through very many ranks, counted and not timed.
import { expect, test } from "vitest";
import { random } from "../../../test/graphs.ts";
import { SHAPES } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";
import { drawHierarchy } from "./hierarchy.ts";
import { netOf } from "./ranks/net.ts";
import { apart, hanging } from "./ranks/seats.ts";

const SIZE = 5000;
const TREE = SHAPES.wide(SIZE);
const ids = TREE.nodes.map(({ id }) => id);

const circle: GraphData = {
  nodes: TREE.nodes,
  edges: ids.map((source, i) => ({ source, target: ids[(i + 1) % SIZE] })),
};
function crossed(): GraphData {
  const next = random(SIZE);
  const any = () => ids[Math.floor(next() * SIZE)];
  const others = ids.map(() => ({ source: any(), target: any() }));
  return { nodes: TREE.nodes, edges: [...TREE.edges, ...others] };
}

// By seat: in how many ranks its line keeps a place free
function keptIn(data: GraphData, seatsOf: typeof apart): number[] {
  const seats = seatsOf(
    netOf(data, undefined),
    data.nodes.map((_, i) => i),
  );
  return seats.map(({ first, own }) => own - first);
}
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

// Each place is gone through in every round of the order and of the places aside: there were 3.6 million of them, and one
// line that is beside 5,000 nodes had each of these looked at again for each of them
test.each([
  ["three edges to a node, with circles", SHAPES.dense(SIZE)],
  ["one circle", circle],
  ["a tree with as many edges across it", crossed()],
])(
  "5,000 nodes, %s: lines keep few places free, and none keeps one in very many ranks",
  (_, data) => {
    for (const seatsOf of [apart, hanging]) {
      const kept = keptIn(data, seatsOf);
      expect(sum(kept)).toBeLessThanOrEqual(20_000);
      expect(Math.max(...kept)).toBeLessThanOrEqual(500);
    }
    expect(drawHierarchy(data, {}).places.size).toBe(SIZE);
  },
);

test("200 nodes with three edges to each: every line keeps its places free", () => {
  const data = SHAPES.dense(200);
  const { rank, up } = netOf(data, undefined);
  const kept = data.nodes.map((_, at) =>
    Math.max(0, ...up[at].map((over) => rank[at] - rank[over] - 1)),
  );
  expect(sum(kept)).toBeGreaterThan(5000);
  expect(sum(keptIn(data, apart))).toBe(sum(kept));
});
