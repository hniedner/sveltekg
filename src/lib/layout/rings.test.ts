// How far from each other rings stand, and what stands in the middle of them.
import { expect, test } from "vitest";
import { radiiOf } from "./rings.ts";

// Across the middle they are then one ring's distance apart
test("two nodes in the middle stand as far from each other as the next ring from theirs", () => {
  const [middle, first] = radiiOf([2, 6]);
  expect(middle).toBeGreaterThan(0);
  expect(2 * middle).toBeCloseTo(first - middle);
});

// Twice as large as needed, as where the branches of a large graph need the room
test("a ring of few nodes is hardly further out for the many on the ring inside it", () => {
  const beyond = (inner: number) => {
    const [, second, third] = radiiOf([1, inner, 5], 2);
    return third - second;
  };
  expect(beyond(200)).toBeLessThan(1.2 * beyond(5));
});
