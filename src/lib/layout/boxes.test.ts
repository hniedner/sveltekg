// Whether a line passes through a box, and whether two lines cross: touching is neither.
import { expect, test } from "vitest";
import { boxAt, crosses, passes } from "./boxes.ts";

// From -5 to 5 both ways
const BOX = boxAt(0, 0, [5, 5, 5, 5]);

type Ends = [number, number, number, number];
const ends = ([ax, ay, bx, by]: Ends) =>
  [
    { x: ax, y: ay },
    { x: bx, y: by },
  ] as const;
// A line is the same from either end
const bothWays = ([ax, ay, bx, by]: Ends): Ends[] => [
  [ax, ay, bx, by],
  [bx, by, ax, ay],
];

test.each<[string, Ends, boolean]>([
  ["across", [-20, 0, 20, 0], true],
  ["down through", [1, 20, 1, -20], true],
  ["over a corner", [-12, 6, 6, -12], true],
  ["over the other corner", [-12, -6, 6, 12], true],
  ["past a corner", [-12, 0, 0, -12], false],
  ["past the other corner", [-12, 0, 0, 12], false],
  ["short of it at the left", [-20, 0, -8, 0], false],
  ["short of it at the right", [8, 0, 20, 0], false],
  ["short of it below", [0, -20, 0, -8], false],
  ["up to its left side", [-20, 0, -5, 0], false],
  ["from its right side outwards", [5, 0, 20, 0], false],
  ["touching a corner", [-10, 0, 0, 10], false],
  ["touching another corner", [0, -10, 10, 0], false],
  ["touching a third corner", [-10, 0, 0, -10], false],
  ["along its top", [-20, 5, 20, 5], false],
  ["along its bottom", [-20, -5, 20, -5], false],
])("a line %s passes through the box: %s", (_, line, isThrough) => {
  const found = bothWays(line).map((each) => passes(...ends(each), BOX));
  expect(found).toEqual([isThrough, isThrough]);
});

const LINE: Ends = [0, 0, 10, 10];

test.each<[string, Ends, boolean]>([
  ["across it", [0, 10, 10, 0], true],
  ["beside it", [0, 4, 6, 10], false],
  ["from its end", [10, 10, 20, 0], false],
  ["ending on it from above", [0, 10, 5, 5], false],
  ["ending on it from below", [10, 0, 5, 5], false],
  ["across its course beyond its end", [20, 30, 30, 20], false],
  ["across its course before its start", [-10, 0, 0, -10], false],
])("a line %s crosses it: %s", (_, other, isCrossing) => {
  const found = bothWays(LINE).flatMap((one) =>
    bothWays(other).flatMap((two) => [
      crosses(...ends(one), ...ends(two)),
      crosses(...ends(two), ...ends(one)),
    ]),
  );
  expect(new Set(found)).toEqual(new Set([isCrossing]));
});
