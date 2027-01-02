// How high the two columns of the radial layout are and how high it stands above the middle: the rows use the height
// of the view, the middle is between them, and nodes that are close do not lie on each other.
import { expect, test } from "vitest";
import {
  above,
  at,
  beside,
  drawn,
  LINE,
  names,
  round,
  type Asked,
  type Picture,
  type Screen,
  WIDE,
} from "../../../test/radial-size-data.ts";
import { apartDots } from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";

const columns = (count: number, length?: number): Asked => ({
  kinds: [names(count, length), names(count, length)],
});

// The rows of the columns, from the top
const rows = (picture: Picture) =>
  [
    ...new Set(beside(picture).map(({ y }) => Math.round(y * 1000) / 1000)),
  ].sort((a, b) => b - a);

const rowOf = (picture: Picture) => rows(picture)[0] - rows(picture)[1];

const top = (picture: Picture) => rows(picture)[0] + rowOf(picture) / 2;
const bottom = (picture: Picture) =>
  rows(picture)[rows(picture).length - 1] - rowOf(picture) / 2;

// How far up what stands above the middle reaches, with its name
const crownTop = (picture: Picture) =>
  Math.max(...above(picture).map(({ y }) => y)) + LINE;

// The heights of the ranks over the middle, the nearest first
const ranksOf = (picture: Picture) =>
  [...new Set(above(picture).map(({ y }) => y))].sort((a, b) => a - b);

const between = (all: readonly number[]) =>
  all.slice(1).map((y, i) => y - all[i]);

test.each([1, 2, 5])(
  "with nothing above it and %i neighbours at each side, the middle is level with the middle of the columns",
  (count) => {
    const picture = drawn(round(columns(count)));
    expect(rows(picture).reduce((a, b) => a + b, 0)).toBeCloseTo(0);
  },
);

test("a single neighbour stands level with the middle", () => {
  const picture = drawn(round({ kinds: [names(1)] }));
  expect(at(picture, "k0-0").y).toBeCloseTo(0);
});

// The height of the columns, on the screen
const highOf = (picture: Picture) =>
  (top(picture) - bottom(picture)) / picture.sizes!.scale;

const inView = (count: number, height: number) =>
  drawn(round(columns(count)), { width: 1280, height });

test("a few neighbours are not spread over a taller view", () => {
  expect(rowOf(inView(4, 1440))).toBe(rowOf(inView(4, 720)));
});

test.each([
  [24, 720],
  [30, 900],
])(
  "%i neighbours at each side fill the height of a view %i high",
  (count, height) => {
    const high = highOf(inView(count, height));
    expect(high).toBeLessThan(height);
    expect(high).toBeGreaterThan(0.8 * height);
  },
);

test("rows are never closer than letters are high, however low the view", () => {
  expect(rowOf(inView(45, 400))).toBeGreaterThanOrEqual(0.75 * LINE);
});

// Between the two ranks over two neighbours, where the view has all the room
const roomyRank = () => {
  const [near, far] = ranksOf(
    drawn(round({ kinds: [names(1), names(1)], ranks: 2 })),
  );
  return far - near;
};

test.each([3, 8])(
  "%i ranks above two neighbours stand as far apart as two do, where the view has the room",
  (ranks) => {
    const picture = drawn(round({ kinds: [names(1), names(1)], ranks }));
    expect(ranksOf(picture)[0]).toBeGreaterThan(LINE);
    for (const apart of between(ranksOf(picture)))
      expect(apart).toBeCloseTo(roomyRank());
  },
);

test.each<[number, number]>([
  [30, 8],
  [24, 8],
])(
  "beside %i neighbours a side and %i ranks above, the columns reach about as high as the ranks",
  (count, ranks) => {
    const picture = drawn(round({ ...columns(count), ranks }), {
      width: 1280,
      height: 900,
    });
    const over = Math.max(...above(picture).map(({ y }) => y));
    expect(Math.abs(rows(picture)[0] - over)).toBeLessThanOrEqual(LINE);
    for (const apart of between(ranksOf(picture)))
      expect(apart).toBeCloseTo(roomyRank());
  },
);

test.each<[string, number, number]>([
  ["few neighbours", 2, 14],
  ["some neighbours", 10, 12],
  ["many neighbours", 15, 14],
])(
  "beside %s, many ranks above take the height that the view has left, at full size",
  (_, count, ranks) => {
    const picture = drawn(round({ ...columns(count), ranks }));
    expect(picture.sizes!.scale).toBe(1);
    const high = crownTop(picture) - bottom(picture);
    expect(high).toBeLessThan(WIDE.height);
    expect(high).toBeGreaterThan(0.8 * WIDE.height);
    expect(bottom(picture)).toBeLessThan(0);
  },
);

test("however much ranks above the middle, neighbours still stand below it", () => {
  const picture = drawn(round({ ...columns(10), ranks: 20 }));
  expect(bottom(picture)).toBeLessThan(-LINE);
});

test.each([30, 35])(
  "%i ranks above, more than the view holds, stand evenly and closer, in a picture drawn just so much smaller",
  (ranks) => {
    const many = (count: number) =>
      drawn(round({ ...columns(2), ranks: count }));
    const filled = (picture: Picture) =>
      (crownTop(picture) - bottom(picture)) / picture.sizes!.scale;
    const picture = many(ranks);
    const apart = between(ranksOf(picture));
    for (const each of apart) expect(each).toBeCloseTo(apart[0]);
    expect(apart[0]).toBeLessThan(roomyRank());
    expect(apart[0]).toBeGreaterThan(LINE);
    expect(picture.sizes!.scale).toBeGreaterThan(1);
    // As much of the view as ranks that it holds at full size take
    expect(filled(picture)).toBeCloseTo(filled(many(14)));
  },
);

test("a graph of two nodes in a low view is drawn at full size", () => {
  const picture = drawn(round({ kinds: [names(1)] }), {
    width: 1280,
    height: 140,
  });
  expect(picture.sizes!.scale).toBe(1);
});

const seenIn = (asked: Asked, view: Screen) =>
  wholeView(round(asked), {
    view,
    layout: "radial",
    options: { center: ["middle"], hierarchyTypes: ["is_a"] },
  });

test.each<[string, Asked, Screen]>([
  ["rows closer than lines", columns(45), { width: 1280, height: 300 }],
  ["many rows in one column", columns(30, 60), { width: 390, height: 360 }],
  ["many parents side by side", { ...columns(3), parents: 24 }, WIDE],
  [
    "many parents over long columns at one side",
    { kinds: [names(20), names(2)], parents: 14 },
    WIDE,
  ],
])("%s: no dot lies on another", (_, asked, view) => {
  expect(apartDots(seenIn(asked, view).dots())).toEqual([]);
});

// Rows closer than lines: in two columns, and in one, where two have no room for the names
const CLOSE: [string, Screen, Asked, boolean][] = [
  ["two columns", { width: 1280, height: 300 }, columns(45), false],
  ["one column", { width: 390, height: 360 }, columns(30, 60), true],
];

test("with room to spare, too, nodes are drawn as large as a row between them allows", () => {
  const picture = drawn(round(columns(4)));
  const [first, second] = [at(picture, "k1-0"), at(picture, "k1-1")];
  expect(picture.apart).toBeGreaterThanOrEqual(Math.abs(first.y - second.y));
});

test.each(CLOSE)(
  "in %s with close rows, nodes are drawn as large as a row between them allows",
  (_, view, asked, isOne) => {
    const picture = drawn(round(asked), view);
    const [first, second] = [at(picture, "k1-0"), at(picture, "k1-1")];
    expect(picture.sizes!.isOne).toBe(isOne);
    expect(picture.apart).toBeGreaterThanOrEqual(Math.abs(first.y - second.y));
  },
);

test.each(CLOSE)(
  "in %s with close rows, one node stands well aside of the next",
  (_, view, asked, isOne) => {
    const picture = drawn(round(asked), view);
    const column = beside(picture)
      .filter(({ x }) => x > 0)
      .sort((a, b) => b.y - a.y);
    expect(picture.sizes!.isOne).toBe(isOne);
    const row = column[0].y - column[1].y;
    for (let i = 1; i < column.length; i += 1) {
      // But where the next kind begins
      if (column[i - 1].y - column[i].y > 1.5 * row) continue;
      const aside = Math.abs(column[i].x - column[i - 1].x);
      expect(aside).toBeGreaterThanOrEqual(row / 2);
    }
  },
);

// A column below the middle, at the right of it
const NARROW = { width: 390, height: 720 };
const lines = (picture: Picture) => picture.names!.get("k0-1")!.lines;

test.each([
  [4, 2],
  [9, 1],
  [40, 1],
])(
  "in one column with %i neighbours of each kind a name has %i lines: as many as the rows have room for",
  (count, written) => {
    const picture = drawn(
      round({ kinds: [names(count, 40), names(count, 40)] }),
      NARROW,
    );
    expect(picture.sizes!.isOne).toBe(true);
    expect(lines(picture)).toBe(written);
  },
);

test("in one column with rows closer than two lines of a tiny view a name has one line", () => {
  const picture = drawn(round(columns(30, 60)), { width: 390, height: 360 });
  expect(picture.sizes!.isOne).toBe(true);
  expect(lines(picture)).toBe(1);
});

test.each([
  [9, 390, 720],
  [20, 500, 900],
])(
  "one column of %i neighbours a kind fills most of a view %i by %i and stays inside it",
  (count, width, height) => {
    const picture = drawn(round(columns(count, 40)), { width, height });
    expect(picture.sizes!.isOne).toBe(true);
    expect(highOf(picture)).toBeLessThan(height);
    expect(highOf(picture)).toBeGreaterThan(0.7 * height);
  },
);

// Nothing is left of it beside the margins
test("in a view that is 80 high all nodes have a place, as in one a little lower", () => {
  const places = beside(inView(3, 80));
  expect(places).toHaveLength(6);
  expect(places).toEqual(beside(inView(3, 79)));
});
