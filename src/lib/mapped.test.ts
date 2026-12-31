import { expect, test } from "vitest";
import { Keys, toGraph, type DrawnNode } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import { mapped } from "./mapped.ts";
import { resolveStyles } from "./style.ts";

const NONE = {
  selected: false,
  spotlit: false,
  muted: false,
  pointed: false,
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
function drawing(selected?: string, share = 1, look: Partial<DrawnNode> = {}) {
  const keys = new Keys();
  const styles = resolveStyles(data, {
    graphStyle: {
      node: { color: "#112233" },
      states: { node: { selected: { color: "#445566" } } },
    },
  });
  const graph = toGraph(data, styles, places, keys);
  graph.updateEachNodeAttributes((_, node) => ({ ...node, ...look }));
  const seen = {
    getGraph: () => graph,
    getNodeState: (key: string) => ({
      ...NONE,
      selected: selected !== undefined && key === keys.of(selected),
    }),
    getDimensions: () => ({ width: 200, height: 100 }),
    viewportToGraph: ({ x, y }: Place) => ({ x: 10 + x / 2, y: 60 - y / 2 }),
  };
  return mapped(seen, keys, { share: () => share });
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

test("the ring is told how large a node is drawn, which goes with the share of its size", () => {
  const whole = drawing().radius("a");
  expect(whole).toBeGreaterThan(0);
  expect(drawing(undefined, 0.5).radius("a")).toBeCloseTo(whole / 2);
});

test("the map has a box without a fill in the colour of its text, and one whose state fills it in that colour", () => {
  const box = { w: 80, h: 30 } as DrawnNode["box"];
  const look = { box, color: "#ffffff", mapColor: "#000000" };
  const colors = (selected?: string) =>
    drawing(selected, 1, look)
      .dots()
      .map(({ color }) => color);
  expect(colors()).toEqual(["#000000", "#000000"]);
  expect(colors("b")).toEqual(["#000000", "#445566"]);
});

test("the sides of a box are those on the screen by now; a dot and a node that is not drawn have none", () => {
  const box = { w: 80, h: 30 } as DrawnNode["box"];
  expect(drawing(undefined, 0.5, { box }).sides!("a")).toEqual({
    width: 40,
    height: 15,
  });
  expect(drawing().sides!("a")).toBeUndefined();
  expect(drawing().sides!("gone")).toBeUndefined();
});
