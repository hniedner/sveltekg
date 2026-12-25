// How much is looked at to find out where names have room, for nodes that lie as no layout of the package has them: it
// must go with the number of nodes, and not with its square. An application's own layout can answer with such places.
import { expect, test, vi } from "vitest";
import { graph } from "../../test/graphs.ts";
import { Keys, toGraph } from "./graph.ts";
import { namingOf } from "./layout/naming.ts";
import { readGraph } from "./names/graph.ts";
import type { Phase } from "./names/swell.ts";
import { Crowd, furthestOf } from "./names/crowd.ts";
import { spotAt } from "./names/spots.ts";
import { resolveStyles } from "./style.ts";
import { finished } from "./names/parts.ts";
import { Placing } from "./names/place.ts";
import { Things, Under, type Way } from "./names/under.ts";
import type { Place } from "./layout/place.ts";

const COUNT = 1500;
const all = Array.from({ length: COUNT }, (_, i) => i);
const SQUARE: Place[] = all.map((i) => ({
  x: 50 * (i % 40),
  y: 50 * Math.floor(i / 40),
}));

const LIES: Record<string, Place[]> = {
  "in a square": SQUARE,
  "in a square, but for one very far out": [...SQUARE, { x: 1e6, y: 1e6 }],
  "in a row": all.map((i) => ({ x: 50 * i, y: 0 })),
  "in a square far from 0": SQUARE.map(({ x, y }) => ({
    x: 1e12 + x,
    y: y - 1e12,
  })),
  "on one place": all.map(() => ({ x: 7, y: 7 })),
  "in two heaps that are far apart": all.map((i) => ({
    x: (i % 2) * 1e6 + SQUARE[i >> 1].x,
    y: SQUARE[i >> 1].y,
  })),
  "half of them in a small heap": all.map((i) =>
    i % 2 === 0
      ? SQUARE[i]
      : { x: Math.sin(i) * 1e-3, y: Math.cos(3 * i) * 1e-3 },
  ),
};

// Tells how often something was held against a name closely, for which the size of the nodes is asked
function asked() {
  let times = 0;
  const phase: Phase = {
    ...{ from: 0, to: Infinity, by: 0 },
    get at() {
      times += 1;
      return 1;
    },
  };
  return { phases: [phase], times: () => times };
}

test("of a column of nodes with their names beside them none is held against a name closely", () => {
  const nodes = all.slice(0, 200).map((i) => ({ x: 0, y: 20 * i, size: 10 }));
  const spot = spotAt("right", { lines: ["A name"], w: 90, h: 16 }, 10);
  const { phases, times } = asked();
  const under = new Under(nodes, [], [], phases);
  const look = { heads: true, beyond: 0, most: 0 };
  nodes.forEach((_, i) => expect(under.until(i, [spot], 1, look)).toEqual([1]));
  const crowd = new Crowd(1, furthestOf([spot]), phases);
  for (const node of nodes) {
    expect(crowd.meets({ ...node, ...spot })).toBe(0);
    crowd.add({ ...node, ...spot });
  }
  expect(times()).toBe(0);
});

test("lines that have been put into cells already are not gone through again to place the names", () => {
  const names = [0, 1].map((i) => ({
    ...{ label: "A name", x: 400 * i, y: 0, size: 10, rank: 0 },
    ...{ heads: 0, marked: false, leads: false },
  }));
  const ways: Way[] = [{ points: [0, 0, 400, 0], from: 0, to: 1 }];
  const things = new Things(names, ways, []);
  const again = vi.spyOn(ways, "flatMap");
  const phases = [{ from: 0, to: Infinity, at: 1, by: 0 }];
  const text = { width: () => 60, height: 16, cut: () => "", most: 200 };
  const placing = new Placing(
    { names, ways, marks: [], things },
    { far: 0.25, whole: 1, phases },
    text,
    { shows: () => true },
  );
  expect(finished(placing.to(1)).size).toBe(2);
  expect(again).not.toHaveBeenCalled();
});

const SPOTS = (["right", "left", "above", "below"] as const).map((side) =>
  spotAt(side, { lines: ["A name"], w: 60, h: 16 }, 10),
);

test.each(Object.entries(LIES))(
  "nodes %s: a name looks at few things to find its room, from the whole graph on until it is close",
  (_, places) => {
    const nodes = places.map((place) => ({ ...place, size: 10 }));
    // Each joined to one shortly before it
    const ways = places.slice(2).map((to, i): Way => {
      const from = places[i];
      return { points: [from.x, from.y, to.x, to.y], from: i, to: i + 2 };
    });
    const phases = [{ from: 0, to: Infinity, at: 1, by: 0 }];
    const under = new Under(nodes, ways, [], phases);
    const look = { heads: true, beyond: 0, most: 2 };
    const zooms = [1 / 64, 1 / 16, 1 / 4, 1, 4];
    for (const zoom of zooms)
      nodes.forEach((_, node) => {
        const free = under
          .until(node, SPOTS, zoom, look)
          .flatMap((last, i) => (last <= zoom ? [SPOTS[i]] : []));
        free.forEach((spot) => under.linesUnder(node, spot, zoom, 3));
      });
    expect(under.looked / nodes.length / zooms.length).toBeLessThan(100);
  },
);

test.each([
  ["one node that is twenty times as large", 1, 0],
  ["thousands of loops at one node", 0, 3_000],
  ["both, and more of them than are looked at one by one", 100, 3_000],
])(
  "beside %s the names of the others look at few things",
  (_, large, loops) => {
    const nodes = SQUARE.map((place, i) => ({
      ...place,
      size: i < large ? 200 : 10,
    }));
    const marks = Array.from({ length: loops }, (_, i) => ({
      ...{ ...nodes[0], ox: 0, oy: 0, free: 0, at: 0 },
      // As those that stand around each other, which end at one size
      r: 40 + 12 * Math.min(i, 11),
    }));
    const phases = [{ from: 0, to: Infinity, at: 1, by: 0 }];
    const under = new Under(nodes, [], marks, phases);
    const look = { heads: true, beyond: 0, most: 2 };
    for (const node of nodes.keys()) under.until(node, SPOTS, 1, look);
    // With one reach for all it was each of them
    expect(under.looked / nodes.length).toBeLessThan(nodes.length / 8);
  },
);

test("of nodes on one place the most important has a name, and the others have none in its way", () => {
  const data = graph("leaf hub other far", "leaf>hub other>hub far>hub");
  const at = (x: number) => ({ x, y: 2 });
  const places = new Map([
    ["leaf", at(1)],
    ["hub", at(1)],
    ["other", at(1)],
    ["far", at(90)],
  ]);
  const drawn = toGraph(data, resolveStyles(data, {}), places, new Keys());
  const { names } = readGraph(drawn, namingOf(data), new Map());
  expect(names.map(({ label }) => label)).toEqual(["hub", "", "", "far"]);
});

test("a node without a label takes no name from one on the same place", () => {
  const data = {
    nodes: [
      { id: "a", label: " " },
      { id: "b", label: "Label b" },
    ],
    edges: [],
  };
  const places = new Map(data.nodes.map(({ id }) => [id, { x: 1, y: 2 }]));
  const drawn = toGraph(data, resolveStyles(data, {}), places, new Keys());
  const { names } = readGraph(drawn, namingOf(data), new Map());
  expect(names.map(({ label }) => label)).toEqual(["", "Label b"]);
});
