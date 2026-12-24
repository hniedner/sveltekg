import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { mapped } from "./mapped.ts";
import { resolveStyles } from "./style.ts";

const NONE = {
  isHovered: false,
  selected: false,
  spotlit: false,
  muted: false,
};
const data = {
  nodes: [
    { id: "a", label: "a" },
    { id: "b", label: "b" },
  ],
  edges: [],
};
const places = new Map([
  ["a", { x: 1, y: 2 }],
  ["b", { x: 30, y: 40 }],
]);

// A view of 200 by 100 pixels, two to a unit, whose first pixel is at (10, 60) in the graph
function drawing(selected?: string) {
  const keys = new Keys();
  const styles = resolveStyles(data, {
    graphStyle: {
      node: { color: "#112233" },
      states: { node: { selected: { color: "#445566" } } },
    },
  });
  const graph = toGraph(data, styles, places, keys);
  return mapped({
    getGraph: () => graph,
    getNodeState: (key) => ({
      ...NONE,
      selected: selected !== undefined && key === keys.of(selected),
    }),
    getDimensions: () => ({ width: 200, height: 100 }),
    viewportToGraph: ({ x, y }) => ({ x: 10 + x / 2, y: 60 - y / 2 }),
  });
}

test("the map has each node at its place, in the colour that it is drawn in", () => {
  const [a, b] = drawing("b").dots();
  expect(a).toMatchObject(places.get("a")!);
  expect(b).toMatchObject(places.get("b")!);
  expect(b.color).not.toBe(a.color);
  expect(drawing().dots()[1].color).toBe(a.color);
});

test("the map has what is in view from its first corner to its last", () => {
  expect(drawing().corners()).toEqual([
    { x: 10, y: 60 },
    { x: 110, y: 10 },
  ]);
});
