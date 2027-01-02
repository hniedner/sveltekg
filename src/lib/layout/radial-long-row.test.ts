// Where no type of edge is named, a few nodes stand in a row above the middle of the radial layout. More than the view has
// room for stand in the columns, as they do with their edges turned round.
import { expect, test } from "vitest";
import { ids } from "../../../test/radial-draws.ts";
import { wholeView } from "../../../test/whole-view.ts";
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
// As where a graph is drawn a little smaller: four parents push the columns so far out that names have no room there
const TIGHT: Seen = {
  ...{ ...seenIn(1000, 500), line: 16.8, letters: 0.85 },
  width: (text) => 7.7 * text.length,
};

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
    [12, 20, 24].map((count) => [count, name, seen] as const),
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

/** The same graph with one number of nodes after another: where they stand each time, and whether it is shown whole */
function changed(counts: readonly number[], seen: Seen, under = 0) {
  const positions = new Positions();
  positions.seen = () => seen;
  return counts.map((count) => {
    const { positions: places, fit } = positions.update(
      star(count, under),
      "radial",
      { center: ["m"] },
    );
    return { places: new Map(places), fit };
  });
}

// On a phone a row first becomes steps in one column, and more of them go below the middle
test.each([
  ["a wide view", 0, WIDE, 1],
  ["a wide view", 6, WIDE, 1],
  ["a view with room for one column", 6, TIGHT, 1],
  ["a phone's view", 0, PHONE, 2],
  ["a phone's view", 6, PHONE, 1],
])(
  "in %s with %i children the picture changes its form as the graph grows by one and one, and not back as it shrinks",
  (_, under, seen, turns) => {
    const up = Array.from({ length: 29 }, (_, i) => i + 2);
    const grown = changed([...up, ...[...up].reverse()], seen, under);
    const fits = grown.map(({ fit }) => fit).slice(1);
    expect(fits.slice(0, up.length - 1).filter(Boolean)).toHaveLength(turns);
    expect(fits.slice(up.length - 1)).not.toContain(true);
    expect(isOver(grown[up.length].places)).toBe(false);
  },
);

test.each([
  ["a wide view", 3, 20, 0, WIDE],
  ["a phone's view", 3, 20, 0, PHONE],
  ["a view that had room for one column", 4, 12, 18, TIGHT],
])(
  "in %s a graph whose middle leads to %i nodes and then to %i looks as if it was laid out anew",
  (_, few, many, under, seen) => {
    const grown = changed([few, many], seen, under)[1].places;
    const anew = placesOf(star(many, under), seen);
    const from = (places: Places) => {
      const { x, y } = places.get("m")!;
      return [...places].map(([id, place]) => [
        ...[id, Math.round(place.x - x), Math.round(place.y - y)],
      ]);
    };
    expect(from(grown)).toEqual(from(anew));
  },
);

const HIGH = seenIn(1200, 600);

test.each([
  [9, 40, HIGH],
  [9, 20, WIDE],
  [10, 60, seenIn(1440, 700)],
])(
  "%i over %i others stand in two columns where these have room only without the row",
  (over, under, seen) => {
    const places = placesOf(star(over, under), seen);
    expect([...places]).toEqual([
      ...placesOf(star(over, under), seen, { hierarchyTypes: [] }),
    ]);
    expect([...places.values()].some(({ x }) => x < 0)).toBe(true);
  },
);

test("a row that has grown between two columns until its names have no room stands in these", () => {
  const [before, after] = changed([2, 11], HIGH, 6).map(({ places }) => places);
  expect(isOver(before)).toBe(true);
  expect(isOver(after)).toBe(false);
});

test("as the row goes into the columns, what stood there keeps its side and its order, and the graph is shown whole", () => {
  const all = changed([3, 4, 20, 21], HIGH, 30);
  expect(all.slice(1).map(({ fit }) => fit)).toEqual([false, true, false]);
  const sides = all.map(({ places }) =>
    [-1, 1].map((side) =>
      ids("under", 30)
        .filter(
          (id) => Math.sign(places.get(id)!.x - places.get("m")!.x) === side,
        )
        .sort((a, b) => places.get(b)!.y - places.get(a)!.y),
    ),
  );
  expect(isOver(all[1].places)).toBe(true);
  expect(isOver(all[2].places)).toBe(false);
  expect(sides[2]).toEqual(sides[0]);
});

test("a few parents that leave no room for two columns stay above the middle in one, as long as that is no higher than the view", () => {
  const places = placesOf(star(4, 3), TIGHT);
  expect(isOver(places)).toBe(true);
  expect(new Set(heights(places, "over")).size).toBe(4);
  const high = [star(5, 40), { ...TIGHT, view: HIGH.view }] as const;
  expect([...placesOf(...high)]).toEqual([
    ...placesOf(...high, { hierarchyTypes: [] }),
  ]);
});

const namesOnPhone = (data: GraphData, options: LayoutOptions = {}) =>
  wholeView(data, {
    view: PHONE.view,
    layout: "radial",
    options: { center: ["m"], ...options },
  }).names();

test.each<[string, LayoutOptions]>([
  ["no type is named", {}],
  ["no type ranks", { hierarchyTypes: [] }],
  ["one of both types ranks", { hierarchyTypes: ["b"] }],
])(
  "on a phone neighbours joined both ways with the middle all show their names where %s",
  (_, options) => {
    const { nodes, edges } = star(12);
    const back = edges.map(({ source, target }) => ({
      ...{ source: target, target: source, type: "b" },
    }));
    const data = { nodes, edges: [...edges, ...back] };
    expect(namesOnPhone(data, options)).toHaveLength(13);
  },
);

test("what goes into the columns as a graph grows makes both sides even, and the others keep theirs", () => {
  const [before, after] = changed([3, 16], WIDE, 20);
  const sideOf = ({ places }: typeof before, id: string) =>
    Math.sign(places.get(id)!.x - places.get("m")!.x);
  const sides = [...ids("over", 16), ...ids("under", 20)].map((id) =>
    sideOf(after, id),
  );
  const more = sides.reduce((sum, side) => sum + side, 0);
  expect(Math.abs(more)).toBeLessThanOrEqual(2);
  for (const id of ids("under", 20))
    expect(sideOf(after, id)).toBe(sideOf(before, id));
});

test("on a phone what the middle leads to stays above it where all would be drawn smaller below it", () => {
  expect(namesOnPhone(star(11, 30))).toHaveLength(42);
});

test.each([
  [3, 16, 20, WIDE],
  [3, 20, 30, { ...WIDE, view: { width: 1200, height: 450 } }],
])(
  "the columns are no higher where %i nodes above the middle have grown to %i over %i others than laid out anew",
  (few, many, under, seen) => {
    const high = (places: Places) => {
      const all = [...places.values()].map(({ y }) => y);
      return Math.max(...all) - Math.min(...all);
    };
    const grown = changed([few, many], seen, under)[1].places;
    const row = 36;
    expect(high(grown)).toBeLessThan(
      high(placesOf(star(many, under), seen)) + row,
    );
  },
);

/** As `star`, with these kinds of edges away from the middle and towards it in turn, each with so many nodes */
const mixed = (over: Counts, under: Counts): GraphData => {
  const kinds = (counts: Counts, name: string) =>
    Object.entries(counts).flatMap(([type, count]) =>
      ids(`${name}-${type}`, count).map((id) => ({ id, type })),
    );
  const [up, down] = [kinds(over, "over"), kinds(under, "under")];
  return {
    nodes: [{ id: "m" }, ...up, ...down].map(({ id }) => ({
      ...{ id, label: id.padEnd(17, "x") },
    })),
    edges: [
      ...up.map(({ id, type }) => ({ source: "m", target: id, type })),
      ...down.map(({ id, type }) => ({ source: id, target: "m", type })),
    ],
  };
};
type Counts = Readonly<Record<string, number>>;

function grownFrom(all: readonly GraphData[], seen: Seen) {
  const positions = new Positions();
  positions.seen = () => seen;
  return all.map((data) => {
    const options = { center: ["m"] };
    const { positions: places, fit } = positions.update(
      ...([data, "radial", options] as const),
    );
    return { places: new Map(places), fit };
  });
}

/** From the top of each column down: the kinds of edges, and how far each node is from the one before */
const rowsOf = (places: Places) =>
  [...places]
    .filter(([id]) => id !== "m")
    .map(([id, { x, y }]) => ({ x, y, kind: id.replace(/\d+$/, "") }))
    .sort((a, b) => a.x - b.x || b.y - a.y)
    .map((row, i, all) => ({
      ...row,
      isFirst: row.x !== all[i - 1]?.x,
      isOther: row.kind !== all[i - 1]?.kind,
      apart: i > 0 ? all[i - 1].y - row.y : 0,
    }));

test("kinds of edges stay apart in the columns that a graph has grown into", () => {
  const [, { places }] = grownFrom(
    [mixed({ a: 1, b: 1, c: 1 }, {}), mixed({ a: 6, b: 6, c: 6 }, {})],
    seenIn(1200, 600),
  );
  const steps = rowsOf(places).filter((row) => row.isOther && !row.isFirst);
  expect(steps.length).toBeGreaterThan(0);
  const row = 36;
  for (const { apart } of steps) expect(apart).toBeGreaterThan(1.5 * row);
});

test("on a phone each kind of edges stays together as a graph grows into one column", () => {
  const [, { places }] = grownFrom(
    [mixed({ a: 1, b: 1 }, {}), mixed({ a: 14, b: 6 }, {})],
    PHONE,
  );
  expect(rowsOf(places).filter(({ isOther }) => isOther)).toHaveLength(2);
});

test("a graph of very many nodes on a phone keeps its order as it grows, and is not shown whole anew", () => {
  const grown = grownFrom(
    [15, 16, 17, 18].map((b) => mixed({ a: 12 }, { a: 16, b })),
    PHONE,
  );
  const orderOf = (places: Places) =>
    [...places].sort(([, a], [, b]) => b.y - a.y).map(([id]) => id);
  grown.slice(1).forEach(({ places, fit }, i) => {
    const last = grown[i].places;
    expect(fit).toBe(false);
    expect(orderOf(places).filter((id) => last.has(id))).toEqual(orderOf(last));
  });
});

test("one more of a few above the middle moves none of the nodes in the columns", () => {
  const [before, after] = changed([2, 3], seenIn(1200, 600), 20);
  expect(after.fit).toBe(false);
  for (const id of ids("under", 20))
    expect(after.places.get(id)).toEqual(before.places.get(id));
});
