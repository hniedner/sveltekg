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
import { apartDots, runThrough } from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";

// Left free above and below, together
const FREE = 80;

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
    expect(top(picture) === -bottom(picture) || count === 1).toBe(true);
    expect(rows(picture).reduce((a, b) => a + b, 0)).toBeCloseTo(0);
  },
);

test("a single neighbour stands level with the middle", () => {
  const picture = drawn(round({ kinds: [names(1)] }));
  expect(at(picture, "k0-0").y).toBeCloseTo(0);
});

test.each([
  [4, 720, 36],
  [24, 720, (720 - FREE) / 24],
  [40, 560, 0.875 * LINE],
])(
  "%i neighbours at each side of a view %i high stand in rows %f apart",
  (count, height, row) => {
    const picture = drawn(round(columns(count)), { width: 1280, height });
    expect(rowOf(picture)).toBeCloseTo(row);
  },
);

test.each([2, 3, 8])(
  "%i ranks above two neighbours stand as far apart as two do, where the view has the room",
  (ranks) => {
    const picture = drawn(round({ kinds: [names(1), names(1)], ranks }));
    expect(ranksOf(picture)[0]).toBeCloseTo(64);
    for (const apart of between(ranksOf(picture)))
      expect(apart).toBeCloseTo(60);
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
      expect(apart).toBeCloseTo(60);
  },
);

test.each<[string, number, number]>([
  ["few neighbours", 2, 14],
  ["some neighbours", 10, 12],
  ["many neighbours", 15, 14],
])(
  "beside %s, many ranks above take all the height that the view has left",
  (_, count, ranks) => {
    const picture = drawn(round({ ...columns(count), ranks }));
    expect(crownTop(picture) - bottom(picture)).toBeCloseTo(WIDE.height - FREE);
    expect(bottom(picture)).toBeLessThan(0);
  },
);

test("however much ranks above the middle, a tenth of the columns' height is below it", () => {
  const picture = drawn(round({ ...columns(10), ranks: 20 }));
  expect(-bottom(picture)).toBeCloseTo(0.1 * (top(picture) - bottom(picture)));
});

test.each([30, 38])(
  "%i ranks above, more than the view holds, stand close and make the picture just so much smaller",
  (ranks) => {
    const picture = drawn(round({ ...columns(2), ranks }));
    for (const apart of between(ranksOf(picture)))
      expect(apart).toBeCloseTo(28);
    const high = crownTop(picture) - bottom(picture);
    expect(picture.sizes!.scale).toBeCloseTo(high / (WIDE.height - FREE));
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
    options: { center: ["middle"] },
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

test.each<[string, Asked, Screen]>([
  ["many parents side by side", { ...columns(3), parents: 24 }, WIDE],
  [
    "many parents over few neighbours in a narrow view",
    { ...columns(2), parents: 16 },
    { width: 820, height: 560 },
  ],
  [
    "many parents over long columns at one side",
    { kinds: [names(20), names(2)], parents: 14 },
    WIDE,
  ],
])("%s: no line runs through a dot", (_, asked, view) => {
  const seen = seenIn(asked, view);
  expect(runThrough(seen.lines(), seen.dots())).toEqual([]);
});

// Rows closer than lines: in two columns, and in one, where two have no room for the names
const CLOSE: [string, Screen, Asked, boolean][] = [
  ["two columns", { width: 1280, height: 300 }, columns(45), false],
  ["one column", { width: 390, height: 360 }, columns(30, 60), true],
];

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
  "in %s with close rows, one node stands a row or more aside of the next",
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
      expect(aside).toBeGreaterThanOrEqual(row - 0.01);
    }
  },
);

// A column below the middle, at the right of it
const NARROW = { width: 390, height: 720 };
const lines = (picture: Picture) => picture.names!.get("k0-1")!.lines;

test.each([
  [4, 2],
  [7, 1],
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
  "one column of %i neighbours a kind fills a view %i by %i from below the buttons on",
  (count, width, height) => {
    const picture = drawn(round(columns(count, 40)), { width, height });
    const high = (top(picture) - bottom(picture)) / picture.sizes!.scale;
    expect(picture.sizes!.isOne).toBe(true);
    expect(high).toBeLessThanOrEqual(height - 130);
    expect(high).toBeGreaterThanOrEqual(height - 190);
  },
);
