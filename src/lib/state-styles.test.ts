// What the package's own styles give where the application's say nothing: of each state, and of a node's size.
import { expect, test, vi } from "vitest";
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

test("the size of a node without a style of its own is the graph's, whatever its types have", () => {
  const sizeWith = (graphStyle: GraphStyle) =>
    resolveStyles({ nodes: [node], edges: [] }, { graphStyle }).size;
  const nodeTypes = { organ: { size: 30 } };
  expect(sizeWith({ nodeTypes })).toBe(nodeAtRest().size);
  expect(sizeWith({ node: { size: 20 }, nodeTypes })).toBe(20);
});
