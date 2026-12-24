// Which of its places a name takes: by what lies under each, the nodes, the lines and the heads of arrows.
import { expect, test } from "vitest";
import type { NameRoom } from "./layout/drawn.ts";
import {
  candidatesOf,
  firstFree,
  freeSpots,
  type Candidate,
  type Named,
} from "./names/candidates.ts";
import { blockOf, spotAt, type Side } from "./names/spots.ts";
import { Under, type Mark, type Way } from "./names/under.ts";

const width = (of: string) => 6 * of.length;
const TEXT = { width, height: 16, cut: (of: string) => of, most: 200 };
const NODE: Named = {
  label: "Upper kind",
  size: 10,
  heads: 0,
  marked: false,
  leads: false,
};
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];

type Line = readonly [number, number, number, number];

// The node at 0, 0, one far away, lines that are of neither, and lines of its own towards these places
function under(
  lines: readonly Line[] = [],
  own: [number, number][] = [],
  marks: readonly Mark[] = [],
  others: [number, number][] = [],
) {
  const nodes = [[0, 0], [1e4, 1e4], ...own, ...others].map(([x, y]) => ({
    ...{ x, y, size: 10 },
  }));
  const ways: Way[] = lines.map((points) => ({ points, from: 1, to: 1 }));
  own.forEach(([x, y], i) =>
    ways.push({ points: [0, 0, x, y], from: 0, to: i + 2 }),
  );
  return new Under(nodes, ways, marks, PHASES);
}

const asked = (at: Under, close = 0) => ({
  ...{ under: at, index: 0, zoom: 1, close },
});

const taken = (name: Named, at: Under) =>
  firstFree(asked(at), candidatesOf(name, 0, at, TEXT, true));

const place = (side: Side, most: number): Candidate => ({
  spot: spotAt(side, blockOf(["Name"], TEXT), 10),
  look: { heads: true, beyond: 0, most },
  promised: false,
  ...{ free: Infinity, taken: 0, cut: 0 },
});

// Three lines that run through all that is right of the node
const THREE: Line[] = [20, 26, 32].map((x) => [x, -100, x, 100]);

test.each([
  ["a place that is to be clear takes no line, however close", 0, 5, false],
  ["one that may cross two lines takes no third", 2, 0, false],
  ["but it does where the view is close enough to read it so", 2, 5, true],
])("%s", (_, most, close, isTaken) => {
  const found = firstFree(asked(under(THREE), close), [place("right", most)]);
  expect(found !== undefined).toBe(isTaken);
});

test("a place takes a name again at the same zoom, as when it made way and comes back", () => {
  const at = asked(under(THREE.slice(1)));
  const places = [place("right", 2)];
  expect(firstFree(at, places)).toBe(places[0]);
  expect(firstFree(at, places)).toBe(places[0]);
});

test("where no place of one kind is free, those of the next are tried", () => {
  const [clear, over] = [place("right", 0), place("right", 8)];
  expect(firstFree(asked(under(THREE)), [clear, over])).toBe(over);
});

const room = (side: NameRoom["side"], only = false): NameRoom => ({
  ...{ side, only },
  lines: 1,
  width: 90,
});

test("where all names stand at one side, one may come right up to the next dot", () => {
  // Its name is from 14 to 74: the dot of the next node ends 2 further on
  const at = under([], [], [], [[86, 0]]);
  const column = { ...NODE, room: room("right", true) };
  expect(taken(column, at)?.spot.side).toBe("right");
});

// A head of an arrow so large that it lies over every place
const HEAD: Mark = { x: 0, y: 0, r: 400, ox: 0, oy: 0, free: 0, at: 1 };

test.each([
  ["anywhere", undefined],
  ["in one column", room("right", true)],
])(
  "a node that must be named is so %s though the heads of arrows are on all places, and others are not",
  (_, there) => {
    const at = under([], [], [HEAD]);
    const must = { ...NODE, room: there, marked: true };
    expect(taken(must, at)).toBeDefined();
    expect(taken({ ...must, marked: false }, at)).toBeUndefined();
  },
);

// Lines of others round the node, so near that no name at it is free of them
const ROUND: Line[] = [4, 7]
  .flatMap((far) => [far, -far])
  .flatMap((at): Line[] => [
    [-200, at, 200, at],
    [at, -200, at, 200],
  ]);

test("with lines all round, a name stands over some of them past the heads of the arrows", () => {
  const found = taken({ ...NODE, heads: 8 }, under(ROUND));
  expect(found?.look.beyond).toBe(8);
});

const AROUND: [number, number][] = [0, 10, 90, 160, 180, 225, 270, 315].map(
  (degrees) => [
    Math.round(300 * Math.cos((degrees * Math.PI) / 180)),
    Math.round(300 * Math.sin((degrees * Math.PI) / 180)),
  ],
);

test("with lines of its own to all sides, a node that others stand under is named over one, somewhat aside", () => {
  const lead = { ...NODE, leads: true, room: room("above") };
  const found = taken(lead, under([], AROUND));
  expect(found?.spot.side).toMatch(/^above (left|right)$/);
});

test.each<[NameRoom["side"], number]>([
  ["above", 1],
  ["below", -1],
])(
  "a name %s its node goes somewhat aside where a line runs at one side of there",
  (side) => {
    const name = { ...NODE, room: room(side) };
    const found = taken(name, under([[-25, -200, -25, 200]]));
    expect(found?.spot.side).toBe(`${side} right`);
  },
);

test("all of a label has free ground only where no line runs", () => {
  const sidesAt = (lines: Line[]) =>
    freeSpots(NODE, asked(under(lines)), TEXT).map(({ side }) => side);
  expect(sidesAt([])).toContain("right");
  expect(sidesAt(THREE)).not.toContain("right");
  expect(sidesAt(THREE)).toContain("left");
});
