// How well two colours are told apart, by which a pill and its letters are chosen: the ratios that WCAG's formula gives,
// as published contrast checkers report them.
import { expect, test } from "vitest";
import { channelsOf, contrast, type Rgb } from "./colours.ts";

const rgb = (color: string) => channelsOf(color) as unknown as Rgb;

test.each([
  ["#000000", "#ffffff", 21],
  ["#767676", "#ffffff", 4.54],
  ["#777777", "#ffffff", 4.48],
  ["#ff0000", "#ffffff", 4],
  ["#00ff00", "#ffffff", 1.37],
  ["#0000ff", "#ffffff", 8.59],
  // So dark that the curve of the screen is a straight line there
  ["#0a0a0a", "#000000", 1.06],
])("%s on %s is a contrast of %d to 1", (one, other, ratio) => {
  expect(contrast(rgb(one), rgb(other))).toBeCloseTo(ratio, 2);
  expect(contrast(rgb(other), rgb(one))).toBeCloseTo(ratio, 2);
});
