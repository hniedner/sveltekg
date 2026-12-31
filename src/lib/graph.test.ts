import { expect, test } from "vitest";
import type { GraphData } from "./data.ts";
import { Keys, keyOf, putNode, putNodes, restyle, toGraph } from "./graph.ts";
import { nodeOf } from "./pressed.ts";
import { layOut } from "./layout/layout.ts";
import { resolveStyles } from "./style.ts";

const drawn = (data: GraphData) =>
  toGraph(data, resolveStyles(data, {}), layOut(data, "grid", {}));

const node = (id: string) => ({ id, label: id.toUpperCase() });

const ends = (graph: ReturnType<typeof drawn>) =>
  graph.mapEdges(
    (_edge, _attributes, _source, _target, source, target) =>
      `${source.node.id} ${target.node.id}`,
  );

test("a node stands at its place", () => {
  const data = { nodes: [node("a"), node("b")], edges: [] };
  const places = new Map([
    ["b", { x: 3, y: 4 }],
    ["a", { x: 1, y: 2 }],
  ]);
  const graph = toGraph(data, resolveStyles(data, {}), places);
  expect(graph.mapNodes((_, { node: { id }, x, y }) => [id, x, y])).toEqual([
    ["a", 1, 2],
    ["b", 3, 4],
  ]);
});

test("parallel edges and loops are drawn", () => {
  const graph = drawn({
    nodes: [node("a"), node("b")],
    edges: [
      { source: "a", target: "b" },
      { source: "a", target: "b", type: "other" },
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
  };
  restyle(graph, resolveStyles(data, { graphStyle }));
  expect(graph.getNodeAttributes("0")).toMatchObject({
    x: 5,
    node: data.nodes[0],
    label: "Renamed in place",
    color: "#111111",
  });
  expect(graph.getEdgeAttributes("0")).toMatchObject({
    color: "#222222",
    path: "curved",
  });
});

test("a node keeps its key when nodes before it leave", () => {
  const keys = new Keys();
  const all = { nodes: [node("a"), node("b")], edges: [] };
  const less = { nodes: [node("b")], edges: [] };
  const [first, second] = [all, less].map((data) =>
    toGraph(data, resolveStyles(data, {}), layOut(data, "grid", {}), keys),
  );
  expect(second.nodes()).toEqual([first.nodes()[1]]);
});

test("a node is put elsewhere, one that is not drawn nowhere", () => {
  const graph = drawn({ nodes: [node("a")], edges: [] });
  putNode(graph, "0", { x: 7, y: 8 });
  putNode(graph, "1", { x: 1, y: 1 });
  expect(graph.mapNodes((_, { x, y }) => [x, y])).toEqual([[7, 8]]);
});

test("a label is drawn up to 200 characters, of a node and of an edge", () => {
  const long = "x".repeat(300);
  const data = {
    nodes: [{ id: "a", label: long }],
    edges: [{ source: "a", target: "a", label: long }],
  };
  const graph = drawn(data);
  const cut = `${"x".repeat(199)}…`;
  expect(graph.getNodeAttribute("0", "label")).toBe(cut);
  expect(graph.getEdgeAttribute("0", "label")).toBe(cut);
});

test("a node whose label is missing in unchecked data is drawn without one", () => {
  const data = {
    nodes: [{ id: "a", label: null as unknown as string }],
    edges: [],
  };
  const graph = toGraph(data, resolveStyles(data, {}), new Map(), new Keys());
  expect(graph.getNodeAttribute("0", "label")).toBe("");
});

test("nodes are put elsewhere, one or all, and nothing else of them changes", () => {
  const data = { nodes: [node("a"), node("b")], edges: [] };
  const styles = resolveStyles(data, {});
  const at = (x: number) =>
    new Map([
      ["a", { x, y: 0 }],
      ["b", { x, y: 1 }],
      ["not drawn", { x, y: 2 }],
    ]);
  const graph = toGraph(data, styles, at(1), new Keys());
  putNodes(graph, at(5));
  expect(graph.export()).toEqual(
    toGraph(data, styles, at(5), new Keys()).export(),
  );
  putNode(graph, "1", { x: 8, y: 9 });
  putNode(graph, "2", { x: 8, y: 9 });
  expect(graph.mapNodes((_, { x, y }) => [x, y])).toEqual([
    [5, 0],
    [8, 9],
  ]);
});

test("each loop of a node has a size of its own, by its node's and its line, also with other styles", () => {
  const nodes = [
    { id: "a", label: "a" },
    { id: "b", label: "b" },
  ];
  const edges = [
    { source: "a", target: "a" },
    { source: "a", target: "b" },
    { source: "a", target: "a", type: "other" },
    { source: "b", target: "b" },
  ];
  const data = { nodes, edges };
  const styled = (width: number) =>
    resolveStyles(data, { graphStyle: { edge: { width } } });
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 1, y: 0 }],
  ]);
  const graph = toGraph(data, styled(2), places);
  const sizes = () =>
    graph.mapEdges((_, { loopRadius }) => loopRadius ?? "none");
  const [first, none, second, other] = sizes();
  expect(none).toBe("none");
  expect(second).toBeGreaterThan(first as number);
  expect(other).toBe(first);
  restyle(graph, styled(8));
  expect(sizes()[0]).toBeGreaterThan(first as number);
});

test("a label that is cut at 200 characters is not cut within one of two code units", () => {
  const label = `${"x".repeat(198)}🫀🫀`;
  const graph = drawn({ nodes: [{ id: "a", label }], edges: [] });
  expect(graph.getNodeAttribute("0", "label")).toBe(`${"x".repeat(198)}…`);
});

test("other styles tell whether a label, a size or the head of an arrow is another one", () => {
  const nodes = [{ id: "a", label: "a" }];
  const data = { nodes, edges: [{ source: "a", target: "a" }] };
  const styled = (node: object, edge = {}) =>
    resolveStyles(data, { graphStyle: { node, edge } });
  const graph = drawn(data);
  expect(restyle(graph, styled({ color: "#ff0000" }))).toBe(false);
  expect(restyle(graph, styled({ size: 20 }))).toBe(true);
  nodes[0].label = "b";
  expect(restyle(graph, styled({ size: 20 }))).toBe(true);
  expect(restyle(graph, styled({ size: 20 }))).toBe(false);
  expect(restyle(graph, styled({ size: 20 }, { width: 4 }))).toBe(true);
});

test("a label of 200 characters is whole, and one that begins with an emoji keeps it when it is cut", () => {
  const nodes = ["x".repeat(200), `🫀${"x".repeat(300)}`].map((label, i) => ({
    id: String(i),
    label,
  }));
  expect(drawn({ nodes, edges: [] }).mapNodes((_, { label }) => label)).toEqual(
    [nodes[0].label, `🫀${"x".repeat(197)}…`],
  );
});

test("every node and edge takes its own of the other styles, also an edge that was curved a straight line", () => {
  const data = {
    nodes: [node("a"), node("b"), node("c")],
    edges: [{ source: "a", target: "b" }],
  };
  const styled = (color: string, curved: boolean) =>
    resolveStyles(data, {
      nodeStyle: ({ id }) => ({ color: `#${id.repeat(3)}${color}` }),
      edgeStyle: () => ({ curved }),
    });
  const places = layOut(data, "grid", {});
  const graph = toGraph(data, styled("000", true), places);
  restyle(graph, styled("fff", false));
  expect(graph.mapNodes((_, { color }) => color)).toEqual([
    "#aaafff",
    "#bbbfff",
    "#cccfff",
  ]);
  expect(graph.mapEdges((_, { path }) => path)).toEqual(["line"]);
});

test("a key leads to the application's node while that is drawn, and an id to its key", () => {
  const keys = new Keys();
  const data = { nodes: [node("a"), node("b")], edges: [] };
  const places = layOut(data, "grid", {});
  const graph = toGraph(data, resolveStyles(data, {}), places, keys);
  const key = keyOf(keys, "b")!;
  expect(nodeOf(graph, key)).toBe(data.nodes[1]);
  expect(nodeOf(graph, keys.of("gone"))).toBeUndefined();
  expect(keyOf(keys, undefined)).toBeUndefined();
});

// By these names sigma 4.1.2 knows how much it has to do: less for places alone, and all of it where it has yet to draw an
// edge, or it throws
test("the drawing library is told that only places have changed, and that restyled edges are to be read anew", () => {
  const data = {
    nodes: [node("a")],
    edges: [{ source: "a", target: "a" }],
  };
  const graph = drawn(data);
  const told: unknown[] = [];
  graph.on("eachNodeAttributesUpdated", ({ hints }) => told.push(hints));
  putNodes(graph, new Map([["a", { x: 1, y: 1 }]]));
  expect(told).toEqual([{ attributes: ["x", "y"] }]);
  graph.on("eachEdgeAttributesUpdated", ({ hints }) => told.push(hints));
  restyle(graph, resolveStyles(data, {}));
  expect(told.at(-1)).toEqual({ attributes: ["zIndex"] });
});

// A look with boxes, each as wide as `width` says by then
const boxed = (data: GraphData, width: () => number) => ({
  ...resolveStyles(data, {}),
  sized: {
    dress: () => ({ box: { said: `a box of ${width()}` } }),
  } as unknown as NonNullable<ReturnType<typeof resolveStyles>["sized"]>,
});

test("in a graph with boxes all is drawn to scale, and a box that becomes another one has the names chosen anew", () => {
  const data = { nodes: [node("a")], edges: [] };
  let width = 100;
  const graph = toGraph(
    data,
    boxed(data, () => width),
    layOut(data, "grid", {}),
  );
  expect(graph.mapNodes((_, { isScaled }) => isScaled)).toEqual([true]);
  expect(
    restyle(
      graph,
      boxed(data, () => width),
    ),
  ).toBe(false);
  width = 200;
  expect(
    restyle(
      graph,
      boxed(data, () => width),
    ),
  ).toBe(true);
  expect(restyle(graph, resolveStyles(data, {}))).toBe(true);
});
