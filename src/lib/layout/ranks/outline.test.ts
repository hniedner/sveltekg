// The lines beside the column of a folded hierarchy, each given by the rows that it runs between.
import { expect, test } from "vitest";
import { lanesFor } from "./outline.ts";

// `key from to`, the rows counted from the top
const spans = (...words: string[]) =>
  words.map((word) => {
    const [key, from, to] = word.split(" ");
    return { key, from: Number(from), to: Number(to) };
  });

// By lane, the nearest to the rows first
test.each<[string, string[], string[][]]>([
  ["lines that have no row in common", ["a 0 1", "b 2 3"], [["a", "b"]]],
  [
    "a line that ends in the row where a longer one begins",
    ["long 2 5", "short 1 2"],
    [["short"], ["long"]],
  ],
  [
    "a line that begins in the row where a longer one ends",
    ["long 0 3", "short 3 4"],
    [["short"], ["long"]],
  ],
  [
    "a longer line wholly above a shorter one",
    ["a 5 6", "b 0 2"],
    [["a", "b"]],
  ],
  ["two that overlap in part", ["a 0 3", "b 1 4"], [["a"], ["b"]]],
  [
    "a shorter line within a longer one",
    ["long 0 5", "short 1 2"],
    [["short"], ["long"]],
  ],
  [
    "a line that meets one of two that share a lane",
    ["a 0 1", "b 5 6", "c 1 4"],
    [["a", "b"], ["c"]],
  ],
])("%s", (_, lines, lanes) => {
  expect(lanesFor(spans(...lines))).toEqual(lanes);
});
