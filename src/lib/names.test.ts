// Which names show where all of a graph is seen, and closer: for nodes and lines whose places are given.
import { expect, test } from "vitest";
import { shorten } from "./label-text.ts";
import { Placing, type Name, type Standing } from "./names/place.ts";
import { offOf, spotAt } from "./names/spots.ts";
import type { Way } from "./names/under.ts";

const width = (of: string) => 6 * of.length;
const cut = (of: string, most: number) => shorten(of, width, most);
const TEXT = { width, height: 16, cut, most: 200 };
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];
const NODE = { size: 3, heads: 0, marked: false, leads: false };

const name = (label: string, x: number, y: number, more: Partial<Name> = {}) =>
  ({ label, x, y, ...NODE, ...more }) satisfies Name;

// A straight line that ends at none of the nodes
const line = (...points: number[]): Way => ({ points, from: 9, to: 9 });

/** Answers with the names that show at a zoom, where at 1 all of the graph is seen */
function named(names: readonly Name[], ways: readonly Way[] = []) {
  const far = Array.from({ length: 10 }, () => name("", 1e4, 1e4));
  const placing = new Placing(
    { names: [...names, ...far], ways, marks: [] },
    { far: 0.25, whole: 1, phases: PHASES },
    TEXT,
    { shows: () => true },
  );
  const all = new Map<number, Standing>();
  return (zoom: number) => {
    placing.to(zoom).forEach((spot, i) => all.set(i, spot));
    return [...all].filter(([, { from }]) => from <= zoom);
  };
}

// So close over and under a row that a name there has one line
const between = (...rows: number[]) =>
  rows.flatMap((y) => [y - 11, y + 11].map((at) => line(-200, at, 200, at)));

const saidIn = (shown: readonly [number, Standing][]) =>
  shown.map(([, { lines }]) => lines.join(" "));

const ROUND = [
  line(-200, 9, 200, 9),
  line(-200, -9, 200, -9),
  line(9, -200, 9, 200),
  line(-9, -200, -9, 200),
];
const over = { side: "above", lines: 1, width: 80 } as const;

test("with lines on all sides a node that others stand under is named over few of them, and a leaf waits", () => {
  const place = [0, 0] as const;
  const lead = name("Upper kind", ...place, { room: over, leads: true });
  const [[, spot]] = named([lead], ROUND)(1);
  expect(spot.ground).toBe(true);
  expect(named([{ ...lead, leads: false }], ROUND)(1)).toEqual([]);
});

test("a name over its node goes somewhat aside where a line runs at one side", () => {
  const at = name("Upper kind", 0, 0, { room: over });
  const [[, spot]] = named([at], [line(-25, -200, -25, 200)])(1);
  expect(spot.ground).toBe(false);
  expect(spot.x0 - spot.w / 2).toBeGreaterThan(-25);
  // Still over it
  expect(spot.x0 - spot.w / 2).toBeLessThan(0);
  expect(spot.y0).toBeGreaterThan(0);
});

const beside = (width: number) =>
  ({ side: "right", lines: 1, width, only: true }) as const;

test("in one column a node that is named in any case has its name over the rows that are too near, and others wait", () => {
  const under = name("Lower kind", 15, -6, { room: beside(200) });
  const top = name("Upper kind", 0, 0, { room: beside(200), marked: true });
  const both = new Map(named([top, under])(1));
  expect([...both.keys()].sort()).toEqual([0, 1]);
  const spot = both.get(0)!;
  expect(spot.y0 - spot.h / 2).toBeGreaterThan(-3);
  const waiting = named([{ ...top, marked: false }, under])(1);
  expect(waiting.map(([i]) => i)).toEqual([1]);
});

const TWINS = ["Blorption sodium", "Blorption potassium"];

test("two names are never cut to the same text, and close enough both are there in full", () => {
  const rooms = TWINS.map((label, i) =>
    name(label, 0, 30 * i, { room: beside(64) }),
  );
  // Beyond their rooms nothing is free but closer
  const wall = line(75, -200, 75, 200);
  const at = named(rooms, [wall, ...between(0, 30)]);
  expect(saidIn(at(1))).toEqual(["Blorption…"]);
  for (const zoom of [1.5, 2, 4]) {
    const said = saidIn(at(zoom));
    expect(new Set(said).size).toBe(said.length);
  }
  expect(saidIn(at(8)).sort()).toEqual([...TWINS].sort());
});

// Cut to "Blorption…" and to "Blorptio…"
test.each([64, 58])(
  "no name is cut to what another says in full, or all but its last letters: it waits until all of it has room (%i px)",
  (width) => {
    const short = name("Blorption", 0, 0, { room: beside(64) });
    const long = name(TWINS[0], 0, 40, { room: beside(width) });
    const wall = line(80, 20, 80, 60);
    const at = named([long, short], [wall, ...between(40)]);
    expect(saidIn(at(1))).toEqual(["Blorption"]);
    expect(saidIn(at(2)).sort()).toEqual(["Blorption", TWINS[0]].sort());
  },
);

test("a name may be cut by its own last letters", () => {
  const cut = name("Blorption", 0, 0, { room: beside(50) });
  const at = named([cut], [line(60, -200, 60, 200)]);
  expect(saidIn(at(1))).toEqual(["Blorpti…"]);
});

test("the picture gets no smaller for a name that waits: room is made for it as its layout has it", () => {
  const names = TWINS.map((label, i) =>
    name(label, 0, 30 * i, { room: beside(64) }),
  );
  const placing = new Placing(
    { names, ways: [], marks: [] },
    { far: 0.25, whole: 1, phases: PHASES },
    TEXT,
    { shows: () => true, isOpen: true },
  );
  const wide = [...placing.to(1).values()].map(({ w }) => w);
  expect(wide).toHaveLength(2);
  expect(Math.max(...wide)).toBeLessThanOrEqual(64);
});

test.each([1, 0.25])(
  "a name past the head of an arrow keeps clear of it where things have %f of their size",
  (share) => {
    const [size, head] = [10, 10];
    const block = { lines: ["Heart"], w: 40, h: 16 };
    const { dx } = offOf(spotAt("right", block, size, head), share);
    // The library draws no head shorter than half of that
    const drawn = size * share + Math.max(head / 2, head * share);
    expect(dx - block.w / 2 - drawn).toBeGreaterThanOrEqual(3);
  },
);

test("a name that its room would cut is there in full where more is free, on two lines too, but takes no other's room", () => {
  const room = beside(64);
  const wall = [line(75, -200, 75, 200)];
  const alone = named([name(TWINS[0], 0, 0, { room })], wall)(1);
  expect(alone.map(([, { lines }]) => lines)).toEqual([
    ["Blorption", "sodium"],
  ]);
  const rows = [name(TWINS[0], 0, 0, { room }), name("Heart", 0, 18, { room })];
  expect(saidIn(named(rows, wall)(1)).sort()).toEqual(["Heart", "Blorption…"]);
});
