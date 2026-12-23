// What a hierarchy of thousands of nodes costs where many lines run through very many ranks. Beside a tree of as many
// nodes in the same process, so that a slow or busy machine takes nothing from it.
import { expect, test } from "vitest";
import { random } from "../../../test/graphs.ts";
import { SHAPES } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";
import { drawHierarchy } from "./hierarchy.ts";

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

function timeOf(data: GraphData): number {
  const start = performance.now();
  expect(drawHierarchy(data, {}).places.size).toBe(SIZE);
  return performance.now() - start;
}

test.each([
  ["three edges to a node, with circles", SHAPES.dense(SIZE)],
  ["one circle", circle],
  ["a tree with as many edges across it", crossed()],
])(
  "5,000 nodes, %s: ranks do not take many times as long as those of a tree",
  (_, data) => {
    const plain = Math.min(timeOf(TREE), timeOf(TREE));
    expect(timeOf(data) / plain).toBeLessThan(15);
  },
  60_000,
);
