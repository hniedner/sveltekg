// What of a label is in view, and where it is moved so that all of it is.
import { expect, test } from "vitest";
import { inside, isIn, roomIn } from "./in-view.ts";

const VIEW = { width: 100, height: 60 };

test.each([
  ["a place in the view", 50, 30, 0, 0, true],
  ["a place on its left edge", 0, 30, 0, 0, false],
  ["a place on its right edge", 100, 30, 0, 0, false],
  ["a box that reaches in from the left", -19, 30, 40, 10, true],
  ["a box that only touches the view from the left", -20, 30, 40, 10, false],
  ["a box that only touches it from the right", 120, 30, 40, 10, false],
  ["a box left of the view by more than half of it", -30, 30, 40, 10, false],
  ["a box that reaches in from below", 50, 64, 40, 10, true],
  ["a box that only touches it from below", 50, 65, 40, 10, false],
  ["a box below the view by more than half of it", 50, 70, 40, 10, false],
])("%s has something in view: %#", (_, x, y, width, height, expected) => {
  expect(isIn({ x, y }, VIEW, width, height)).toBe(expected);
});

test.each([
  ["a box in the middle stays", 50, 20, 50],
  ["one at the left edge comes in, with room beside it", 0, 20, 14],
  ["one at the right edge too", 100, 20, 86],
  ["one that just has room keeps that on both sides", 10, 92, 50],
  ["one that is a pixel wider has no room, and stays", 10, 93, 10],
  ["one far wider than the view stays", 10, 200, 10],
])("%s", (_, x, width, expected) => {
  expect(inside({ x, y: 30 }, VIEW, width, 10).x).toBe(expected);
});

test("the widest that has room is moved in whole, and a wider one is not", () => {
  const most = roomIn(VIEW);
  expect(inside({ x: 0, y: 30 }, VIEW, most, 10).x).toBeGreaterThan(most / 2);
  expect(inside({ x: 0, y: 30 }, VIEW, most + 1, 10).x).toBe(0);
});
