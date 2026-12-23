// What the package's own styles give where the application's say nothing: of each state, and of a node's size.
import { expect, test, vi } from "vitest";
import { resolveEdgeStyle, resolveNodeStyle, resolveStyles } from "./style.ts";
import type { GraphStyle } from "./types.ts";

const node = { id: "a", label: "Heart", type: "organ" };
const edge = { source: "a", target: "b", type: "part_of" };
const NODE = resolveNodeStyle(node, {}, vi.fn());
const EDGE = resolveEdgeStyle(edge, {}, vi.fn());
const { states } = resolveStyles({ nodes: [], edges: [] }, {});

test.each(["hovered", "selected", "muted"] as const)(
  "a node that is %s looks unlike one at rest without a style of the application's, in values that can be drawn",
  (state) => {
    const report = vi.fn();
    const nodeStyle = () => states.node[state];
    expect(resolveNodeStyle(node, { nodeStyle }, report)).not.toEqual(NODE);
    expect(report).not.toHaveBeenCalled();
  },
);

test.each(["hovered", "muted"] as const)(
  "an edge that is %s looks unlike one at rest without a style of the application's, in values that can be drawn",
  (state) => {
    const report = vi.fn();
    const edgeStyle = () => states.edge[state];
    expect(resolveEdgeStyle(edge, { edgeStyle }, report)).not.toEqual(EDGE);
    expect(report).not.toHaveBeenCalled();
  },
);

test("the size of a node without a style of its own is the graph's, whatever its types have", () => {
  const sizeWith = (graphStyle: GraphStyle) =>
    resolveStyles({ nodes: [node], edges: [] }, { graphStyle }).size;
  const nodeTypes = { organ: { size: 30 } };
  expect(sizeWith({ nodeTypes })).toBe(NODE.size);
  expect(sizeWith({ node: { size: 20 }, nodeTypes })).toBe(20);
});
