import { expect, test } from "vitest";
import { toGraph } from "./graph.ts";

const node = (id: string) => ({ id, label: id.toUpperCase() });

const ends = (graph: ReturnType<typeof toGraph>) =>
  graph.mapEdges(
    (_edge, _attributes, _source, _target, source, target) =>
      `${source.node.id} ${target.node.id}`,
  );

test("nodes stand evenly on a circle in the order of the data", () => {
  const graph = toGraph({ nodes: ["a", "b", "c", "d"].map(node), edges: [] });
  const at = graph.mapNodes((_, { x, y }) => [x, y]);
  expect(at.flat().map((value) => Math.round(value) + 0)).toEqual([
    1, 0, 0, 1, -1, 0, 0, -1,
  ]);
});

test("a single node stands in the centre", () => {
  const at = toGraph({ nodes: [node("a")], edges: [] }).mapNodes(
    (_, { x, y }) => [x, y],
  );
  expect(at).toEqual([[0, 0]]);
});

test("parallel edges and loops are drawn", () => {
  const graph = toGraph({
    nodes: [node("a"), node("b")],
    edges: [
      { source: "a", target: "b" },
      { source: "a", target: "b" },
      { source: "a", target: "a" },
    ],
  });
  expect(ends(graph)).toEqual(["a b", "a b", "a a"]);
});

// graphology and sigma look keys up in plain objects, where these names already stand for something
const builtIns = () =>
  [Object.prototype, Object].map((it) => Object.getOwnPropertyNames(it));

test.each(["__proto__", "constructor", "toString"])(
  "a node with the id %s is drawn as any other and changes no built-in object",
  (id) => {
    const before = builtIns();
    const graph = toGraph({
      nodes: [node("a"), node(id)],
      edges: [
        { source: "a", target: id },
        { source: id, target: "a" },
      ],
    });
    expect(ends(graph)).toEqual([`a ${id}`, `${id} a`]);
    expect(graph.nodes().map((key) => graph.edges(key).length)).toEqual([2, 2]);
    expect(builtIns()).toEqual(before);
  },
);
