import { expect, test } from "vitest";
import { toGraph } from "./graph.ts";

const node = (id: string) => ({ id, label: id.toUpperCase() });

test("nodes stand evenly on a circle in the order of the data", () => {
  const graph = toGraph(["a", "b", "c", "d"].map(node), []);
  const at = graph.mapNodes((_, { x, y }) => [x, y]);
  expect(at.flat().map((value) => Math.round(value) + 0)).toEqual([
    1, 0, 0, 1, -1, 0, 0, -1,
  ]);
});

test("a single node stands in the centre", () => {
  expect(toGraph([node("a")], []).getNodeAttributes("a")).toMatchObject({
    x: 0,
    y: 0,
  });
});

test("the first of two nodes with one id is drawn", () => {
  const first = node("a");
  const graph = toGraph([first, { id: "a", label: "Second" }], []);
  expect(graph.order).toBe(1);
  expect(graph.getNodeAttribute("a", "node")).toBe(first);
});

test("parallel edges and loops are drawn, an edge to a missing node is not", () => {
  const graph = toGraph(
    [node("a"), node("b")],
    [
      { source: "a", target: "b" },
      { source: "a", target: "b" },
      { source: "a", target: "a" },
      { source: "a", target: "missing" },
      { source: "missing", target: "b" },
    ],
  );
  expect(graph.mapEdges((_, __, source, target) => source + target)).toEqual([
    "ab",
    "ab",
    "aa",
  ]);
});
