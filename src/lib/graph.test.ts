import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { restyle, toGraph } from "./graph.ts";
import { resolveStyles } from "./style.ts";

const drawn = (data: GraphData) => toGraph(data, resolveStyles(data, {}));

const node = (id: string) => ({ id, label: id.toUpperCase() });

const ends = (graph: ReturnType<typeof drawn>) =>
  graph.mapEdges(
    (_edge, _attributes, _source, _target, source, target) =>
      `${source.node.id} ${target.node.id}`,
  );

test("nodes stand evenly on a circle in the order of the data", () => {
  const graph = drawn({ nodes: ["a", "b", "c", "d"].map(node), edges: [] });
  const at = graph.mapNodes((_, { x, y }) => [x, y]);
  expect(at.flat().map((value) => Math.round(value) + 0)).toEqual([
    1, 0, 0, 1, -1, 0, 0, -1,
  ]);
});

test("a single node stands in the centre", () => {
  const at = drawn({ nodes: [node("a")], edges: [] }).mapNodes(
    (_, { x, y }) => [x, y],
  );
  expect(at).toEqual([[0, 0]]);
});

test("parallel edges and loops are drawn", () => {
  const graph = drawn({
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
    const graph = drawn({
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

test("a graph takes other styles where it stands", () => {
  const data = {
    nodes: [node("a"), node("b")],
    edges: [{ source: "a", target: "b" }],
  };
  const graph = drawn(data);
  graph.setNodeAttribute("0", "x", 5);
  data.nodes[0].label = "Renamed in place";
  const graphStyle = {
    node: { color: "#111111" },
    edge: { color: "#222222", curved: true },
    labelColor: "#333333",
  };
  restyle(graph, resolveStyles(data, { graphStyle }));
  expect(graph.getNodeAttributes("0")).toMatchObject({
    x: 5,
    node: data.nodes[0],
    label: "Renamed in place",
    color: "#111111",
    labelColor: "#333333",
  });
  expect(graph.getEdgeAttributes("0")).toMatchObject({
    color: "#222222",
    path: "curved",
  });
});
