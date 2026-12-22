// What the graph as text says, and in which order. How it is shown is GraphView.test.ts and site/browser/text.spec.ts.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import { graphAsText } from "./text.ts";

const named = (...ids: string[]) => ids.map((id) => ({ id, label: id }));
const [a, b, c, d] = named("a", "b", "c", "d");

test("each node is there in the order of the data, with the edges that leave it and those that arrive", () => {
  expect(graphAsText(graph("b a d c", "a>b:is_a c>a:part_of"))).toEqual([
    { node: b, leaving: [], arriving: [{ relation: "is_a", nodes: [a] }] },
    {
      node: a,
      leaving: [{ relation: "is_a", nodes: [b] }],
      arriving: [{ relation: "part_of", nodes: [c] }],
    },
    { node: d, leaving: [], arriving: [] },
    { node: c, leaving: [{ relation: "part_of", nodes: [a] }], arriving: [] },
  ]);
});

test("the edges of a side are grouped by relation, in the order of first appearance, parallel edges as often as they occur", () => {
  const { nodes, edges } = graph(
    "a b c d",
    "a>d:part_of a>c:is_a a>b:part_of a>d:part_of b>d:is_a",
  );
  const [first, , , last] = graphAsText({ nodes, edges });
  expect(first).toEqual({
    node: a,
    leaving: [
      { relation: "part_of", nodes: [d, b, d] },
      { relation: "is_a", nodes: [c] },
    ],
    arriving: [],
  });
  expect(last).toEqual({
    node: d,
    leaving: [],
    arriving: [
      { relation: "part_of", nodes: [a, a] },
      { relation: "is_a", nodes: [b] },
    ],
  });
});

test("the relation is the edge's label, else its type, else none", () => {
  const between = { source: "a", target: "b" };
  const [first] = graphAsText({
    nodes: [a, b],
    edges: [
      { ...between, label: "lies in", type: "part_of" },
      between,
      { ...between, type: "part_of" },
      // The same words are the same relation, wherever they come from
      { ...between, type: "lies in" },
      { ...between, label: "" },
      { ...between, type: "" },
    ],
  });
  expect(first).toEqual({
    node: a,
    leaving: [
      { relation: "lies in", nodes: [b, b] },
      { relation: undefined, nodes: [b, b, b] },
      { relation: "part_of", nodes: [b] },
    ],
    arriving: [],
  });
});

test("a loop leaves its node and arrives at it", () => {
  const loop = [{ relation: "is_a", nodes: [a] }];
  expect(graphAsText(graph("a", "a>a:is_a"))).toEqual([
    { node: a, leaving: loop, arriving: loop },
  ]);
});

test("relations named like built-ins, or like no relation, are groups of their own", () => {
  const relations = ["__proto__", "constructor", undefined, "undefined", "1"];
  const [first] = graphAsText({
    nodes: [a, b],
    edges: relations.map((type) => ({ source: "a", target: "b", type })),
  });
  expect(first).toEqual({
    node: a,
    leaving: relations.map((relation) => ({ relation, nodes: [b] })),
    arriving: [],
  });
});

test("ids named like built-ins, with a space, empty or a number keep their order and their edges", () => {
  const nodes = named("b", "__proto__", "a b", "", "constructor", "1");
  const [hub, ...others] = nodes;
  const edges = others.map(({ id }) => ({ source: "b", target: id }));
  expect(graphAsText({ nodes, edges })).toEqual([
    {
      node: hub,
      leaving: [{ relation: undefined, nodes: others }],
      arriving: [],
    },
    ...others.map((node) => ({
      node,
      leaving: [],
      arriving: [{ relation: undefined, nodes: [hub] }],
    })),
  ]);
});
