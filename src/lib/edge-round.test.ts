// Lines that go round between the same two nodes, where the strokes of one would be taken for those of another.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { resolveStyles } from "./style.ts";

test("of two struck lines that go round between the same nodes the second goes further out than the first", () => {
  const data = {
    nodes: ["a", "b"].map((id) => ({ id, label: id })),
    edges: ["one", "two"].map((type) => ({ source: "a", target: "b", type })),
  };
  const mark = { mark: "struck" as const };
  const graphStyle = { edgeTypes: { one: mark, two: mark } };
  const places = new Map([
    ["a", { x: 0, y: 100 }],
    ["b", { x: 0, y: -100 }],
  ]);
  const styles = resolveStyles(data, { graphStyle });
  const graph = toGraph(data, styles, places, new Keys(), {
    runOf: () => ({ line: { round: 0.5 } }),
    sight: { ground: "light", share: 1 },
  });
  // A line goes so many times the height between its nodes to the side
  const [first, second] = graph.mapEdges((_, { round }) => round!);
  expect(first).toBe(0.5);
  expect(second).toBeGreaterThan(first);
});
