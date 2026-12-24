// How much it takes to give each of many in a rank the room between them: the large hierarchies wait for it.
import { expect, test } from "vitest";
import { Spread, type Gap } from "./ranks/spread.ts";

// All wish to be at one place and must stand 1 after each other: they all move together in the end
const inARow = (count: number): Gap[] =>
  Array.from({ length: count - 1 }, (_, i) => ({
    from: i,
    to: i + 1,
    room: 1,
  }));

function placed(count: number, gaps: readonly Gap[]) {
  const sorted = Array.from({ length: count }, (_, i) => i);
  const spread = new Spread(sorted, gaps);
  return spread.to(
    new Array<number>(count).fill(0),
    sorted.map(() => 1),
  );
}

const isSpread = (at: Float64Array) =>
  at.every((place, i) => i === 0 || Math.abs(place - at[i - 1] - 1) < 1e-6);

test("a room that is kept is not asked about over and over: a long row is read a few times for each in it", () => {
  let reads = 0;
  const gaps = inARow(2000).map(({ from, to, room }) => ({
    to,
    room,
    get from() {
      reads += 1;
      return from;
    },
  }));
  expect(isSpread(placed(2000, gaps))).toBe(true);
  expect(reads).toBeLessThan(10 * gaps.length);
});

// Nothing of this can be counted from outside. It takes a few hundredths of a second, and many seconds where each that
// joins has all before it move to it: the limit is far from both
test("a row of 40,000 is placed at all, within the time that a test has", () => {
  expect(isSpread(placed(40_000, inARow(40_000)))).toBe(true);
}, 2000);
