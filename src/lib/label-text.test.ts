// What of a long label is drawn. Every code point is 10 px wide here.
import { expect, test } from "vitest";
import { shorten } from "./label-text.ts";

const width = (text: string) => 10 * [...text].length;

test.each([
  ["an empty one", ""],
  ["a short one", "Heart"],
  ["one that just fits", "x".repeat(20)],
])("a label stays whole: %s", (_, label) => {
  expect(shorten(label, width)).toBe(label);
});

test("a label that is wider than 200 px ends in an ellipsis within them, and no sooner than it must", () => {
  const label = "abcdefghijklmnopqrstuvwxyz";
  expect(shorten(label, width)).toBe("abcdefghijklmnopqrs…");
});

test.each([
  ["emoji of two code units", "🫀", 19],
  ["emoji joined to one", "👩‍⚕️", 4],
  ["letters with a combining accent", "e\u0301", 9],
  ["Devanagari syllables", "कि", 9],
])("a label is not cut within a character: %s", (_, character, count) => {
  expect(shorten(character.repeat(30), width)).toBe(
    `${character.repeat(count)}…`,
  );
});

test("the longest label takes a few measurements, not one for each character", () => {
  let measured = 0;
  shorten("x".repeat(200), (text) => {
    measured += 1;
    return width(text);
  });
  expect(measured).toBeGreaterThan(0);
  expect(measured).toBeLessThanOrEqual(12);
});
