// Where one name is in the way of another: it goes elsewhere, gives way or keeps its place, and what it was cut to is
// free again once it stands there no more.
import { expect, test } from "vitest";
import {
  name,
  placedIn,
  TEXT,
  wall,
  type Crowded,
} from "../../../test/name-crowds.ts";
import type { Name, Standing } from "./named.ts";
import { finished } from "./parts.ts";
import { Placing } from "./place.ts";

const scene = (names: readonly Name[], more: Partial<Crowded> = {}) =>
  placedIn({ names, ways: [], whole: 1, isGrown: true, ...more });

const sides = (shown: ReadonlyMap<number, Standing>) =>
  Object.fromEntries([...shown].map(([i, { side }]) => [i, side]));

const FAR = name("", 1000, 1000);

const rightOnly = { side: "right", lines: 1, width: 100, only: true } as const;

// The first has its layout's room at the right, where the second alone can stand
const upper = name("Upper kind", 0, 0, {
  room: { ...rightOnly, only: false },
});
const lower = name("Lower kind", 0, -10, { room: rightOnly });

test("a name that is in another's only place goes elsewhere, and both show, closer too", () => {
  const at = scene([upper, lower]);
  expect(sides(at(1))).toEqual({ 0: "left", 1: "right" });
  expect([...at(4).keys()].sort()).toEqual([0, 1]);
});

// Five lines run by the upper one at the left, above and below: too many for its name to cut
const HEMMED = [-10, -11, -12, -14, -16].flatMap((far) => [
  wall(far, -300, far, 300),
  wall(-300, 2 - far, 300, 2 - far),
  wall(-300, far - 8, 300, far - 8),
]);

test("a node that is named in any case takes the place of one that has no other, which shows once it has room", () => {
  const marked = { ...lower, marked: true };
  const at = scene([upper, marked], { ways: HEMMED });
  expect(sides(at(1))).toEqual({ 1: "right" });
  // Closer the two nodes are far enough apart
  expect([...at(4).keys()].sort()).toEqual([0, 1]);
  expect(sides(scene([upper, lower], { ways: HEMMED })(1))).toEqual({
    0: "right",
  });
});

test("while room is still to be made, none is made for a name that gave way", () => {
  const names = [upper, { ...lower, marked: true }];
  const placing = new Placing(
    { names, ways: HEMMED, marks: [] },
    { far: 0.25, whole: 1, phases: [{ from: 0, to: Infinity, at: 1, by: 0 }] },
    TEXT,
    { shows: () => true, isOpen: true },
  );
  // All of the answer, also what would show only where its node is singled out
  expect(sides(finished(placing.to(1)))).toEqual({ 1: "right" });
});

test("where a name that was cut takes less room in full, another has that room in the whole view already", () => {
  const room = { side: "right", lines: 1, width: 90, only: true } as const;
  const long = name("alpha beta gammagamma delta", 0, 0, { room });
  const other = name("alpha beta", 146, 8, {
    room: { ...room, side: "left" },
  });
  // All of the long name fits on three lines only, which end before the other begins
  const ways = [wall(122, -6, 122, -1), wall(100, -30, 100, -10)].map(
    (way) => ({ ...way, from: 2, to: 2 }),
  );
  const at = scene([long, other, FAR], { ways });
  expect([...at(1).keys()].sort()).toEqual([0, 1]);
  expect(at(1).get(0)!.lines).toHaveLength(3);
});

const TWINS = ["Blorptine sodium", "Blorptine potassium"];
const narrow = { side: "right", lines: 1, width: 64, only: true } as const;
// Lines of a node far off, above and below the room of another, so near that only one line of a name fits there
const tight = (y: number) =>
  [
    wall(10, y - 10, 90, y - 10),
    wall(10, y + 10, 90, y + 10),
    // And just beyond the cut name, so that all of it on one line does not fit either
    wall(75, y - 4, 75, y + 4),
  ].map((way) => ({ ...way, from: 2, to: 2 }));

// As the name stood that was alone and could only be cut
function before(label: string) {
  const names = [name(label, 0, 0, { room: narrow }), FAR, FAR];
  return scene(names, { ways: tight(0) })(1).get(0)!;
}

test("a name that has no room for all of it keeps its place: none that comes to stand in full is laid over it", () => {
  const room = { side: "right", lines: 1, width: 64, only: true } as const;
  // Under lines beside and below the first, and beside the second but where it is on three lines
  const ways = [
    wall(75, -4, 75, 4),
    wall(10, -12, 60, -12),
    wall(75, 18, 75, 26),
  ].map((way) => ({ ...way, from: 2, to: 2 }));
  const at = scene(
    [
      name(TWINS[0], 0, 0, { room }),
      name("kettle kettle kettle", 0, 22, { room }),
      FAR,
    ],
    { ways },
  );
  expect([...at(1).values()].map(({ lines }) => lines.length)).toEqual([1, 1]);
});

test("what a name was cut to before is free for another once it cannot stand there again", () => {
  const kept = before(TWINS[0]);
  expect(kept.lines).toEqual(["Blorptine…"]);
  // Its place is under a line now, and its twin comes
  const ways = [{ ...wall(30, -30, 30, 30), from: 2, to: 2 }, ...tight(100)];
  const at = scene(
    [
      name(TWINS[0], 0, 0, { room: narrow, kept }),
      name(TWINS[1], 0, 100, { room: narrow }),
      FAR,
    ],
    { ways },
  );
  expect(at(1).get(1)?.lines).toEqual(["Blorptine…"]);
});

test("while it stands there again, no other name is cut to the same", () => {
  const kept = before(TWINS[0]);
  const at = scene(
    [
      name(TWINS[1], 0, 100, { room: narrow }),
      name(TWINS[0], 0, 0, { room: narrow, kept }),
      FAR,
    ],
    { ways: [...tight(0), ...tight(100)] },
  );
  const shown = at(1);
  expect(shown.get(1)?.lines).toEqual(["Blorptine…"]);
  expect(shown.get(0)?.lines).not.toEqual(["Blorptine…"]);
});

// Lines from a node to all sides: no place of its name is free of them
const STAR = Array.from({ length: 48 }, (_, i) => {
  const [x, y] = [
    Math.cos(((i + 0.5) * Math.PI) / 12),
    Math.sin(((i + 0.5) * Math.PI) / 12),
  ];
  return wall(0, 0, 300 * x, 300 * y);
});

test("a name with lines on all sides waits until the view is over twice as close, and is read over them then", () => {
  // The lines are those of another node, far off
  const ways = STAR.map((way) => ({ ...way, from: 1, to: 1 }));
  const names = [name("Heart", 0, 0), name("", 1000, 1000)];
  const at = placedIn({ names, ways, whole: 4, isGrown: true });
  expect(at(1.5).size).toBe(0);
  expect(at(3).size).toBe(1);
});

test("closer than the whole graph a name may run out of the view, and where all of it is seen it may not", () => {
  const at = scene([name("Heart", 0, 0)], { shows: () => false });
  expect(at(1).size).toBe(0);
  expect(at(1.5).size).toBe(1);
});

test("further away than the whole graph a plain name shows only where no line of others runs under it, a pill over one too", () => {
  // A line of a node far off, to the right of the name
  const ways = [{ ...wall(100, -300, 100, 300), from: 1, to: 1 }];
  const shown = (isPills: boolean) =>
    scene([name("Heart", 0, 0), FAR], { ways, isPills })(1).get(0)!;
  const plain = shown(false);
  // At the zoom from which it shows, the line is clear of it
  expect(plain.side).toBe("right");
  expect(plain.from * 100).toBeGreaterThan(plain.x0 + plain.w / 2);
  expect(shown(true).from).toBeLessThan(plain.from);
});

test("a long name that has no room on three lines is on more, but only from far closer than the whole graph", () => {
  const label = "kettle ".repeat(8).trim();
  const room = { side: "right", lines: 1, width: 64, only: true } as const;
  // A head of an arrow that stays so many pixels right of the node at every zoom: three lines are too wide before it
  const marks = [{ at: 0, x: 0, y: 0, ox: 100, oy: 0, r: 10, free: 0 }];
  const at = scene([name(label, 0, 0, { room })], { marks });
  for (const closer of [1, 4])
    expect(at(closer).get(0)!.lines.join(" ")).toMatch(/…$/);
  const { lines } = at(40).get(0)!;
  expect(lines.join(" ")).toBe(label);
  expect(lines.length).toBeGreaterThan(3);
});
