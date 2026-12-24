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

// A thousand lines round each other, and four thousand
test("four times as many lines are not sixteen times the work", () => {
  const looks = (count: number) => {
    let reads = 0;
    const lines = Array.from({ length: count }, (_, i) => {
      const line = { key: String(i), from: count - i };
      return Object.defineProperty(line, "to", {
        get: () => ((reads += 1), count + i),
      }) as typeof line & { to: number };
    });
    lanesFor(lines);
    return reads;
  };
  expect(looks(4_000) / looks(1_000)).toBeLessThan(8);
});

test("where there are too many lanes a line still has one of its own that is free", () => {
  const round = Array.from({ length: 700 }, (_, i) => ({
    key: `round ${i}`,
    from: 0,
    to: 1000 + i,
  }));
  const below = { key: "below", from: 3000, to: 6000 };
  const lanes = lanesFor([...round, below]);
  expect(lanes.length).toBeLessThan(700);
  expect(lanes[0]).toEqual(["round 0", "below"]);
});
