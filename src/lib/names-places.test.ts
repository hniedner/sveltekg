// The places that a name may take, in what order they are tried, and which of them count as the one it had.
import { expect, test } from "vitest";
import { shorten } from "./label-text.ts";
import type { NameRoom } from "./layout/drawn.ts";
import {
  boxAt,
  candidatesOf,
  isLike,
  pillsOf,
  PILL,
  placeBefore,
  wholesOf,
  withPills,
  type Candidate,
  type Named,
} from "./names/candidates.ts";
import { spotAt, blockOf, foldsOf, type Side } from "./names/spots.ts";
import { Under, type Way } from "./names/under.ts";

const width = (of: string) => 6 * of.length;
const cut = (of: string, most: number) => shorten(of, width, most);
const TEXT = { width, height: 16, cut, most: 200 };
const NODE: Named = {
  label: "Upper kind",
  size: 10,
  heads: 0,
  marked: false,
  leads: false,
};
// Arrows end at it
const HEADED = { ...NODE, heads: 8 };
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];

// The node at 0, 0 with a line of its own to each of these places
function under(...to: [number, number][]) {
  const nodes = [[0, 0], ...to].map(([x, y]) => ({ x, y, size: 10 }));
  const ways: Way[] = to.map(([x, y], i) => ({
    points: [0, 0, x, y],
    from: 0,
    to: i + 1,
  }));
  return new Under(nodes, ways, [], PHASES);
}

const sidesOf = (all: readonly Candidate[]) =>
  new Set(all.map(({ spot }) => spot.side));

test.each([
  [
    "a place for a name",
    (at: Under) => candidatesOf(HEADED, 0, at, TEXT, true),
  ],
  ["a place on a pill", (at: Under) => pillsOf(HEADED, 0, at, TEXT)],
])(
  "no line of its own runs through %s of a node, unless the name stands past it",
  (_, placesOf) => {
    const near = placesOf(under([500, 0])).filter(
      ({ look }) => look.beyond === 0 && look.most < Infinity,
    );
    expect(sidesOf(near)).not.toContain("right");
    expect(sidesOf(near)).toContain("left");
  },
);

test("past the heads of arrows a name stands straight at a side, rather on two lines than on one long one", () => {
  const long = { ...HEADED, label: "Upper kind of thing" };
  const past = pillsOf(long, 0, under(), TEXT).filter(
    ({ look }) => look.beyond > 0,
  );
  expect([...sidesOf(past)]).toEqual(["right", "left", "below", "above"]);
  const lines = past.map(({ spot }) => spot.lines.length);
  expect(lines.slice(0, 2)).toEqual([2, 1]);
});

test("in one column a name on a pill stands where its room is, and nothing is free between it and others", () => {
  const room: NameRoom = { side: "right", lines: 1, width: 90, only: true };
  const pills = pillsOf({ ...NODE, room }, 0, under(), TEXT);
  expect([...sidesOf(pills)]).toEqual(["right"]);
  expect(pills.map(({ look }) => look.near)).toEqual([true]);
  expect(pills[0].look.most).toBeGreaterThan(0);
});

const one = (heads: boolean, most: number): Candidate => ({
  spot: spotAt("right", blockOf(["Name"], TEXT), 10),
  look: { heads, beyond: 0, most },
  promised: false,
  ...{ free: Infinity, taken: 0, cut: 0 },
});

test("pills come before the places over arrow heads and over more lines than a pill, and after all others", () => {
  const [clear, few, many, over] = [
    one(true, 0),
    one(true, PILL),
    one(true, Infinity),
    one(false, 0),
  ];
  const pill = one(true, PILL);
  const all = [clear, many, few, over];
  expect(withPills(all, [pill])).toEqual([clear, few, pill, many, over]);
  expect(withPills(all, [pill]).indexOf(pill)).toBe(2);
  expect(withPills(all, [])).toEqual(all);
});

const spot = (lines: string[], side: Side = "right", size = 10) =>
  spotAt(side, blockOf(lines, TEXT), size);

test.each([
  ["the same", spot(["Name"]), true],
  ["another side", spot(["Name"], "left"), false],
  ["other words", spot(["Mane"]), false],
  [
    "another distance, as of a node of another size",
    spot(["Name"], "right", 20),
    false,
  ],
  ["another height", spot(["Name"], "right up"), false],
])("a place counts as the one that a name had: %s, %s", (_, before, same) => {
  expect(isLike({ ...one(true, 0), spot: spot(["Name"]) }, before)).toBe(same);
});

test("over its node and somewhat aside of there are two places", () => {
  const there = { ...one(true, 0), spot: spot(["Name"], "above") };
  expect(isLike(there, spot(["Name"], "above right"))).toBe(false);
});

test.each<[string, Side, number, number]>([
  ["right of its node, a little higher", "right", 0, 1],
  ["right of its node, a little further", "right", 1, 0],
])("a place %s is not the one that it had", (_, side, x1, y1) => {
  const before = spot(["Name"], side);
  const moved = { ...before, x1: before.x1 + x1, y1: before.y1 + y1 };
  expect(isLike({ ...one(true, 0), spot: moved }, before)).toBe(false);
});

const LABEL = "one two three four five six seven eight nine ten";

test("all of a name that is cut may stand on more than three lines where it has no other room, but only late", () => {
  const cutSpot = spot(["one two…"]);
  const narrow = { ...TEXT, most: 70 };
  const all = wholesOf(
    { ...NODE, label: LABEL },
    { ...one(true, 0), spot: cutSpot },
    foldsOf(LABEL, narrow),
    7,
  );
  const lines = all.map((it) => [it.spot.lines.length, it.taken]);
  expect(lines).toContainEqual([3, 0]);
  expect(lines).toContainEqual([5, 7]);
});

test("a name that was cut finds its place again among those at its side, and nowhere else", () => {
  const name = { ...NODE, label: LABEL };
  const at = (side: Side, lines: string[]): Candidate => ({
    ...one(true, 0),
    spot: spot(lines, side),
  });
  const candidates = [at("right", ["one two…"]), at("left", ["one two…"])];
  const before = spot(["one two three four five", "six seven eight nine ten"]);
  const found = placeBefore(name, candidates, before, TEXT);
  expect(found.map((it) => [it.spot.side, it.spot.lines])).toEqual([
    ["right", before.lines],
  ]);
  // A place that says all of it is no start for another way to write it
  const whole = [at("right", [LABEL])];
  expect(placeBefore(name, whole, before, TEXT)).toEqual([]);
});

test.each([
  ["a row that the layout has left room for takes a little less", 1, true, 0.9],
  ["a row anywhere takes its height", 1, false, 1],
  ["two lines take more than their height, also where promised", 2, true, 1.05],
])("%s", (_, count, promised, share) => {
  const lines = Array.from({ length: count }, () => "Name");
  const candidate = { ...one(true, 0), spot: spot(lines), promised };
  const { h } = boxAt({ x: 0, y: 0 }, candidate);
  if (share < 1) expect(h).toBeLessThan(candidate.spot.h);
  else if (share > 1) expect(h).toBeGreaterThan(candidate.spot.h);
  else expect(h).toBe(candidate.spot.h);
});

test("a name that was broken elsewhere finds no place", () => {
  const candidate = { ...one(true, 0), spot: spot(["one two…"]) };
  const before = spot(["one two", "three four five six seven eight nine ten"]);
  const name = { ...NODE, label: LABEL };
  expect(placeBefore(name, [candidate], before, TEXT)).toEqual([]);
});
