// Where no type of edge is named, a few nodes stand in a row above the middle of the radial layout. More than the view has
// room for stand in the columns, as they do with their edges turned round.
import { expect, test } from "vitest";
import { ids } from "../../../test/radial-draws.ts";
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { arrange } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";
import type { Seen } from "./seen.ts";

const seenIn = (width: number, height: number): Seen => ({
  width: (text) => 7 * text.length,
  line: 16,
  view: { width, height },
});
const [WIDE, PHONE] = [seenIn(1200, 384), seenIn(390, 600)];
const VIEWS: [string, Seen][] = [
  ["a wide view", WIDE],
  ["a phone's view", PHONE],
];

/** The middle leads to the first, and the others lead to it. Each name has 17 letters */
const star = (over: number, under = 0): GraphData => ({
  nodes: ["m", ...ids("over", over), ...ids("under", under)].map((id) => ({
    ...{ id, label: id.padEnd(17, "x") },
  })),
  edges: [
    ...ids("over", over).map((target) => ({ source: "m", target, type: "a" })),
    ...ids("under", under).map((source) => ({ source, target: "m" })),
  ],
});

const placesOf = (data: GraphData, seen: Seen, options: LayoutOptions = {}) =>
  arrange(data, "radial", { center: ["m"], ...options }, seen).places;

const heights = (places: Places, name: string) =>
  [...places].filter(([id]) => id.startsWith(name)).map(([, { y }]) => y);

// All that the middle leads to is higher than it
const isOver = (places: Places) =>
  Math.min(...heights(places, "over")) > places.get("m")!.y;

test.each(
  VIEWS.flatMap(([name, seen]) =>
    [12, 20, 40].map((count) => [count, name, seen] as const),
  ),
)(
  "%i nodes that the middle leads to stand in the columns in %s, as where no type ranks",
  (count, _, seen) => {
    const places = placesOf(star(count), seen);
    expect(isOver(places)).toBe(false);
    expect([...places]).toEqual([
      ...placesOf(star(count), seen, { hierarchyTypes: [] }),
    ]);
  },
);

test.each([4, 5, 8])(
  "%i nodes have a row each on a phone, where one row for all is too long",
  (count) => {
    const places = placesOf(star(count), PHONE);
    expect(new Set(heights(places, "over")).size).toBe(count);
  },
);

test("a long row further up is as much too long as the nearest one", () => {
  const { nodes, edges } = star(20);
  const between = { id: "a", label: "a" };
  const places = placesOf(
    {
      nodes: [...nodes, between],
      edges: [
        { source: "m", target: "a" },
        ...edges.map((edge) => ({ ...edge, source: "a" })),
      ],
    },
    WIDE,
  );
  expect(new Set(heights(places, "over")).size).toBeGreaterThanOrEqual(10);
});

test.each([
  [3, 0],
  [3, 6],
  [8, 0],
])(
  "in a wide view %i parents stay in one row above the middle, with %i children",
  (over, under) => {
    const places = placesOf(star(over, under), WIDE);
    expect(isOver(places)).toBe(true);
    expect(new Set(heights(places, "over")).size).toBe(1);
  },
);

test("on a phone three parents stay above the middle and six children below it", () => {
  const places = placesOf(star(3, 6), PHONE);
  expect(isOver(places)).toBe(true);
  expect(Math.max(...heights(places, "under"))).toBeLessThan(
    places.get("m")!.y,
  );
});

test.each(VIEWS)(
  "in %s as many as there are (40) stay above the middle where their type is named",
  (_, seen) => {
    const places = placesOf(star(40), seen, { hierarchyTypes: ["a"] });
    expect(isOver(places)).toBe(true);
    expect(new Set(heights(places, "over")).size).toBe(1);
  },
);

/** The same graph with one number of nodes after another, and where they stand each time */
function changed(counts: readonly number[], seen: Seen, under = 0) {
  const positions = new Positions();
  positions.seen = () => seen;
  return counts.map(
    (count) =>
      new Map(
        positions.update(star(count, under), "radial", { center: ["m"] })
          .positions,
      ),
  );
}

// With and without children, so that a phone has the row first and the one column from the start
test.each(
  VIEWS.flatMap(([name, seen]) => [0, 6].map((n) => [name, n, seen] as const)),
)(
  "in %s with %i children the picture turns once as the graph grows by one and one, and back only with far fewer nodes",
  (_, under, seen) => {
    const up = Array.from({ length: 29 }, (_, i) => i + 2);
    const counts = [...up, ...[...up].reverse().slice(1)];
    const over = changed(counts, seen, under).map(isOver);
    const turns = counts.filter((_, i) => i > 0 && over[i] !== over[i - 1]);
    expect(turns).toHaveLength(2);
    expect(turns[0] - turns[1]).toBeGreaterThanOrEqual(3);
  },
);

test.each(VIEWS)(
  "in %s a graph that grows from 3 nodes to 20 looks as if it was laid out with 20",
  (_, seen) => {
    const grown = changed([3, 20], seen)[1];
    const anew = placesOf(star(20), seen);
    const from = (places: Places) => {
      const { x, y } = places.get("m")!;
      return [...places].map(([id, place]) => [
        ...[id, Math.round(place.x - x), Math.round(place.y - y)],
      ]);
    };
    expect(from(grown)).toEqual(from(anew));
  },
);
