// What the package's own styles give where the application's say nothing: of each state, and of a node's size.
import { expect, test, vi } from "vitest";
import { channelsOf, contrast, WHITE } from "./colours.ts";
import { rgbOf } from "./ground.ts";
import { resolveNodeStyle, resolveStyles } from "./style.ts";
import type { GraphStyle } from "./types.ts";

const node = { id: "a", label: "Heart", type: "organ" };
const edge = { source: "a", target: "b", type: "part_of" };
// In each test: what runs while the file loads belongs to no test
const nodeAtRest = () => resolveNodeStyle(node, {}, vi.fn());
const atRest = () => resolveStyles({ nodes: [], edges: [edge] }, {});

test.each(["hovered", "selected", "muted"] as const)(
  "a node that is %s looks unlike one at rest without a style of the application's, in values that can be drawn",
  (state) => {
    const report = vi.fn();
    const own = atRest().states.node[state];
    const nodeStyle = () => own;
    expect(resolveNodeStyle(node, { nodeStyle }, report)).not.toEqual(
      nodeAtRest(),
    );
    expect(report).not.toHaveBeenCalled();
  },
);

test.each(["hovered", "muted"] as const)(
  "an edge that is %s looks unlike one at rest without a style of the application's, in values that can be drawn",
  (state) => {
    const { edges, states } = atRest();
    const edgeStyle = () => states.edge[state];
    const styles = resolveStyles({ nodes: [], edges: [edge] }, { edgeStyle });
    expect(styles.edges).not.toEqual(edges);
    expect(styles.issues).toEqual([]);
  },
);

// The light ground is white by default, the drawing's surface too (styles.css). 3 to 1 is WCAG 1.4.11's
test("by default the border of a selected node stands out 3 to 1 at least on a light ground, and is amber on a dark one", () => {
  const { states, onDark } = atRest();
  const border = states.node.selected.borderColor!;
  expect(contrast(rgbOf(channelsOf(border)), WHITE)).toBeGreaterThanOrEqual(3);
  expect(onDark.node.selected.borderColor).toBe("#f59e0b");
});

test("the application's border of a selected node is that on both grounds", () => {
  const selected = { borderColor: "#f59e0b" };
  const graphStyle = { states: { node: { selected } } };
  const { states, onDark } = resolveStyles(
    { nodes: [node], edges: [] },
    { graphStyle },
  );
  expect(states.node.selected).toMatchObject(selected);
  expect(onDark.node.selected).toMatchObject(selected);
});

test("the size of a node without a style of its own is the graph's, whatever its types have", () => {
  const sizeWith = (graphStyle: GraphStyle) =>
    resolveStyles({ nodes: [node], edges: [] }, { graphStyle }).size;
  const nodeTypes = { organ: { size: 30 } };
  expect(sizeWith({ nodeTypes })).toBe(nodeAtRest().size);
  expect(sizeWith({ node: { size: 20 }, nodeTypes })).toBe(20);
});
