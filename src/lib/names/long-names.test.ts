// The ways to write a name that is too long for a line.
import { expect, test } from "vitest";
import { blocksOf, type Text } from "./spots.ts";

// Ten pixels to a letter, on lines of 100
const text: Text = {
  width: (of) => 10 * of.length,
  height: 16,
  cut: (of, most) => of.slice(0, most / 10),
  most: 100,
};
const onOneLine = (label: string) =>
  blocksOf(label, text, true).filter(({ lines }) => lines[0] === label);

test.each([
  ["somewhat longer than a line", 1, "Heart and lung"],
  ["more than twice as long as a line", 0, "Heart and lung and liver and"],
])("a name that is %s is offered on one line %i times", (_, times, label) => {
  expect(onOneLine(label)).toHaveLength(times);
});
