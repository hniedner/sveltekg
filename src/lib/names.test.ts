// Which names show where all of a graph is seen, and closer: for nodes and lines whose places are given.
import { expect, test } from "vitest";
import { shorten } from "./label-text.ts";
import type { Name, Standing } from "./names/named.ts";
import { finished } from "./names/parts.ts";
import { Placing } from "./names/place.ts";
import { endsOf, foldOf, offOf, spotAt } from "./names/spots.ts";
import type { Way } from "./names/under.ts";

const width = (of: string) => 6 * of.length;
const cut = (of: string, most: number) => shorten(of, width, most);
const TEXT = { width, height: 16, cut, most: 200 };
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];
const NODE = { size: 3, heads: 0, marked: false, leads: false, rank: 0 };

const name = (label: string, x: number, y: number, more: Partial<Name> = {}) =>
  ({ label, x, y, ...NODE, ...more }) satisfies Name;

// A straight line that ends at none of the nodes
const line = (...points: number[]): Way => ({ points, from: 9, to: 9 });

/** Answers with the names that show at a zoom, where at 1 all of the graph is seen */
function named(names: readonly Name[], ways: readonly Way[] = [], text = TEXT) {
  const far = Array.from({ length: 10 }, () => name("", 1e4, 1e4));
  const placing = new Placing(
    { names: [...names, ...far], ways, marks: [] },
    { far: 0.25, whole: 1, phases: PHASES },
    text,
    { shows: () => true },
  );
  const all = new Map<number, Standing>();
  return (zoom: number) => {
    finished(placing.to(zoom)).forEach((spot, i) => all.set(i, spot));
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

test("with lines on all sides a node that others stand under is named over few of them, and a leaf waits where they are more", () => {
  const place = [0, 0] as const;
  const lead = name("Upper kind", ...place, { room: over, leads: true });
  const [[, spot]] = named([lead], ROUND)(1);
  expect(spot.ground).toBe(true);
  const more = [0, 1, 2, 3].flatMap((i) =>
    ROUND.map(({ points }) =>
      line(...points.map((at) => (Math.abs(at) < 20 ? at * (1 + i / 20) : at))),
    ),
  );
  expect(named([{ ...lead, leads: false }], more)(1)).toEqual([]);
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

test("room is made for a name that stands over its row in one column, as it stands there once the graph is whole", () => {
  const under = name("Lower kind", 15, -6, { room: beside(200) });
  const top = name("Upper kind", 0, 0, { room: beside(200), marked: true });
  const placing = new Placing(
    { names: [under, top], ways: [], marks: [] },
    { far: 0.25, whole: 1, phases: PHASES },
    TEXT,
    { shows: () => true, isOpen: true },
  );
  const [, spot] = [...finished(placing.to(1))].find(([i]) => i === 1)!;
  expect(spot.from).toBe(1);
  expect(spot.y0 - spot.h / 2).toBeGreaterThan(-3);
});

const TWINS = ["Blorptine sodium", "Blorptine potassium"];

test("two names are never cut to the same text, and close enough both are there in full", () => {
  const rooms = TWINS.map((label, i) =>
    name(label, 0, 30 * i, { room: beside(64) }),
  );
  // Beyond their rooms nothing is free but closer
  const wall = line(75, -200, 75, 200);
  const at = named(rooms, [wall, ...between(0, 30)]);
  expect(saidIn(at(1))).toEqual(["Blorptine…"]);
  for (const zoom of [1.5, 2, 4]) {
    const said = saidIn(at(zoom));
    expect(new Set(said).size).toBe(said.length);
  }
  expect(saidIn(at(8)).sort()).toEqual([...TWINS].sort());
});

// Cut to "Blorptine…" and to "Blorptin…"
test.each([64, 58])(
  "no name is cut to what another says in full, or all but its last letters: it waits until all of it has room (%i px)",
  (width) => {
    const short = name("Blorptine", 0, 0, { room: beside(64) });
    const long = name(TWINS[0], 0, 40, { room: beside(width) });
    const wall = line(80, 20, 80, 60);
    const at = named([long, short], [wall, ...between(40)]);
    expect(saidIn(at(1))).toEqual(["Blorptine"]);
    expect(saidIn(at(2)).sort()).toEqual(["Blorptine", TWINS[0]].sort());
  },
);

test("a name may be cut by its own last letters", () => {
  const cut = name("Blorptine", 0, 0, { room: beside(50) });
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
  const wide = [...finished(placing.to(1)).values()].map(({ w }) => w);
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
    ["Blorptine", "sodium"],
  ]);
  const rows = [name(TWINS[0], 0, 0, { room }), name("Heart", 0, 18, { room })];
  expect(saidIn(named(rows, wall)(1)).sort()).toEqual(["Blorptine…", "Heart"]);
});

test("no name is on more than three lines: a longer one is cut until so many have the room", () => {
  const label = "Kind of a made up thing with a name of very many short words";
  const room = beside(60);
  const long = name(label, 0, 0, { room });
  const narrow = { ...TEXT, most: 60 };
  const at = named([long], [line(75, -200, 75, 200)], narrow);
  expect(saidIn(at(1))[0]).toMatch(/…$/);
  for (const zoom of [1, 2, 4, 8])
    for (const [, { lines }] of at(zoom))
      expect(lines.length).toBeLessThanOrEqual(3);
  expect(saidIn(at(8))).toEqual([label]);
});

// Round a node, many lines at each side but the right one
const WALLED = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((more) => [
  line(-9 - more, -200, -9 - more, 200),
  ...[-11 - more, 11 + more].map((y) => line(-200, y, 200, y)),
]);

test("no name waits for one of a lower rank: that one goes if it can stand nowhere else", () => {
  const over = name("Upper kind", 0, 0, { rank: 1 });
  // It is alone in having a room, and rooms are given first
  const room = { side: "left", lines: 1, width: 100, only: true } as const;
  const under = name("Lower kind", 80, 0, { rank: 2, room });
  const shown = named([over, under], WALLED)(1);
  expect(shown.map(([i]) => i)).toEqual([0]);
});

// As between the outer two of three nodes in a row of a grid: 80 units to each side, far beyond the name
test("a name does not lie on a line that runs through its own node from one other to another", () => {
  const [[, spot]] = named(
    [name("Middle", 0, 0, { size: 10 })],
    [line(-80, 0, 80, 0)],
  )(1);
  const { dy } = offOf(spot, 1);
  expect(Math.abs(dy)).toBeGreaterThanOrEqual(spot.h / 2 - 1);
});

test("a node that is named in any case, as when it is shown again, has its name rather than one that was there before", () => {
  const room = { side: "left", lines: 1, width: 100, only: true } as const;
  const other = name("Blorptine", 80, 0, { room });
  const [[, before]] = named([other], WALLED)(1);
  const hub = name("Heart", 0, 0, { room: beside(100), marked: true });
  const both = named([hub, { ...other, kept: before }], WALLED)(1);
  expect(both.map(([i]) => i)).toEqual([0]);
  const usual = [
    { ...hub, marked: false },
    { ...other, kept: before },
  ];
  expect(named(usual, WALLED)(1).map(([i]) => i)).toEqual([1]);
});

// The lower kind was hidden before, or there only closer than the whole graph
test.each([Infinity, 2])(
  "a name that was not there in the whole view before makes way as any other (there from %f times as close)",
  (from) => {
    const over = name("Upper kind", 0, 0, { rank: 1 });
    const room = { side: "left", lines: 1, width: 100, only: true } as const;
    const under = name("Lower kind", 80, 0, { rank: 2, room });
    const [[, spot]] = named([under], WALLED)(1);
    const kept = { ...spot, from };
    const shown = named([over, { ...under, kept }], WALLED)(1);
    expect(shown.map(([i]) => i)).toEqual([0]);
  },
);

// Two joined nodes on one place
test("a line without a length is under no name", () => {
  const point = { points: [0, 0, 0, 0], from: 0, to: 1 };
  const [[, spot]] = named([name("Heart", 0, 0), name("", 0, 0)], [point])(1);
  expect(spot.ground).toBe(false);
});

test("a text of very many words is broken into lines as even as may be, and soon", () => {
  const lines = foldOf("word ".repeat(3000), TEXT, 3)!;
  expect(lines.map(({ length }) => length)).toEqual([4999, 4999, 4999]);
});

// Alike but for their last word, and too long for two lines
const ALIKE =
  "Many words that are the same in both of these names, all of them but for the very";
const once = (all: readonly [number, Standing][]) =>
  new Map(all.map(([i, { side, lines }]) => [i, `${side} ${lines.join("|")}`]));

test("chosen again, a name that is cut keeps its place, though one that comes before it by number would be cut to the same", () => {
  // The second has room by its layout and so comes first; the other is there in full then
  const first = name(`${ALIKE} first`, 0, 0);
  const second = name(`${ALIKE} second`, 0, 100, {
    room: { side: "right", lines: 2, width: 200 },
  });
  // Which leave the second no room for all of it
  const ways = [
    line(215, 60, 215, 140),
    ...[80, 120].map((y) => line(-9, y, 215, y)),
  ];
  const before = new Map(named([first, second], ways)(1));
  expect(before.get(1)!.lines.join("")).toContain("…");
  expect(before.get(0)!.lines.join("")).not.toContain("…");
  const again = named(
    [first, second].map((one, i) => ({ ...one, kept: before.get(i) })),
    ways,
  )(1);
  expect(once(again)).toEqual(once([...before]));
});

test("chosen again when their nodes have moved onto each other, a name in full keeps its place before a cut one of a higher number", () => {
  const label = `${ALIKE} last`;
  const room = { side: "right", lines: 2, width: 200 } as const;
  const [short, long] = [name("Heart", 0, 0), name(label, 0, 100, { room })];
  const walls = [80, 120].map((y) => line(-9, y, 215, y));
  const apart = named([short, long], [line(215, 60, 215, 140), ...walls])(1);
  const before = new Map(apart);
  expect(before.get(0)!.side).toBe("right");
  expect(before.get(1)!.lines.join("")).toContain("…");
  const moved = [
    { ...short, kept: before.get(0) },
    { ...long, y: 4, kept: before.get(1) },
  ];
  expect(once(named(moved)(1)).get(0)).toBe(once(apart).get(0));
});

// All ways there are, as few words have them
function widest(sums: number[], from: number, count: number): number {
  const end = sums.length - 1;
  if (count === 1) return sums[end] - sums[from];
  const ways = Array.from({ length: end - count + 1 - from }, (_, i) => i + 1);
  return Math.min(
    ...ways.map((more) =>
      Math.max(
        sums[from + more] - sums[from],
        widest(sums, from + more, count - 1),
      ),
    ),
  );
}

test("the lines of a name are as even as any way to break it makes them", () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 300; round += 1) {
    const sums = [0];
    const words = 6 + Math.floor(random() * 5);
    for (let i = 0; i < words; i += 1)
      sums.push(sums[i] + Math.floor(random() * 5));
    for (const count of [2, 3, 4, 6]) {
      const { at, wide } = endsOf(sums, 0, count);
      expect(wide).toBe(widest(sums, 0, count));
      const lines = at.map((to, i) => sums[to] - sums[at[i - 1] ?? 0]);
      expect([at.length, Math.max(...lines)]).toEqual([count, wide]);
      expect(at.every((to, i) => to > (at[i - 1] ?? 0))).toBe(true);
    }
  }
});

test("the ends of up to six lines are those that trying each gives, of several as good the shortest first line", () => {
  const widest = (sums: number[], from: number, at: number[]) =>
    Math.max(...at.map((to, i) => sums[to] - sums[at[i - 1] ?? from]));
  const tried = (sums: number[], from: number, count: number): number[] => {
    if (count === 1) return [sums.length - 1];
    let best: number[] = [];
    for (let to = from + 1; to <= sums.length - count; to += 1) {
      const at = [to, ...tried(sums, to, count - 1)];
      if (
        best.length === 0 ||
        widest(sums, from, at) < widest(sums, from, best)
      )
        best = at;
    }
    return best;
  };
  // Some begin with many small words, some end so
  for (let seed = 1; seed <= 12; seed += 1) {
    const sums = [0];
    for (let i = 0; i < 16; i += 1)
      sums.push(
        sums[i] +
          1 +
          ((seed * (i + 3) * 7) % 11) * ((seed % 2 === 0) === i < 9 ? 1 : 9),
      );
    for (const count of [2, 3, 4, 5, 6]) {
      const { at, wide } = endsOf(sums, 0, count);
      expect(at).toEqual(tried(sums, 0, count));
      expect(wide).toBe(widest(sums, 0, [...at]));
    }
  }
});

test("two hundred letters in very short words are broken into six lines, and each end of a line is looked for only once", () => {
  const sums = [0];
  for (let i = 0; i < 100; i += 1) sums.push(sums[i] + 6 * (2 + (i % 2)));
  let read = 0;
  const counted = new Proxy(sums, {
    get(of, at, self) {
      read += 1;
      return Reflect.get(of, at, self) as unknown;
    },
  });
  const { at, wide } = endsOf(counted, 0, 6);
  expect(at).toHaveLength(6);
  // Not more than a word longer than each would be
  expect(wide).toBeLessThan(sums[100] / 6 + 18);
  // Not each way, nor each end of a line for each end of the one before
  expect(read).toBeLessThan(10_000);
});

// As much of the long name as is written where it is cut: one word, too wide for any line
const START = "abcdefghijklmnopqrstuvwxyzABCDEF";
// So many lines at both sides of the long name that there is room for it cut, and none for all of it
const BETWEEN = [-1, 1].flatMap((side) =>
  Array.from({ length: 9 }, (_, i) =>
    line(side * (106 + 2 * i), 800, side * (106 + 2 * i), 1200),
  ),
);

test.each([
  ["two letters", "yz", false],
  ["three letters", "xyz", true],
])(
  "a name is not cut to what another name says with up to two letters less: %s",
  (_, more, isCutSo) => {
    const long = `${START}0123456789`;
    const other = `${START.slice(0, 16)} ${START.slice(16)}${more}`;
    const names = [name(other, 0, 0), name(long, 0, 1000)];
    const shown = saidIn(named(names, BETWEEN)(1));
    expect(shown.includes(`${START}…`)).toBe(isCutSo);
  },
);
