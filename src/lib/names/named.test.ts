// What is told of a name as it was placed before.
import { expect, test } from "vitest";
import { isThere, shortBefore, type Name, type Standing } from "./named.ts";

const standing = (from: number): Standing => ({
  ...{ side: "right", lines: ["name"], w: 40, h: 16 },
  ...{ x0: 30, y0: 0, x1: 0, y1: 0, from, ground: false },
});

test.each([
  ["further away than that", 1, true],
  ["from just that zoom on", 2, false],
  ["closer only", 3, false],
  ["only where its node is singled out", Infinity, false],
])(
  "a name that was placed before and showed %s is kept to be written cut there, or not",
  (_, from, isKept) => {
    const before = standing(from);
    expect(shortBefore(before, 2)).toBe(isKept ? before : undefined);
    expect(shortBefore(before, Infinity)).toBe(
      from < Infinity ? before : undefined,
    );
  },
);

test("a name was there at a zoom if it showed then, as closely as zooms are told again", () => {
  const name = (from: number) => ({ kept: standing(from) }) as Name;
  expect(isThere(name(2), 2)).toBe(true);
  expect(isThere(name(2 * (1 + 1e-9)), 2)).toBe(true);
  expect(isThere(name(2.001), 2)).toBe(false);
});
