// What of the data is shown when the application hides nodes and edges.
import { expect, test } from "vitest";
import { visibleData } from "./visible.ts";
import type { GraphEdge, GraphNode } from "./types.ts";
import { graph } from "../../test/graphs.ts";

const data = graph("a b c", "a>b:is_a b>c:part_of c>a:is_a a>a:part_of");
const not = (id: string) => (node: GraphNode) => node.id !== id;
const only = (type: string) => (edge: GraphEdge) => edge.type === type;

const words = ({ nodes, edges }: typeof data) => [
  nodes.map(({ id }) => id).join(" "),
  edges.map(({ source, target }) => `${source}>${target}`).join(" "),
];

test.each([
  ["a node and its edges", not("b"), undefined, ["a c", "c>a a>a"]],
  ["edges", undefined, only("is_a"), ["a b c", "a>b c>a"]],
  ["both", not("c"), only("is_a"), ["a b", "a>b"]],
  ["every node", () => false, undefined, ["", ""]],
])("hidden are %s", (_, showNode, showEdge, shown) => {
  expect(words(visibleData(data, showNode, showEdge))).toEqual(shown);
});

test("what is shown are the application's own objects", () => {
  const shown = visibleData(data, not("b"));
  expect(shown.nodes[0]).toBe(data.nodes[0]);
  expect(shown.edges[0]).toBe(data.edges[2]);
});

test.each([
  ["without predicates", undefined, undefined],
  ["with predicates that hide nothing", () => true, () => true],
])("%s it is the same data object", (_, showNode, showEdge) => {
  expect(visibleData(data, showNode, showEdge)).toBe(data);
});

test.each(["showNode", "showEdge"] as const)(
  "with a promise from %s, or where it throws, nothing is shown, and why is told",
  (name) => {
    const fails = [
      () => Promise.resolve(false) as unknown as boolean,
      () => {
        throw new TypeError("no rights yet");
      },
    ];
    for (const [i, fail] of fails.entries()) {
      const [node, edge] =
        name === "showNode" ? [fail, undefined] : [undefined, fail];
      const { failed, ...rest } = visibleData(data, node, edge);
      expect(rest).toEqual({ nodes: [], edges: [] });
      expect(failed?.kind).toBe("failed-filter");
      const { error } = failed as { error: Error };
      expect(error.message).toMatch(i === 0 ? /not with a promise/ : /rights/);
    }
  },
);
