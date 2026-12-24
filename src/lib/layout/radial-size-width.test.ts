// How wide the two columns of the radial layout are: all the view is used, both sides get what their names need, and
// what hangs on a neighbour stands beyond it.
import { expect, test } from "vitest";
import {
  above,
  at,
  beside,
  drawn,
  names,
  round,
  type Asked,
  type Picture,
  type Screen,
  WIDE,
} from "../../../test/radial-size-data.ts";

// Between a node, with its name, and the edge of the view
const EDGE = 24;
const SHORT = names(3);
const LONG = names(4, 40);

// The size of a pixel, in units of the layout: larger than one where the view cannot hold the rows
const pixel = (picture: Picture, height: number) => {
  const rows = beside(picture).map(({ y }) => y);
  const sorted = [...new Set(rows)].sort((a, b) => b - a);
  const row = sorted[0] - sorted[1];
  const all = sorted[0] - sorted[sorted.length - 1] + row;
  return Math.max(1, all / (height - 80));
};

const lengths = (asked: Asked) =>
  new Map(round(asked).nodes.map(({ id, label }) => [id, 7 * label.length]));

const sideOf = (picture: Picture, side: number) =>
  [...picture.places.keys()].filter(
    (id) => Math.sign(at(picture, id).x) === side,
  );

// For each side: how far from the middle, in pixels, it has room for names, and how far it needs room where they are
// cut to `widest`
function sidesOf(picture: Picture, asked: Asked, unit: number) {
  const full = lengths(asked);
  const out = (id: string) => Math.abs(at(picture, id).x) / unit;
  return [-1, 1].map((side) => {
    const own = sideOf(picture, side).filter((id) => /^k/.test(id));
    return {
      // All end at one place, but those that reach past it for the start of a name
      room: Math.min(
        ...own.flatMap((id) => {
          const room = picture.names!.get(id);
          return room ? [out(id) + room.width] : [];
        }),
      ),
      needs: (widest: number) =>
        Math.max(...own.map((id) => out(id) + Math.min(widest, full.get(id)!))),
    };
  });
}

const GRAPHS: [string, Asked, Screen][] = [
  ["short names", { kinds: [SHORT, SHORT] }, WIDE],
  ["long names at the left", { kinds: [SHORT, LONG] }, WIDE],
  ["long names at the right", { kinds: [LONG, SHORT] }, WIDE],
  [
    "long names at both sides of a narrower view",
    { kinds: [names(4, 45), names(4, 45)] },
    { width: 1100, height: 720 },
  ],
  [
    "families three deep at one side",
    { kinds: [SHORT, SHORT], deep: [0, 3] },
    WIDE,
  ],
  [
    "families three deep and long names at the other",
    { kinds: [names(3, 30), SHORT], deep: [3, 0] },
    { width: 1100, height: 720 },
  ],
  [
    "deep families at one side of a small view",
    { kinds: [SHORT, names(3, 40)], deep: [0, 3] },
    { width: 800, height: 720 },
  ],
  [
    "a deep family at the side with few rows",
    { kinds: [names(6, 45), names(2)], deep: [0, 3] },
    { width: 800, height: 720 },
  ],
  [
    "many parents over families two deep",
    { kinds: [SHORT, SHORT], deep: [2, 2], parents: 6 },
    WIDE,
  ],
  [
    "more rows than the view holds",
    { kinds: [names(45), names(45)] },
    { width: 1280, height: 300 },
  ],
];

test.each(GRAPHS)(
  "%s: a side has half the view for its names, and what the other does not need of its own half",
  (_, asked, view) => {
    const picture = drawn(round(asked), view);
    const [left, right] = sidesOf(picture, asked, pixel(picture, view.height));
    const whole = view.width - 2 * EDGE;
    for (const [own, other] of [
      [left, right],
      [right, left],
    ]) {
      const wanted = Math.max(whole / 2, whole - other.needs(320));
      const share = Math.min(wanted, whole - other.needs(70));
      // But never less than the start of its own names needs
      expect(own.room).toBeCloseTo(Math.max(own.needs(70), share), 0);
    }
  },
);

// Each name with room for less than all of it, up to the longest that a column gives room for
const cut = (picture: Picture, asked: Asked, view: Screen): string[] => {
  const labels = new Map(
    round(asked).nodes.map(({ id, label }) => [id, label]),
  );
  return [...picture.names!]
    .filter(([id]) => id !== "middle")
    .filter(
      ([id, { width }]) =>
        width < Math.min(320, 7 * labels.get(id)!.length) - 0.01,
    )
    .map(([id]) => `${id} in ${view.width}`);
};

const ROOMY: [string, Asked, Screen][] = [
  ["long names at the left", { kinds: [SHORT, LONG] }, WIDE],
  [
    "long names at one side of a view that is not wide",
    { kinds: [SHORT, names(4, 40)] },
    { width: 900, height: 720 },
  ],
  ["long names at the right", { kinds: [names(4, 40), SHORT] }, WIDE],
  ["long names at both sides", { kinds: [names(4, 45), names(4, 45)] }, WIDE],
  [
    "names longer at one side than half the view holds",
    { kinds: [names(4, 45), names(4, 14)] },
    { width: 900, height: 720 },
  ],
  [
    "long names at the ends of deep families at one side",
    { kinds: [names(3, 30), SHORT], deep: [3, 0] },
    { width: 1100, height: 720 },
  ],
  [
    "long names at the ends of deep families at both sides",
    { kinds: [names(3, 20), names(3, 20)], deep: [3, 3] },
    { width: 1400, height: 720 },
  ],
  [
    "deep families under many parents",
    { kinds: [names(3, 20), names(3, 20)], deep: [2, 2], parents: 8 },
    { width: 1150, height: 720 },
  ],
  [
    "one name far longer than the twenty-five beside it",
    { kinds: [[...names(24), 100, 8], names(26, 40)] },
    { width: 900, height: 1200 },
  ],
];

test.each(ROOMY.slice(0, -1))(
  "%s: every name has room for all of it",
  (_, asked, view) => {
    const picture = drawn(round(asked), view);
    expect(cut(picture, asked, view)).toEqual([]);
  },
);

test("one name far longer than all beside it takes no room from the other names", () => {
  const [, asked, view] = ROOMY[ROOMY.length - 1];
  const picture = drawn(round(asked), view);
  expect(cut(picture, asked, view)).toEqual(["k0-24 in 900"]);
});

test.each<[string, Asked]>([
  ["short names at both sides", { kinds: [SHORT, SHORT] }],
  ["long names at both sides", { kinds: [LONG, LONG] }],
  ["deep families at both sides", { kinds: [SHORT, SHORT], deep: [2, 2] }],
])("%s: the middle stands in the middle of the view", (_, asked) => {
  const picture = drawn(round(asked));
  const [left, right] = sidesOf(picture, asked, 1).map((s) => s.room);
  expect(right).toBeCloseTo(left);
});

test.each<[string, Asked, Screen]>([
  [
    "deep families with long names at one side only",
    { kinds: [names(3, 40), SHORT], deep: [3, 0] },
    { width: 900, height: 720 },
  ],
  [
    "deep families at one side of a small view",
    { kinds: [SHORT, SHORT], deep: [0, 3] },
    { width: 800, height: 720 },
  ],
])("%s: each side keeps room for the start of a name", (_, asked, view) => {
  const picture = drawn(round(asked), view);
  expect(picture.sizes!.isOne).toBe(false);
  for (const [id, { width }] of picture.names!)
    if (id !== "middle") expect(width).toBeGreaterThanOrEqual(70);
});

// The distances from the middle at which the columns of one side stand
const columns = (picture: Picture, side: number): number[] =>
  [
    ...new Set(
      beside(picture)
        .filter(({ x }) => Math.sign(x) === side)
        .map(({ x }) => Math.abs(x)),
    ),
  ].sort((a, b) => a - b);

const steps = (all: readonly number[]) =>
  all.slice(1).map((x, i) => x - all[i]);

test.each<[string, Asked, Screen, number]>([
  ["a wide view", { kinds: [SHORT, SHORT], deep: [2, 2] }, WIDE, 200],
  [
    "a wide view and one deep side",
    { kinds: [SHORT, SHORT], deep: [0, 2] },
    WIDE,
    200,
  ],
  [
    "long names that leave no more",
    { kinds: [names(3, 20), names(3, 20)], deep: [3, 3] },
    { width: 1400, height: 720 },
    (1400 - 2 * EDGE - 2 * 140 - 2 * 150) / 6,
  ],
  [
    "long names and one deep side",
    { kinds: [names(3, 20), names(3, 20)], deep: [3, 0] },
    { width: 1100, height: 720 },
    (1100 - 2 * EDGE - 2 * 140 - 2 * 150) / 3,
  ],
])(
  "in %s the first columns stand near the middle and each further one the same step beyond",
  (_, asked, view, step) => {
    const picture = drawn(round(asked), view);
    for (const side of [-1, 1]) {
      const own = columns(picture, side);
      expect(own[0]).toBeCloseTo(150);
      for (const each of steps(own)) expect(each).toBeCloseTo(step);
    }
  },
);

test("where more ranks above than the view holds, the columns stand further apart in a picture drawn smaller", () => {
  const picture = drawn(
    round({ kinds: [SHORT, SHORT], deep: [2, 2], ranks: 30 }),
  );
  const { scale } = picture.sizes!;
  expect(scale).toBeGreaterThan(1);
  for (const each of steps(columns(picture, 1)))
    expect(each).toBeCloseTo(200 * scale);
});

test("columns that reach far up and down stand further from a middle that their names leave no room", () => {
  const picture = drawn(round({ kinds: [names(24, 45), names(24, 45)] }), {
    width: 1300,
    height: 1200,
  });
  const top = Math.max(...beside(picture).map(({ y }) => y));
  expect(columns(picture, 1)[0]).toBeGreaterThanOrEqual(top / 2);
  expect(picture.sizes!.isOne).toBe(false);
});

test("the first columns stand beyond all that ranks above the middle", () => {
  const picture = drawn(round({ kinds: [SHORT, SHORT], parents: 8 }));
  const out = Math.max(...above(picture).map(({ x }) => Math.abs(x)));
  for (const side of [-1, 1])
    expect(columns(picture, side)[0]).toBeGreaterThan(out + 60);
});

// Ten neighbours, so many of them with names that two columns would cut
const crowdOf = (long: number) =>
  round({ kinds: [[...names(long, 60), ...names(10 - long, 4)]] });

test.each([
  [7, "two columns", 2],
  [8, "one column", 1],
])(
  "where two columns would cut %i of ten names, the neighbours stand in %s",
  (long, _, sides) => {
    const picture = drawn(crowdOf(long), { width: 640, height: 720 });
    expect(new Set(beside(picture).map(({ x }) => x < 0)).size).toBe(sides);
  },
);

test("names over and under the nodes that others hang on need little room beside the middle", () => {
  const picture = drawn(
    round({ kinds: [names(1, 30), names(1, 30)], deep: [1, 1] }),
    { width: 760, height: 720 },
  );
  expect(picture.sizes!.isOne).toBe(false);
});
