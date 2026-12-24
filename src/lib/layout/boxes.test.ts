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

test.each<[string, boolean, Ends]>([
  ["across", true, [-20, 0, 20, 0]],
  ["down through", true, [1, 20, 1, -20]],
  ["over a corner", true, [-12, 6, 6, -12]],
  ["over the other corner", true, [-12, -6, 6, 12]],
  ["past a corner", false, [-12, 0, 0, -12]],
  ["past the other corner", false, [-12, 0, 0, 12]],
  ["short of it at the left", false, [-20, 0, -8, 0]],
  ["short of it at the right", false, [8, 0, 20, 0]],
  ["short of it below", false, [0, -20, 0, -8]],
  ["up to its left side", false, [-20, 0, -5, 0]],
  ["from its right side outwards", false, [5, 0, 20, 0]],
  ["touching a corner", false, [-10, 0, 0, 10]],
  ["touching another corner", false, [0, -10, 10, 0]],
  ["touching a third corner", false, [-10, 0, 0, -10]],
  ["along its top", false, [-20, 5, 20, 5]],
  ["along its bottom", false, [-20, -5, 20, -5]],
])("a line %s passes through the box: %s", (_, isThrough, line) => {
  const found = bothWays(line).map((each) => passes(...ends(each), BOX));
  expect(found).toEqual([isThrough, isThrough]);
});

const LINE: Ends = [0, 0, 10, 10];

test.each<[string, boolean, Ends]>([
  ["across it", true, [0, 10, 10, 0]],
  ["beside it", false, [0, 4, 6, 10]],
  ["from its end", false, [10, 10, 20, 0]],
  ["ending on it from above", false, [0, 10, 5, 5]],
  ["ending on it from below", false, [10, 0, 5, 5]],
  ["across its course beyond its end", false, [20, 30, 30, 20]],
  ["across its course before its start", false, [-10, 0, 0, -10]],
])("a line %s crosses it: %s", (_, isCrossing, other) => {
  const found = bothWays(LINE).flatMap((one) =>
    bothWays(other).flatMap((two) => [
      crosses(...ends(one), ...ends(two)),
      crosses(...ends(two), ...ends(one)),
    ]),
  );
  expect(new Set(found)).toEqual(new Set([isCrossing]));
});
