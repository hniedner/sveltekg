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
  LINE,
  type Asked,
  type Picture,
  type Screen,
  WIDE,
} from "../../../test/radial-size-data.ts";

const SHORT = names(3);
const LONG = names(4, 40);

const lengths = (asked: Asked) =>
  new Map(round(asked).nodes.map(({ id, label }) => [id, 7 * label.length]));

const sideOf = (picture: Picture, side: number) =>
  [...picture.places.keys()].filter(
    (id) => Math.sign(at(picture, id).x) === side,
  );

// For each side: how far from the middle, in pixels, it has room for names, and how far its names reach in full
function sidesOf(picture: Picture, asked: Asked) {
  const full = lengths(asked);
  const { scale } = picture.sizes!;
  const out = (id: string) => Math.abs(at(picture, id).x) / scale;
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
      needs: Math.max(...own.map((id) => out(id) + full.get(id)!)),
      // Where the names of this side would end if each had a few letters only
      start: Math.max(...own.map((id) => out(id) + 4 * 7)),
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
    "families three deep and long names at the other",
    { kinds: [names(3, 30), names(2)], deep: [3, 0] },
    { width: 1100, height: 720 },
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
  "%s: the view is used up to a margin, each side having what the other does not need of its half",
  (_, asked, view) => {
    const picture = drawn(round(asked), view);
    const [left, right] = sidesOf(picture, asked);
    for (const [own, other] of [
      [left, right],
      [right, left],
    ]) {
      const used = own.room + Math.min(other.needs, view.width / 2);
      expect(used).toBeLessThanOrEqual(view.width);
      expect(used).toBeGreaterThan(0.9 * view.width);
    }
  },
);

test("names stop short of the view's edges, as far in a picture drawn smaller as in one at full size", () => {
  const margins = [720, 300].map((height) => {
    const asked = { kinds: [names(45), names(45)] };
    const picture = drawn(round(asked), { width: 1280, height });
    const [left, right] = sidesOf(picture, asked);
    return 1280 - left.room - right.needs;
  });
  expect(margins[0]).toBeGreaterThan(LINE);
  expect(margins[1]).toBeCloseTo(margins[0]);
});

test("beside families that need more than half the view, the other side's names keep to what is left", () => {
  const asked = { kinds: [SHORT, names(3, 40)], deep: [0, 3] };
  const view = { width: 800, height: 720 };
  const [left, right] = sidesOf(drawn(round(asked), view), asked);
  for (const [own, other] of [
    [left, right],
    [right, left],
  ])
    expect(own.room + other.start).toBeLessThanOrEqual(view.width);
});

// Each name with room for less than all of it
const cut = (picture: Picture, asked: Asked, view: Screen): string[] => {
  const labels = new Map(
    round(asked).nodes.map(({ id, label }) => [id, label]),
  );
  return [...picture.names!]
    .filter(([id]) => id !== "middle")
    .filter(([id, { width }]) => width < 7 * labels.get(id)!.length - 0.01)
    .map(([id]) => `${id} in ${view.width}`);
};

const ROOMY: [string, Asked, Screen][] = [
  ["long names at the left", { kinds: [SHORT, LONG] }, WIDE],
  [
    "long names at one side of a view that is not wide",
    { kinds: [names(4), names(4, 40)] },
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
    { width: 1200, height: 720 },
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
    { width: 1000, height: 1200 },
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
  expect(cut(picture, asked, view)).toEqual(["k0-24 in 1000"]);
});

test.each<[string, Asked]>([
  ["short names at both sides", { kinds: [SHORT, SHORT] }],
  ["long names at both sides", { kinds: [LONG, LONG] }],
  ["deep families at both sides", { kinds: [SHORT, SHORT], deep: [2, 2] }],
])("%s: the middle stands in the middle of the view", (_, asked) => {
  const picture = drawn(round(asked));
  const [left, right] = sidesOf(picture, asked).map((s) => s.room);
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
    if (id !== "middle") expect(width).toBeGreaterThan(4 * 7);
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

test.each<[string, Asked, Screen]>([
  ["a wide view", { kinds: [SHORT, SHORT], deep: [2, 2] }, WIDE],
  [
    "a wide view and one deep side",
    { kinds: [SHORT, SHORT], deep: [0, 2] },
    WIDE,
  ],
  [
    "long names that leave little",
    { kinds: [names(3, 20), names(3, 20)], deep: [3, 3] },
    { width: 1400, height: 720 },
  ],
])(
  "in %s the first columns stand near the middle and each further one the same step beyond",
  (_, asked, view) => {
    const picture = drawn(round(asked), view);
    const all = [-1, 1].map((side) => columns(picture, side));
    expect(all[0][0]).toBeCloseTo(all[1][0]);
    expect(all[0][0]).toBeLessThan(view.width / 4);
    const found = all.flatMap(steps);
    expect(Math.min(...found)).toBeGreaterThan(4 * LINE);
    for (const each of found) expect(each).toBeCloseTo(found[0]);
  },
);

const deepAt = (deep: number[], view: Screen) =>
  drawn(round({ kinds: [names(3, 20), names(3, 20)], deep }), view);

test("a side with nothing beyond its neighbours leaves the steps of the other more of the view", () => {
  const view = { width: 1100, height: 720 };
  const [one, both] = [deepAt([3, 0], view), deepAt([3, 3], view)];
  const step = (picture: Picture) =>
    [-1, 1].flatMap((side) => steps(columns(picture, side)))[0];
  expect(step(one)).toBeGreaterThan(step(both));
});

test("where the view has room to spare, a wider one puts the columns no further apart", () => {
  const [wide, wider] = [1600, 2000].map((width) =>
    columns(deepAt([2, 2], { width, height: 720 }), 1),
  );
  expect(wider).toEqual(wide);
});

test("where more ranks above than the view holds, the columns are as far apart on the screen as else", () => {
  const family = { kinds: [SHORT, SHORT], deep: [2, 2] };
  const [plain, high] = [family, { ...family, ranks: 30 }].map((asked) =>
    drawn(round(asked)),
  );
  const { scale } = high.sizes!;
  expect(scale).toBeGreaterThan(1);
  const [drawnSmaller, atFull] = [high, plain].map(
    (picture) => steps(columns(picture, 1))[0],
  );
  // To a tenth
  expect(Math.abs(drawnSmaller / scale / atFull - 1)).toBeLessThan(0.1);
});

test("columns that reach far up and down stand further from the middle than short ones", () => {
  const [short, tall] = [4, 24].map((count) =>
    drawn(round({ kinds: [names(count, 45), names(count, 45)] }), {
      width: 1300,
      height: 1200,
    }),
  );
  expect(tall.sizes!.isOne).toBe(false);
  expect(columns(tall, 1)[0]).toBeGreaterThan(columns(short, 1)[0]);
});

test("the first columns stand beyond all that ranks above the middle", () => {
  const picture = drawn(round({ kinds: [SHORT, SHORT], parents: 8 }));
  const out = Math.max(...above(picture).map(({ x }) => Math.abs(x)));
  for (const side of [-1, 1])
    expect(columns(picture, side)[0]).toBeGreaterThan(out);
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
