// The legend's sample of a type of box: a small rounded rectangle with the fill and the border of its nodes.
import { expect, test } from "vitest";
import { boxOf, ringsOf } from "../../../test/svg-path.ts";
import type { Sided } from "../ground.ts";
import type { NodeStyle } from "../types.ts";
import { boxSample } from "./sample.ts";

const sampleOf = (look: object, ink?: string) =>
  boxSample(
    { color: "#112233", borderColor: "#445566", ...look } as Sided<NodeStyle>,
    ink,
  );
const sides = (path: string) => ringsOf(path).map(boxOf);
const rect = (across: number, up: number) => ({
  ...{ left: -across, right: across, top: -up, bottom: up },
});

test("a sample is a rounded rectangle of 22 by 14 px in the fill of the boxes", () => {
  const [{ d, fill }, ...more] = sampleOf({ borderWidth: 0 });
  expect([fill, more]).toEqual(["#112233", []]);
  expect(sides(d)).toEqual([rect(11, 7)]);
  // Its corners are round: no point of it is at a corner of the rectangle around it
  const corners = ringsOf(d)[0].filter(
    ([x, y]) => Math.abs(x) > 10.5 && Math.abs(y) > 6.5,
  );
  expect(corners).toEqual([]);
});

test.each([
  [1, 10, 6],
  [2, 9, 5],
  [3, 8, 4],
  [9, 8, 4],
])(
  "a border of %i px is a ring inside of the sample, of at most 3 px",
  (borderWidth, across, up) => {
    const [filled, ring] = sampleOf({ borderWidth });
    expect([filled.fill, ring.fill]).toEqual(["#112233", "#445566"]);
    expect(sides(filled.d)).toEqual([rect(11, 7)]);
    expect(sides(ring.d)).toEqual([rect(11, 7), rect(across, up)]);
  },
);

test.each([
  ["#123456", "#123456"],
  [undefined, "currentColor"],
])(
  "boxes of text alone, with no fill and no border, have a sample in the colour of their text (%s)",
  (ink, fill) => {
    const sample = sampleOf({ color: "rgba(0, 0, 0, 0)", borderWidth: 0 }, ink);
    expect(sample.map((part) => part.fill)).toEqual([fill]);
  },
);

test("a box with a border and no fill keeps its ring", () => {
  const look = { color: "rgba(0, 0, 0, 0)", borderWidth: 1 };
  expect(sampleOf(look, "#123456").map((part) => part.fill)).toEqual([
    "rgba(0, 0, 0, 0)",
    "#445566",
  ]);
});
