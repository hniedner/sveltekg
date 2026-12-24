// Whose turn it is where names want the same room, what a name is told once it is not there, and what each answer holds.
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

const FAR = name("", 1000, 1000);
const GROWN = [{ from: 0, to: Infinity, at: 1, by: 0 }];

const scene = (names: readonly Name[], more: Partial<Crowded> = {}) =>
  placedIn({ names, ways: [], whole: 1, isGrown: true, ...more });

const placingOf = (
  names: readonly Name[],
  shows: NonNullable<Crowded["shows"]> = () => true,
) =>
  new Placing(
    { names, ways: [], marks: [] },
    { far: 0.25, whole: 1, phases: GROWN },
    TEXT,
    { shows },
  );

const rightOnly = { side: "right", lines: 1, width: 100, only: true } as const;
const leftOnly = { ...rightOnly, side: "left" } as const;

// Lines of the node far off, which is the last of these names: more on each side than any name may cover
const hemmed = (from: number) =>
  Array.from({ length: 7 }, (_, i) => i)
    .flatMap((i) => [
      wall(-10 - i, -300, -10 - i, 300),
      wall(-300, 14 + i, 300, 14 + i),
      wall(-300, -14 - i, 300, -14 - i),
    ])
    .map((way) => ({ ...way, from, to: from }));

test("of two names that wait for one place, the more important has it once another gives way", () => {
  const first = name("Amber", 0, 4);
  const second = name("Cedar", 0, -4);
  const standing = name("Upper kind", 0, 0, { room: rightOnly });
  const marked = name("Lower kind", 125, 0, { room: leftOnly, marked: true });
  const at = scene([first, second, standing, marked, FAR], {
    ways: hemmed(4),
  });
  console.log(
    JSON.stringify([...at(1)].map(([i, s]) => [i, s.side, s.x0, s.y0])),
  );
  expect([...at(1).keys()].sort()).toEqual([0, 3]);
});

test("a name makes way only if all that lie where it would go make way for it", () => {
  const [ranked, first, between] = [2, 0, 1].map((rank) => ({ rank }));
  const low = name("Upper kind", 0, -9, { room: rightOnly, ...ranked });
  const high = name("Other kind", 0, 9, { room: rightOnly, ...first });
  const late = name("Lower kind", 80, 0, { room: leftOnly, ...between });
  expect([...scene([low, high, late])(1).keys()].sort()).toEqual([0, 1]);
  // With the higher one out of its way it takes the place of the other
  expect([...scene([low, late])(1).keys()]).toEqual([1]);
});

test("a name that was not there before stands where it would stand anew", () => {
  const own = name("Heart", 0, 0);
  const [spot] = [
    ...scene([own], { shows: (_, { dx }) => dx < 0 })(1).values(),
  ];
  expect(spot.side).toBe("left");
  // It was there only where its node was singled out
  const before = { ...spot, from: Infinity };
  const again = scene([{ ...own, kept: before }])(1).get(0)!;
  expect(again.side).toBe("right");
});

test("a name that waits is told where it stands once its node is singled out: on a ground, where the view shows it", () => {
  const onlyLeft = (_: unknown, { dx }: { dx: number }) => dx < 0;
  // Another is on the one side that the view shows
  const there = name("Upper kind", 0, 0, { room: leftOnly });
  const waits = name("Heart", 0, 5);
  const placing = placingOf([there, waits], onlyLeft);
  const spot = finished(placing.to(1)).get(1) as Standing;
  expect([spot.from, spot.ground]).toEqual([Infinity, true]);
  expect(spot.x0).toBeLessThan(0);
});

test("each answer holds the names that had not been found before, and no others", () => {
  const placing = placingOf([name("Heart", 0, 0)]);
  expect(finished(placing.to(1)).size).toBe(1);
  expect(finished(placing.to(2)).size).toBe(0);
});

test("a name is in the answer for the very zoom from which it shows", () => {
  // Its room is under a line: it takes another place only closer
  const names = Array.from({ length: 251 }, (_, i) =>
    name(i === 250 ? "Heart" : "", 0, 200 * i, { room: rightOnly }),
  );
  const under = { ...wall(0, 200 * 250, 300, 200 * 250), from: 0, to: 0 };
  const placingAt = () =>
    new Placing(
      { names, ways: [under], marks: [] },
      { far: 1, whole: 4, phases: GROWN },
      TEXT,
      { shows: () => true },
    );
  const { from } = finished(placingAt().to(100)).get(250)!;
  expect(from).toBeGreaterThan(4);
  expect(finished(placingAt().to(from)).get(250)?.from).toBe(from);
});
