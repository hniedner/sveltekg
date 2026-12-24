// What a node or edge looks like in each state, as the drawing library asks for it.
import { expect, test } from "vitest";
import { toGraph } from "./graph.ts";
import {
  borderShare,
  depth,
  doubled,
  edgeDepth,
  ofEdge,
  ofNode,
} from "./state-fields.ts";
import { resolveStyles } from "./style.ts";
import type { GraphStyle } from "./types.ts";
import { graph } from "../../test/graphs.ts";

const graphStyle: GraphStyle = {
  node: { color: "#000001", size: 11, borderWidth: 1 },
  edge: { color: "#000002", width: 3 },
  states: {
    node: {
      muted: { color: "#aaaaaa", size: 5 },
      hovered: { color: "#bbbbbb" },
      selected: { color: "#cccccc", borderWidth: 7 },
    },
    edge: {
      muted: { color: "#aaaaaa", width: 1 },
      hovered: { color: "#bbbbbb" },
    },
  },
};
const data = graph("a b", "a>b");
const places = new Map(data.nodes.map(({ id }, x) => [id, { x, y: 0 }]));
const drawn = toGraph(data, resolveStyles(data, { graphStyle }), places);
const node = drawn.getNodeAttributes("0");
const edge = drawn.getEdgeAttributes("0");

const rest = {
  isHovered: false,
  selected: false,
  spotlit: false,
  muted: false,
};

test.each([
  ["at rest", rest, ["#000001", 11, 1], "nodes"],
  ["muted", { ...rest, muted: true }, ["#aaaaaa", 5, 1], "nodes"],
  [
    "hovered, over muted",
    { ...rest, muted: true, isHovered: true },
    ["#bbbbbb", 5, 2],
    "topNodes",
  ],
  [
    "selected, over both",
    { ...rest, muted: true, isHovered: true, selected: true },
    ["#cccccc", 5, 7],
    "topNodes",
  ],
])("a node %s", (_, state, look, layer) => {
  const fields = ["color", "size", "borderWidth"] as const;
  expect(fields.map((field) => ofNode(field)(node, state))).toEqual(look);
  expect(depth(node, state)).toBe(layer);
});

test("the border goes with its node: it is told as a share of the radius, and twice as wide as it is drawn", () => {
  expect(borderShare(node, rest)).toBeCloseTo((2 * 1) / 11);
  const chosen = { ...rest, muted: true, selected: true };
  expect(borderShare(node, chosen)).toBeCloseTo((2 * 7) / 5);
});

test.each([
  ["at rest", rest, ["#000002", 3]],
  ["muted", { ...rest, muted: true }, ["#aaaaaa", 1]],
  [
    "hovered, over muted",
    { ...rest, muted: true, isHovered: true },
    ["#bbbbbb", 1],
  ],
])("an edge %s", (_, state, [color, width]) => {
  expect(ofEdge("color")(edge, state)).toBe(color);
  expect(ofEdge("width")(edge, state)).toBe(width);
  // As the drawing library is told
  expect(doubled(ofEdge("width"))(edge, state)).toBe(2 * Number(width));
});

test("the edge under the pointer is drawn over the others, and a muted one is not", () => {
  const [hovered, muted] = [true, false].map((isHovered) =>
    edgeDepth(edge, { isHovered, muted: !isHovered }),
  );
  expect([hovered, muted]).toEqual(["topEdges", "edges"]);
});
