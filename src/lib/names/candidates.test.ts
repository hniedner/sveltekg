// Finding the best free place of a name: it takes time in a large graph, and what was found out once, or need not be
// known, is not looked at again. Counted by what of the lines and nodes is looked at (under.ts).
import { expect, test } from "vitest";
import { firstFree, groundsOf } from "./candidates.ts";
import { Under, type Way } from "./under.ts";

const width = (of: string) => 6 * of.length;
const TEXT = { width, height: 16, cut: (of: string) => of, most: 200 };
const NODE = { size: 3, heads: 0, marked: false, leads: false };
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];

// Lines of another node from top to bottom, so many pixels left of the node: through the places at its left side
const walls = (...at: number[]): Way[] =>
  at.map((x) => ({ points: [x, -300, x, 300], from: 1, to: 1 }));

// The first of the places of a name at a side of its node, and what there is to see around it
function placeAt(side: string, ways: Way[]) {
  const nodes = [
    { x: 0, y: 0, size: 3 },
    { x: 900, y: 900, size: 3 },
  ];
  const under = new Under(nodes, ways, [], PHASES);
  const [place] = groundsOf({ ...NODE, label: "Heart" }, TEXT).filter(
    ({ spot }) => spot.side === side,
  );
  const asked = { under, index: 0, zoom: 1, close: 0 };
  return { under, place, asked };
}

test("once a place is found that no line runs under, the lines under the others are not counted", () => {
  const alone = placeAt("right", walls(-20));
  expect(firstFree(alone.asked, [alone.place])).toBe(alone.place);
  const both = placeAt("right", walls(-20));
  const other = placeAt("left", walls(-20)).place;
  expect(firstFree(both.asked, [both.place, other])).toBe(both.place);
  expect(both.under.looked).toBe(alone.under.looked);
});

test("a place that too many lines cross is not looked at again at the same zoom", () => {
  const { under, place, asked } = placeAt("left", walls(-12, -18, -24, -30));
  expect(firstFree(asked, [place])).toBeUndefined();
  const once = under.looked;
  expect(once).toBeGreaterThan(0);
  expect(firstFree(asked, [place])).toBeUndefined();
  expect(under.looked).toBe(once);
});

// 35 letters of six pixels: wider than a line may be, so it is tried on two
const LONG = "Carcinoma of the third duct grade 2";

test.each([
  ["a graph with a box", true, true],
  ["a graph without one", undefined, false],
])(
  "in %s a long name that stands on a ground is tried on one line too: %s",
  (_, onOne, isTried) => {
    const tried = groundsOf({ ...NODE, label: LONG, onOne }, TEXT);
    const counts = new Set(tried.map(({ spot }) => spot.lines.length));
    expect(counts.has(1)).toBe(isTried);
    // Only where no place for two lines is free
    expect(tried[0].spot.lines).toHaveLength(2);
  },
);
